import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow, ToggleButton, makeStyles, tokens } from '@fluentui/react-components'
import { Table20Regular } from '@fluentui/react-icons'
import { Panel } from './ui'
import { CHART_HEIGHT, ChartSkeleton } from './skeletons'

export { CHART_HEIGHT }

export interface ChartTableData {
  columns: string[]
  rows: string[][]
}

const useStyles = makeStyles({
  card: { alignSelf: 'stretch', minWidth: 0 },
  header: {
    flexWrap: 'wrap',
    rowGap: tokens.spacingVerticalS,
    '& > h2': { minWidth: 0 },
    '& > div': { flexShrink: 0 },
    '@media (max-width: 639.98px)': { flexDirection: 'column', alignItems: 'flex-start' },
  },
  toggle: { whiteSpace: 'nowrap', minHeight: '32px' },
  figure: { margin: 0 },
  chart: {
    width: '100%',
    minHeight: `${CHART_HEIGHT}px`,
    // Fluent's chart callout uses autoSize, which can make the transient tooltip a non-focusable scroll region.
    '& .fui-PopoverSurface': { overflow: 'visible !important', maxHeight: 'none !important' },
    '& .tick text': { fontSize: `${tokens.fontSizeBase200} !important` },
    // The panel heading already names the chart; the SVG keeps its accessible name.
    '& .fui-donut__chartTitle': { display: 'none' },
    '& .fui-donut-pie__insideDonutString': { fontSize: `${tokens.fontSizeBase500} !important`, fontWeight: tokens.fontWeightSemibold },
  },
  tableWrap: { minHeight: `${CHART_HEIGHT}px`, overflowX: 'auto' },
  numeric: { textAlign: 'end', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' },
  numericHead: { textAlign: 'end', '& .fui-TableHeaderCell__button': { justifyContent: 'flex-end' } },
})

/** Tracks the content-box width of an element so charts can re-render to fit their card. */
export function useElementWidth<T extends HTMLElement>() {
  const [el, ref] = useState<T | null>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    if (!el) return
    const update = () => setWidth(Math.floor(el.getBoundingClientRect().width))
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [el])
  return [ref, width] as const
}

/**
 * Panel that hosts a Fluent chart inside a <figure> with a screen-reader summary, plus an
 * optional "Show data table" toggle that swaps the chart for an accessible table.
 * `children` receives the measured width so the chart can size itself to the card.
 */
export function ChartCard({
  title,
  summary,
  children,
  table,
  avoidLabelOverlap = false,
  bidiId,
}: {
  title: string
  summary: string
  children: (size: { width: number; height: number }) => ReactNode
  table?: ChartTableData
  avoidLabelOverlap?: boolean
  bidiId?: string
}) {
  const styles = useStyles()
  const [showTable, setShowTable] = useState(false)
  const [ref, width] = useElementWidth<HTMLDivElement>()
  const chartRef = useRef<HTMLDivElement>(null)
  const [collisionWidth, setCollisionWidth] = useState<number | null>(null)
  const labelsCollide = avoidLabelOverlap && collisionWidth === width
  const tableShown = !!table && (showTable || labelsCollide)
  useEffect(() => {
    const element = chartRef.current
    if (!element || !avoidLabelOverlap || !table || tableShown || !width) return
    let timer: number
    const check = () => {
      const bounds = element.getBoundingClientRect()
      const labels = [...element.querySelectorAll('svg text')]
        .filter(label => getComputedStyle(label).visibility !== 'hidden')
        .map(label => label.getBoundingClientRect())
        .filter(r => r.width > 0 && r.height > 0)
      const outside = labels.some(r => r.left < bounds.left - 1 || r.right > bounds.right + 1)
      const overlaps = labels.some((a, i) =>
        labels.slice(i + 1).some(b => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2),
      )
      if (outside || overlaps) setCollisionWidth(width)
    }
    const schedule = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(check, 200)
    }
    const observer = new MutationObserver(schedule)
    observer.observe(element, { childList: true, characterData: true, subtree: true })
    schedule()
    return () => {
      observer.disconnect()
      window.clearTimeout(timer)
    }
  }, [avoidLabelOverlap, table, tableShown, width])
  return (
    <Panel
      title={title}
      className={styles.card}
      headerClassName={styles.header}
      actions={
        table && (
          <ToggleButton
            className={styles.toggle}
            size="small"
            appearance="subtle"
            icon={<Table20Regular />}
            checked={tableShown}
            disabled={labelsCollide}
            onClick={() => setShowTable(v => !v)}
          >
            Show data table
          </ToggleButton>
        )
      }
    >
      <figure className={styles.figure} data-bidi-id={bidiId}>
        {labelsCollide && <p role="status">Chart labels need more room. Showing the data table instead.</p>}
        <div ref={ref}>
          {tableShown ? (
            // Focusable labelled region so keyboard users can scroll a wide table on narrow screens.
            <div className={styles.tableWrap} tabIndex={0} role="region" aria-label={`${title} data table`}>
              <Table size="small">
                <caption className="sr-only">{title}</caption>
                <TableHeader>
                  <TableRow>
                    {table.columns.map((c, i) => (
                      <TableHeaderCell key={c} scope="col" className={i > 0 ? styles.numericHead : undefined}>
                        {c}
                      </TableHeaderCell>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {table.rows.map(r => (
                    <TableRow key={r.join('|')}>
                      {r.map((cell, i) => (
                        <TableCell key={i} className={i > 0 ? styles.numeric : undefined}>
                          <bdi>{cell}</bdi>
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <div ref={chartRef} className={styles.chart}>
              {width > 0 ? children({ width, height: CHART_HEIGHT }) : <ChartSkeleton height={CHART_HEIGHT} />}
            </div>
          )}
        </div>
        <figcaption className="sr-only">{summary}</figcaption>
      </figure>
    </Panel>
  )
}
