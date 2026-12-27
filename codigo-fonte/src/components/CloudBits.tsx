import { Cloud, CloudOff, Copy, Eye, LogOut } from 'lucide-react'
import { useStore } from '../store/useStore'
import { currentKey, useCloud } from '../cloud/cloud'
import { copyView, exitView } from '../cloud/view'

/** Botão da barra superior: estado da nuvem (cor) e atalho para a janela da nuvem. */
export function CloudButton() {
  const c = useCloud()
  const set = useStore((s) => s.set)
  let color = 'text-[var(--muted)]'
  let title = 'Entrar na nuvem do casal (Entre Nós)'
  let Icon = CloudOff
  if (c.phase === 'ready') {
    Icon = Cloud
    if (c.setupMissing || c.sync === 'error') {
      color = 'text-[var(--danger)]'
      title = c.setupMissing ? 'Nuvem: falta rodar a migração 005 no Supabase' : 'Nuvem: erro ao sincronizar'
    } else if (c.sync === 'syncing') {
      color = 'text-[var(--accent)]'
      title = 'Nuvem: sincronizando…'
    } else if (c.sync === 'offline') {
      Icon = CloudOff
      color = 'text-[var(--accent)]'
      title = 'Nuvem: sem internet (envia quando voltar)'
    } else {
      color = 'text-[var(--teal)]'
      title = `Nuvem do casal: sincronizado${c.partner ? ' com ' + c.partner.name : ''}`
    }
  }
  return (
    <button className="btn" onClick={() => set({ modal: 'cloud' })} title={title}>
      <Icon size={14} className={color} /> <span className="hidden 2xl:inline">Nuvem</span>
    </button>
  )
}

/** "Fulano está vendo/editando este projeto agora". */
export function PeerChip() {
  const peers = useCloud((s) => s.peers)
  const readOnly = useStore((s) => s.readOnly)
  useStore((s) => s.doc.id)
  const key = currentKey()
  const p = key ? peers.find((x) => x.key === key) : null
  if (!p) return null
  return (
    <span className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--teal)]/40 bg-[rgba(94,196,182,.10)] px-2.5 py-1 text-[11px] text-[var(--teal)] xl:flex" title="Presença em tempo real">
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--teal)]" />
      {readOnly ? (p.mode === 'edit' ? `${p.name} está editando ao vivo` : `${p.name} também está vendo`) : `${p.name} está vendo este projeto agora`}
    </span>
  )
}

/** Faixa fixa quando o projeto aberto é do par (somente leitura, atualiza sozinho). */
export function ViewBanner({ compact = false }: { compact?: boolean }) {
  const ro = useStore((s) => s.readOnly)
  const r = useStore((s) => s.remote)
  const peers = useCloud((s) => s.peers)
  if (!ro || !r) return null
  const owner = peers.find((p) => p.uid === r.owner)
  const editing = owner && owner.key === `${r.owner}:${r.localId}` && owner.mode === 'edit'
  if (compact)
    return (
      <div className="pointer-events-auto absolute left-1/2 top-3 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full border border-[var(--teal)]/50 bg-[rgba(14,18,24,.88)] px-3 py-1.5 text-[12px] backdrop-blur">
        <Eye size={13} className="text-[var(--teal)]" /> Vendo ao vivo · {r.ownerName}
        <button className="btn !py-0.5 text-[11px]" onClick={() => void exitView()}>
          Sair
        </button>
      </div>
    )
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-[var(--teal)]/30 bg-[rgba(94,196,182,.10)] px-3 py-1.5 text-[12px]">
      <Eye size={14} className="text-[var(--teal)]" />
      <span>
        Vendo ao vivo <b>{r.name}</b> de <b>{r.ownerName}</b> · somente leitura, atualiza sozinho{editing ? ' · ' + r.ownerName + ' está editando agora' : ''}
      </span>
      <span className="ml-auto flex gap-2">
        <button className="btn" onClick={() => void copyView()}>
          <Copy size={13} /> Fazer uma cópia para editar
        </button>
        <button className="btn" onClick={() => void exitView()}>
          <LogOut size={13} /> Voltar aos meus projetos
        </button>
      </span>
    </div>
  )
}
