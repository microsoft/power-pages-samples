import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { Button, Caption1, makeStyles, mergeClasses, Portal, Text, tokens, Tooltip } from '@fluentui/react-components'
import { ArrowLeft20Regular, ArrowMaximize20Regular, ArrowMinimize20Regular, ChatAdd20Regular, Dismiss20Regular } from '@fluentui/react-icons'
import { useBottomObstruction } from '../../hooks/useBottomObstruction'
import type { ChatTurn } from '../../hooks/useAssistantReply'
import type { ChatMode } from './AssistantChat'
import { AssistantIcon, AssistantMark } from './AssistantIcon'

const name = 'Partner assistant'

const useStyles = makeStyles({
  dialog: {
    position: 'fixed',
    insetBlockStart: 'auto',
    insetBlockEnd: 'calc(24px + var(--fab-inset, 0px))',
    insetInlineStart: 'auto',
    insetInlineEnd: '24px',
    width: 'clamp(360px, 28vw, 440px)',
    maxWidth: 'none',
    height: 'min(720px, max(480px, 75dvh), calc(100dvh - 104px - var(--fab-inset, 0px)))',
    maxHeight: 'none',
    margin: 0,
    padding: 0,
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
    zIndex: 1000,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusXLarge,
    boxShadow: tokens.shadow28,
    backgroundColor: tokens.colorNeutralBackground1,
    color: tokens.colorNeutralForeground1,
    ':not([open])': { display: 'none' },
    '::backdrop': { backgroundColor: 'rgba(0, 0, 0, 0.4)' },
    '@media (max-width: 639px)': {
      insetInlineStart: '8px',
      insetInlineEnd: '8px',
      insetBlockEnd: 'calc(8px + var(--fab-inset, 0px))',
      width: 'auto',
      height: 'min(85dvh, calc(100dvh - 72px - var(--fab-inset, 0px)))',
    },
  },
  full: {
    insetBlockStart: 0,
    insetBlockEnd: 0,
    insetInlineStart: 0,
    insetInlineEnd: 0,
    width: '100vw',
    height: '100dvh',
    borderRadius: 0,
    '@media (max-width: 639px)': {
      insetBlockStart: 0,
      insetBlockEnd: 0,
      insetInlineStart: 0,
      insetInlineEnd: 0,
      width: '100vw',
      height: '100dvh',
    },
  },
  top: {
    display: 'flex',
    flexShrink: 0,
    alignItems: 'center',
    gap: tokens.spacingHorizontalXS,
    padding: tokens.spacingHorizontalS,
    borderBottom: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
  },
  title: { flex: 1, minWidth: 0 },
  frame: { flex: 1, minHeight: 0, width: '100%', border: 'none', backgroundColor: tokens.colorNeutralBackground1 },
  footer: { padding: tokens.spacingHorizontalM, borderTop: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}` },
  fab: {
    position: 'fixed',
    insetInlineEnd: '24px',
    insetBlockEnd: 'calc(24px + var(--fab-inset, 0px))',
    zIndex: 1000,
    width: '56px',
    height: '56px',
    borderRadius: tokens.borderRadiusCircular,
    boxShadow: tokens.shadow16,
    '@media (max-width: 639px)': { insetInlineEnd: '16px', insetBlockEnd: 'calc(16px + var(--fab-inset, 0px))' },
  },
})

export function PartnerBotAssistant({
  mode,
  onModeChange,
  turns,
  setTurns,
  onBack,
}: {
  mode: ChatMode
  onModeChange: (mode: ChatMode) => void
  turns: ChatTurn[]
  setTurns: (update: (turns: ChatTurn[]) => ChatTurn[]) => void
  onBack: () => void
}) {
  const s = useStyles()
  const dialog = useRef<HTMLDialogElement>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const launcher = useRef<HTMLButtonElement>(null)
  const isModal = useRef(false)
  const previousMode = useRef(mode)
  const sent = useRef(new Set<number>())
  const [started, setStarted] = useState(false)
  const [conversation, setConversation] = useState(0)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [history, setHistory] = useState({ mode, fromPanel: false })
  let fromPanel = history.fromPanel
  if (history.mode !== mode) {
    if (mode === 'full') fromPanel = history.mode === 'panel'
    setHistory({ mode, fromPanel })
  }
  const { inset, modalOpen } = useBottomObstruction()
  const insetStyle = { '--fab-inset': `${inset}px` } as CSSProperties
  if (mode !== 'closed' && !started) setStarted(true)

  useLayoutEffect(() => {
    const el = dialog.current
    if (!el) return
    const show = mode !== 'closed' && !(mode === 'panel' && modalOpen)
    const modal = mode === 'full'
    if (el.open && (!show || modal !== isModal.current)) el.close()
    if (show && !el.open) {
      if (modal) el.showModal()
      else el.show()
    }
    isModal.current = modal
    if (show && ready) frame.current?.focus()
    else if (mode === 'closed' && previousMode.current !== 'closed') launcher.current?.focus()
    previousMode.current = mode
  }, [mode, modalOpen, ready])

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== location.origin || event.source !== frame.current?.contentWindow) return
      const data: unknown = event.data
      if (!data || typeof data !== 'object' || !('source' in data) || data.source !== 'partner-bot' || !('type' in data)) return
      if (data.type === 'ready') {
        setReady(true)
        setFailed(false)
      } else if (data.type === 'error') {
        setReady(false)
        setFailed(true)
      } else if (data.type === 'minimize') {
        if (mode === 'full' && !fromPanel) onBack()
        else onModeChange(mode === 'full' ? 'panel' : 'closed')
      }
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [onModeChange, onBack, mode, fromPanel])

  useEffect(() => {
    if (!ready || !frame.current?.contentWindow) return
    for (const turn of turns) {
      if (turn.role !== 'user' || sent.current.has(turn.id)) continue
      frame.current.contentWindow.postMessage({ source: 'partner-assistant', question: turn.text }, location.origin)
      sent.current.add(turn.id)
    }
  }, [turns, ready, conversation])

  const restart = (clear: boolean) => {
    setReady(false)
    setFailed(false)
    sent.current.clear()
    if (clear) setTurns(() => [])
    setConversation(value => value + 1)
  }

  return (
    <Portal>
      <dialog
        ref={dialog}
        className={mergeClasses(s.dialog, mode === 'full' && s.full)}
        style={insetStyle}
        role="dialog"
        aria-modal={mode === 'full'}
        aria-labelledby="partner-bot-title"
        data-assistant-surface=""
        onCancel={event => {
          event.preventDefault()
          if (mode === 'full' && !fromPanel) onBack()
          else onModeChange(mode === 'full' ? 'panel' : 'closed')
        }}
      >
        <header className={s.top}>
          {mode === 'full' && !fromPanel && (
            <Tooltip content="Back to search" relationship="label">
              <Button appearance="subtle" icon={<ArrowLeft20Regular />} onClick={onBack} />
            </Tooltip>
          )}
          <AssistantMark size={28} />
          <Text as="h2" id="partner-bot-title" weight="semibold" className={s.title}>
            {name}
          </Text>
          <Tooltip content="New chat" relationship="label">
            <Button appearance="subtle" icon={<ChatAdd20Regular />} onClick={() => restart(true)} />
          </Tooltip>
          <Tooltip content={mode === 'full' ? 'Restore to chat window' : 'Expand to full screen'} relationship="label">
            <Button
              appearance="subtle"
              icon={mode === 'full' ? <ArrowMinimize20Regular /> : <ArrowMaximize20Regular />}
              onClick={() => onModeChange(mode === 'full' ? 'panel' : 'full')}
            />
          </Tooltip>
          <Tooltip content="Close assistant" relationship="label">
            <Button appearance="subtle" icon={<Dismiss20Regular />} onClick={() => onModeChange('closed')} />
          </Tooltip>
        </header>
        {started && <iframe key={conversation} ref={frame} className={s.frame} src="/bot-chat.html" title={`${name} conversation`} />}
        <footer className={s.footer}>
          {failed && (
            <Button appearance="outline" onClick={() => restart(false)}>
              Reconnect assistant
            </Button>
          )}
          <Caption1 as="p">AI-generated answers can be wrong. Check important details and do not share passwords or sensitive information.</Caption1>
        </footer>
      </dialog>
      {mode === 'closed' && !modalOpen && (
        <Tooltip content={name} relationship="label">
          <Button
            ref={launcher}
            appearance="primary"
            className={s.fab}
            style={insetStyle}
            icon={<AssistantIcon size={24} />}
            aria-label={`Open ${name}`}
            aria-haspopup="dialog"
            data-assistant-fab=""
            onClick={() => onModeChange('panel')}
          />
        </Tooltip>
      )}
    </Portal>
  )
}
