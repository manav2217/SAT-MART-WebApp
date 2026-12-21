import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ApiError, setTokenSource } from './api/client'
import './app.css'
import { router } from './app/router'
import { buildAuth } from './auth'
import { LanguageRoot } from './i18n'
import { AuthProvider } from './auth/context'
import { rememberInviteCode } from './lib/invite'
import { ToastProvider } from './ui/toast'

const container = document.getElementById('root')
if (!container) throw new Error('index.html has no #root')
const rootElement = createRoot(container)

rememberInviteCode()

try {
  const auth = buildAuth()
  setTokenSource(() => auth.getToken())

  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 10_000,
        // Asking again does not help when the API said no.
        retry: (failures, error) =>
          !(error instanceof ApiError && error.status < 500) && failures < 2,
      },
    },
  })
  // A session the API no longer accepts: back to the sign-in page.
  queryClient.getQueryCache().subscribe((event) => {
    const error: unknown = event.query.state.error
    if (event.type === 'updated' && error instanceof ApiError && error.status === 401) {
      void auth.signOut()
    }
  })

  rootElement.render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <AuthProvider auth={auth}>
          <LanguageRoot>
            <ToastProvider>
              <RouterProvider router={router} />
            </ToastProvider>
          </LanguageRoot>
        </AuthProvider>
      </QueryClientProvider>
    </StrictMode>,
  )
} catch (error) {
  rootElement.render(
    <p style={{ padding: 24, fontFamily: 'sans-serif' }}>
      {error instanceof Error ? error.message : 'The dashboard could not start.'}
    </p>,
  )
}
