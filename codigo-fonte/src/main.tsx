import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { App } from './App'
import { useStore } from './store/useStore'
import { preloadPhotos } from './materials/photos'

// Acesso para depuração/testes no console: window.__studio.getState()
;(window as unknown as { __studio: typeof useStore }).__studio = useStore
Promise.all([import('./store/actions'), import('./utils/validate'), import('./utils/geometry'), import('./utils/poly'), import('./render/actions'), import('./render/camera'), import('./render/ui'), import('./scene/sceneApi')]).then(([a, v, g, p, ra, rc, ru, sa]) => {
  const w = window as unknown as { __act: unknown; __rui: unknown; __sceneApi: unknown }
  w.__act = { ...a, ...v, ...g, ...p, ...ra, ...rc }
  w.__rui = ru.useRenderUI
  w.__sceneApi = sa.sceneApi
  import('./scene/picking').then((pk) => ((window as unknown as { __pick: unknown }).__pick = { ...pk, screenToPlane: sa.screenToPlane }))
})
import('./furniture/thumbs').then((t) => ((window as unknown as { __thumbs: unknown }).__thumbs = t))
import('./furniture/models').then((m) => ((window as unknown as { __models: unknown }).__models = m))

// as texturas fotográficas são decodificadas antes de montar a tela
preloadPhotos().then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
