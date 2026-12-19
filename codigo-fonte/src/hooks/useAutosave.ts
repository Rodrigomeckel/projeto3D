import { useEffect } from 'react'
import { useStore } from '../store/useStore'
import { clearRecovery, saveProject, setLastId, writeRecovery } from '../projects/db'
import { sceneApi } from '../scene/sceneApi'

let timer: number | undefined

export async function saveNow(opts?: { thumb?: boolean; silent?: boolean }) {
  const s = useStore.getState()
  s.set({ saveStatus: 'saving' })
  try {
    let thumb: string | null = null
    if (opts?.thumb !== false) thumb = makeThumb()
    const t = await saveProject(s.doc, thumb)
    setLastId(s.doc.id)
    clearRecovery()
    // se o documento mudou durante o salvamento, continua "sujo"
    if (useStore.getState().doc === s.doc) useStore.getState().markSaved(t)
    else useStore.getState().set({ saveStatus: 'dirty', lastSavedAt: t })
    if (!opts?.silent) useStore.getState().toast('Projeto salvo.', 'success')
    return true
  } catch (e) {
    console.error(e)
    useStore.getState().set({ saveStatus: 'error' })
    useStore.getState().toast('Não foi possível salvar no navegador. Exporte um arquivo JSON para não perder o trabalho.', 'error')
    return false
  }
}

function makeThumb(): string | null {
  try {
    const { gl } = sceneApi
    if (!gl) return null
    const src = gl.domElement
    const c = document.createElement('canvas')
    c.width = 320
    c.height = 200
    const ctx = c.getContext('2d')!
    const ar = src.width / src.height
    const tar = 320 / 200
    let sw = src.width
    let sh = src.height
    if (ar > tar) sw = sh * tar
    else sh = sw / tar
    ctx.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, 0, 0, 320, 200)
    return c.toDataURL('image/jpeg', 0.7)
  } catch {
    return null
  }
}

/** Salvamento automático (1,5 s após a última alteração) + cópia de segurança ao fechar a aba. */
export function useAutosave() {
  useEffect(() => {
    const unsub = useStore.subscribe((s, prev) => {
      if (s.doc === prev.doc) return
      if (!s.dirty) return
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        void saveNow({ silent: true, thumb: false })
      }, 1500)
    })
    const flush = () => {
      const s = useStore.getState()
      if (s.dirty) writeRecovery(s.doc)
    }
    const onVis = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    window.addEventListener('beforeunload', flush)
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', onVis)
    const beforeUnload = (e: BeforeUnloadEvent) => {
      if (useStore.getState().dirty) {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', beforeUnload)
    return () => {
      unsub()
      window.removeEventListener('beforeunload', flush)
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('beforeunload', beforeUnload)
    }
  }, [])
}
