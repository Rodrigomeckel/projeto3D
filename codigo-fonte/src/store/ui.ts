import { useStore, type ViewMode } from './useStore'

const MODE_LABEL: Record<ViewMode, string> = {
  edit: 'Modo edição',
  maquete: 'Modo maquete 3D',
  cut: 'Modo corte',
  presentation: 'Modo apresentação',
  render: 'Modo renderização',
  walk: 'Passeio virtual',
}

export function setMode(mode: ViewMode) {
  const S = useStore.getState()
  if (S.mode === mode) return
  const patch: Parameters<typeof S.set>[0] = { mode, tool: 'select', hint: '' }
  switch (mode) {
    case 'edit':
      patch.ceilingOverride = false
      patch.leftOpen = true
      patch.rightOpen = true
      if (S.layout === '3d' && S.mode === 'walk') patch.layout = 'split'
      break
    case 'maquete':
      patch.layout = '3d'
      patch.ceilingOverride = false
      patch.leftOpen = true
      patch.rightOpen = true
      break
    case 'cut':
      patch.layout = '3d'
      patch.ceilingOverride = false
      patch.leftOpen = true
      patch.rightOpen = true
      break
    case 'presentation':
      patch.layout = '3d'
      patch.ceilingOverride = null
      patch.leftOpen = false
      patch.rightOpen = false
      patch.selection = []
      break
    case 'render':
      patch.layout = '3d'
      patch.ceilingOverride = null
      patch.leftOpen = false
      patch.rightOpen = false
      patch.selection = []
      break
    case 'walk':
      patch.layout = '3d'
      patch.ceilingOverride = null
      patch.leftOpen = false
      patch.rightOpen = false
      patch.selection = []
      break
  }
  S.set(patch)
  if (mode === 'maquete' || mode === 'cut') S.sendCamera('iso')
  if (mode === 'presentation') S.sendCamera('facade')
  if (mode === 'render') S.sendCamera('iso')
  S.toast(MODE_LABEL[mode], 'info')
}

export { MODE_LABEL }
