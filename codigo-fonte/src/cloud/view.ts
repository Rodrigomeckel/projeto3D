import { useStore } from '../store/useStore'
import { CLIENT_ID, deleteRemote, ensureModels, fetchRemoteDoc, fetchRemoteMeta, onRemoteChange, setRemoteShared, syncLocal, useCloud, type RemoteMeta } from './cloud'
import { openDoc } from '../projects/session'
import { getLastId, listProjects, loadProject, markSynced, saveProject, setLocalShared } from '../projects/db'
import { newDoc } from '../store/defaults'
import { saveNow } from '../hooks/useAutosave'
import { uid } from '../utils/id'
import type { ProjectDoc } from '../types'

const toast = (t: string, k: 'info' | 'error' | 'success' = 'info') => useStore.getState().toast(t, k)

/** Abre o projeto do par em modo visualização, atualizando sozinho quando ele editar. */
export async function viewRemote(meta: RemoteMeta) {
  const S = useStore.getState()
  try {
    if (!S.readOnly) await saveNow({ silent: true, thumb: false })
    const doc = await fetchRemoteDoc(meta.id)
    if (!doc) return toast('Não foi possível carregar o projeto agora. Tente de novo em instantes.', 'error')
    await ensureModels(doc)
    useStore.setState({ readOnly: true, remote: { id: meta.id, owner: meta.owner, ownerName: meta.owner_name || 'Seu par', localId: meta.local_id, name: meta.name, version: meta.version } })
    S.setDoc(doc, { resetHistory: true })
    S.set({ modal: null })
    S.sendCamera('fit')
  } catch (e) {
    console.error(e)
    toast('Não foi possível abrir o projeto do seu par.', 'error')
  }
}

export async function exitView() {
  const id = getLastId()
  let d: ProjectDoc | null = id ? await loadProject(id) : null
  if (!d) {
    const m = await listProjects()
    if (m[0]) d = await loadProject(m[0].id)
  }
  if (!d) {
    d = newDoc('Meu Apartamento')
    await saveProject(d)
  }
  openDoc(d)
}

async function saveCopy(doc: ProjectDoc, ownerName: string) {
  const now = Date.now()
  const copy: ProjectDoc = { ...doc, id: uid('proj'), name: `${doc.name} (cópia de ${ownerName})`, createdAt: now, updatedAt: now }
  await saveProject(copy)
  openDoc(copy)
  toast('Cópia criada. Agora você pode editar à vontade.', 'success')
  void syncLocal()
}
/** A partir da visualização aberta. */
export async function copyView() {
  const S = useStore.getState()
  await saveCopy(S.doc, S.remote?.ownerName || 'seu par')
}
/** Direto da lista da nuvem, sem abrir antes. */
export async function copyRemote(meta: RemoteMeta) {
  try {
    const doc = await fetchRemoteDoc(meta.id)
    if (!doc) return toast('Não foi possível carregar o projeto agora.', 'error')
    await ensureModels(doc)
    await saveNow({ silent: true, thumb: false })
    await saveCopy(doc, meta.owner_name || 'seu par')
    useStore.getState().set({ modal: null })
  } catch (e) {
    console.error(e)
    toast('Não foi possível copiar o projeto.', 'error')
  }
}
/** Baixa um projeto próprio que está na nuvem mas não neste aparelho. */
export async function downloadOwn(meta: RemoteMeta) {
  try {
    const doc = await fetchRemoteDoc(meta.id)
    if (!doc) return toast('Não foi possível carregar o projeto agora.', 'error')
    await ensureModels(doc)
    await saveNow({ silent: true, thumb: false })
    await saveProject(doc, meta.thumb)
    await markSynced(doc.id, meta.id, Date.now())
    openDoc(doc)
    useStore.getState().set({ modal: null })
    toast('Projeto baixado neste aparelho.', 'success')
  } catch (e) {
    console.error(e)
    toast('Não foi possível baixar o projeto.', 'error')
  }
}
export async function shareToggle(meta: RemoteMeta, shared: boolean) {
  try {
    await setRemoteShared(meta.id, shared)
    await setLocalShared(meta.local_id, shared)
  } catch {
    toast('Não foi possível alterar o compartilhamento.', 'error')
  }
}
export async function removeFromCloud(remoteId: string, localId: string) {
  try {
    await deleteRemote(remoteId)
    await markSynced(localId, null, null)
    await setLocalShared(localId, false) // não reenviar sozinho
    toast('Removido da nuvem. A cópia deste aparelho continua aqui.', 'info')
  } catch {
    toast('Não foi possível remover da nuvem.', 'error')
  }
}
export async function enableCloud(localId: string) {
  await setLocalShared(localId, true)
  toast('Enviando para a nuvem…', 'info')
  void syncLocal()
}

