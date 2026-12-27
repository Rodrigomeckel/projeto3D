import { useEffect, useState } from 'react'
import { Cloud, CloudOff, Copy, Download, Eye, Heart, Lock, LogOut, RefreshCw, Trash2 } from 'lucide-react'
import { useStore } from '../store/useStore'
import { Confirm, Field, Modal } from './ui'
import { refreshRemote, signIn, signOut, useCloud, type RemoteMeta } from '../cloud/cloud'
import { copyRemote, downloadOwn, removeFromCloud, shareToggle, viewRemote } from '../cloud/view'
import { listProjects, loadProject } from '../projects/db'
import { openDoc } from '../projects/session'
import { saveNow } from '../hooks/useAutosave'

const when = (iso: string) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

export function SyncLabel() {
  const c = useCloud()
  if (c.phase !== 'ready') return <>Sem conexão com o Entre Nós</>
  if (c.setupMissing) return <>Banco ainda não preparado</>
  if (c.sync === 'syncing') return <>Sincronizando…</>
  if (c.sync === 'offline') return <>Sem internet — envia quando voltar</>
  if (c.sync === 'error') return <>Erro ao sincronizar (tentando de novo)</>
  return <>Tudo sincronizado{c.lastSyncAt ? ` · ${new Date(c.lastSyncAt).toLocaleTimeString('pt-BR', { timeStyle: 'short' })}` : ''}</>
}

