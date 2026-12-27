import { useEffect } from 'react'
import { useStore } from '../store/useStore'
import { deleteSelection, duplicateSelection, positionOpening, rotateSelectionItems } from '../store/actions'
import { sceneApi } from '../scene/sceneApi'
import type { Wall } from '../types'
import { saveNow } from './useAutosave'

export const SHORTCUTS: Array<[string, string]> = [
  ['V', 'Ferramenta de seleção'],
  ['W', 'Desenhar paredes (livre)'],
  ['H / U / L', 'Parede horizontal / vertical / diagonal 45°'],
  ['P', 'Divisória (parede fina)'],
  ['A', 'Ambiente de forma livre (polígono)'],
  ['M', 'Medir (de novo: alterna distância/área)'],
  ['S', 'Liga/desliga snap à grade'],
  ['Enter / Backspace', 'Fechar polígono ou confirmar medida digitada / remover último vértice'],
  ['Ctrl (ao desenhar)', 'Precisão de 1 cm'],
  ['R', 'Criar ambiente (retângulo)'],
  ['D', 'Inserir porta'],
  ['J', 'Inserir janela'],
  ['E', 'Borracha (apagar)'],
  ['B', 'Pincel de acabamento'],
  ['Ctrl+Z / Ctrl+Y', 'Desfazer / refazer'],
  ['Ctrl+S', 'Salvar projeto'],
  ['Ctrl+D', 'Duplicar seleção'],
  ['Ctrl+A', 'Selecionar tudo'],
  ['Delete', 'Excluir seleção'],
  ['Q / E (com móvel selecionado)', 'Girar 15° (Shift = 90°)'],
  ['Setas', 'Mover seleção em 10 cm (Shift = 1 m)'],
  ['Setas (janela/porta)', '← → para os lados, ↑ ↓ altura da janela: 5 cm (Shift = 25 cm, Alt = 1 cm)'],
  ['Esc', 'Cancelar / limpar seleção'],
  ['Espaço + arrastar', 'Mover a planta 2D'],
  ['Alt', 'Desativa encaixe e ímã de paredes'],
  ['Shift (ao desenhar)', 'Trava ângulo reto'],
  ['1 / 2 / 3', 'Planta / 3D / dividido'],
  ['T', 'Vista superior'],
  ['I', 'Perspectiva isométrica'],
  ['C', 'Mostrar/ocultar teto'],
  ['G', 'Mostrar/ocultar grade'],
  ['F', 'Enquadrar projeto'],
  ['WASD + mouse', 'Passeio virtual (Shift corre)'],
  ['Rodinha (no passeio)', 'Zoom da câmera (clicar nela volta ao normal)'],
  ['?', 'Ver atalhos'],
]

/** +1 se o sentido da parede (a→b) aponta para a direita na tela, -1 caso contrário. */
function screenSign(w: Wall | undefined, layout: string): number {
  if (!w) return 1
  const cam = sceneApi.camera
  if (layout === 'plan' || !cam) return Math.abs(w.b.x - w.a.x) > 0.01 ? Math.sign(w.b.x - w.a.x) : Math.sign(w.b.y - w.a.y) || 1
  cam.updateMatrixWorld()
  const right = [cam.matrixWorld.elements[0], cam.matrixWorld.elements[2]]
  return (w.b.x - w.a.x) * right[0] + (w.b.y - w.a.y) * right[1] >= 0 ? 1 : -1
}

