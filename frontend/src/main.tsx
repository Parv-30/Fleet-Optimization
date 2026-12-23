import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import './index.css'
import Layout from './components/Layout'
import Home from './pages/Home'
import VoyageSetup from './pages/VoyageSetup'
import Results from './pages/Results'
import Report from './pages/Report'
import History from './pages/History'
import About from './pages/About'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/plan" element={<VoyageSetup />} />
          <Route path="/results" element={<Results />} />
          <Route path="/report" element={<Report />} />
          <Route path="/history" element={<History />} />
          <Route path="/method" element={<About />} />
          <Route path="/voyage-setup" element={<Navigate to="/plan" replace />} />
          <Route path="/about" element={<Navigate to="/method" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>,
)