export function CloudModal({ onClose }: { onClose: () => void }) {
  const c = useCloud()
  const [user, setUser] = useState('')
  const [pass, setPass] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [locals, setLocals] = useState<Set<string>>(new Set())
  const [del, setDel] = useState<RemoteMeta | null>(null)
  const readOnly = useStore((s) => s.readOnly)

  useEffect(() => {
    void listProjects().then((l) => setLocals(new Set(l.map((p) => p.id))))
    if (c.phase === 'ready') void refreshRemote()
    const t = window.setInterval(() => c.phase === 'ready' && void refreshRemote(), 30000)
    return () => window.clearInterval(t)
  }, [c.phase])

  const submit = async () => {
    setBusy(true)
    setErr(null)
    const e = await signIn(user, pass)
    setBusy(false)
    if (e) setErr(e)
  }

  if (c.phase !== 'ready' || !c.user)
    return (
      <Modal title="Nuvem do casal · Entre Nós" onClose={onClose} width={460}>
        <div className="mb-4 flex items-start gap-3 rounded-lg border border-[var(--line)] bg-[#0e1218] p-3 text-[13px] leading-relaxed text-white/80">
          <Heart size={18} className="mt-0.5 shrink-0 text-[var(--accent)]" />
          <span>Entre com o mesmo usuário e senha do <b>Entre Nós</b>. Seus projetos passam a ser salvos na nuvem do casal e vocês podem ver os projetos um do outro em tempo real.</span>
        </div>
        {c.phase === 'init' && <p className="text-[var(--muted)]">Verificando conexão…</p>}
        {c.phase === 'off' && (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              void submit()
            }}
          >
            <Field label="Usuário">
              <input className="input" value={user} onChange={(e) => setUser(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} />
            </Field>
            <Field label="Senha">
              <input className="input" type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="current-password" />
            </Field>
            {(err || c.error) && <p className="text-[12px] text-[var(--danger)]">{err || c.error}</p>}
            <button className="btn btn-primary w-full justify-center" disabled={busy} type="submit">
              <Cloud size={14} /> {busy ? 'Entrando…' : 'Entrar na nuvem'}
            </button>
            <p className="text-[11px] text-[var(--muted)]">Sem conta? Crie primeiro no app Entre Nós. Funciona offline: os projetos continuam salvos neste aparelho e sobem quando houver internet.</p>
          </form>
        )}
      </Modal>
    )

  const partnerName = c.partner?.name || 'seu par'
  const mine = (c.remote || []).filter((r) => r.owner === c.user!.id)
  const theirs = (c.remote || []).filter((r) => r.owner !== c.user!.id)
  const live = (r: RemoteMeta) => c.peers.find((p) => p.key === `${r.owner}:${r.local_id}`)

  return (
    <Modal title="Nuvem do casal · Entre Nós" onClose={onClose} width={860}>
      <div className="card mb-4 flex flex-wrap items-center gap-3 p-3">
        <div className="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-[#e0a458] to-[#5ec4b6] font-semibold text-[#10141b]">{c.user.name.slice(0, 1).toUpperCase()}</div>
        <div className="min-w-[180px] flex-1">
          <div className="font-medium">
            {c.user.name} <span className="text-[var(--muted)]">+ {partnerName}</span>
          </div>
          <div className={`text-[12px] ${c.sync === 'error' || c.setupMissing ? 'text-[var(--danger)]' : c.sync === 'idle' ? 'text-[var(--teal)]' : 'text-[var(--accent)]'}`}>
            {c.sync === 'offline' ? <CloudOff size={12} className="mr-1 inline" /> : <Cloud size={12} className="mr-1 inline" />}
            <SyncLabel />
          </div>
        </div>
        <button className="btn" onClick={() => void refreshRemote()} title="Atualizar lista">
          <RefreshCw size={14} />
        </button>
        <button className="btn" onClick={() => void signOut()}>
          <LogOut size={14} /> Sair
        </button>
      </div>

      {c.setupMissing && (
        <div className="mb-4 rounded-lg border border-[var(--danger)]/40 bg-[rgba(239,107,107,.08)] p-3 text-[13px] leading-relaxed">
          O banco ainda não está preparado para o Estúdio 3D. No Supabase, abra o <b>SQL Editor</b> e rode o arquivo <code>supabase/migrations/005_studio_arch.sql</code>. Depois feche e abra esta janela.
        </div>
      )}
      {c.error && !c.setupMissing && <p className="mb-3 text-[12px] text-[var(--danger)]">{c.error}</p>}

      <h3 className="mb-2 mt-1 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wide text-[var(--muted)]">
        <Eye size={13} /> Projetos de {partnerName}
      </h3>
      {!theirs.length && <p className="mb-4 text-[13px] text-[var(--muted)]">{c.partner ? `${partnerName} ainda não compartilhou nenhum projeto.` : 'Quando seu par entrar no espaço do casal, os projetos aparecem aqui.'}</p>}
      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {theirs.map((r) => {
          const p = live(r)
          return (
            <div key={r.id} className="card overflow-hidden">
              <div className="relative h-[110px] bg-[#0e1218]">
                {r.thumb ? <img src={r.thumb} alt="" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-[var(--muted)]">sem miniatura</div>}
                {p && <span className="absolute left-2 top-2 rounded bg-[rgba(94,196,182,.9)] px-1.5 py-0.5 text-[10px] font-semibold text-[#06231f]">{p.mode === 'edit' ? '● editando agora' : '● vendo agora'}</span>}
              </div>
              <div className="p-3">
                <div className="truncate font-medium">{r.name}</div>
                <div className="mb-2 text-[11px] text-[var(--muted)]">
                  {r.walls} paredes · {r.items} objetos · {when(r.updated_at)}
                </div>
                <div className="flex gap-1.5">
                  <button className="btn btn-primary flex-1 justify-center" onClick={() => void viewRemote(r)}>
                    <Eye size={14} /> Ver ao vivo
                  </button>
                  <button className="btn-icon" title="Fazer uma cópia para editar" onClick={() => void copyRemote(r)}>
                    <Copy size={14} />
                  </button>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      <h3 className="mb-2 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wide text-[var(--muted)]">
        <Cloud size={13} /> Meus projetos na nuvem
      </h3>
      {!mine.length && <p className="text-[13px] text-[var(--muted)]">Seus projetos sobem automaticamente depois de cada salvamento.</p>}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {mine.map((r) => {
          const p = live(r)
          const here = locals.has(r.local_id)
          return (
            <div key={r.id} className="card overflow-hidden">
              <div className="relative h-[90px] bg-[#0e1218]">
                {r.thumb ? <img src={r.thumb} alt="" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-[var(--muted)]">sem miniatura</div>}
                {p && <span className="absolute left-2 top-2 rounded bg-[rgba(224,164,88,.95)] px-1.5 py-0.5 text-[10px] font-semibold text-[#1a1408]">● {p.name} está vendo</span>}
              </div>
              <div className="p-3">
                <div className="truncate font-medium">{r.name}</div>
                <div className="mb-2 text-[11px] text-[var(--muted)]">
                  {r.walls} paredes · {r.items} objetos · {when(r.updated_at)}
                </div>
                <label className="mb-2 flex items-center gap-2 text-[12px]">
                  <input type="checkbox" checked={r.shared} onChange={(e) => void shareToggle(r, e.target.checked)} />
                  {r.shared ? <>Compartilhado com {partnerName}</> : <><Lock size={12} /> Privado (só você vê)</>}
                </label>
                <div className="flex gap-1.5">
                  {here ? (
                    <button
                      className="btn flex-1 justify-center"
                      disabled={!readOnly && useStore.getState().doc.id === r.local_id}
                      onClick={async () => {
                        await saveNow({ silent: true, thumb: false })
                        const d = await loadProject(r.local_id)
                        if (d) {
                          openDoc(d)
                          onClose()
                        }
                      }}
                    >
                      Abrir
                    </button>
                  ) : (
                    <button className="btn flex-1 justify-center" onClick={() => void downloadOwn(r)}>
                      <Download size={14} /> Baixar neste aparelho
                    </button>
                  )}
                  <button className="btn-icon" title="Remover da nuvem" onClick={() => setDel(r)}>
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            </div>
          )
        })}
      </div>
      {del && (
        <Confirm
          title="Remover da nuvem?"
          text={`“${del.name}” deixa de existir na nuvem do casal (${partnerName} não verá mais). A cópia deste aparelho não é apagada e ela não será enviada de novo, a menos que você reative a sincronização na janela Projetos.`}
          confirmLabel="Remover da nuvem"
          onCancel={() => setDel(null)}
          onConfirm={async () => {
            const r = del
            setDel(null)
            await removeFromCloud(r.id, r.local_id)
          }}
        />
      )}
    </Modal>
  )
}
