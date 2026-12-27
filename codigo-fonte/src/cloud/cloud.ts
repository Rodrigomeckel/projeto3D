import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js'
import { create } from 'zustand'
import type { ProjectDoc } from '../types'
import { migrateDoc } from '../projects/migrate'
import { getSyncInfo, listUnsynced, markSynced, putModel } from '../projects/db'
import { makeThumb } from '../projects/thumb'
import { CUSTOM, registerCustom } from '../furniture/custom'
import { useStore } from '../store/useStore'

// Nuvem do casal (Entre Nós). Usa o MESMO projeto Supabase do app Entre Nós e o mesmo login
// (usuário + senha). Os dados ficam nas tabelas studio_* (veja supabase/migrations/005_studio_arch.sql).
const SB_URL = 'https://puypbbcmtwmrvwepfind.supabase.co'
const SB_KEY = 'sb_publishable_hJxSPvRWNc9Ru66McejhuA_ZkUEXiGs'

export const CLIENT_ID = Math.random().toString(36).slice(2, 10)

export interface RemoteMeta {
  id: string
  owner: string
  owner_name: string | null
  local_id: string
  name: string
  thumb: string | null
  walls: number
  items: number
  shared: boolean
  version: number
  client_id: string | null
  updated_at: string
  created_at: string
}
export interface Peer {
  uid: string
  name: string
  key: string | null
  mode: 'view' | 'edit'
  at: number
}
export type SyncState = 'idle' | 'syncing' | 'offline' | 'error'

interface CloudState {
  phase: 'init' | 'off' | 'ready'
  user: { id: string; name: string; coupleId: string } | null
  partner: { id: string; name: string } | null
  sync: SyncState
  lastSyncAt: number | null
  error: string | null
  setupMissing: boolean
  remote: RemoteMeta[] | null
  peers: Peer[]
}
export const useCloud = create<CloudState>()(() => ({
  phase: 'init',
  user: null,
  partner: null,
  sync: 'idle',
  lastSyncAt: null,
  error: null,
  setupMissing: false,
  remote: null,
  peers: [],
}))
const cs = () => useCloud.getState()
const patch = (p: Partial<CloudState>) => useCloud.setState(p)

let sb: SupabaseClient | null = null
export function client(): SupabaseClient {
  if (!sb) sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true } })
  return sb
}
const isMissing = (e: { message?: string; code?: string } | null | undefined) =>
  !!e && (/does not exist|schema cache|Could not find the (table|function)/i.test(e.message || '') || e.code === '42P01' || e.code === 'PGRST205')
const errText = (e: unknown) => (e && typeof e === 'object' && 'message' in e ? String((e as { message: unknown }).message) : String(e))

/** Mesma regra do Entre Nós: o "usuário" vira um e-mail interno. */
export const userEmail = (u: string) => {
  const n = u.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9._-]/g, '')
  return n.length >= 3 ? n + '@gmail.com' : ''
}

// ---------------------------------------------------------------- sessão
let started = false
let chan: RealtimeChannel | null = null
let pres: RealtimeChannel | null = null

export async function initCloud() {
  if (started) return
  started = true
  try {
    const c = client()
    const { data } = await c.auth.getSession()
    c.auth.onAuthStateChange((ev) => {
      if (ev === 'SIGNED_OUT') setTimeout(() => teardown(), 0)
    })
    window.addEventListener('online', () => {
      if (cs().phase === 'ready') {
        patch({ sync: 'idle' })
        void refreshRemote()
        void syncLocal()
      }
    })
    window.addEventListener('offline', () => cs().phase === 'ready' && patch({ sync: 'offline' }))
    window.setInterval(() => {
      if (cs().phase === 'ready' && navigator.onLine) void syncLocal()
    }, 60000)
    useStore.subscribe((st, pv) => {
      if (st.doc.id !== pv.doc.id || st.readOnly !== pv.readOnly || st.remote?.id !== pv.remote?.id) void trackPresence()
    })
    if (data.session) await loadContext(data.session.user.id)
    else patch({ phase: 'off' })
  } catch (e) {
    console.error('cloud init', e)
    patch({ phase: 'off', error: errText(e) })
  }
}

