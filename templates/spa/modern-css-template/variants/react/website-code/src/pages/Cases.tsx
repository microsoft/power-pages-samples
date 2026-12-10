import { useEffect, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { useSupport } from '../SupportContext'
import { formatDate, formatNumber, statusLabels, type SupportCase } from '../data'
import Icon from '../components/Icon'
import { usePageTitle } from '../usePageTitle'

const filters = ['open', 'action', 'progress', 'resolved', 'cancelled', 'draft', 'all'] as const
const sorts = ['updated', 'oldest', 'opened', 'action', 'title'] as const
type Filter = typeof filters[number]
type Sort = typeof sorts[number]

function matchesFilter(item: SupportCase, filter: Filter) {
  return filter === 'all' || (filter === 'open' ? ['action', 'progress', 'draft'].includes(item.status) : item.status === filter)
}

export default function Cases() {
  usePageTitle('My cases')
  const { cases, isDemo, setIssueOpen, notifications } = useSupport()
  const location = useLocation()
  const returnView = location.state as { returnCaseId?: unknown; returnScrollY?: unknown; returnDetailsOpen?: unknown } | null
  const [detailsOpen, setDetailsOpen] = useState(returnView?.returnDetailsOpen === true)
  const [params, setParams] = useSearchParams()
  useEffect(() => {
    const state = location.state as { returnCaseId?: unknown; returnScrollY?: unknown } | null
    if (typeof state?.returnCaseId !== 'string' || typeof state.returnScrollY !== 'number') return
    const { returnCaseId, returnScrollY } = state
    let restoreFrame = 0
    const frame = requestAnimationFrame(() => { restoreFrame = requestAnimationFrame(() => {
      document.getElementById(`case-link-${returnCaseId}`)?.focus({ preventScroll: true })
      window.scrollTo({ top: returnScrollY, behavior: 'instant' })
    }) })
    return () => { cancelAnimationFrame(frame); cancelAnimationFrame(restoreFrame) }
  }, [location.key])
  const filterParam = params.get('filter')
  const sortParam = params.get('sort')
  const filter: Filter = filters.find(value => value === filterParam && (isDemo || value !== 'draft')) ?? 'open'
  const sort: Sort = sorts.find(value => value === sortParam) ?? 'action'
  const query = params.get('q') ?? ''
  const search = query.trim().toLocaleLowerCase()
  const visible = cases.filter(item => matchesFilter(item, filter) &&
    (!search || `${item.title} ${item.number ?? ''} ${item.id}`.toLocaleLowerCase().includes(search)))
    .sort((a, b) => {
      const byUpdated = Date.parse(b.updated) - Date.parse(a.updated)
      const order = sort === 'oldest' ? -byUpdated
        : sort === 'opened' ? Date.parse(b.opened) - Date.parse(a.opened)
          : sort === 'action' ? Number(b.status === 'action') - Number(a.status === 'action') || byUpdated
            : sort === 'title' ? a.title.localeCompare(b.title) : byUpdated
      return order || a.id.localeCompare(b.id)
    })
  const options: [Filter, string][] = [
    ['open', isDemo ? 'Open & drafts' : 'Open'], ['action', 'Action needed'], ['progress', 'In progress'],
    ['resolved', 'Resolved'], ...(isDemo ? [['draft', 'Local drafts'] as [Filter, string]] : [['cancelled', 'Cancelled'] as [Filter, string]]), ['all', 'All cases'],
  ]
  const actionCount = cases.filter(item => item.status === 'action').length
  const openCount = cases.filter(item => item.status === 'action' || item.status === 'progress').length
  const draftCount = cases.filter(item => item.status === 'draft').length
  const viewAdjusted = filter !== 'open' || Boolean(search) || sort !== 'action'
  function updateView(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value); else next.delete(key)
    setParams(next)
  }
  function resetView() {
    const next = new URLSearchParams(params)
    for (const key of ['filter', 'q', 'sort']) next.delete(key)
    setParams(next)
  }
  return <>
    <header className="page-header"><div><span className="eyebrow">Your support history</span><h1>My cases</h1><p>{isDemo ? 'Review sample case progress and local drafts. Nothing here is submitted to support.' : 'See when support needs you and follow your cases in one place.'}</p></div><button className="button" onClick={() => setIssueOpen(true)}>Report a new issue</button></header>
    <section className={`case-overview${actionCount ? ' has-action' : ''}`} aria-labelledby="case-overview-heading">
      <div><span className="eyebrow">Your next move</span><h2 id="case-overview-heading">{actionCount ? `${formatNumber(actionCount)} ${actionCount === 1 ? 'case needs' : 'cases need'} your attention` : 'No cases need your attention'}</h2><p>{actionCount ? 'Review the cases marked Action needed to see what support is waiting for.' : draftCount ? 'Local drafts have not been submitted to support.' : openCount ? 'Your open cases are with support. You can still check for updates.' : cases.length ? 'No open cases are waiting on you. View all cases to see your history.' : isDemo ? 'There are no cases or local drafts to show.' : 'You have no cases to show.'}</p></div>
      {actionCount > 0 && <button type="button" className="button secondary" onClick={() => updateView('filter', 'action')}>Show cases needing action</button>}
      {!actionCount && !openCount && cases.length > 0 && <button type="button" className="button secondary" onClick={() => updateView('filter', 'all')}>View all cases</button>}
    </section>
    <details className="case-workspace" open={detailsOpen} onToggle={event => setDetailsOpen(event.currentTarget.open)}>
      <summary>Find and sort cases{viewAdjusted ? ' · View adjusted' : ''}</summary>
      <div className="filters case-filters" role="group" aria-label="Filter cases">{options.map(([value, label]) =>
        <button type="button" className="filter-button" key={value} aria-label={label} aria-describedby={`case-filter-count-${value}`} aria-pressed={filter === value} onClick={() => updateView('filter', value)}>{label} <span id={`case-filter-count-${value}`} className="case-filter-count">({formatNumber(cases.filter(item => matchesFilter(item, value)).length)}<span className="sr-only"> cases</span>)</span></button>)}</div>
      <div className="case-toolbar">
        <div className="field"><label htmlFor="case-search">Search cases</label><input id="case-search" type="search" value={query} placeholder="Title or case number" onChange={event => updateView('q', event.target.value)} /></div>
        <div className="field"><label htmlFor="case-sort">Sort by</label><select id="case-sort" value={sort} onChange={event => updateView('sort', event.target.value)}><option value="action">Action needed first</option><option value="updated">Last updated, newest first</option><option value="oldest">Last updated, oldest first</option><option value="opened">Opened, newest first</option><option value="title">Title, A–Z</option></select></div>
        <button type="button" className="button secondary" onClick={resetView}>Reset view</button>
      </div>
    </details>
    <p className="muted case-results-count" role="status" aria-atomic="true">{formatNumber(visible.length)} {visible.length === 1 ? 'case' : 'cases'} shown · {options.find(([value]) => value === filter)?.[1]}</p>
    <div className="case-grid">{visible.map(item => {
      const closed = item.status === 'resolved' || item.status === 'cancelled'
      const unread = notifications.filter(notice => notice.caseId === item.id && !notice.read).length
      const returnState = { returnCaseId: item.id, returnScrollY: 0, returnDetailsOpen: false }
      const action = item.status === 'action' ? (isDemo ? 'Review request' : 'Review and respond') : item.status === 'resolved' ? 'View resolution' : item.status === 'draft' ? 'View draft' : 'View case'
      return <article className={`case-card${item.status === 'action' ? ' needs-action' : ''}`} key={item.id}>
        <div className="case-card-top"><span className={`badge ${item.status}`}>{item.statusLabel ?? statusLabels[item.status]}</span><small className="case-meta"><bdi className="case-id">{item.number ?? item.id}</bdi></small></div>
        <h2><bdi>{item.title}</bdi></h2><p><bdi>{item.summary}</bdi></p>
        <div className="next-step"><span>{item.status === 'action' ? 'Your turn' : closed ? 'Case closed' : item.status === 'draft' ? 'Local draft' : 'With support'}</span><strong>{item.nextStep}</strong></div>
        <div className="case-dates"><span>Opened <time dateTime={item.opened}>{formatDate(item.opened)}</time></span><span>Updated <time dateTime={item.updated}>{formatDate(item.updated)}</time></span></div>
        <div className="card-footer"><small className="muted">{unread ? `${formatNumber(unread)} unread ${unread === 1 ? 'update' : 'updates'}` : closed ? 'Closed' : 'No unread updates'}</small><Link id={`case-link-${item.id}`} className="text-link" to={{ pathname: `/cases/${item.id}`, search: params.toString() ? `?${params}` : '', hash: item.status === 'action' ? (isDemo ? '#case-action' : '#case-conversation') : '' }} state={returnState} onClick={() => { returnState.returnScrollY = window.scrollY; returnState.returnDetailsOpen = detailsOpen }} aria-label={`${action}: ${item.title}`}>{action} <Icon name="arrow" progression /></Link></div>
      </article>
    })}</div>
    {!visible.length && <div className="empty"><h2>{!cases.length ? 'No cases yet' : !viewAdjusted ? 'No open cases' : 'No cases match this view'}</h2><p>{!cases.length ? isDemo ? 'Prepare a local issue draft to see it here.' : 'Report a new issue to create a case.' : !viewAdjusted ? 'Your closed cases are still available in your history.' : 'Try another filter or search, or reset the view.'}</p>{cases.length > 0 && viewAdjusted && <button className="button secondary" onClick={resetView}>Reset view</button>}{!cases.length && <button className="button secondary" onClick={() => setIssueOpen(true)}>Report a new issue</button>}</div>}
  </>
}
