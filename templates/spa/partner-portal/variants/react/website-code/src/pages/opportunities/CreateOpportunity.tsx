import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { makeStyles, tokens } from '@fluentui/react-components'
import { Add20Regular, CheckmarkCircle16Filled, CheckmarkCircle20Filled, Circle16Regular, Circle20Regular } from '@fluentui/react-icons'
import { Container } from '../../components/Layout'
import { useFormGuard } from '../../components/UnsavedChanges'
import {
  FormField,
  FormSection,
  ReadOnlyField,
  Select,
  TextArea,
  TextInput,
  ValidationSummary,
  fieldErrorFor,
  fieldErrors,
  type FormError,
} from '../../components/forms'
import { Button, ButtonLink, PageHeader, Panel, useMediaQuery } from '../../components/ui'
import { PURCHASE_TIMEFRAMES, TERRITORIES, type PurchaseTimeframe } from '../../data/types'
import { customerAccounts, partnerContacts } from '../../lib/access'
import { CURRENCY, formatDate, fullName, localIsoDate, newId, todayIso } from '../../lib/format'
import { useApp } from '../../store/AppStore'
import { PageSkeleton } from '../../components/skeletons'
import { PageTour } from '../../components/PageTour'
import { createOpportunity } from '../../services/actions'
import { PERMISSION_MESSAGE } from '../../services/http'
import { loadOpportunityWorkspace } from '../../services/loaders'
import { useLiveLoad } from '../../services/useLiveLoad'
import { OpportunityLoadError } from '../../services/opportunitiesView'
import { OPP_ROUTES } from './oppUtils'
import { listReturnTo, withListQuery } from './useOpportunityList'
import { CustomerAccountPicker } from '../customers/CustomerAccountPicker'
import { KEEP_NOTICE } from '../../lib/notice'

