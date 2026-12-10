import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useSupport } from '../SupportContext'

type Audience = 'signed-in' | 'anonymous'
type Step = { target: string; title: string; description: string; assistant?: boolean }
type Origin = { scrollY: number; opener: HTMLElement | null; invitation: boolean }

function tourSteps(path: string, audience: Audience, knowledgeReady: boolean, isDemo: boolean): Step[] {
  if (audience === 'anonymous' && (path === '/cases' || path.startsWith('/cases/') || path === '/account')) return [
    { target: '.page h1', title: 'Sign in for personal support', description: 'Sign in to access your own cases and account support.' },
  ]
  if (path === '/') {
    const steps: Step[] = []
    if (audience === 'signed-in' || knowledgeReady) steps.push({
      target: '#inquiry', title: 'Find an answer',
      description: audience === 'signed-in' ? knowledgeReady ? 'Search your loaded cases and support articles by problem or reference.' : 'Search your loaded cases by problem or reference.' : 'Search available support articles by problem or reference.',
    })
    if (audience === 'signed-in') {
      steps.push({
        target: '[data-tour="report"]', title: 'Report a problem',
        description: isDemo ? 'Describe your problem and check related guidance. This demo only creates a local draft.' : 'Describe your problem and check related guidance before submitting a case.',
      })
      steps.push({ target: '[data-tour="actions"]', title: 'Follow up a case', description: 'Open your cases to check their status and see what needs your attention.' })
      steps.push({
        target: '.assistant-panel:not([hidden]) .assistant-panel-header, .assistant-widget-header, .chat-launcher',
        title: 'Ask Northwind Assistant',
        description: isDemo
          ? 'After the tour, use Northwind Assistant for scripted help with cases and articles. This demo is not live AI.'
          : 'After the tour, use Northwind Assistant to ask about a support issue.',
        assistant: true,
      })
    } else {
      steps.push({ target: '.hero-sign-in-button', title: 'Get personal support', description: 'Sign in to see your own cases and report a problem.' })
    }
    return steps
  }
  if (path === '/cases') return [
    { target: '#case-overview-heading', title: 'See what needs attention', description: 'Start here to see whether any of your cases need a response.' },
    { target: '.case-workspace > summary', title: 'Find a case', description: 'Open Find and sort cases to search, filter or sort your cases without losing this view.' },
  ]
  if (path.startsWith('/cases/')) return [
    { target: '.case-action .eyebrow', title: 'Follow up this case', description: 'Check the next step on this case, then review its details or conversation as appropriate.' },
  ]
  if (path === '/account') return [
    { target: '.page-header h1', title: 'Your account and support', description: 'Review your profile here, or use Contact support to prepare a request.' },
  ]
  return [{ target: '.page h1', title: 'Find your next step', description: 'Use the choices below to find guidance or return to what you were doing.' }]
}

function preferenceKey(audience: Audience) { return `northwind-tour:v1:${audience}` }
function plainClick(event: MouseEvent<HTMLAnchorElement>) {
  return event.button === 0 && !event.defaultPrevented && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
}

