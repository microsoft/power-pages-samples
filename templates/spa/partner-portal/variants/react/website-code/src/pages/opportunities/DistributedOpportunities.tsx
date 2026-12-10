import { useDeferredValue, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Field, Radio, RadioGroup, SearchBox, Text, makeStyles, tokens } from '@fluentui/react-components'
import { Briefcase20Regular, Checkmark20Regular, Dismiss20Regular } from '@fluentui/react-icons'
import { Container } from '../../components/Layout'
import { DataTable, type Column } from '../../components/DataTable'
import { PageTour } from '../../components/PageTour'
import { createdOnColumn } from '../../components/createdOnColumn'
import { FormField, TextArea } from '../../components/forms'
import { ConfirmDialog } from '../../components/Modal'
import { FormPanel } from '../../components/FormPanel'
import { AppLink, Button, ButtonLink, PageHeader } from '../../components/ui'
import { DECLINE_REASONS, type Opportunity } from '../../data/types'
import { distributedOpportunities } from '../../lib/access'
import { formatCurrency, formatDate } from '../../lib/format'
import { useApp } from '../../store/AppStore'
import { KEEP_NOTICE } from '../../lib/notice'
import { PageSkeleton } from '../../components/skeletons'
import { loadOpportunityListFresh } from '../../services/opportunities'
import { asLoad, useLiveLoad } from '../../services/useLiveLoad'
import { OpportunityLoadError } from '../../services/opportunitiesView'
import { ExpiryCell, Numeric } from './OppParts'
import { closePeriod, inPeriod } from '../home/pipeline'
import { OPP_ROUTES, accountName, matchesOpportunity, useDistributedResponse, type DeclineInput } from './oppUtils'
import { useOpportunityList, withListQuery } from './useOpportunityList'

const useStyles = makeStyles({
  strong: { color: tokens.colorNeutralForeground1 },
  intro: { margin: 0, marginBottom: tokens.spacingVerticalL, color: tokens.colorNeutralForeground2 },
  fields: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL },
})

/** Decline dialog: asks why (required) plus an optional note. Shared with the opportunity summary. */
export function DeclineDialog({ opp, onClose, onDecline }: { opp: Opportunity | null; onClose: () => void; onDecline: (input: DeclineInput) => unknown }) {
  const styles = useStyles()
  const { mode } = useApp()
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState(false)

  const close = () => {
    setReason('')
    setNote('')
    setError(false)
    onClose()
  }

  const submit = async (allowNavigation: () => void) => {
    if (!reason) {
      setError(true)
      document.getElementById('decline-reason')?.querySelector<HTMLInputElement>('input')?.focus()
      return
    }
    allowNavigation()
    await onDecline({ reason, note })
    close()
  }

  // Live: confirmation only – no decline reason is captured (spec D1).
  if (mode === 'live') {
    return (
      <ConfirmDialog
        open={!!opp}
        title="Decline opportunity"
        message={
          <>
            <Text as="strong" weight="semibold" className={styles.strong}>
              {opp?.topic}
            </Text>{' '}
            will be returned to Zava and removed from your list.
          </>
        }
        confirmLabel="Decline opportunity"
        tone="danger"
        pendingLabel="Declining…"
        onConfirm={() => onDecline({ reason: '' })}
        onClose={onClose}
      />
    )
  }

  return (
    <FormPanel
      open={!!opp}
      title="Decline opportunity"
      dirty={reason !== '' || note !== ''}
      onClose={close}
      submitLabel="Decline opportunity"
      submitIcon={<Dismiss20Regular />}
      submitPendingLabel="Declining…"
      destructive
      onSubmit={submit}
    >
      <Text as="p" className={styles.intro}>
        <Text as="strong" weight="semibold" className={styles.strong}>
          {opp?.topic}
        </Text>{' '}
        will be returned to Zava and removed from your list. Tell Zava why so it can route similar leads better.
      </Text>
      <div className={styles.fields}>
        <Field
          label="Reason for declining"
          required
          validationState={error ? 'error' : 'none'}
          validationMessage={error ? 'Select a reason for declining' : undefined}
        >
          <RadioGroup
            id="decline-reason"
            value={reason}
            onChange={(_, data) => {
              setReason(data.value)
              setError(false)
            }}
          >
            {DECLINE_REASONS.map(r => (
              <Radio key={r} value={r} label={r} />
            ))}
          </RadioGroup>
        </Field>
        <FormField id="decline-note" label="Note" optional hint="Anything Zava should know, such as who to contact instead.">
          <TextArea id="decline-note" rows={3} value={note} maxLength={500} onChange={e => setNote(e.target.value)} />
        </FormField>
      </div>
    </FormPanel>
  )
}

