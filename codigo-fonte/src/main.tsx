import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { App } from './App'
import { useStore } from './store/useStore'

// Acesso para depuração/testes no console: window.__studio.getState()
;(window as unknown as { __studio: typeof useStore }).__studio = useStore
Promise.all([import('./store/actions'), import('./utils/validate'), import('./utils/geometry'), import('./utils/poly')]).then(
  ([a, v, g, p]) => ((window as unknown as { __act: unknown }).__act = { ...a, ...v, ...g, ...p }),
)
import('./furniture/models').then((m) => ((window as unknown as { __models: unknown }).__models = m))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
