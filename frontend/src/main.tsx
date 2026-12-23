import { Component, lazy, StrictMode, Suspense, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom'
import './index.css'
import Layout from './components/Layout'
import { buttonClass } from './components/ui/buttonClass'
import { pageClass } from './components/ui/pageClass'
import { EmptyState, ErrorState, LoadingState } from './components/ui/states'

const PAGES = {
  home: lazy(() => import('./pages/Home')),
  plan: lazy(() => import('./pages/VoyageSetup')),
  results: lazy(() => import('./pages/Results')),
  report: lazy(() => import('./pages/Report')),
  history: lazy(() => import('./pages/History')),
  method: lazy(() => import('./pages/About')),
}

// A page file can fail to download: offline, or replaced by a newer deploy.
class LoadBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  render() {
    const { error } = this.state
    if (!error) return this.props.children
    // How Chrome, Firefox, Safari and Vite word a file that did not arrive.
    const download = /dynamically imported module|module script failed|preload CSS/i.test(error.message)
    return (
      <div className={pageClass}>
        <ErrorState
          title="This page could not be shown"
          message={download ? 'It did not download. Check your connection, then reload.' : 'Something went wrong on this page. Reload to try again.'}
          onRetry={() => window.location.reload()}
        />
      </div>
    )
  }
}

// Keyed by name, so that an error on one page does not stick to the next.
function page(name: keyof typeof PAGES) {
  const Page = PAGES[name]
  return (
    <LoadBoundary key={name}>
      <Suspense
        fallback={
          <div className={pageClass}>
            <LoadingState title="Loading page…" />
          </div>
        }
      >
        <Page />
      </Suspense>
    </LoadBoundary>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={page('home')} />
          <Route path="/plan" element={page('plan')} />
          <Route path="/results" element={page('results')} />
          <Route path="/report" element={page('report')} />
          <Route path="/history" element={page('history')} />
          <Route path="/method" element={page('method')} />
          <Route path="/voyage-setup" element={<Navigate to="/plan" replace />} />
          <Route path="/about" element={<Navigate to="/method" replace />} />
          <Route
            path="*"
            element={
              <div className={pageClass}>
                <EmptyState title="Page not found" action={<Link to="/" className={buttonClass()}>Go to the home page</Link>}>
                  There is no page at this address.
                </EmptyState>
              </div>
            }
          />
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>,
)
