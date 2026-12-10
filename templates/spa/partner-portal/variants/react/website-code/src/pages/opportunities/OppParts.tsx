import type { ReactNode } from 'react'
import { Body1Strong, Caption1, Text, makeStyles, tokens } from '@fluentui/react-components'
import { Alert, AppLink, StatusBadge } from '../../components/ui'
import { daysUntil, deadlineWindow, formatDate, formatNumber } from '../../lib/format'

const useStyles = makeStyles({
  daysLeft: { color: tokens.colorNeutralForeground2 },
  numeric: { fontVariantNumeric: 'tabular-nums' },
})

/** Explains why an opportunity can't be shown and offers a way back. */
export function NoAccess({
  backTo,
  backLabel,
  title = "You can't view this opportunity",
  message = "It may have been removed, or it isn't shared with your organization. Ask your partner admin if you need access.",
}: {
  backTo: string
  backLabel: string
  title?: string
  message?: ReactNode
}) {
  return (
    <Alert tone="info" title={title}>
      <p>{message}</p>
      <p className="mt-2">
        <AppLink to={backTo} inline>
          {backLabel}
        </AppLink>
      </p>
    </Alert>
  )
}

/** Respond-by date, using the same upcoming window as the dashboard. */
export function ExpiryCell({ date }: { date?: string }) {
  const styles = useStyles()
  const days = daysUntil(date)
  if (!date || days === undefined) return <span>—</span>
  const window = deadlineWindow(days)
  if (window === 'overdue')
    return (
      <span className="inline-flex flex-col gap-1">
        <span>{formatDate(date)}</span>
        <StatusBadge status="Past due" tone="red" />
      </span>
    )
  if (window === 'upcoming')
    return (
      <span className="inline-flex flex-col gap-1">
        <Body1Strong>{formatDate(date)}</Body1Strong>
        <StatusBadge status={days === 0 ? 'Expires today' : `${formatNumber(days)} day${days === 1 ? '' : 's'} left`} tone="amber" />
      </span>
    )
  return (
    <span className="inline-flex flex-col gap-0.5">
      <span>{formatDate(date)}</span>
      <Caption1 className={styles.daysLeft}>{formatNumber(days)} days left</Caption1>
    </span>
  )
}

/** Tabular figures for currency/quantity cells so columns of numbers align. */
export function Numeric({ children, strong }: { children: ReactNode; strong?: boolean }) {
  const styles = useStyles()
  return (
    <Text weight={strong ? 'semibold' : undefined} className={styles.numeric}>
      {children}
    </Text>
  )
}