const useStyles = makeStyles({
  footer: { borderTop: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}` },
})

function ChoicePill({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-white px-3 py-1 text-start text-navy hover:border-teal aria-pressed:border-teal aria-pressed:bg-teal-dim aria-pressed:text-teal-dark pointer-coarse:min-h-12"
    >
      {selected ? <CheckmarkCircle16Filled aria-hidden="true" /> : <Circle16Regular aria-hidden="true" />}
      {children}
    </button>
  )
}

export default function CreateOpportunity() {
  const styles = useStyles()
  const stacked = useMediaQuery('(max-width: 1023.98px)')
  const { db, session, mode, perform, notify } = useApp()
  const live = mode === 'live'
  const load = useLiveLoad('opp:create', signal => loadOpportunityWorkspace(null, {}, signal))
  const lookups = load.result?.lookups
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const backTo = listReturnTo(OPP_ROUTES.managed, searchParams)
  const isSeller = session.role === 'partner-seller'
  const contacts = live ? (lookups?.partnerContacts ?? []).filter(c => c.partnerRole) : partnerContacts(db, session).filter(c => c.active && c.partnerRole)
  const territories = live ? (lookups?.territories ?? []).map(t => t.name) : [...TERRITORIES]

  const [form, setForm] = useState({
    topic: '',
    // Prefilled from global search ("Create opportunity for <account>") when the account is in scope.
    customerId: (() => {
      const id = searchParams.get('customer') ?? ''
      return live || db.accounts.some(a => a.id === id && a.managingPartnerId === session.partnerId) ? id : ''
    })(),
    estRevenue: '',
    estCloseDate: '',
    purchaseTimeframe: '' as PurchaseTimeframe | '',
    territory: '',
    description: '',
    customerNeed: '',
    partnerContactId: session.contact?.id ?? '',
  })
  const [errors, setErrors] = useState<FormError[]>([])
  const [saving, setSaving] = useState(false)
  const optionalDetails = useRef<HTMLDetailsElement>(null)
  const guard = useFormGuard(form, 'New opportunity')
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm(f => ({ ...f, [k]: e.target.value }))
  const errorFor = (label: string, id: string) => fieldErrorFor(errors, label, id)

  const topicError = errorFor('Topic', 'opp-topic')
  const customerError = errorFor('Potential customer', 'opp-customer')
  const revenueError = errorFor('Estimated revenue', 'opp-revenue')
  const closeError = errorFor('Estimated close date', 'opp-close')
  const essentials = [
    { id: 'opp-topic', label: 'Topic', filled: !!form.topic.trim() },
    { id: 'opp-customer', label: 'Potential customer', filled: customerAccounts(db, session).some(a => a.id === form.customerId && a.active) },
    { id: 'opp-close', label: 'Estimated close date', filled: !!form.estCloseDate },
  ]

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (saving) return
    const revenue = form.estRevenue.trim()
    const errs = fieldErrors({
      'opp-topic': !form.topic.trim() && 'Enter a topic',
      'opp-customer': !form.customerId && 'Select a potential customer',
      'opp-revenue': revenue !== '' && (Number.isNaN(Number(revenue)) || Number(revenue) < 0) && `Enter an estimated revenue of 0 or more, ${CURRENCY.inWords}`,
      'opp-close': !form.estCloseDate && 'Enter an estimated close date',
    })
    setErrors(errs)
    if (errs.some(e => e.id === 'opp-revenue') && optionalDetails.current) optionalDetails.current.open = true
    if (errs.length) return
    let id = newId('opp')
    const today = todayIso()
    const partnerContactId = isSeller ? session.contact?.id : form.partnerContactId || undefined
    setSaving(true)
    const ok = await perform({
      mock: d => {
        const maxRef = d.opportunities.reduce((m, o) => Math.max(m, Number(o.referenceCode.replace(/\D/g, '')) || 0), 0)
        d.opportunities.push({
          id,
          referenceCode: `OPP-${String(maxRef + 1).padStart(4, '0')}`,
          topic: form.topic.trim(),
          customerId: form.customerId,
          estRevenue: revenue === '' ? 0 : Number(revenue),
          estCloseDate: form.estCloseDate,
          purchaseTimeframe: (form.purchaseTimeframe || 'Unknown') as PurchaseTimeframe,
          territory: form.territory,
          description: form.description.trim() || undefined,
          customerNeed: form.customerNeed.trim() || undefined,
          partnerId: session.partnerId,
          partnerContactId,
          partnerCreated: true,
          collaboration: false,
          collaboratingPartnerIds: [],
          status: 'In Progress',
          customerContactIds: [],
          products: [],
          createdOn: today,
          modifiedOn: today,
        })
      },
      live: async () => {
        if (!session.contact || !session.partnerId) throw new Error(PERMISSION_MESSAGE)
        id = await createOpportunity(
          {
            topic: form.topic,
            customerId: form.customerId,
            estRevenue: revenue === '' ? undefined : Number(revenue),
            estCloseDate: form.estCloseDate,
            purchaseTimeframe: form.purchaseTimeframe || undefined,
            territory: form.territory || undefined,
            description: form.description,
            customerNeed: form.customerNeed,
          },
          { contactId: session.contact.id, partnerId: session.partnerId },
          partnerContactId,
        )
      },
    })
    setSaving(false)
    if (!ok) return
    notify(`Opportunity "${form.topic.trim()}" created. Next, add products and customer contacts.`, 'success')
    guard.markSaved()
    navigate(withListQuery(OPP_ROUTES.details(id), new URLSearchParams(searchParams.get('list') ?? '')), KEEP_NOTICE)
  }

  if (live && load.status === 'error') return <OpportunityLoadError load={load} />
  if (live && load.status === 'loading') return <PageSkeleton variant="form" />

  const progress = `${essentials.filter(f => f.filled).length} of ${essentials.length} required details supplied`
  const today = new Date()
  const checklist = (
    <>
      <p className="text-muted">Supply these three details to start the deal. Select a field to go to it.</p>
      <ul className="my-3 flex flex-wrap gap-x-4 gap-y-1 lg:flex-col">
        {essentials.map(({ id, label, filled }) => (
          <li key={id}>
            <button
              type="button"
              className="inline-flex items-center gap-2 min-h-11 text-teal-dark hover:underline lg:min-h-9"
              onClick={e => {
                const field = document.getElementById(id)
                if (!field || field.matches(':disabled')) return
                e.currentTarget.closest('details')?.removeAttribute('open')
                field.focus()
                field.scrollIntoView({ block: 'center' })
              }}
            >
              {filled ? <CheckmarkCircle20Filled aria-hidden="true" /> : <Circle20Regular aria-hidden="true" />}
              {label}
              <span className="sr-only">: {filled ? 'supplied' : 'needed'}</span>
            </button>
          </li>
        ))}
      </ul>
      {!stacked && (
        <p className="text-sm font-semibold" role="status">
          {progress}
        </p>
      )}
      <p className="mt-3 pt-3 border-t border-line text-muted">
        Creating opens the deal in Managed opportunities. Add products and customer contacts there; deal registration is a separate action.
      </p>
    </>
  )

  return (
    <Container>
      <PageHeader
        title="Create opportunity"
        eyebrow="Opportunities"
        breadcrumbs={[{ label: 'Opportunities', to: OPP_ROUTES.home }, { label: 'Managed opportunities', to: backTo }, { label: 'Create opportunity' }]}
        description="Start with a topic, customer and close date. You can add the forecast and customer notes now or after you create the deal."
      />
      <PageTour
        name="Opportunity creation tour"
        steps={[
          {
            title: 'Identify the deal',
            body: 'Use a topic your team will recognize and select the active customer account. These identify the deal in your managed list.',
            target: 'opp-topic',
          },
          {
            title: 'Set a close date',
            body: 'Choose a close-date shortcut or enter the date you expect the customer to decide. The forecast is optional.',
            target: 'opp-close',
          },
          {
            title: 'Hand off the context',
            body: isSeller
              ? 'You are the partner contact on deals you create. Open optional details to describe the customer need; you can also add notes later.'
              : 'Open optional details to choose the partner contact or describe the customer need. You can also add this information later.',
            target: 'opp-need',
          },
        ]}
      />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,48rem)_minmax(16rem,22rem)]">
        <aside className="lg:col-start-2 lg:row-start-1" aria-label="Creation checklist">
          {stacked ? (
            <Panel bodyClassName="p-0">
              <details>
                <summary className="min-h-12 cursor-pointer px-4 py-3 font-semibold text-teal-dark">
                  <span aria-live="polite" aria-atomic="true">
                    {progress}
                  </span>
                </summary>
                <div className="border-t border-line p-4">{checklist}</div>
              </details>
            </Panel>
          ) : (
            <Panel title="Before you create">{checklist}</Panel>
          )}
        </aside>
        <Panel className="lg:col-start-1 lg:row-start-1 min-w-0">
          <form noValidate onSubmit={submit}>
            <ValidationSummary errors={errors} />
            <FormSection title="Deal essentials">
              <FormField
                id="opp-topic"
                label="Topic"
                required
                error={topicError}
                hint="A short name your team will recognise, for example Contoso Cloud migration."
              >
                <TextInput id="opp-topic" value={form.topic} onChange={set('topic')} aria-invalid={!!topicError} aria-required="true" maxLength={300} />
              </FormField>
              <CustomerAccountPicker
                id="opp-customer"
                label="Potential customer"
                activeOnly
                value={form.customerId}
                onChange={customerId => setForm(f => ({ ...f, customerId }))}
                error={customerError}
              />
              <FormField
                id="opp-close"
                label="Estimated close date"
                required
                error={closeError}
                hint="Choose a shortcut or enter the date you expect the customer to decide."
              >
                <div role="group" aria-label="Close date shortcuts" className="mb-2 flex flex-wrap gap-2">
                  {[30, 90].map(days => {
                    const date = localIsoDate(new Date(today.getFullYear(), today.getMonth(), today.getDate() + days))
                    return (
                      <ChoicePill key={days} selected={form.estCloseDate === date} onClick={() => setForm(f => ({ ...f, estCloseDate: date }))}>
                        <span className="flex flex-col leading-tight">
                          <span className="font-semibold">In {days} days</span>
                          <span className="text-xs">{formatDate(date)}</span>
                        </span>
                      </ChoicePill>
                    )
                  })}
                </div>
                <TextInput
                  id="opp-close"
                  type="date"
                  value={form.estCloseDate}
                  onChange={set('estCloseDate')}
                  aria-invalid={!!closeError}
                  aria-required="true"
                />
              </FormField>
            </FormSection>
            <details ref={optionalDetails} className="mb-4 rounded-md border border-line">
              <summary className="min-h-12 cursor-pointer rounded-md px-4 py-3 font-semibold text-navy hover:bg-ground">
                Optional details <span className="ms-1 font-normal text-muted">Forecast, ownership and notes</span>
              </summary>
              <div className="border-t border-line px-4 pt-4">
                <FormSection title="Forecast and ownership" columns={2}>
                  <fieldset className="col-span-full min-w-0">
                    <legend className="mb-2 font-semibold">
                      Purchase timeframe <span className="font-normal text-muted">(optional)</span>
                    </legend>
                    <div className="flex flex-wrap gap-2">
                      {PURCHASE_TIMEFRAMES.map(timeframe => (
                        <ChoicePill
                          key={timeframe}
                          selected={form.purchaseTimeframe === timeframe}
                          onClick={() => setForm(f => ({ ...f, purchaseTimeframe: f.purchaseTimeframe === timeframe ? '' : timeframe }))}
                        >
                          {timeframe}
                        </ChoicePill>
                      ))}
                    </div>
                  </fieldset>
                  <FormField id="opp-revenue" label="Estimated revenue" optional hint={CURRENCY.hint} error={revenueError}>
                    <TextInput
                      id="opp-revenue"
                      type="number"
                      min={0}
                      step="0.01"
                      inputMode="decimal"
                      value={form.estRevenue}
                      onChange={set('estRevenue')}
                      aria-invalid={!!revenueError}
                    />
                  </FormField>
                  <FormField id="opp-territory" label="Territory" optional>
                    <Select id="opp-territory" value={form.territory} onChange={set('territory')} placeholder="Select a territory" options={territories} />
                  </FormField>
                  {isSeller ? (
                    <ReadOnlyField label="Partner contact" value={fullName(session.contact)} hint="Opportunities you create are assigned to you." />
                  ) : (
                    <FormField id="opp-contact" label="Partner contact" optional hint="The person at your organization who owns this deal.">
                      <Select
                        id="opp-contact"
                        value={form.partnerContactId}
                        onChange={set('partnerContactId')}
                        placeholder="Unassigned"
                        options={contacts.map(c => ({ value: c.id, label: `${fullName(c)} (${c.partnerRole})` }))}
                      />
                    </FormField>
                  )}
                </FormSection>
                <FormSection title="Customer context">
                  <FormField id="opp-description" label="Description" optional hint="Outline the work being considered and any discussions so far.">
                    <TextArea id="opp-description" value={form.description} onChange={set('description')} />
                  </FormField>
                  <FormField id="opp-need" label="Customer need" optional hint="What problem the customer wants to solve.">
                    <TextArea id="opp-need" rows={3} value={form.customerNeed} onChange={set('customerNeed')} />
                  </FormField>
                </FormSection>
              </div>
            </details>
            <div className={`flex flex-wrap gap-2 pt-4 ${styles.footer}`}>
              <Button type="submit" variant="primary" icon={<Add20Regular />} pending={saving} pendingLabel="Creating…">
                Create opportunity
              </Button>
              <ButtonLink to={backTo}>Cancel</ButtonLink>
            </div>
          </form>
        </Panel>
      </div>
      {guard.dialog}
    </Container>
  )
}
