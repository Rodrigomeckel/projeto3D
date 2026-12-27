import { withConnections } from '../utils/connections'
import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { ProjectDoc } from '../types'
import { uid } from '../utils/id'
import { migrateDoc } from './migrate'

// Estrutura pensada para sincronização futura (Supabase): cada projeto é um registro com
// id, owner (opcional), versão de schema e carimbos de data. `remoteId`/`syncedAt` ficam reservados.
export interface ProjectRecord {
  id: string
  name: string
  updatedAt: number
  createdAt: number
  ownerId?: string | null
  remoteId?: string | null
  syncedAt?: number | null
  /** false = projeto privado (não aparece para o par na nuvem) */
  shared?: boolean
  thumb?: string | null
  doc: ProjectDoc
}

export interface ProjectMeta {
  id: string
  name: string
  updatedAt: number
  createdAt: number
  thumb?: string | null
  walls: number
  items: number
  remoteId?: string | null
  syncedAt?: number | null
  shared?: boolean
}

export interface ModelRecord {
  id: string
  name: string
  w: number
  h: number
  d: number
  data: ArrayBuffer
  /** categoria escolhida na importação */
  category?: string
  /** correção de orientação (graus em torno de Y) */
  rot?: number
}

/** Imagens, panoramas e vídeos gerados (armazenados separadamente do projeto). */
export interface RenderRecord {
  id: string
  projectId: string
  kind: 'image' | 'pano' | 'video'
  name: string
  mime: string
  width?: number
  height?: number
  createdAt: number
  blob: Blob
}

interface Schema extends DBSchema {
  renders: { key: string; value: RenderRecord; indexes: { 'by-project': string } }
  projects: { key: string; value: ProjectRecord; indexes: { 'by-updated': number } }
  models: { key: string; value: ModelRecord }
}

let dbp: Promise<IDBPDatabase<Schema>> | null = null
function db() {
  if (!dbp) {
    dbp = openDB<Schema>('studio-arch-3d', 3, {
      upgrade(d, oldVersion) {
        if (oldVersion < 1) {
          const s = d.createObjectStore('projects', { keyPath: 'id' })
          s.createIndex('by-updated', 'updatedAt')
        }
        if (oldVersion < 2) d.createObjectStore('models', { keyPath: 'id' })
        if (oldVersion < 3) {
          const r = d.createObjectStore('renders', { keyPath: 'id' })
          r.createIndex('by-project', 'projectId')
        }
      },
    })
  }
  return dbp
}

export async function saveProject(doc: ProjectDoc, thumb?: string | null): Promise<number> {
  const now = Date.now()
  const d = await db()
  const prev = await d.get('projects', doc.id)
  const saved: ProjectDoc = { ...withConnections(doc), updatedAt: now }
  await d.put('projects', {
    id: doc.id,
    name: doc.name,
    createdAt: doc.createdAt,
    updatedAt: now,
    thumb: thumb ?? prev?.thumb ?? null,
    ownerId: prev?.ownerId ?? null,
    remoteId: prev?.remoteId ?? null,
    syncedAt: prev?.syncedAt ?? null,
    shared: prev?.shared,
    doc: saved,
  })
  return now
}

export async function loadProject(id: string): Promise<ProjectDoc | null> {
  const r = await (await db()).get('projects', id)
  return r ? migrateDoc(r.doc) : null
}

export async function listProjects(): Promise<ProjectMeta[]> {
  const all = await (await db()).getAll('projects')
  return all
    .map((r) => ({ id: r.id, name: r.name, updatedAt: r.updatedAt, createdAt: r.createdAt, thumb: r.thumb, walls: Object.keys(r.doc.walls).length, items: Object.keys(r.doc.items).length, remoteId: r.remoteId ?? null, syncedAt: r.syncedAt ?? null, shared: r.shared }))
    .sort((a, b) => b.updatedAt - a.updatedAt)
}

// ---------- nuvem (Entre Nós) ----------
export async function getSyncInfo(id: string): Promise<{ remoteId: string | null; syncedAt: number | null; shared: boolean | undefined; thumb: string | null }> {
  const r = await (await db()).get('projects', id)
  return { remoteId: r?.remoteId ?? null, syncedAt: r?.syncedAt ?? null, shared: r?.shared, thumb: r?.thumb ?? null }
}
/** Marca como enviado sem alterar a data de edição do projeto. */
export async function markSynced(id: string, remoteId: string | null, t: number | null) {
  const d = await db()
  const r = await d.get('projects', id)
  if (r) await d.put('projects', { ...r, remoteId, syncedAt: t })
}
export async function setLocalShared(id: string, shared: boolean) {
  const d = await db()
  const r = await d.get('projects', id)
  if (r) await d.put('projects', { ...r, shared })
}
/** Projetos novos ou alterados depois do último envio. */
export async function listUnsynced(): Promise<ProjectRecord[]> {
  const all = await (await db()).getAll('projects')
  return all.filter((r) => r.shared !== false && (!r.remoteId || !r.syncedAt || r.syncedAt < r.updatedAt))
}
export async function deleteProject(id: string) {
  await (await db()).delete('projects', id)
}

export async function duplicateProject(id: string): Promise<ProjectDoc | null> {
  const src = await loadProject(id)
  if (!src) return null
  const now = Date.now()
  const copy: ProjectDoc = { ...src, id: uid('proj'), name: `${src.name} (cópia)`, createdAt: now, updatedAt: now }
  await saveProject(copy)
  return copy
}

// ---------- recuperação de emergência (localStorage) ----------
const RECOVERY = 'sa3d:recovery'
const LAST = 'sa3d:last'

export function writeRecovery(doc: ProjectDoc) {
  try {
    localStorage.setItem(RECOVERY, JSON.stringify({ t: Date.now(), doc }))
  } catch {
    /* cota excedida: o IndexedDB continua sendo a fonte principal */
  }
}
export function readRecovery(): { t: number; doc: ProjectDoc } | null {
  try {
    const raw = localStorage.getItem(RECOVERY)
    if (!raw) return null
    const p = JSON.parse(raw)
    return p?.doc ? { t: p.t, doc: migrateDoc(p.doc) } : null
  } catch {
    return null
  }
}
export function clearRecovery() {
  try {
    localStorage.removeItem(RECOVERY)
  } catch {
    /* ignore */
  }
}
export function setLastId(id: string) {
  try {
    localStorage.setItem(LAST, id)
  } catch {
    /* ignore */
  }
}
export function getLastId(): string | null {
  try {
    return localStorage.getItem(LAST)
  } catch {
    return null
  }
}

// ---------- modelos 3D importados (GLB/GLTF) ----------
export async function putModel(m: ModelRecord) {
  await (await db()).put('models', m)
}
export async function allModels(): Promise<ModelRecord[]> {
  return (await db()).getAll('models')
}
export async function removeModel(id: string) {
  await (await db()).delete('models', id)
}

// ---------- renderizações (imagens, panoramas, vídeos) ----------
export async function putRender(r: RenderRecord) {
  await (await db()).put('renders', r)
}
export async function listRenders(projectId: string): Promise<RenderRecord[]> {
  const all = await (await db()).getAllFromIndex('renders', 'by-project', projectId)
  return all.sort((a, b) => b.createdAt - a.createdAt)
}
export async function getRender(id: string): Promise<RenderRecord | undefined> {
  return (await db()).get('renders', id)
}
export async function removeRender(id: string) {
  await (await db()).delete('renders', id)
}
