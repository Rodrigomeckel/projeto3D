import { useStore } from '../store/useStore'
import { Cancelled, downloadBlob, safeName, saveToGallery, type Ctl } from './exporter'
import { useRenderUI } from './ui'

let ctl: Ctl = { cancel: false }

/** Executa uma tarefa longa com tela de progresso, cancelamento e tratamento de erros. */
export async function runJob<T>(label: string, fn: (onProgress: (p: number, label?: string) => void, ctl: Ctl) => Promise<T>): Promise<T | null> {
  const ui = useRenderUI.getState()
  if (ui.busy) {
    useStore.getState().toast('Já existe uma renderização em andamento.', 'info')
    return null
  }
  ctl = { cancel: false }
  const mine = ctl
  ui.set({ busy: { label, progress: 0, cancel: false } })
  try {
    return await fn((p, l) => useRenderUI.getState().set({ busy: { label: l ?? label, progress: p, cancel: mine.cancel } }), mine)
  } catch (e) {
    if (e instanceof Cancelled) useStore.getState().toast('Renderização cancelada.', 'info')
    else {
      const msg = e instanceof Error ? e.message : String(e)
      useStore.getState().toast(`Falha na renderização: ${msg}. Tente uma resolução menor ou um nível de qualidade mais baixo.`, 'error')
      console.error(e)
    }
    return null
  } finally {
    useRenderUI.getState().set({ busy: null })
  }
}

export function cancelJob() {
  ctl.cancel = true
  const b = useRenderUI.getState().busy
  if (b) useRenderUI.getState().set({ busy: { ...b, cancel: true, label: 'Cancelando…' } })
}

export function closePreview() {
  const p = useRenderUI.getState().preview
  if (p) URL.revokeObjectURL(p.url)
  useRenderUI.getState().set({ preview: null })
}

export async function showResult(kind: 'image' | 'pano' | 'video', name: string, blob: Blob, w?: number, h?: number) {
  const rec = await saveToGallery(kind, name, blob, w, h)
  closePreview()
  useRenderUI.getState().set({ preview: { kind, url: URL.createObjectURL(blob), name, blob, width: w, height: h, recId: rec.id } })
  return rec
}

export const ext = (mime: string) => (mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : mime.includes('webm') ? 'webm' : 'jpg')
export function saveFile(name: string, blob: Blob) {
  downloadBlob(blob, `${safeName(name)}.${ext(blob.type)}`)
}
