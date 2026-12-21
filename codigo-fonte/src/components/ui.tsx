import { useEffect, useRef, useState, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { MATERIAL_CATEGORIES, MATERIALS, getMaterialDef, swatchColor, type MatCategory } from '../materials/library'
import type { MatRef } from '../types'
import { useStore } from '../store/useStore'

// ---------------------------------------------------------------- campo numérico
export function Num({
  value, onChange, scale = 1, step = 1, min, max, suffix, decimals = 1, disabled,
}: {
  value: number
  onChange: (v: number) => void
  /** exibido = value * scale (ex.: metros → cm: scale 100) */
  scale?: number
  step?: number
  min?: number
  max?: number
  suffix?: string
  decimals?: number
  disabled?: boolean
}) {
  // medidas lineares seguem a unidade do projeto (m ou cm) e a precisão configurada
  const cfg = useStore((s) => s.doc.settings)
  const isLen = (suffix === 'm' || suffix === 'cm') && (scale === 1 || scale === 100)
  const origScale = scale
  if (isLen) {
    const cm = cfg.unit === 'cm'
    scale = cm ? 100 : 1
    decimals = cm ? 1 : Math.max(2, cfg.precision ?? 2)
    suffix = cm ? 'cm' : 'm'
  }
  // min/max/step são dados na unidade de exibição original: convertemos para metros
  const minM = min === undefined ? undefined : min / origScale
  const maxM = max === undefined ? undefined : max / origScale
  const stepD = isLen ? (step / origScale) * scale : step
  const fmt = (v: number) => String(Number((v * scale).toFixed(decimals))).replace('.', ',')
  const [txt, setTxt] = useState(fmt(value))
  const focus = useRef(false)
  useEffect(() => {
    if (!focus.current) setTxt(fmt(value))
  }, [value, scale, decimals]) // eslint-disable-line react-hooks/exhaustive-deps
  const clampM = (v: number) => {
    if (minM !== undefined) v = Math.max(minM, v)
    if (maxM !== undefined) v = Math.min(maxM, v)
    return v
  }
  const commit = () => {
    const n = parseFloat(txt.replace(',', '.'))
    if (!isFinite(n)) {
      setTxt(fmt(value))
      return
    }
    const v = clampM(n / scale)
    if (Math.abs(v - value) > 1e-9) onChange(v)
    setTxt(fmt(v))
  }
  return (
    <div className="relative">
      <input
        className={`input text-right tabular-nums ${suffix && suffix.length > 3 ? "pr-12" : "pr-8"}`}
        value={txt}
        disabled={disabled}
        inputMode="decimal"
        onFocus={(e) => {
          focus.current = true
          e.target.select()
        }}
        onChange={(e) => setTxt(e.target.value)}
        onBlur={() => {
          focus.current = false
          commit()
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
          else if (e.key === 'Escape') {
            setTxt(fmt(value))
            ;(e.target as HTMLInputElement).blur()
          } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault()
            const n = parseFloat(txt.replace(',', '.')) || 0
            const nv = n + (e.key === 'ArrowUp' ? stepD : -stepD) * (e.shiftKey ? 10 : 1)
            const v = clampM(nv / scale)
            setTxt(fmt(v))
            onChange(v)
          }
        }}
      />
      {suffix && <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10.5px] text-white/40">{suffix}</span>}
    </div>
  )
}

export function Field({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label className="label">{label}</label>
      {children}
    </div>
  )
}

