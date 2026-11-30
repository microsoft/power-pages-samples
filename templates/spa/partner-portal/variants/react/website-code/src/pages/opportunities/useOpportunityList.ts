import { useSearchParams } from 'react-router-dom'
import type { TablePosition } from '../../components/DataTable'

/** Carry only the originating query, never a caller-provided destination URL. */
export function withListQuery(to: string, search: URLSearchParams) {
  const list = new URLSearchParams(search)
  list.delete('tour')
  if (!list.size) return to
  return `${to}${to.includes('?') ? '&' : '?'}list=${encodeURIComponent(list.toString())}`
}

export function listReturnTo(path: string, params: URLSearchParams, fallback = path) {
  const list = new URLSearchParams(params.get('list') ?? '')
  list.delete('tour')
  return list.size ? `${path}?${list}` : fallback
}

export function useOpportunityList() {
  const [params, setParams] = useSearchParams()
  const update = (changes: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    setParams(next, { replace: true, flushSync: true })
  }
  const page = Number(params.get('page'))
  const sort = params.get('sort')
  const dir: 'desc' | 'asc' = params.get('dir') === 'desc' ? 'desc' : 'asc'
  return {
    params,
    update,
    setQuery: (q: string) => update({ q, page: undefined }),
    navigation: {
      page: Number.isSafeInteger(page) && page > 0 ? page - 1 : 0,
      sort: sort ? { key: sort, dir } : undefined,
      onChange: (p: TablePosition) =>
        update({ page: p.page ? String(p.page + 1) : undefined, sort: p.sort?.key, dir: p.sort?.dir === 'desc' ? 'desc' : undefined }),
    },
  }
}
