import type { ProjectDoc } from '../types'
import { useStore } from '../store/useStore'
import { newDoc } from '../store/defaults'
import { buildSample } from '../store/actions'
import { getLastId, listProjects, loadProject, readRecovery, saveProject, setLastId } from './db'
import { saveNow } from '../hooks/useAutosave'
import { loadCustomModels } from '../furniture/custom'
import { initCloud, syncLocal, trackPresence } from '../cloud/cloud'

export function openDoc(doc: ProjectDoc) {
  // abrir qualquer projeto próprio encerra a visualização ao vivo do projeto do par
  useStore.setState({ readOnly: false, remote: null })
  useStore.getState().setDoc(doc, { resetHistory: true })
  setLastId(doc.id)
  useStore.getState().sendCamera('fit')
  void trackPresence()
}

/** Inicialização: recupera o último projeto (ou cópia de emergência mais nova). Cria o primeiro projeto se necessário. */
export async function bootstrap(): Promise<'restored' | 'new' | 'recovered'> {
  await loadCustomModels()
  void initCloud()
  const recovery = readRecovery()
  try {
    const lastId = getLastId()
    const metas = await listProjects()
    const id = lastId && metas.some((m) => m.id === lastId) ? lastId : metas[0]?.id
    if (id) {
      const saved = await loadProject(id)
      if (saved) {
        if (recovery && recovery.doc.id === saved.id && recovery.doc.updatedAt > saved.updatedAt) {
          // houve alterações não gravadas quando a página foi fechada
          useStore.getState().setDoc(recovery.doc, { resetHistory: true })
          useStore.setState({ dirty: true, saveStatus: 'dirty' })
          void saveNow({ silent: true, thumb: false })
          return 'recovered'
        }
        useStore.getState().setDoc(saved, { resetHistory: true })
        return 'restored'
      }
    }
  } catch (e) {
    console.error('bootstrap', e)
    if (recovery) {
      useStore.getState().setDoc(recovery.doc, { resetHistory: true })
      return 'recovered'
    }
  }
  const fresh = newDoc('Meu Apartamento')
  useStore.getState().setDoc(fresh, { resetHistory: true })
  await saveProject(fresh).catch(() => undefined)
  setLastId(fresh.id)
  return 'new'
}

export async function createProject(name: string, sample = false) {
  const base = newDoc(name.trim() || 'Novo projeto')
  const doc = sample ? buildSample(base) : base
  await saveProject(doc)
  openDoc(doc)
  void syncLocal()
}