export function useSiteTour() {
  const { signedIn, signedOut, knowledgeReady, publicKnowledge, isDemo, phase, setIssueOpen } = useSupport()
  const location = useLocation()
  const navigate = useNavigate()
  const audience: Audience | null = signedIn ? 'signed-in' : signedOut ? 'anonymous' : null
  const [preferences, setPreferences] = useState<Partial<Record<Audience, boolean>>>({})
  const [active, setActive] = useState(false)
  const [steps, setSteps] = useState<Step[]>([])
  const [index, setIndex] = useState(0)
  const [ready, setReady] = useState(false)
  const [placement, setPlacement] = useState<'top' | 'bottom'>('bottom')
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const origin = useRef<Origin | null>(null)
  const startedAudience = useRef<Audience | null>(null)
  const direction = useRef(1)
  const restoring = useRef(false)
  const warnedStorage = useRef(false)
  const pendingOpener = useRef<HTMLElement | null>(null)
  const closing = useRef(false)
  const startedPath = useRef(location.pathname)
  const [dialogChanges, setDialogChanges] = useState(0)
  const currentStep = steps[index]
  const requested = new URLSearchParams(location.search).get('tour') === '1'
  const waitingForPublicKnowledge = signedOut && !isDemo && (publicKnowledge === 'loading' || publicKnowledge === 'idle')

  function storageWarning() {
    if (!warnedStorage.current) {
      console.warn('Site tour preferences are unavailable; choices will last only for this page.')
      warnedStorage.current = true
    }
  }
  useEffect(() => {
    if (!audience || preferences[audience] !== undefined) return
    try {
      const dismissed = localStorage.getItem(preferenceKey(audience)) !== null
      setPreferences(value => ({ ...value, [audience]: dismissed }))
    }
    catch { storageWarning(); setPreferences(value => ({ ...value, [audience]: false })) }
  }, [audience, preferences])

  function remember(value: 'dismissed' | 'completed', selected = audience) {
    if (!selected) return
    setPreferences(current => ({ ...current, [selected]: true }))
    try { localStorage.setItem(preferenceKey(selected), value) }
    catch { storageWarning() }
  }
  function start() {
    if (!audience || document.querySelector('dialog:modal')) return
    pendingOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const params = new URLSearchParams(location.search)
    params.set('tour', '1')
    navigate({ pathname: location.pathname, search: `?${params}`, hash: location.hash }, { state: location.state })
  }
  function rememberOpener(event: MouseEvent<HTMLAnchorElement>) {
    if (plainClick(event)) pendingOpener.current = event.currentTarget
  }
  function openTour() {
    if (!audience || origin.current) return
    const opener = pendingOpener.current
    pendingOpener.current = null
    origin.current = { scrollY: window.scrollY, opener, invitation: opener?.hasAttribute('data-tour-invitation') ?? false }
    startedAudience.current = audience
    startedPath.current = location.pathname
    setSteps(tourSteps(location.pathname === '/' && new URLSearchParams(location.search).has('id') ? '/article' : location.pathname, audience, knowledgeReady, isDemo))
    setIndex(0); setReady(false); setPlacement('bottom'); direction.current = 1; setActive(true)
  }
  function finish(result?: 'dismissed' | 'completed', action?: 'search' | 'case' | 'signin' | 'report', clearUrl = true, restore = true) {
    if (result) remember(result, startedAudience.current)
    const saved = origin.current
    origin.current = null
    if (dialog.current?.open) dialog.current.close()
    restoring.current = true
    setActive(false); setReady(false)
    if (clearUrl && requested) {
      closing.current = true
      const params = new URLSearchParams(location.search)
      params.delete('tour')
      const query = params.toString()
      navigate({ pathname: location.pathname, search: query ? `?${query}` : '', hash: location.hash }, { replace: true, state: location.state })
    }
    requestAnimationFrame(() => {
      if (!restore) { restoring.current = false; return }
      const target = action === 'search' ? document.querySelector<HTMLElement>('#inquiry')
        : action === 'case' ? document.querySelector<HTMLElement>('.case-workspace > summary, .case-action button, #case-action')
          : action === 'signin' ? document.querySelector<HTMLElement>('.hero-sign-in-button')
            : saved?.opener?.isConnected ? saved.opener
              : saved?.invitation ? document.querySelector<HTMLElement>('[data-tour-invitation]') : null
      ;(target ?? document.getElementById('main-content'))?.focus({ preventScroll: true })
      if (action && action !== 'report') target?.scrollIntoView({ block: 'center', behavior: 'instant' })
      else if (saved) window.scrollTo({ top: saved.scrollY, behavior: 'instant' })
      restoring.current = false
      if (action === 'report') setIssueOpen(true)
    })
  }

  useEffect(() => {
    if (!requested) { closing.current = false; if (!active) pendingOpener.current = null }
    if (!active && requested && !closing.current && audience && !waitingForPublicKnowledge && !document.querySelector('dialog:modal')) openTour()
    if (active && audience !== startedAudience.current) finish(undefined, undefined, true, false)
    else if (active && (location.pathname !== startedPath.current || !requested)) finish(undefined, undefined, false, location.pathname === startedPath.current)
  }, [active, requested, audience, waitingForPublicKnowledge, location.pathname, dialogChanges])
  useEffect(() => {
    if (!requested || active) return
    const onClose = () => setDialogChanges(value => value + 1)
    document.addEventListener('close', onClose, true)
    return () => document.removeEventListener('close', onClose, true)
  }, [requested, active])
  useLayoutEffect(() => {
    if (!active || !dialog.current) return
    const element = dialog.current
    if (!element.open) element.showModal()
    return () => { if (element.open) element.close() }
  }, [active])

  useEffect(() => {
    if (!active) return
    if (!currentStep) { setReady(true); return }
    setReady(false)
    let target: HTMLElement | null = null
    let attempts = 0
    let timer: ReturnType<typeof setTimeout>
    const visible = (element: HTMLElement) => element.isConnected && element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden'
    function findTarget() {
      const candidate = document.querySelector<HTMLElement>(currentStep.target)
      if (candidate && visible(candidate)) {
        target = candidate
        target.classList.add('tour-target')
        if (!currentStep.assistant) {
          const top = target.getBoundingClientRect().top + window.scrollY
          window.scrollTo({ top: Math.max(0, top - Math.max(16, window.innerHeight * .12)), behavior: 'instant' })
        }
        const rect = target.getBoundingClientRect()
        const cardHeight = dialog.current?.getBoundingClientRect().height ?? 0
        setPlacement(rect.bottom > window.innerHeight - cardHeight - 24 && rect.top > cardHeight + 24 ? 'top' : 'bottom')
        setReady(true)
        return
      }
      if (++attempts < 15) timer = setTimeout(findTarget, 100)
      else {
        setSteps(previous => previous.filter((_, position) => position !== index))
        if (direction.current < 0 && index > 0) setIndex(index - 1)
      }
    }
    findTarget()
    const monitor = setInterval(() => {
      if (target && !visible(target)) {
        target.classList.remove('tour-target'); target = null
        setSteps(previous => previous.filter((_, position) => position !== index))
      }
    }, 250)
    return () => { clearTimeout(timer); clearInterval(monitor); target?.classList.remove('tour-target') }
  }, [active, currentStep, index])

  useEffect(() => { if (active && ready) heading.current?.focus({ preventScroll: true }) }, [active, index, ready])

  function onKeys(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key === 'ArrowRight' && ready && currentStep) { event.preventDefault(); direction.current = 1; setIndex(index + 1) }
    if (event.key === 'ArrowLeft' && ready && index > 0) { event.preventDefault(); direction.current = -1; setIndex(index - 1) }
    if (event.key !== 'Tab') return
    const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])')).filter(item => item.getClientRects().length)
    const first = controls[0], last = controls[controls.length - 1]
    if (!controls.includes(document.activeElement as HTMLElement)) { event.preventDefault(); (event.shiftKey ? last : first)?.focus() }
    else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
  }
  const invitation = Boolean(audience && preferences[audience] === false && !active && !requested && location.pathname === '/' && !new URLSearchParams(location.search).has('id') && !waitingForPublicKnowledge)
  const atHome = location.pathname === '/' && !new URLSearchParams(location.search).has('id')
  const atCases = location.pathname === '/cases' || location.pathname.startsWith('/cases/')
  const data = new URLSearchParams(location.search).get('data') === 'dataverse' ? '?data=dataverse' : ''
  const params = new URLSearchParams(location.search)
  params.set('tour', '1')
  const tourLink = `${location.pathname}?${params}${location.hash}`
  const homeHasWork = atHome && Boolean(document.querySelector<HTMLInputElement>('#inquiry')?.value.trim()
    || document.querySelector<HTMLInputElement>('#library-search')?.value.trim()
    || document.querySelector('.library-categories button[aria-pressed="true"]:not(:first-child)'))
  const canNavigateHere = (atHome && !homeHasWork) || location.pathname.startsWith('/articles/') || (location.pathname === '/' && !atHome)
  function finishForNavigation(event: MouseEvent<HTMLAnchorElement>) {
    if (plainClick(event)) finish('completed', undefined, true, false)
  }
  const overlay = active && <dialog ref={dialog} className={`modal site-tour ${placement}${currentStep?.assistant ? ' assistant-step' : ''}`} aria-labelledby="tour-heading" onCancel={event => { event.preventDefault(); finish('dismissed') }} onKeyDown={onKeys}>
    <div className="dialog-head"><div><span className="eyebrow">{currentStep ? `Step ${index + 1} of ${steps.length}` : 'Your next step'}</span><h2 id="tour-heading" ref={heading} tabIndex={-1}>{currentStep ? (ready ? currentStep.title : 'Finding this feature') : 'What would you like to do?'}</h2></div><button type="button" className="icon-button" aria-label="Close site tour" onClick={() => finish('dismissed')}>×</button></div>
    <div className="dialog-body">
      <p aria-live="polite">{currentStep ? (ready ? currentStep.description : 'Please wait while this page loads.') : 'Choose a task or return to this page. You can replay the tour from the header or footer.'}</p>
      {!currentStep && <div className="tour-choices">
        {(signedIn || knowledgeReady) && (atHome
          ? <button type="button" className="button secondary" onClick={() => finish('completed', 'search')}>Search for an answer</button>
          : canNavigateHere
            ? <Link className="button secondary" to={`/${data}`} onClick={finishForNavigation}>Search for an answer</Link>
            : <a className="button secondary" href={`/${data}`} target="_blank" rel="noopener" onClick={() => finish('completed')}>Search for an answer (new tab)</a>)}
        {signedIn && phase === 'ready' && <button type="button" className="button secondary" onClick={() => finish('completed', 'report')}>Report a problem</button>}
        {signedIn && (atCases
          ? <button type="button" className="button secondary" onClick={() => finish('completed', 'case')}>Return to this case view</button>
          : canNavigateHere
            ? <Link className="button secondary" to={`/cases${data}`} onClick={finishForNavigation}>View my cases</Link>
            : <a className="button secondary" href={`/cases${data}`} target="_blank" rel="noopener" onClick={() => finish('completed')}>View my cases (new tab)</a>)}
        {signedOut && atHome && <button type="button" className="button secondary" onClick={() => finish('completed', 'signin')}>Go to sign in</button>}
        {signedOut && !atHome && <a className="button secondary" href={`/${data}`} target="_blank" rel="noopener" onClick={() => finish('completed')}>Find support (new tab)</a>}
        {!canNavigateHere && !atCases && <small>{isDemo ? 'Your current page stays open. New demo tabs start with sample data, so local drafts will not appear there.' : 'Your current page stays open when you choose a new-tab link.'}</small>}
      </div>}
      <div className="actions tour-actions">
        <button type="button" className="button secondary" onClick={() => finish(currentStep ? 'dismissed' : 'completed')}>{currentStep ? 'Exit tour' : 'Return to page'}</button>
        {index > 0 && <button type="button" className="button secondary" onClick={() => { direction.current = -1; setIndex(index - 1) }}>Back</button>}
        {currentStep && <button type="button" className="button" disabled={!ready} onClick={() => { direction.current = 1; setIndex(index + 1) }}>{index === steps.length - 1 ? 'Choose a next step' : 'Next'}</button>}
      </div>
    </div>
  </dialog>
  return { active, restoring, invitation, start, tourLink, rememberOpener, dismiss: () => remember('dismissed'), overlay }
}
