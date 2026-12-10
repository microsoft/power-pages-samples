import type { Database } from '../data/types'
import { can, PARTNER_ROLES, type Session } from '../lib/access'
import { assistantRecordTerm, faqAnswer, mockAnswer, recordAnswer, type AssistantAnswer } from '../lib/assistant'
import { opportunityCitationPath } from '../lib/botRecordLinks'
import { pageIndex, rankItems, recordIndex, TYPE_ORDER, type SearchHit, type SearchItem } from '../lib/search'
import { isLive } from './config'
import { serverLogic } from './http'
import { mergePatch } from './cache'
import { loadOpportunityList } from './loaders'

/** Simulated request time in mock mode so the loading state matches live behaviour. */
const MOCK_LATENCY_MS = 250

const wait = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException('Aborted', 'AbortError'))
    const onAbort = () => {
      window.clearTimeout(id)
      reject(new DOMException('Aborted', 'AbortError'))
    }
    const id = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    signal?.addEventListener('abort', onAbort, { once: true })
  })

export interface SearchContext {
  db: Database
  session: Session
}

export interface SearchOutcome {
  status: 'ready' | 'partial' | 'error'
  hits: SearchHit[]
  message?: string
}

interface SearchResponse {
  status: 'success' | 'partial'
  message?: string
  hits?: SearchHit[]
  /** Compatibility with the previous endpoint during a rolling deployment. */
  items?: SearchItem[]
}

function isSearchItem(value: unknown): value is SearchItem {
  if (!value || typeof value !== 'object') return false
  return (
    'type' in value &&
    TYPE_ORDER.some(type => type === value.type) &&
    'id' in value &&
    typeof value.id === 'string' &&
    'title' in value &&
    typeof value.title === 'string' &&
    'fields' in value &&
    !!value.fields &&
    typeof value.fields === 'object' &&
    Object.values(value.fields).every(field => typeof field === 'string')
  )
}

function isSearchHit(value: unknown): value is SearchHit {
  if (!value || typeof value !== 'object') return false
  return (
    'item' in value &&
    isSearchItem(value.item) &&
    'score' in value &&
    typeof value.score === 'number' &&
    Number.isFinite(value.score) &&
    (!('field' in value) ||
      value.field === undefined ||
      (!!value.field &&
        typeof value.field === 'object' &&
        'label' in value.field &&
        typeof value.field.label === 'string' &&
        'value' in value.field &&
        typeof value.field.value === 'string'))
  )
}

/**
 * Records matching `query` that the signed-in contact can open. Live: `global-search` server logic (Dataverse,
 * table-permission scoped). Mock: the session-scoped seed index. Pages and FAQs are always added client-side.
 */
export async function searchAll(query: string, ctx: SearchContext, signal?: AbortSignal): Promise<SearchOutcome> {
  const q = query.trim()
  signal?.throwIfAborted()
  const pages = rankItems(pageIndex(ctx.session.role), q)
  if (!q || !PARTNER_ROLES.includes(ctx.session.role)) return { status: 'ready', hits: pages }
  if (q.length < 2) return { status: 'ready', hits: pages, message: 'Enter at least 2 characters to search records.' }
  try {
    let records: SearchHit[]
    let response: SearchResponse | undefined
    if (isLive()) {
      response = await serverLogic<SearchResponse>('global-search', { q, top: '20' }, signal)
      if (!response || !['success', 'partial'].includes(response.status) || (!Array.isArray(response.hits) && !Array.isArray(response.items)))
        throw new Error('Invalid global-search response')
      if (response.hits ? !response.hits.every(isSearchHit) : !response.items?.every(isSearchItem)) throw new Error('Invalid global-search results')
      if (response.message !== undefined && typeof response.message !== 'string') throw new Error('Invalid global-search message')
      // The server ranks full fields before shortening display snippets. Do not filter them a second time.
      records = response.hits ?? rankItems(response.items ?? [], q)
    } else {
      await wait(MOCK_LATENCY_MS, signal)
      records = rankItems(recordIndex(ctx.db, ctx.session), q)
    }
    signal?.throwIfAborted()
    return {
      status: response?.status === 'partial' ? 'partial' : 'ready',
      hits: [...records, ...pages].sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title)),
      message: response?.status === 'partial' ? response.message || 'Some record results are unavailable. Try again.' : undefined,
    }
  } catch (error) {
    signal?.throwIfAborted()
    if (error instanceof Error && error.name === 'AbortError') throw error
    console.warn('Global search failed:', error)
    return {
      status: pages.length ? 'partial' : 'error',
      hits: pages,
      message: 'Record search is unavailable. Pages and help are still searchable. Try again.',
    }
  }
}