export default function DistributedOpportunities() {
  const styles = useStyles()
  const navigate = useNavigate()
  const { db, session, mode } = useApp()
  const load = useLiveLoad(
    'opps:distributed',
    asLoad(signal => loadOpportunityListFresh('distributed', undefined, signal)),
  )
  const { accept, decline } = useDistributedResponse()
  const [accepting, setAccepting] = useState<Opportunity | null>(null)
  const [declining, setDeclining] = useState<Opportunity | null>(null)
  const { params, update, setQuery, navigation } = useOpportunityList()
  const period = closePeriod(params.get('period'))
  const query = params.get('q') ?? ''
  const applied = useDeferredValue(query)
  const rows = inPeriod(distributedOpportunities(db, session), period.id).filter(o => matchesOpportunity(db, o, applied))

  if (mode === 'live' && load.status === 'error') return <OpportunityLoadError load={load} />
  if (mode === 'live' && load.status === 'loading') return <PageSkeleton variant="list" />

  const columns: Column<Opportunity>[] = [
    {
      key: 'topic',
      header: 'Topic',
      sortValue: o => o.topic,
      render: o => (
        <>
          <AppLink to={withListQuery(OPP_ROUTES.summary(o.id), params)} inline>
            {o.topic}
          </AppLink>
          {o.referenceCode && <small className="block text-muted font-mono">{o.referenceCode}</small>}
        </>
      ),
    },
    { key: 'expiry', header: 'Respond by', sortValue: o => o.expiryDate ?? '9999', render: o => <ExpiryCell date={o.expiryDate} /> },
    { key: 'customer', header: 'Potential customer', sortValue: o => accountName(db, o.customerId), render: o => accountName(db, o.customerId) },
    {
      key: 'revenue',
      header: 'Estimated revenue',
      sortValue: o => o.estRevenue,
      render: o => <Numeric>{formatCurrency(o.estRevenue)}</Numeric>,
      className: 'text-right',
    },
    { key: 'close', header: 'Estimated close date', sortValue: o => o.estCloseDate, render: o => formatDate(o.estCloseDate) },
    createdOnColumn<Opportunity>(),
  ]

  return (
    <Container>
      <PageHeader
        title="Distributed opportunities"
        eyebrow="Opportunities"
        breadcrumbs={[{ label: 'Opportunities', to: OPP_ROUTES.home }, { label: 'Distributed opportunities' }]}
        description="Open a topic to review the customer need and respond-by date. Accept a lead to move it to Managed, or decline to return it to Zava."
      />
      <PageTour
        name="Distributed opportunities tour"
        steps={[
          {
            title: 'Check the response deadline',
            body: 'Start with Respond by, not the estimated close date. The list initially puts the earliest response deadlines first.',
            target: 'distributed-list',
          },
          rows.length
            ? {
                title: 'Review before deciding',
                body: 'Open a topic to read the customer need and deal summary. Accepting moves it to Managed; declining returns it to Zava. Both actions ask for confirmation.',
              }
            : {
                title: applied.trim() ? 'No matching leads' : 'No response needed',
                body: applied.trim()
                  ? 'Clear the search to see other leads available to your organization.'
                  : 'Newly distributed leads appear here. Deals you have already accepted are in Managed opportunities.',
              },
        ]}
      />
      {period.id !== 'all' && (
        <p className="mb-4">
          Close date: <strong>{period.label}</strong>.{' '}
          <Button size="sm" variant="ghost" onClick={() => update({ period: undefined, page: undefined })}>
            Show all close dates
          </Button>
        </p>
      )}
      <Field className="max-w-sm mb-4" label="Search by topic, customer or reference">
        <SearchBox value={query} onChange={(_, data) => setQuery(data.value)} />
      </Field>
      <div id="distributed-list">
        <DataTable
          caption="Distributed opportunities"
          columns={columns}
          rows={rows}
          rowKey={o => o.id}
          initialSort={{ key: 'expiry', dir: 'asc' }}
          navigation={navigation}
          empty={
            applied.trim()
              ? {
                  title: `No distributed opportunities match "${applied.trim()}"`,
                  action: <Button onClick={() => setQuery('')}>Clear search</Button>,
                }
              : {
                  title: 'No opportunities waiting for a response',
                  body: 'When Zava sends your organization a new lead, it appears here for you to accept or decline.',
                  action: (
                    <ButtonLink to={OPP_ROUTES.managed} icon={<Briefcase20Regular />}>
                      Go to managed opportunities
                    </ButtonLink>
                  ),
                }
          }
          actions={o => (
            <div className="flex flex-wrap justify-end gap-2">
              <Button size="sm" icon={<Checkmark20Regular />} onClick={() => setAccepting(o)}>
                Accept<span className="sr-only"> {o.topic}</span>
              </Button>
              <Button size="sm" variant="ghost" icon={<Dismiss20Regular />} onClick={() => setDeclining(o)}>
                Decline<span className="sr-only"> {o.topic}</span>
              </Button>
            </div>
          )}
        />
      </div>
      <ConfirmDialog
        open={!!accepting}
        title="Accept opportunity"
        message={
          <>
            Move{' '}
            <Text as="strong" weight="semibold" className={styles.strong}>
              <bdi>{accepting?.topic}</bdi>
            </Text>{' '}
            to your managed opportunities and open its details.
          </>
        }
        confirmLabel="Accept opportunity"
        pendingLabel="Accepting…"
        onConfirm={async () => {
          if (!accepting) return
          const opp = accepting
          if (await accept(opp)) navigate(OPP_ROUTES.details(opp.id), KEEP_NOTICE)
        }}
        onClose={() => setAccepting(null)}
      />
      <DeclineDialog opp={declining} onClose={() => setDeclining(null)} onDecline={input => (declining ? decline(declining, input, load.reload) : undefined)} />
    </Container>
  )
}
