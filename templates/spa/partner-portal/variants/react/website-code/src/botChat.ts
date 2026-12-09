import { authenticateBot, botEnvironmentBase, connectBot } from './services/botApi'
import './styles/bot-chat.css'

type Action = { type: string; payload?: Record<string, unknown> }
type Store = { dispatch: (action: Action) => unknown }
type Middleware = (store: Store) => (next: Store['dispatch']) => Store['dispatch']
type DirectLine = { end: () => void }
type WebChat = {
  createStore: (initial: Record<string, unknown>, middleware: Middleware) => Store
  createDirectLine: (options: Awaited<ReturnType<typeof connectBot>>) => DirectLine
  renderWebChat: (
    options: { directLine: DirectLine; store: Store; locale: string; dir: 'ltr' | 'rtl'; styleOptions: Record<string, string | number | boolean> },
    container: HTMLElement,
  ) => void
}

const sdkUrl = '/webchat-4.18.0.js'
const sdkIntegrity = 'sha384-YCF4860lf811lnrrIBL4pfZ+UqiNit+8lXEhSY3R+dSc+C1rg6UnEQR5avdOTbj0'
const status = document.getElementById('bot-status')!
const container = document.getElementById('webchat')!
const controller = new AbortController()
let directLine: DirectLine | undefined
let store: Store | undefined
let connected = false
const authentication = new Map<string, Promise<void>>()

function notify(type: 'ready' | 'error' | 'minimize') {
  window.parent.postMessage({ source: 'partner-bot', type }, window.location.origin)
}

function failed(error: unknown) {
  if (controller.signal.aborted) return
  status.textContent = error instanceof Error ? error.message : 'Partner assistant could not connect. Contact the site administrator.'
  status.setAttribute('role', 'alert')
  status.tabIndex = 0
  status.hidden = false
  connected = false
  directLine?.end()
  notify('error')
}

function object(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined
}

const middleware: Middleware =
  ({ dispatch }) =>
  next =>
  action => {
    if (action.type === 'DIRECT_LINE/CONNECT_FULFILLED' && !connected) {
      connected = true
      dispatch({ type: 'WEB_CHAT/SEND_EVENT', payload: { name: 'startConversation', value: { locale: document.documentElement.lang } } })
      status.hidden = true
      notify('ready')
    } else if (action.type === 'DIRECT_LINE/INCOMING_ACTIVITY') {
      const activity = object(action.payload?.activity)
      const attachments = activity?.attachments
      if (Array.isArray(attachments)) {
        const cards = attachments.map(object).filter(item => item?.contentType === 'application/vnd.microsoft.card.oauth')
        if (cards.length) {
          const exchanges = cards.map(card => {
            const sasUrl = object(object(card?.content)?.tokenPostResource)?.sasUrl
            if (typeof sasUrl !== 'string') return Promise.reject(new Error('The assistant authentication request is invalid. Contact the site administrator.'))
            let exchange = authentication.get(sasUrl)
            if (!exchange) {
              exchange = authenticateBot(sasUrl, controller.signal)
              authentication.set(sasUrl, exchange)
            }
            return exchange
          })
          void Promise.all(exchanges)
            .then(() => {
              if (controller.signal.aborted) return
              const remaining = attachments.filter(item => object(item)?.contentType !== 'application/vnd.microsoft.card.oauth')
              if (remaining.length || activity?.text) next({ ...action, payload: { ...action.payload, activity: { ...activity, attachments: remaining } } })
            })
            .catch(failed)
          return
        }
      }
    } else if (action.type === 'DIRECT_LINE/POST_ACTIVITY') {
      const activity = object(action.payload?.activity)
      if (activity) {
        action = {
          ...action,
          payload: {
            ...action.payload,
            activity: {
              ...activity,
              channelData: {
                ...object(activity.channelData),
                cci_webchat_client: 'msportals',
                ...(activity.type === 'event' && activity.name === 'startConversation' ? { postBack: true } : {}),
              },
            },
          },
        }
      }
    } else if (['DIRECT_LINE/CONNECT_REJECTED', 'DIRECT_LINE/EXPIRED_TOKEN'].includes(action.type)) {
      failed(new Error('The assistant connection ended. Start a new conversation.'))
    }
    return next(action)
  }

function loadSdk(): Promise<WebChat> {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = sdkUrl
    script.integrity = sdkIntegrity
    script.onload = () => {
      const sdk = (window as Window & { WebChat?: WebChat }).WebChat
      if (sdk && typeof sdk.createStore === 'function' && typeof sdk.createDirectLine === 'function' && typeof sdk.renderWebChat === 'function') resolve(sdk)
      else reject(new Error('The assistant client could not load. Contact the site administrator.'))
    }
    script.onerror = () => reject(new Error('The assistant client could not load from this site. Contact the site administrator.'))
    document.head.append(script)
  })
}

window.addEventListener('message', event => {
  if (event.origin !== window.location.origin || event.source !== window.parent || !connected || !store) return
  const data = object(event.data)
  if (data?.source !== 'partner-assistant' || typeof data.question !== 'string' || !data.question.trim()) return
  store.dispatch({ type: 'WEB_CHAT/SEND_MESSAGE', payload: { text: data.question.trim() } })
})
window.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    event.preventDefault()
    notify('minimize')
  }
})
window.addEventListener('pagehide', () => {
  controller.abort()
  directLine?.end()
  authentication.clear()
})

async function start() {
  if (window.parent !== window) {
    document.documentElement.lang = window.parent.document.documentElement.lang || 'en-US'
    document.documentElement.dir = window.parent.document.documentElement.dir || 'ltr'
  }
  botEnvironmentBase()
  // The iframe owns the SDK's React runtime and timers independently of the portal.
  const sdk = await loadSdk()
  const connection = await connectBot(controller.signal)
  if (controller.signal.aborted) return
  store = sdk.createStore({}, middleware)
  directLine = sdk.createDirectLine(connection)
  sdk.renderWebChat(
    {
      directLine,
      store,
      locale: document.documentElement.lang,
      dir: document.documentElement.dir === 'rtl' ? 'rtl' : 'ltr',
      styleOptions: {
        accent: '#006d77',
        backgroundColor: '#ffffff',
        bubbleBackground: '#f3f6f8',
        bubbleFromUserBackground: '#006d77',
        bubbleFromUserTextColor: '#ffffff',
        bubbleTextColor: '#172b3a',
        primaryFont: 'Segoe UI, sans-serif',
        hideUploadButton: true,
        sendBoxButtonColor: '#006d77',
        sendBoxPlaceholder: 'Ask about your opportunities or the partner program...',
      },
    },
    container,
  )
}

void start().catch(failed)