// ---------------------------------------------------------------- ao vivo
let pullT: number | undefined
let lastToast = 0
function pullViewing() {
  window.clearTimeout(pullT)
  pullT = window.setTimeout(async () => {
    const S = useStore.getState()
    const r = S.remote
    if (!S.readOnly || !r) return
    try {
      const [meta, doc] = await Promise.all([fetchRemoteMeta(r.id), fetchRemoteDoc(r.id)])
      if (!doc || !meta) return
      if (meta.version <= r.version) return
      await ensureModels(doc)
      const cur = useStore.getState()
      if (!cur.readOnly || cur.remote?.id !== r.id) return
      useStore.setState({ remote: { ...r, version: meta.version, name: meta.name } })
      cur.setDoc(doc, { resetHistory: true })
      if (Date.now() - lastToast > 8000) {
        lastToast = Date.now()
        toast(`${r.ownerName} atualizou o projeto (ao vivo).`, 'info')
      }
    } catch (e) {
      console.error('pull ao vivo', e)
    }
  }, 350)
}

async function pullOwn(meta: RemoteMeta) {
  const S = useStore.getState()
  if (S.dirty) return toast('Este projeto foi alterado em outro aparelho. Suas alterações atuais serão enviadas por cima.', 'info')
  try {
    const doc = await fetchRemoteDoc(meta.id)
    if (!doc) return
    await ensureModels(doc)
    if (useStore.getState().dirty) return
    useStore.getState().setDoc(doc, { resetHistory: true })
    await saveProject(doc, meta.thumb)
    await markSynced(doc.id, meta.id, Date.now())
    toast('Projeto atualizado a partir de outro aparelho.', 'info')
  } catch (e) {
    console.error('pull próprio', e)
  }
}

async function openFromHash() {
  const m = /[#&]p=([0-9a-f-]{36})/i.exec(location.hash)
  if (!m) return
  history.replaceState(null, '', location.pathname + location.search)
  const u = useCloud.getState().user
  const meta = await fetchRemoteMeta(m[1])
  if (!meta || !u) return toast('Não encontramos esse projeto na nuvem do casal.', 'error')
  if (meta.owner === u.id) {
    const local = await loadProject(meta.local_id)
    if (local) {
      await saveNow({ silent: true, thumb: false })
      openDoc(local)
    } else await downloadOwn(meta)
  } else await viewRemote(meta)
}

/** Liga os avisos em tempo real (chamar uma vez ao iniciar o app). */
export function installLive() {
  const off = onRemoteChange((row, kind) => {
    const S = useStore.getState()
    const u = useCloud.getState().user
    if (!row) return
    if (S.readOnly && S.remote && S.remote.id === row.id) {
      if (kind === 'DELETE') toast(`${S.remote.ownerName} removeu este projeto.`, 'info')
      else if (row.version > S.remote.version) pullViewing()
      return
    }
    if (u && kind === 'UPDATE' && row.owner === u.id && row.client_id !== CLIENT_ID && !S.readOnly && S.doc.id === row.local_id) void pullOwn(row)
  })
  const unsub = useCloud.subscribe((s, p) => {
    if (s.phase === 'ready' && p.phase !== 'ready') void openFromHash()
  })
  if (useCloud.getState().phase === 'ready') void openFromHash()
  return () => {
    off()
    unsub()
  }
}
