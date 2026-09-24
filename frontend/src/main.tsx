import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import './index.css'
import Layout from './components/Layout'
import RequireAuth from './components/RequireAuth'
import { AuthProvider } from './hooks/useAuth'
import Home from './pages/Home'
import Login from './pages/Login'
import VoyageSetup from './pages/VoyageSetup'
import Results from './pages/Results'
import Report from './pages/Report'
import About from './pages/About'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<Home />} />
            <Route path="/login" element={<Login />} />
            <Route
              path="/voyage-setup"
              element={
                <RequireAuth>
                  <VoyageSetup />
                </RequireAuth>
              }
            />
            <Route
              path="/results"
              element={
                <RequireAuth>
                  <Results />
                </RequireAuth>
              }
            />
            {/* /report is part of the same authenticated Voyage Setup ->
                Results -> Report workflow -- gated behind RequireAuth for
                consistency with /voyage-setup and /results, rather than
                leaving it as the one reachable-without-login page in that
                flow. See VoyageForm's "Generate Report" button on Results,
                which is the only real entry point into this route. */}
            <Route
              path="/report"
              element={
                <RequireAuth>
                  <Report />
                </RequireAuth>
              }
            />
            <Route path="/about" element={<About />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  </StrictMode>,
)