async function loadContext(uid: string): Promise<string | null> {
  const c = client()
  const me = await c.from('profiles').select('id,name,couple_id').eq('id', uid).maybeSingle()
  if (me.error) return errText(me.error)
  if (!me.data || !me.data.couple_id) {
    patch({ phase: 'off', error: 'Sua conta ainda não está em um espaço do casal no Entre Nós.' })
    return 'Sua conta ainda não está em um espaço do casal no Entre Nós.'
  }
  const ps = await c.from('profiles').select('id,name').eq('couple_id', me.data.couple_id).neq('id', uid)
  const p = ps.data && ps.data[0]
  const probe = await c.from('studio_projects').select('id').limit(1)
  const missing = isMissing(probe.error)
  patch({
    phase: 'ready',
    user: { id: uid, name: me.data.name || 'Você', coupleId: me.data.couple_id },
    partner: p ? { id: p.id, name: p.name || 'Seu par' } : null,
    setupMissing: missing,
    error: missing ? null : probe.error ? errText(probe.error) : null,
    sync: navigator.onLine ? 'idle' : 'offline',
  })
  if (!missing) {
    openRealtime()
    await refreshRemote()
    void syncLocal()
  }
  return null
}

export async function signIn(username: string, password: string): Promise<string | null> {
  const email = userEmail(username)
  if (!email || !password) return 'Informe o usuário (mín. 3 letras ou números) e a senha do Entre Nós.'
  const { data, error } = await client().auth.signInWithPassword({ email, password })
  if (error || !data.user) return /invalid/i.test(error?.message || '') ? 'Usuário ou senha incorretos.' : errText(error)
  return loadContext(data.user.id)
}

export async function signOut() {
  await client().auth.signOut()
  teardown()
}

function teardown() {
  if (chan) void client().removeChannel(chan)
  if (pres) void client().removeChannel(pres)
  chan = pres = null
  patch({ phase: 'off', user: null, partner: null, remote: null, peers: [], sync: 'idle', setupMissing: false })
  const S = useStore.getState()
  if (S.readOnly) S.set({ toasts: S.toasts })
}

// ---------------------------------------------------------------- lista
export async function refreshRemote() {
  const u = cs().user
  if (!u || cs().setupMissing) return
  const r = await client()
    .from('studio_projects')
    .select('id,owner,owner_name,local_id,name,thumb,walls,items,shared,version,client_id,updated_at,created_at')
    .order('updated_at', { ascending: false })
  if (r.error) {
    if (isMissing(r.error)) patch({ setupMissing: true })
    return
  }
  patch({ remote: (r.data || []) as RemoteMeta[] })
}
let listTimer: number | undefined
const refreshSoon = () => {
  window.clearTimeout(listTimer)
  listTimer = window.setTimeout(() => void refreshRemote(), 300)
}

// ---------------------------------------------------------------- tempo real
type Hook = (row: RemoteMeta, kind: 'INSERT' | 'UPDATE' | 'DELETE') => void
const hooks = new Set<Hook>()
export const onRemoteChange = (h: Hook) => {
  hooks.add(h)
  return () => void hooks.delete(h)
}