/**
 * Program questions use published FAQ content. Live record answers use fresh, permission-scoped server reads;
 * mock mode alone uses the seed index. Other questions can continue in the connected agent.
 */
export async function askAssistant(message: string, ctx: SearchContext, signal?: AbortSignal): Promise<AssistantAnswer> {
  signal?.throwIfAborted()
  const faq = faqAnswer(message, ctx.session.role)
  if (faq) return isLive() ? { ...faq, source: 'program' } : faq
  if (isLive()) {
    const preview = recordAnswer(message, [], ctx.session.role)
    if (preview.intent === 'unknown' || !PARTNER_ROLES.includes(ctx.session.role)) return { ...preview, source: 'program' }
    try {
      const [managed, distributed] = await Promise.all([
        loadOpportunityList('managed', signal),
        can(ctx.session.role, 'distributed') ? loadOpportunityList('distributed', signal) : Promise.resolve({}),
      ])
      signal?.throwIfAborted()
      // Neither an unvisited page nor a stale cached record may change the answer's record count.
      const fresh = mergePatch(mergePatch({ ...ctx.db, opportunities: [], dealRegistrations: [] }, managed), distributed)
      const items = new Map(
        recordIndex(fresh, ctx.session)
          .filter(item => item.type === 'opp')
          .map(item => [`${item.type}:${item.id}`, item]),
      )
      const term = assistantRecordTerm(message)
      if (term) {
        const results = await searchAll(term, ctx, signal)
        if (results.status !== 'ready') throw new Error(results.message || 'Record search could not be completed.')
        for (const hit of results.hits) if (hit.item.type !== 'page') items.set(`${hit.item.type}:${hit.item.id}`, hit.item)
      }
      signal?.throwIfAborted()
      const answer = recordAnswer(message, [...items.values()], ctx.session.role)
      if (answer.citations.some(item => item.type === 'opp' && !opportunityCitationPath(`id=${encodeURIComponent(item.id)}`)))
        throw new Error('The assistant received an invalid opportunity identifier.')
      return { ...answer, source: 'records' }
    } catch (error) {
      signal?.throwIfAborted()
      console.warn('Partner assistant record read failed:', error)
      throw error
    }
  }
  await wait(MOCK_LATENCY_MS * 2, signal)
  return mockAnswer(message, recordIndex(ctx.db, ctx.session), ctx.session.role)
}

/* ------------------------------ Recent items ------------------------------ */

export type RecentEntry = { kind: 'query'; text: string } | { kind: 'item'; item: SearchItem }

const RECENT_LIMIT = 5
const recentKey = (session: Session) => `contoso-partner-portal:search-recent:v1:${session.contact?.id ?? session.role}`

/** Recent searches and opened records, per signed-in contact (browser only; nothing is sent to the server). */
export function loadRecent(session: Session): RecentEntry[] {
  if (session.role === 'anonymous') return []
  try {
    const raw = localStorage.getItem(recentKey(session))
    if (!raw) return []
    const stored = JSON.parse(raw) as RecentEntry[]
    const entries = stored.filter(
      e => e.kind === 'query' || (isSearchItem(e.item) && (e.item.type !== 'page' || pageIndex(session.role).some(p => p.path === e.item.path))),
    )
    if (entries.length !== stored.length) saveRecent(session, entries)
    return entries
  } catch {
    return []
  }
}

export function saveRecent(session: Session, entries: RecentEntry[]) {
  if (session.role === 'anonymous') return
  try {
    if (entries.length) localStorage.setItem(recentKey(session), JSON.stringify(entries.slice(0, RECENT_LIMIT)))
    else localStorage.removeItem(recentKey(session))
  } catch {
    /* storage full or disabled */
  }
}

export const recentId = (e: RecentEntry) => (e.kind === 'query' ? `q:${e.text.toLowerCase()}` : `i:${e.item.type}:${e.item.id}`)

export function pushRecent(session: Session, entry: RecentEntry): RecentEntry[] {
  const next = [entry, ...loadRecent(session).filter(e => recentId(e) !== recentId(entry))].slice(0, RECENT_LIMIT)
  saveRecent(session, next)
  return next
}
