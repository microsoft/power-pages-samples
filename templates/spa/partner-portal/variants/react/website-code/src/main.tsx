import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { FluentProvider } from '@fluentui/react-components'
import { createTabster, disposeTabster } from 'tabster'
import { appRoutes } from './App'
import { contosoTheme } from './theme/fluentTheme'
import { useDocumentDirection } from './hooks/useDocumentDirection'
import './styles/theme.css'

const router = createBrowserRouter(appRoutes)
// Initialize keyboard control before Fluent acquires the shared focus manager.
const tabster = createTabster(window, { autoRoot: {}, controlTab: true })
import.meta.hot?.dispose(() => disposeTabster(tabster))

function Application() {
  const direction = useDocumentDirection()
  return (
    <FluentProvider
      dir={direction}
      theme={contosoTheme}
      style={{ minHeight: '100%', display: 'flex', flexDirection: 'column', backgroundColor: 'var(--color-bg)' }}
    >
      <RouterProvider router={router} />
    </FluentProvider>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Application />
  </StrictMode>,
)
