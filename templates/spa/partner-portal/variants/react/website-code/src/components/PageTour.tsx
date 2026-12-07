import { useId, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight16Regular, BookCompass20Regular } from '@fluentui/react-icons'
import { AppLink, Button } from './ui'

interface TourStep {
  title: string
  body: string
  target?: string
  link?: { label: string; to: string }
}

/** An in-flow guide: only explicit links leave the page; highlighting a control never activates it. */
export function PageTour({ name, steps, home = false }: { name: string; steps: TourStep[]; home?: boolean }) {
  const location = useLocation()
  const navigate = useNavigate()
  const params = new URLSearchParams(location.search)
  const open = params.get('tour') === '1'
  const launcher = useRef<HTMLAnchorElement>(null)
  const replayRef = useRef<HTMLElement | null>(null)
  const inspect = useRef<HTMLElement | null>(null)
  const wasOpen = useRef(false)
  const headingId = useId()
  params.set('tour', '1')
  const start = { pathname: location.pathname, search: params.toString(), hash: location.hash }
  params.delete('tour')
  const close = () => navigate({ ...start, search: params.toString() }, { replace: true, state: location.state, preventScrollReset: true, flushSync: true })
  const showTarget = (id: string) => {
    const target = document.getElementById(id)
    if (!target) return
    const disclosure = target.closest('details')
    if (disclosure) disclosure.open = true
    if (target.tabIndex < 0) target.tabIndex = -1
    inspect.current = target
    close()
  }

  useLayoutEffect(() => {
    if (!open && wasOpen.current) {
      const target = inspect.current ?? (replayRef.current?.isConnected ? replayRef.current : launcher.current)
      target?.focus()
      if (inspect.current) target?.scrollIntoView({ block: 'start', behavior: 'instant' })
      inspect.current = null
      replayRef.current = null
    }
    wasOpen.current = open
  }, [open])

  return open ? (
    <TourCard key={home ? location.key : name} name={name} steps={steps} close={close} showTarget={showTarget} headingId={headingId} replayRef={replayRef} />
  ) : (
    <div className="mb-4">
      <Link ref={launcher} to={start} replace state={location.state} preventScrollReset className="partner-guide-launch">
        <BookCompass20Regular aria-hidden="true" /> {home ? 'Take the site tour' : 'Tour this page'}
      </Link>
    </div>
  )
}

function TourCard({
  name,
  steps,
  close,
  showTarget,
  headingId,
  replayRef,
}: {
  name: string
  steps: TourStep[]
  close: () => void
  showTarget: (id: string) => void
  headingId: string
  replayRef: RefObject<HTMLElement | null>
}) {
  const [index, setIndex] = useState(0)
  const current = Math.min(index, steps.length - 1)
  const step = steps[current]
  const heading = useRef<HTMLHeadingElement>(null)
  useLayoutEffect(() => {
    const active = document.activeElement
    if (active instanceof HTMLElement && active.hasAttribute('data-tour-replay')) replayRef.current = active
    heading.current?.focus({ preventScroll: true })
    heading.current?.closest('section')?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    const target = step.target && document.getElementById(step.target)
    const highlight = target && (target.closest('details:not([open])')?.querySelector('summary') ?? target)
    if (highlight) highlight.setAttribute('data-tour-highlight', '')
    return () => {
      if (highlight) highlight.removeAttribute('data-tour-highlight')
    }
  }, [step.target, current, replayRef])

  return (
    <section
      className="partner-guide"
      aria-labelledby={headingId}
      onKeyDown={event => {
        if (event.key === 'Escape') {
          event.preventDefault()
          close()
        }
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2 text-teal-dark font-semibold">
          <BookCompass20Regular aria-hidden="true" />
          {name}
        </span>
        <span className="text-muted whitespace-nowrap">
          Step {current + 1} of {steps.length}
        </span>
      </div>
      <h2 ref={heading} id={headingId} tabIndex={-1} data-tour-title="" className="mt-3 w-fit max-w-full text-xl font-semibold text-navy">
        <span className="sr-only">
          Step {current + 1} of {steps.length}:{' '}
        </span>
        {step.title}
      </h2>
      <p className="mt-1 mb-3 max-w-[74ch]">{step.body}</p>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          {step.link ? (
            <AppLink inline to={step.link.to}>
              {step.link.label} <ArrowRight16Regular aria-hidden="true" />
            </AppLink>
          ) : (
            step.target && (
              <Button type="button" onClick={() => step.target && showTarget(step.target)}>
                Go to this part of the page
              </Button>
            )
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="ghost" onClick={close}>
            Exit tour
          </Button>
          {current > 0 && (
            <Button type="button" onClick={() => setIndex(current - 1)}>
              Previous step
            </Button>
          )}
          <Button type="button" variant="primary" onClick={current === steps.length - 1 ? close : () => setIndex(current + 1)}>
            {current === steps.length - 1 ? 'Finish tour' : 'Next step'}
          </Button>
        </div>
      </div>
    </section>
  )
}