function openRealtime() {
  const u = cs().user
  if (!u) return
  const c = client()
  if (chan) void c.removeChannel(chan)
  chan = c
    .channel(`studio-db-${u.coupleId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'studio_projects', filter: `couple_id=eq.${u.coupleId}` }, (p) => {
      const row = (p.eventType === 'DELETE' ? p.old : p.new) as RemoteMeta
      refreshSoon()
      hooks.forEach((h) => h(row, p.eventType as 'INSERT' | 'UPDATE' | 'DELETE'))
    })
    .subscribe()
  if (pres) void c.removeChannel(pres)
  pres = c.channel(`studio-presence-${u.coupleId}`, { config: { presence: { key: u.id } } })
  pres
    .on('presence', { event: 'sync' }, () => {
      const st = pres!.presenceState() as Record<string, Array<Peer>>
      const peers: Peer[] = []
      for (const [k, v] of Object.entries(st)) if (k !== u.id && v[0]) peers.push({ ...v[0], uid: k })
      patch({ peers })
    })
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') void trackPresence()
    })
}

/** Chave do projeto que está aberto agora: "<dono>:<id local>". */
export function currentKey(): string | null {
  const u = cs().user
  const S = useStore.getState()
  if (!u) return null
  return S.readOnly && S.remote ? `${S.remote.owner}:${S.remote.localId}` : `${u.id}:${S.doc.id}`
}
let trackTimer: number | undefined
export function trackPresence() {
  window.clearTimeout(trackTimer)
  return new Promise<void>((res) => {
    trackTimer = window.setTimeout(async () => {
      const u = cs().user
      if (!u || !pres) return res()
      const S = useStore.getState()
      try {
        await pres.track({ name: u.name, key: currentKey(), mode: S.readOnly ? 'view' : 'edit', at: Date.now() })
      } catch {
        /* ignore */
      }
      res()
    }, 250)
  })
}

// ---------------------------------------------------------------- envio
const queue = new Map<string, { doc: ProjectDoc; thumb: string | null }>()
let working = false
let retry = 0

/** Chamado depois de cada salvamento local do projeto aberto. */
export function queuePush(doc: ProjectDoc, thumb?: string | null) {
  const S = useStore.getState()
  if (S.readOnly || cs().phase !== 'ready' || cs().setupMissing) return
  queue.set(doc.id, { doc, thumb: thumb ?? null })
  void work()
}

async function work() {
  if (working) return
  working = true
  patch({ sync: 'syncing' })
  try {
    while (queue.size) {
      const [id, job] = queue.entries().next().value as [string, { doc: ProjectDoc; thumb: string | null }]
      if (!navigator.onLine) throw new Error('offline')
      await pushDoc(job.doc, job.thumb)
      if (queue.get(id) === job) queue.delete(id)
      retry = 0
    }
    patch({ sync: 'idle', lastSyncAt: Date.now(), error: null })
  } catch (e) {
    const off = !navigator.onLine || /offline|Failed to fetch|NetworkError/i.test(errText(e))
    patch({ sync: off ? 'offline' : 'error', error: off ? null : errText(e) })
    retry++
    window.setTimeout(() => void work(), Math.min(60000, 4000 * retry * retry))
  } finally {
    working = false
  }
}

const countKeys = (o: object | undefined) => (o ? Object.keys(o).length : 0)
let lastThumbAt = 0

async function pushDoc(doc: ProjectDoc, thumbIn: string | null) {
  const u = cs().user
  if (!u) return
  const c = client()
  const info = await getSyncInfo(doc.id)
  let thumb = thumbIn ?? null
  const S = useStore.getState()
  if (!thumb && S.doc.id === doc.id && Date.now() - lastThumbAt > 90000) {
    thumb = makeThumb()
    if (thumb) lastThumbAt = Date.now()
  }
  await pushModels(doc)
  const meta: Record<string, unknown> = {
    local_id: doc.id,
    name: doc.name,
    walls: countKeys(doc.walls),
    items: countKeys(doc.items),
    shared: info.shared !== false,
    client_id: CLIENT_ID,
    owner: u.id,
  }
  const t = thumb ?? info.thumb
  if (t) meta.thumb = t
  let remoteId = info.remoteId
  let version = 0
  if (remoteId) {
    // conteúdo primeiro, aviso (versão) depois: quem está olhando só recarrega quando o conteúdo já está lá
    const d = await c.from('studio_docs').upsert({ project_id: remoteId, doc, updated_at: new Date().toISOString() })
    if (d.error) remoteId = null
    else {
      const m = await c.from('studio_projects').update(meta).eq('id', remoteId).select('id,version').maybeSingle()
      if (m.error) throw m.error
      if (!m.data) remoteId = null
      else version = m.data.version
    }
  }
  if (!remoteId) {
    const m = await c.from('studio_projects').upsert(meta, { onConflict: 'owner,local_id' }).select('id,version').single()
    if (m.error) throw m.error
    remoteId = m.data.id as string
    version = m.data.version as number
    const d = await c.from('studio_docs').upsert({ project_id: remoteId, doc, updated_at: new Date().toISOString() })
    if (d.error) throw d.error
  }
  await markSynced(doc.id, remoteId, Date.now())
  void version
}

/** Envia para a nuvem os projetos locais que ainda não foram (ou mudaram desde o último envio). */
export async function syncLocal() {
  if (cs().phase !== 'ready' || cs().setupMissing) return
  try {
    const list = await listUnsynced()
    const S = useStore.getState()
    for (const r of list) {
      if (S.readOnly && r.doc.id === S.doc.id) continue
      queue.set(r.doc.id, { doc: r.doc, thumb: null })
    }
    if (queue.size) void work()
  } catch (e) {
    console.error('syncLocal', e)
  }
}

export async function deleteRemote(remoteId: string) {
  if (cs().phase !== 'ready') return
  const r = await client().from('studio_projects').delete().eq('id', remoteId)
  if (r.error) throw r.error
  void refreshRemote()
}
export async function setRemoteShared(remoteId: string, shared: boolean) {
  const r = await client().from('studio_projects').update({ shared, client_id: CLIENT_ID }).eq('id', remoteId)
  if (r.error) throw r.error
  void refreshRemote()
}

// ---------------------------------------------------------------- leitura
export async function fetchRemoteDoc(id: string): Promise<ProjectDoc | null> {
  for (let i = 0; i < 4; i++) {
    const r = await client().from('studio_docs').select('doc').eq('project_id', id).maybeSingle()
    if (r.error) throw r.error
    if (r.data) return migrateDoc(r.data.doc)
    await new Promise((res) => setTimeout(res, 700)) // o aviso pode chegar antes do conteúdo
  }
  return null
}
export async function fetchRemoteMeta(id: string): Promise<RemoteMeta | null> {
  const r = await client()
    .from('studio_projects')
    .select('id,owner,owner_name,local_id,name,thumb,walls,items,shared,version,client_id,updated_at,created_at')
    .eq('id', id)
    .maybeSingle()
  return (r.data as RemoteMeta | null) ?? null
}

// ---------------------------------------------------------------- modelos .glb importados
const customIds = (doc: ProjectDoc) => [...new Set(Object.values(doc.items).filter((i) => i.catalogId.startsWith('custom:')).map((i) => i.catalogId.slice(7)))]
const uploaded = new Set<string>()
async function pushModels(doc: ProjectDoc) {
  const u = cs().user
  if (!u) return
  const c = client()
  const ids = customIds(doc).filter((id) => CUSTOM[id] && !uploaded.has(id))
  if (!ids.length) return
  const have = await c.from('studio_models').select('id').in('id', ids)
  const exist = new Set((have.data || []).map((m: { id: string }) => m.id))
  for (const id of ids) {
    const m = CUSTOM[id]
    const path = `${u.coupleId}/models/${id}.glb`
    if (!exist.has(id)) {
      const up = await c.storage.from('studio').upload(path, new Blob([m.data], { type: 'model/gltf-binary' }), { upsert: true, contentType: 'model/gltf-binary' })
      if (up.error) throw up.error
    }
    const row = await c.from('studio_models').upsert({ id, name: m.name, w: m.w, h: m.h, d: m.d, category: m.category ?? null, rot: m.rot ?? 0, path, size: m.data.byteLength })
    if (row.error) throw row.error
    uploaded.add(id)
  }
}

/** Baixa os modelos .glb que o projeto usa e que ainda não existem neste aparelho. */
export async function ensureModels(doc: ProjectDoc) {
  const miss = customIds(doc).filter((id) => !CUSTOM[id])
  if (!miss.length || cs().phase !== 'ready') return
  const c = client()
  const rows = await c.from('studio_models').select('id,name,w,h,d,category,rot,path').in('id', miss)
  for (const m of rows.data || []) {
    const f = await c.storage.from('studio').download(m.path)
    if (f.error || !f.data) continue
    const rec = { id: m.id, name: m.name, w: Number(m.w), h: Number(m.h), d: Number(m.d), category: m.category ?? undefined, rot: Number(m.rot) || 0, data: await f.data.arrayBuffer() }
    await putModel(rec)
    registerCustom(rec)
    uploaded.add(m.id)
  }
  const S = useStore.getState()
  S.set({ customModelsVersion: S.customModelsVersion + 1 })
}
