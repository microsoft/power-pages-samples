import type { AssistantAnswer, AnswerBlock } from './assistant'
import type { SearchItem } from './search'
import { PARTNER_ROLES, ROLE_LABELS } from './access'
import {
  APPLICATION_STATES,
  APPLICATION_STEPS,
  CRITERIA,
  FAQS,
  HOW_IT_WORKS,
  PARTNER_TEAM_EMAIL,
  PROGRAM_DETAILS_DESCRIPTION,
  PROGRAM_OVERVIEW,
  PROGRAM_STATS,
  RESPONSIBILITIES,
  TIER_BENEFITS,
  TIERS,
  type TierCell,
  type TierRow,
} from './program'

const HOME = '/partner-program/'
const DETAILS = `${HOME}partner-program-details/`
const APPLY = `${HOME}become-a-partner/`
const FAQ = `${HOME}partner-program-FAQs/`
const STOP = new Set(
  'a an the is are am be do does did can i my our me you your how what when which where why of for to and or in on with about tell give explain please summarize summary overview want know much many each between should need must would could will may us it its this that these those get page pages section sections all everything more like'.split(
    ' ',
  ),
)
const ALIASES: Record<string, string> = {
  eligibility: 'criteria',
  requirement: 'criteria',
  requirements: 'criteria',
  qualify: 'criteria',
  qualifications: 'criteria',
  funding: 'fund',
  funds: 'fund',
  employees: 'staff',
  certification: 'certified',
  certifications: 'certified',
  join: 'apply',
  joining: 'apply',
  application: 'apply',
  applications: 'apply',
  offers: 'benefit',
  offer: 'benefit',
  includes: 'benefit',
  include: 'benefit',
  renew: 'expiring',
  renewal: 'expiring',
  expires: 'expiring',
  expiry: 'expiring',
  back: 'return',
  difference: 'compare',
  become: 'apply',
  becoming: 'apply',
  applying: 'apply',
  information: 'profile',
  info: 'profile',
  details: 'profile',
  provide: 'profile',
  required: 'criteria',
  needed: 'criteria',
  long: 'time',
  take: 'review',
  protected: 'protect',
  advantages: 'benefit',
  eligible: 'criteria',
  compared: 'compare',
  comparing: 'compare',
  money: 'fund',
}
const normalize = (value: string) =>
  value
    .toLowerCase()
    .replace(/\bwhat['’]s\b/g, 'what is')
    .replace(/\bi['’][dm]\b/g, 'i')
    .replace(/\bwhatis\b/g, 'what is')
    .replace(/\b(?:porgram|progam)\b/g, 'program')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
const words = (value: string) =>
  new Set(
    normalize(value)
      .split(/\s+/)
      .filter(word => word && !STOP.has(word))
      .map(word => ALIASES[word] ?? (word.endsWith('ies') ? `${word.slice(0, -3)}y` : word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word)),
  )
const cellText = (value: TierCell) => (value === true ? 'Included' : value === false ? 'Not included' : value)

interface ProgramDocument {
  title: string
  lines: string[]
  source: SearchItem
  topics?: string[]
}
const pageSource = (path: string, title: string): SearchItem => ({ type: 'page', id: `page:${path}`, title, path, fields: {} })
const detailSource = pageSource(DETAILS, 'Program details')
const tierLines = (rows: TierRow[], selected: readonly string[] = TIERS) =>
  rows.map(
    row =>
      `${row.label}${row.desc ? ` — ${row.desc}` : ''}: ${TIERS.flatMap((tier, i) => (selected.includes(tier) ? [`${tier}: ${cellText(row.values[i])}`] : [])).join('; ')}.`,
  )
const steps = (rows: { title: string; desc: string }[]) => rows.map(row => `${row.title}: ${row.desc}`)

function documents(): ProgramDocument[] {
  return [
    ...FAQS.map((faq, i) => ({
      title: faq.q,
      lines: [faq.a],
      topics: words(faq.q).has('role') ? PARTNER_ROLES.map(role => ROLE_LABELS[role]) : [],
      source: { type: 'page' as const, id: `faq:${i}`, title: faq.q, path: FAQ, faq: true, fields: {} },
    })),
    {
      title: 'Partner program',
      lines: [PROGRAM_OVERVIEW, ...PROGRAM_STATS.map(stat => `${stat.label}: ${stat.value}.`)],
      source: pageSource(HOME, 'Partner program'),
    },
    { title: 'How the partner program works', lines: steps(HOW_IT_WORKS), source: pageSource(HOME, 'Partner program') },
    { title: 'Tier criteria and eligibility', lines: [PROGRAM_DETAILS_DESCRIPTION, ...tierLines(CRITERIA)], source: detailSource },
    { title: 'Partner program benefits', lines: tierLines(TIER_BENEFITS), source: detailSource },
    ...TIER_BENEFITS.map(row => ({ title: row.label, lines: tierLines([row]), source: detailSource })),
    { title: 'Partner responsibilities', lines: RESPONSIBILITIES, source: detailSource },
    { title: 'Application information: how to apply and become a partner', lines: steps(APPLICATION_STEPS), source: pageSource(APPLY, 'Become a partner') },
    { title: 'Application review and what happens next', lines: steps(APPLICATION_STATES), source: pageSource(APPLY, 'Become a partner') },
    {
      title: 'Contact the partner team for support',
      lines: [`Email the partner team at ${PARTNER_TEAM_EMAIL} and the Zava channel team will get back to you.`],
      source: pageSource(FAQ, 'Frequently asked questions'),
    },
  ]
}

function answerFrom(selected: ProgramDocument[]): AssistantAnswer {
  const citations: SearchItem[] = []
  const blocks: AnswerBlock[] = []
  for (const document of selected) {
    let index = citations.findIndex(source => source.id === document.source.id)
    if (index < 0) index = citations.push(document.source) - 1
    if (document.source.faq) {
      blocks.push({ kind: 'p', parts: [{ text: `${document.lines[0]} ` }, { text: '', cite: index + 1 }] })
    } else {
      blocks.push({
        kind: 'p',
        parts: [
          { text: `${document.title} `, strong: true },
          { text: '', cite: index + 1 },
        ],
      })
      blocks.push({ kind: 'ul', items: document.lines.map(text => [{ text }]) })
    }
  }
  return { intent: selected.every(document => document.source.faq) ? 'faq' : 'program', blocks, citations, followUps: [] }
}

/** Retrieves only content shared with the program pages; it does not infer personal record status. */
export function answerProgramQuestion(message: string): AssistantAnswer | null {
  const text = normalize(message)
  const corpus = documents()
  const exact = corpus.find(document => normalize(document.title) === text)
  if (exact) return answerFrom([exact])
  if (
    /\bpipeline\b/.test(text) ||
    /^(?:show|list|find)\b.*\b(?:opportunities|deals|registrations|customers|contacts)\b/.test(text) ||
    /^which\s+(?:(?:of|my|our|the|gold|silver|registered|specialist|tier)\s+)*(?:opportunities|deals|registrations|customers|contacts)\b/.test(text) ||
    /\b(?:my|our)\b.*\bapplication\b.*\b(?:status|approved|rejected|submitted)\b/.test(text)
  )
    return null
  const explicitProgram = /\b(?:program|tier|benefit|criteria|eligibility|responsibilit|policy|rule|role)/.test(text)
  if (
    !explicitProgram &&
    (/\b(?:all|open)\s+opportunities\b/.test(text) ||
      /^(?:show|list|find|which)\b.*\b(?:opportunities|deals|registrations|customers|contacts)\b/.test(text) ||
      /\b(?:my|our)\b.*\b(?:opportunities|deals|customers|contacts|application)\b/.test(text) ||
      (/^(?:summarize|tell me about|who is|overview of)\b/.test(text) && !/\bdistributed opportunities\b/.test(text)))
  )
    return null

  const queryWords = words(message)
  const specific = [...queryWords].filter(word => !['partner', 'program', 'zava'].includes(word))
  const terms = specific.length ? specific : [...queryWords]
  const selectedTiers = TIERS.filter(tier => queryWords.has(tier.toLowerCase()))
  const unavailable: AssistantAnswer = {
    intent: 'none',
    blocks: [
      {
        kind: 'p',
        parts: [
          {
            text: 'I could not find that information in the partner-program pages. Ask the connected agent or the partner team rather than assuming an unpublished program rule.',
          },
        ],
      },
    ],
    citations: [],
    followUps: ['What is the partner program?', 'Compare Silver and Gold tiers'],
  }
  const knownTerms = words(corpus.flatMap(document => [document.title, ...document.lines, ...(document.topics ?? [])]).join(' '))
  if (terms.some(term => term !== 'compare' && !knownTerms.has(term))) return explicitProgram || selectedTiers.length ? unavailable : null
  if (selectedTiers.length) {
    const criteria = queryWords.has('criteria')
    const benefits = queryWords.has('benefit')
    const rows = criteria && !benefits ? CRITERIA : benefits && !criteria ? TIER_BENEFITS : [...CRITERIA, ...TIER_BENEFITS]
    const rowTerms = terms.filter(
      term => !selectedTiers.some(tier => tier.toLowerCase() === term) && !['tier', 'criteria', 'benefit', 'compare'].includes(term),
    )
    const relevant = rows.filter(row => rowTerms.some(term => words(row.label).has(term)))
    if (relevant.length || criteria || benefits || queryWords.has('tier') || queryWords.has('compare') || !rowTerms.length)
      return answerFrom([
        { title: `${selectedTiers.join(' and ')} tier details`, lines: tierLines(relevant.length ? relevant : rows, selectedTiers), source: detailSource },
      ])
  }
  if (queryWords.has('criteria') && queryWords.has('benefit'))
    return answerFrom([
      { title: 'Tier criteria and benefits', lines: [PROGRAM_DETAILS_DESCRIPTION, ...tierLines(CRITERIA), ...tierLines(TIER_BENEFITS)], source: detailSource },
    ])
  if (!terms.length) return null
  const ranked = corpus
    .map(document => {
      const titleWords = words([document.title, ...(document.topics ?? [])].join(' '))
      const bodyWords = words(document.lines.join(' '))
      const titleMatches = terms.filter(term => titleWords.has(term)).length
      const bodyMatches = terms.filter(term => bodyWords.has(term)).length
      const coverage = terms.filter(term => titleWords.has(term) || bodyWords.has(term)).length / terms.length
      return { document, score: coverage >= 0.5 && (titleMatches || coverage >= 0.75) ? titleMatches * 4 + bodyMatches : 0 }
    })
    .filter(hit => hit.score > 0)
    .sort((a, b) => b.score - a.score)
  if (ranked.length) {
    const first = ranked[0]
    const second =
      !first.document.source.faq &&
      ranked.find(hit => hit.score >= first.score * 0.8 && hit.document.source.id !== first.document.source.id && !hit.document.source.faq)
    return answerFrom(second ? [first.document, second.document] : [first.document])
  }
  if (explicitProgram || selectedTiers.length) return unavailable
  return null
}