export function Row({ children, cols = 2 }: { children: ReactNode; cols?: 2 | 3 | 4 }) {
  return <div className={`grid gap-2 ${cols === 2 ? 'grid-cols-2' : cols === 3 ? 'grid-cols-3' : 'grid-cols-4'}`}>{children}</div>
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <div className="section-title">{title}</div>
      <div className="space-y-2">{children}</div>
    </div>
  )
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 py-0.5">
      <span>{label}</span>
      <span className={`relative h-5 w-9 rounded-full transition ${checked ? 'bg-[var(--accent)]' : 'bg-[#2c3445]'}`} onClick={() => onChange(!checked)}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition ${checked ? 'left-[18px]' : 'left-0.5'}`} />
      </span>
    </label>
  )
}

export function Slider({ value, min, max, step, onChange, label, fmt }: { value: number; min: number; max: number; step: number; onChange: (v: number) => void; label: string; fmt?: (v: number) => string }) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-[11px] text-[var(--muted)]">
        <span>{label}</span>
        <span className="tabular-nums text-white/80">{fmt ? fmt(value) : value}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(parseFloat(e.target.value))} />
    </div>
  )
}

// ---------------------------------------------------------------- seletor de materiais
export function MaterialSelect({ value, onChange, categories }: { value: MatRef; onChange: (m: MatRef) => void; categories?: MatCategory[] }) {
  const def = getMaterialDef(value.id)
  const cats = categories ?? MATERIAL_CATEGORIES
  const inList = cats.includes(def.category)
  const cat = inList ? def.category : cats[0]
  const options = MATERIALS.filter((m) => m.category === cat)
  return (
    <div className="space-y-1.5">
      <div className="grid grid-cols-2 gap-1.5">
        <div>
          <label className="label">Material</label>
          <select
            className="select"
            value={cat}
            onChange={(e) => {
              const first = MATERIALS.find((m) => m.category === e.target.value)
              if (first) onChange({ id: first.id })
            }}
          >
            {cats.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Textura / acabamento</label>
          <select className="select" value={value.id} onChange={(e) => onChange({ id: e.target.value })}>
            {options.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="grid grid-cols-[28px_1fr] items-center gap-2">
        <span className="h-7 w-7 rounded-md border border-white/15" style={{ background: swatchColor(value.id, value.color) }} />
        <div className="grid grid-cols-[1fr_auto] items-center gap-1.5">
          <input
            type="color"
            value={(value.color ?? (def.color.toLowerCase() === '#ffffff' ? swatchColor(value.id) : def.color)).slice(0, 7)}
            onChange={(e) => onChange({ ...value, color: e.target.value })}
            title="Cor (tinge o material)"
          />
          {value.color && (
            <button className="btn px-2 py-1 text-[11px]" onClick={() => onChange({ id: value.id })}>
              Original
            </button>
          )}
        </div>
      </div>
      {def.tex !== 'none' && (
        <div className="grid grid-cols-2 items-end gap-2">
          <Slider label="Escala da textura" min={0.25} max={4} step={0.05} value={value.scale ?? 1} onChange={(v) => onChange({ ...value, scale: v })} fmt={(v) => `${v.toFixed(2)}×`} />
          <div>
            <label className="label">Orientação</label>
            <select className="select" data-testid="tex-rot" value={value.rot ?? 0} onChange={(e) => onChange({ ...value, rot: parseInt(e.target.value) })}>
              {[0, 90, 180, 270].map((d) => (
                <option key={d} value={d}>
                  {d}°
                </option>
              ))}
            </select>
          </div>
        </div>
      )}
      {def.category !== 'Vidro' && (
        <div className="grid grid-cols-2 gap-2">
          <Slider label="Brilho (rugosidade)" min={0} max={1} step={0.02} value={value.roughness ?? def.roughness} onChange={(v) => onChange({ ...value, roughness: v })} fmt={(v) => `${Math.round(v * 100)}%`} />
          <Slider label="Metalicidade" min={0} max={1} step={0.02} value={value.metalness ?? def.metalness} onChange={(v) => onChange({ ...value, metalness: v })} fmt={(v) => `${Math.round(v * 100)}%`} />
        </div>
      )}
      <details className="rounded-lg border border-white/10 px-2 py-1.5" data-testid="mat-advanced">
        <summary className="cursor-pointer text-[11px] text-[var(--muted)]">Parâmetros PBR avançados</summary>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {def.tex !== 'none' && <Slider label="Normal map" min={0} max={2} step={0.05} value={value.normal ?? 0.9} onChange={(v) => onChange({ ...value, normal: v })} fmt={(v) => `${v.toFixed(2)}`} />}
          {def.tex !== 'none' && <Slider label="Oclusão (AO map)" min={0} max={1} step={0.05} value={value.ao ?? 0.6} onChange={(v) => onChange({ ...value, ao: v })} fmt={(v) => `${Math.round(v * 100)}%`} />}
          {def.tex !== 'none' && <Slider label="Bump (relevo)" min={0} max={2} step={0.05} value={value.bump ?? 0} onChange={(v) => onChange({ ...value, bump: v })} fmt={(v) => v.toFixed(2)} />}
          <Slider label="Reflexos (verniz)" min={0} max={1} step={0.05} value={value.refl ?? def.clearcoat ?? 0} onChange={(v) => onChange({ ...value, refl: v })} fmt={(v) => `${Math.round(v * 100)}%`} />
          <Slider label="Opacidade" min={0.05} max={1} step={0.05} value={value.opacity ?? 1} onChange={(v) => onChange({ ...value, opacity: v })} fmt={(v) => `${Math.round(v * 100)}%`} />
        </div>
        <p className="mt-1.5 text-[10px] leading-snug text-[var(--muted)]">Normal map e AO são gerados a partir da textura. Deslocamento (displacement) não é aplicado: as superfícies da planta não têm malha subdividida.</p>
      </details>
    </div>
  )
}

// ---------------------------------------------------------------- modal
export function Modal({ title, onClose, children, width = 720, footer }: { title: string; onClose: () => void; children: ReactNode; width?: number; footer?: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="flex max-h-[90vh] w-full flex-col overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--panel)] shadow-2xl" style={{ maxWidth: width }}>
        <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
          <h2 className="text-[15px] font-semibold">{title}</h2>
          <button className="btn-icon" onClick={onClose} aria-label="Fechar">
            <X size={16} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto p-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-[var(--line)] px-4 py-3">{footer}</div>}
      </div>
    </div>
  )
}

export function Confirm({ title, text, confirmLabel = 'Excluir', onConfirm, onCancel }: { title: string; text: string; confirmLabel?: string; onConfirm: () => void; onCancel: () => void }) {
  return (
    <Modal
      title={title}
      width={420}
      onClose={onCancel}
      footer={
        <>
          <button className="btn" onClick={onCancel}>
            Cancelar
          </button>
          <button className="btn btn-danger" onClick={onConfirm} autoFocus>
            {confirmLabel}
          </button>
        </>
      }
    >
      <p className="leading-relaxed text-white/80">{text}</p>
    </Modal>
  )
}
