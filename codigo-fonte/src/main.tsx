import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { App } from './App'
import { useStore } from './store/useStore'

// Acesso para depuração/testes no console: window.__studio.getState()
;(window as unknown as { __studio: typeof useStore }).__studio = useStore

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