export function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      const tag = el?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el?.isContentEditable) return
      const S = useStore.getState()
      if (S.modal) {
        if (e.key === 'Escape') S.set({ modal: null })
        return
      }
      const ctrl = e.ctrlKey || e.metaKey
      const k = e.key.toLowerCase()
      if (ctrl) {
        if (k === 'z') {
          e.preventDefault()
          if (e.shiftKey) S.redo()
          else S.undo()
        } else if (k === 'y') {
          e.preventDefault()
          S.redo()
        } else if (k === 's') {
          e.preventDefault()
          void saveNow()
        } else if (k === 'd') {
          e.preventDefault()
          duplicateSelection()
        } else if (k === 'a') {
          e.preventDefault()
          S.set({ selection: [...Object.keys(S.doc.items), ...Object.keys(S.doc.walls), ...Object.keys(S.doc.rooms)] })
        }
        return
      }
      if (S.mode === 'walk') {
        if (k === 'escape') S.set({ mode: 'edit' })
        return
      }
      // atalhos de seleção (Q/E giram móvel; senão E = borracha)
      const hasItem = S.selection.some((id) => S.doc.items[id])
      if (hasItem && (k === 'q' || k === 'e') && S.tool === 'select') {
        e.preventDefault()
        rotateSelectionItems((k === 'q' ? -1 : 1) * (e.shiftKey ? 90 : 15))
        return
      }
      // ao desenhar, números/vírgula pertencem ao comprimento digitado (não trocam o layout)
      if (['wall', 'polyroom', 'measure'].includes(S.tool) && /^[0-9.,]$/.test(k)) return
      if (k === 'delete' || (k === 'backspace' && S.tool === 'select')) {
        if (S.selection.length) {
          e.preventDefault()
          deleteSelection()
        }
        return
      }
      // janela/porta selecionada: ← → para os lados, ↑ ↓ sobe e desce (janelas)
      const op = S.selection.length === 1 ? S.doc.openings[S.selection[0]] : undefined
      if (k.startsWith('arrow') && op && S.tool === 'select') {
        e.preventDefault()
        const step = e.altKey ? 0.01 : e.shiftKey ? 0.25 : 0.05
        if (k === 'arrowup' || k === 'arrowdown') positionOpening(op.id, { sill: op.sill + (k === 'arrowup' ? step : -step) }, { key: `oy-${op.id}` })
        else positionOpening(op.id, { offset: op.offset + (k === 'arrowright' ? step : -step) * screenSign(S.doc.walls[op.wallId], S.layout) }, { key: `ox-${op.id}` })
        return
      }
      if (k.startsWith('arrow') && S.selection.length && S.tool === 'select') {
        e.preventDefault()
        const step = e.shiftKey ? 1 : 0.1
        const dx = k === 'arrowleft' ? -step : k === 'arrowright' ? step : 0
        const dy = k === 'arrowup' ? -step : k === 'arrowdown' ? step : 0
        S.checkpoint()
        import('../store/actions').then(({ moveEntities }) => {
          const base = useStore.getState().doc
          moveEntities(S.selection.filter((i) => !base.openings[i]), dx, dy, base, { transient: true })
        })
        return
      }
      const map: Record<string, () => void> = {
        v: () => S.set({ tool: 'select', hint: '' }),
        w: () => S.set({ tool: 'wall', wallMode: 'free', tab: 'walls', layout: S.layout === '3d' ? 'split' : S.layout }),
        h: () => S.set({ tool: 'wall', wallMode: 'h', tab: 'walls', layout: S.layout === '3d' ? 'split' : S.layout }),
        u: () => S.set({ tool: 'wall', wallMode: 'v', tab: 'walls', layout: S.layout === '3d' ? 'split' : S.layout }),
        l: () => S.set({ tool: 'wall', wallMode: 'diag', tab: 'walls', layout: S.layout === '3d' ? 'split' : S.layout }),
        p: () => S.set({ tool: 'wall', wallMode: 'free', wallKind: 'partition', tab: 'walls', layout: S.layout === '3d' ? 'split' : S.layout }),
        a: () => S.set({ tool: 'polyroom', tab: 'construction', layout: S.layout === '3d' ? 'split' : S.layout }),
        m: () => S.set(S.tool === 'measure' ? { measureMode: S.measureMode === 'distance' ? 'area' : 'distance' } : { tool: 'measure', layout: S.layout === '3d' ? 'split' : S.layout }),
        s: () => import('../store/actions').then(({ updateSettings }) => updateSettings({ snap: !useStore.getState().doc.settings.snap })),
        r: () => S.set({ tool: 'room', tab: 'construction', layout: S.layout === '3d' ? 'split' : S.layout }),
        d: () => S.set({ tool: 'door', tab: 'doors' }),
        j: () => S.set({ tool: 'window', tab: 'windows' }),
        e: () => S.set({ tool: 'erase' }),
        b: () => S.set({ tool: 'paint', tab: 'materials' }),
        '1': () => S.set({ layout: 'plan' }),
        '2': () => S.set({ layout: '3d' }),
        '3': () => S.set({ layout: 'split' }),
        t: () => S.sendCamera('top'),
        i: () => S.sendCamera('iso'),
        f: () => S.sendCamera('fit'),
        c: () => S.set({ ceilingOverride: S.ceilingOverride === true ? false : true }),
        g: () => S.set({ showGrid: !S.showGrid }),
        '?': () => S.set({ modal: 'shortcuts' }),
      }
      if (map[k]) {
        e.preventDefault()
        map[k]()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
