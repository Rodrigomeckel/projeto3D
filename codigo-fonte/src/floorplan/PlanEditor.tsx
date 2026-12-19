import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Maximize2, ZoomIn, ZoomOut } from 'lucide-react'
import { useStore } from '../store/useStore'
import type { Vec2, Wall } from '../types'
import {
  add, closestOnSegment, computeExtensions, cross, dist, fitOpening, fmtArea, fmtM, mul, norm, openingsOfWall, parseLength, round, snapTo, sub, wallDir, wallLength, wallNormalA, wallPolygon, bounds, DEG,
} from '../utils/geometry'
import { addWalls, applyMaterial, createRoom, deleteEntities, moveEntities, moveOpening, moveWallEndpoint, placeOpening, resizeRoom } from '../store/actions'
import { CATALOG_BY_ID, OPENING_STYLE_BY_ID } from '../furniture/catalog'
import { itemCorners, snapItemPosition } from '../utils/placement'
import { placeItem } from '../scene/interaction'
import { ROOM_TYPES } from '../store/defaults'
import { swatchColor } from '../materials/library'
import { CUSTOM, customId } from '../furniture/custom'

const BG = '#171b24'
const WALL_COL = { external: '#d5dae3', internal: '#aab3c2', partition: '#8591a4' }
const ACCENT = '#e0a458'
const TEAL = '#5ec4b6'

interface View {
  s: number // px por metro
  ox: number
  oy: number
}

type Hit = { kind: 'opening' | 'item' | 'wall' | 'room'; id: string } | null
interface Guides {
  x?: number
  y?: number
}

export function PlanEditor() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const view = useRef<View>({ s: 60, ox: 80, oy: 80 })
  const [, force] = useState(0)
  const redraw = useCallback(() => force((n) => n + 1), [])
  const size = useRef({ w: 800, h: 600 })

  // interação
  const mouse = useRef<Vec2>({ x: 0, y: 0 }) // metros
  const mouseScreen = useRef({ x: 0, y: 0 })
  const chain = useRef<Vec2 | null>(null) // início do segmento em desenho
  const downInfo = useRef<{ p: Vec2; sx: number; sy: number; moved: boolean } | null>(null)
  const roomDrag = useRef<{ a: Vec2; b: Vec2 } | null>(null)
  const guides = useRef<Guides>({})
  const typed = useRef('')
  const boxSel = useRef<{ a: Vec2; b: Vec2 } | null>(null)
  const pan = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null)
  const dragMode = useRef<null | { type: 'move' | 'endpoint' | 'opening' | 'roomResize'; ids: string[]; base: ReturnType<typeof useStore.getState>['doc']; start: Vec2; end?: 'a' | 'b'; wallId?: string; moved: boolean }>(null)
  const hover = useRef<Hit>(null)
  const spaceDown = useRef(false)

  const doc = useStore((s) => s.doc)
  const selection = useStore((s) => s.selection)
  const tool = useStore((s) => s.tool)
  const showGrid = useStore((s) => s.showGrid)
  const showDims = useStore((s) => s.showDims)
  const cameraCmd = useStore((s) => s.cameraCmd)
  const wallKind = useStore((s) => s.wallKind)

  const ext = useMemo(() => computeExtensions(doc.walls), [doc.walls])

  // ------------------------------------------------ transformações
  const toScreen = (p: Vec2) => ({ x: p.x * view.current.s + view.current.ox, y: p.y * view.current.s + view.current.oy })
  const toWorld = (sx: number, sy: number): Vec2 => ({ x: (sx - view.current.ox) / view.current.s, y: (sy - view.current.oy) / view.current.s })

  const fit = useCallback(() => {
    const d = useStore.getState().doc
    const pts = Object.values(d.walls).flatMap((w) => [w.a, w.b])
    const b = pts.length ? bounds(pts) : { minX: 0, minY: 0, maxX: 10, maxY: 7 }
    const { w, h } = size.current
    const bw = Math.max(b.maxX - b.minX, 2) + 3
    const bh = Math.max(b.maxY - b.minY, 2) + 3
    const s = Math.max(10, Math.min(w / bw, h / bh))
    view.current = { s, ox: w / 2 - ((b.minX + b.maxX) / 2) * s, oy: h / 2 - ((b.minY + b.maxY) / 2) * s }
    redraw()
  }, [redraw])

  useEffect(() => {
    if (cameraCmd?.name === 'fit' || cameraCmd?.name === 'top') fit()
  }, [cameraCmd, fit])

  // redimensionamento
  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    let first = true
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect()
      size.current = { w: Math.max(100, r.width), h: Math.max(100, r.height) }
      const c = canvasRef.current
      if (c) {
        const dpr = window.devicePixelRatio || 1
        c.width = Math.round(size.current.w * dpr)
        c.height = Math.round(size.current.h * dpr)
        c.style.width = `${size.current.w}px`
        c.style.height = `${size.current.h}px`
      }
      if (first) {
        first = false
        fit()
      } else redraw()
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [fit, redraw])

  // ------------------------------------------------ snap
  const snapPoint = useCallback(
    (raw: Vec2, opts: { from?: Vec2 | null; shift?: boolean; alt?: boolean; noEnd?: boolean } = {}): { p: Vec2; guides: Guides; endpoint: boolean } => {
      const d = useStore.getState().doc
      const tol = 12 / view.current.s
      const g: Guides = {}
      if (opts.alt) return { p: raw, guides: g, endpoint: false }
      if (!opts.noEnd) {
        let best: Vec2 | null = null
        let bd = tol
        for (const w of Object.values(d.walls)) {
          for (const q of [w.a, w.b]) {
            const dd = dist(raw, q)
            if (dd < bd) {
              bd = dd
              best = q
            }
          }
        }
        if (best) return { p: { ...best }, guides: g, endpoint: true }
      }
      let p = { ...raw }
      const step = d.settings.snap ? d.settings.gridSize : 0
      if (opts.from) {
        const dx = p.x - opts.from.x
        const dy = p.y - opts.from.y
        const ang = Math.abs((Math.atan2(dy, dx) / DEG + 360) % 90)
        const near = Math.min(ang, 90 - ang) < 4
        if (opts.shift || near) {
          if (Math.abs(dx) >= Math.abs(dy)) p = { x: p.x, y: opts.from.y }
          else p = { x: opts.from.x, y: p.y }
        }
        const dir = sub(p, opts.from)
        const L = Math.hypot(dir.x, dir.y)
        if (step > 0 && L > 0) {
          const nl = Math.max(step, snapTo(L, step))
          p = { x: opts.from.x + (dir.x / L) * nl, y: opts.from.y + (dir.y / L) * nl }
        }
      } else if (step > 0) p = { x: snapTo(p.x, step), y: snapTo(p.y, step) }
      // linhas de alinhamento com pontas existentes
      for (const w of Object.values(d.walls)) {
        for (const q of [w.a, w.b]) {
          if (Math.abs(p.x - q.x) < tol * 0.6) {
            p.x = q.x
            g.x = q.x
          }
          if (Math.abs(p.y - q.y) < tol * 0.6) {
            p.y = q.y
            g.y = q.y
          }
        }
      }
      return { p: { x: round(p.x), y: round(p.y) }, guides: g, endpoint: false }
    },
    [],
  )

  // ------------------------------------------------ hit test
  const hitTest = useCallback((p: Vec2, preferSelected = false): Hit => {
    const d = useStore.getState().doc
    const tol = 7 / view.current.s
    // aberturas
    for (const o of Object.values(d.openings)) {
      const w = d.walls[o.wallId]
      if (!w) continue
      const c = closestOnSegment(p, w.a, w.b)
      if (c.dist < w.thickness / 2 + tol && Math.abs(c.along - o.offset) < o.width / 2) return { kind: 'opening', id: o.id }
    }
    // móveis (o último desenhado fica por cima)
    const items = Object.values(d.items)
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i]
      const cs = itemCorners(it)
      if (pointInPoly(p, cs)) return { kind: 'item', id: it.id }
    }
    let bestW: { id: string; dd: number } | null = null
    for (const w of Object.values(d.walls)) {
      const c = closestOnSegment(p, w.a, w.b)
      if (c.dist < w.thickness / 2 + tol && (!bestW || c.dist < bestW.dd)) bestW = { id: w.id, dd: c.dist }
    }
    if (bestW) return { kind: 'wall', id: bestW.id }
    for (const r of Object.values(d.rooms)) {
      if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.d) return { kind: 'room', id: r.id }
    }
    void preferSelected
    return null
  }, [])

  // ------------------------------------------------ desenho
  useEffect(() => {
    const c = canvasRef.current
    if (!c) return
    const ctx = c.getContext('2d')
    if (!ctx) return
    const dpr = window.devicePixelRatio || 1
    const { w, h } = size.current
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.fillStyle = BG
    ctx.fillRect(0, 0, w, h)
    const v = view.current
    const S = useStore.getState()
    const D = S.doc
    const sel = new Set(S.selection)

    // grade
    if (showGrid) {
      const g = D.settings.gridSize
      let step = g
      while (step * v.s < 9) step *= 2
      const tl = toWorld(0, 0)
      const br = toWorld(w, h)
      ctx.lineWidth = 1
      const x0 = Math.floor(tl.x / step) * step
      const y0 = Math.floor(tl.y / step) * step
      for (let x = x0; x <= br.x; x += step) {
        const major = Math.abs(x / 1 - Math.round(x)) < 1e-6
        const sx = Math.round(x * v.s + v.ox) + 0.5
        ctx.strokeStyle = major ? '#2a3140' : '#1e2430'
        ctx.beginPath()
        ctx.moveTo(sx, 0)
        ctx.lineTo(sx, h)
        ctx.stroke()
      }
      for (let y = y0; y <= br.y; y += step) {
        const major = Math.abs(y - Math.round(y)) < 1e-6
        const sy = Math.round(y * v.s + v.oy) + 0.5
        ctx.strokeStyle = major ? '#2a3140' : '#1e2430'
        ctx.beginPath()
        ctx.moveTo(0, sy)
        ctx.lineTo(w, sy)
        ctx.stroke()
      }
      // origem
      const o = toScreen({ x: 0, y: 0 })
      ctx.strokeStyle = '#3b4560'
      ctx.beginPath()
      ctx.moveTo(o.x - 8, o.y)
      ctx.lineTo(o.x + 8, o.y)
      ctx.moveTo(o.x, o.y - 8)
      ctx.lineTo(o.x, o.y + 8)
      ctx.stroke()
    }

    // ambientes
    for (const r of Object.values(D.rooms)) {
      const a = toScreen({ x: r.x, y: r.y })
      const ww = r.w * v.s
      const hh = r.d * v.s
      ctx.fillStyle = hexA(swatchColor(r.floor.id, r.floor.color), 0.35)
      ctx.fillRect(a.x, a.y, ww, hh)
      ctx.fillStyle = hexA(ROOM_TYPES[r.type].color, 0.1)
      ctx.fillRect(a.x, a.y, ww, hh)
      if (sel.has(r.id)) {
        ctx.strokeStyle = ACCENT
        ctx.lineWidth = 2
        ctx.setLineDash([6, 4])
        ctx.strokeRect(a.x, a.y, ww, hh)
        ctx.setLineDash([])
        ctx.fillStyle = ACCENT
        ctx.fillRect(a.x + ww - 6, a.y + hh - 6, 12, 12)
      }
    }

    // paredes
    for (const wl of Object.values(D.walls)) {
      const poly = wallPolygon(wl, ext[wl.id]).map(toScreen)
      ctx.beginPath()
      poly.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
      ctx.closePath()
      ctx.fillStyle = WALL_COL[wl.kind]
      ctx.fill()
      ctx.lineWidth = sel.has(wl.id) ? 2.5 : 1
      ctx.strokeStyle = sel.has(wl.id) ? ACCENT : '#0e1117'
      ctx.stroke()
    }
    // aberturas
    for (const o of Object.values(D.openings)) {
      const wl = D.walls[o.wallId]
      if (!wl) continue
      drawOpening2D(ctx, wl, o, v, sel.has(o.id))
    }
    // móveis
    for (const it of Object.values(D.items)) {
      const cs = itemCorners(it).map(toScreen)
      ctx.beginPath()
      cs.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
      ctx.closePath()
      const cat = CATALOG_BY_ID[it.catalogId]
      ctx.fillStyle = hexA(swatchColor(it.mat.id, it.mat.color), cat?.category === 'decoracao' && it.h < 0.05 ? 0.45 : 0.82)
      ctx.fill()
      ctx.lineWidth = sel.has(it.id) ? 2.5 : 1
      ctx.strokeStyle = sel.has(it.id) ? ACCENT : 'rgba(10,12,16,0.85)'
      ctx.stroke()
      // indicador de frente
      const cx = it.x
      const cz = it.z
      const sn = Math.sin(it.rot * DEG)
      const cs2 = Math.cos(it.rot * DEG)
      const fpt = toScreen({ x: cx + sn * it.d * 0.5, y: cz + cs2 * it.d * 0.5 })
      const cpt = toScreen({ x: cx, y: cz })
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(cpt.x, cpt.y)
      ctx.lineTo(fpt.x, fpt.y)
      ctx.stroke()
      if (cat?.light) {
        ctx.fillStyle = it.lightOn === false ? '#555' : '#ffd36a'
        ctx.beginPath()
        ctx.arc(cpt.x, cpt.y, Math.max(3, 0.07 * v.s), 0, 7)
        ctx.fill()
      }
      if (v.s > 55 && Math.min(it.w, it.d) * v.s > 38) {
        ctx.fillStyle = 'rgba(255,255,255,0.9)'
        ctx.font = '10px Inter, sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText(shorten(it.name, Math.floor((Math.max(it.w, it.d) * v.s) / 6)), cpt.x, cpt.y + 14)
      }
    }
    // rótulos de ambientes
    for (const r of Object.values(D.rooms)) {
      const c = toScreen({ x: r.x + r.w / 2, y: r.y + r.d / 2 })
      if (r.w * v.s < 60 || r.d * v.s < 40) continue
      ctx.textAlign = 'center'
      ctx.fillStyle = 'rgba(255,255,255,0.95)'
      ctx.font = '600 13px Inter, sans-serif'
      ctx.shadowColor = 'rgba(0,0,0,0.8)'
      ctx.shadowBlur = 4
      ctx.fillText(r.name, c.x, c.y - 14 - (r.d * v.s > 120 ? 28 : 0))
      ctx.font = '11px Inter, sans-serif'
      ctx.fillStyle = TEAL
      ctx.fillText(`${fmtM(r.w)} × ${fmtM(r.d)}`, c.x, c.y + 2 - (r.d * v.s > 120 ? 28 : 0))
      ctx.fillStyle = 'rgba(255,255,255,0.75)'
      ctx.fillText(fmtArea(r.w * r.d), c.x, c.y + 16 - (r.d * v.s > 120 ? 28 : 0))
      ctx.shadowBlur = 0
    }

    // cotas
    if (showDims) {
      ctx.font = '11px Inter, sans-serif'
      ctx.textAlign = 'center'
      for (const wl of Object.values(D.walls)) {
        const L = wallLength(wl)
        if (L * v.s < 44) continue
        drawDimLabel(ctx, toScreen, wl, L, v)
      }
    }

    // ---- ferramentas: pré-visualização ----
    const T = S.tool
    const m = mouse.current
    if (T === 'wall') {
      if (chain.current) {
        const a = chain.current
        const b = typedPoint(a, m, typed.current) ?? m
        const t = D.settings.thickness[S.wallKind]
        drawGhostWall(ctx, a, b, t, S.wallKind, v)
      } else {
        const s2 = toScreen(m)
        ctx.strokeStyle = ACCENT
        ctx.beginPath()
        ctx.arc(s2.x, s2.y, 5, 0, 7)
        ctx.stroke()
      }
    }
    if (T === 'room' && roomDrag.current) {
      const { a, b } = roomDrag.current
      const x = Math.min(a.x, b.x)
      const y = Math.min(a.y, b.y)
      const ww = Math.abs(b.x - a.x)
      const hh = Math.abs(b.y - a.y)
      const sa = toScreen({ x, y })
      ctx.fillStyle = hexA(ROOM_TYPES[S.roomType].color, 0.25)
      ctx.strokeStyle = ROOM_TYPES[S.roomType].color
      ctx.lineWidth = 2
      ctx.fillRect(sa.x, sa.y, ww * v.s, hh * v.s)
      ctx.strokeRect(sa.x, sa.y, ww * v.s, hh * v.s)
      label(ctx, `${fmtM(ww)} × ${fmtM(hh)}  ·  ${fmtArea(ww * hh)}`, sa.x + (ww * v.s) / 2, sa.y + (hh * v.s) / 2)
    }
    if ((T === 'door' || T === 'window') && hover.current === null) {
      const stId = T === 'door' ? S.doorStyle : S.windowStyle
      const stl = OPENING_STYLE_BY_ID[stId]
      let best: { w: Wall; along: number; dd: number } | null = null
      for (const wl of Object.values(D.walls)) {
        const c = closestOnSegment(m, wl.a, wl.b)
        if (c.dist < wl.thickness / 2 + 0.35 && (!best || c.dist < best.dd)) best = { w: wl, along: c.along, dd: c.dist }
      }
      if (best && stl) {
        const f = fitOpening(best.w, best.along, stl.width, openingsOfWall(D.openings, best.w.id))
        const dir = wallDir(best.w)
        const c0 = add(best.w.a, mul(dir, f.offset))
        const p1 = toScreen(add(c0, mul(dir, -stl.width / 2)))
        const p2 = toScreen(add(c0, mul(dir, stl.width / 2)))
        ctx.strokeStyle = f.ok ? TEAL : '#ef6b6b'
        ctx.lineWidth = Math.max(4, best.w.thickness * v.s)
        ctx.globalAlpha = 0.55
        ctx.beginPath()
        ctx.moveTo(p1.x, p1.y)
        ctx.lineTo(p2.x, p2.y)
        ctx.stroke()
        ctx.globalAlpha = 1
        const mid = toScreen(c0)
        label(ctx, `${Math.round(stl.width * 100)} cm`, mid.x, mid.y - 18)
      }
    }
    if (T === 'place' && S.placeId) {
      const cat = CATALOG_BY_ID[S.placeId] ?? (CUSTOM[customId(S.placeId)] ? { ...CUSTOM[customId(S.placeId)], id: S.placeId } : undefined)
      if (cat) {
        const ghost = { catalogId: cat.id, x: m.x, z: m.y, rot: 0, w: cat.w, d: cat.d, h: cat.h } as any
        const p = snapItemPosition(D, ghost, m.x, m.y, false)
        const cs = itemCorners({ ...ghost, x: p.x, z: p.z, rot: p.rot }).map(toScreen)
        ctx.beginPath()
        cs.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)))
        ctx.closePath()
        ctx.fillStyle = hexA(TEAL, 0.35)
        ctx.fill()
        ctx.strokeStyle = TEAL
        ctx.lineWidth = 2
        ctx.stroke()
      }
    }
    // alinhamento
    const gd = guides.current
    ctx.setLineDash([5, 5])
    ctx.strokeStyle = 'rgba(94,196,182,0.7)'
    ctx.lineWidth = 1
    if (gd.x !== undefined) {
      const sx = toScreen({ x: gd.x, y: 0 }).x
      ctx.beginPath()
      ctx.moveTo(sx, 0)
      ctx.lineTo(sx, h)
      ctx.stroke()
    }
    if (gd.y !== undefined) {
      const sy = toScreen({ x: 0, y: gd.y }).y
      ctx.beginPath()
      ctx.moveTo(0, sy)
      ctx.lineTo(w, sy)
      ctx.stroke()
    }
    ctx.setLineDash([])
    // alças da parede selecionada
    for (const id of S.selection) {
      const wl = D.walls[id]
      if (!wl) continue
      for (const q of [wl.a, wl.b]) {
        const s2 = toScreen(q)
        ctx.fillStyle = '#fff'
        ctx.strokeStyle = ACCENT
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(s2.x, s2.y, 6, 0, 7)
        ctx.fill()
        ctx.stroke()
      }
    }
    // seleção em caixa
    if (boxSel.current) {
      const a = toScreen(boxSel.current.a)
      const b = toScreen(boxSel.current.b)
      ctx.fillStyle = 'rgba(224,164,88,0.12)'
      ctx.strokeStyle = ACCENT
      ctx.lineWidth = 1
      ctx.setLineDash([4, 3])
      ctx.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y))
      ctx.strokeRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y))
      ctx.setLineDash([])
    }
    // barra de escala
    drawScaleBar(ctx, v, h)
  })

  // ------------------------------------------------ eventos
  const rectOf = () => canvasRef.current!.getBoundingClientRect()

  const finishChain = () => {
    chain.current = null
    typed.current = ''
    guides.current = {}
    useStore.getState().set({ hint: '' })
    redraw()
  }

  const commitWall = (a: Vec2, b: Vec2) => {
    if (dist(a, b) < 0.05) return false
    const S = useStore.getState()
    const ids = addWalls([[a, b]], S.wallKind)
    return ids.length > 0
  }

  const onPointerDown = (e: React.PointerEvent) => {
    const el = canvasRef.current!
    el.setPointerCapture(e.pointerId)
    const r = rectOf()
    const sx = e.clientX - r.left
    const sy = e.clientY - r.top
    mouseScreen.current = { x: sx, y: sy }
    const raw = toWorld(sx, sy)
    const S = useStore.getState()
    // pan
    if (e.button === 1 || e.button === 2 || spaceDown.current) {
      if (e.button === 2 && S.tool === 'wall' && chain.current) {
        finishChain()
        return
      }
      pan.current = { sx: e.clientX, sy: e.clientY, ox: view.current.ox, oy: view.current.oy }
      return
    }
    if (e.button !== 0) return
    const alt = e.altKey
    const T = S.tool

    if (T === 'wall') {
      const sp = snapPoint(raw, { from: chain.current, shift: e.shiftKey, alt })
      if (!chain.current) {
        chain.current = sp.p
        downInfo.current = { p: sp.p, sx, sy, moved: false }
        S.set({ hint: 'Clique para definir o fim da parede, ou digite o comprimento (ex.: 400) e pressione Enter. Esc encerra.' })
      } else {
        const a = chain.current
        const b = typedPoint(a, sp.p, typed.current) ?? sp.p
        if (commitWall(a, b)) {
          chain.current = b
          typed.current = ''
          // fechou o contorno? encerra
          const closes = Object.values(S.doc.walls).some((w) => dist(w.a, b) < 0.011 || dist(w.b, b) < 0.011)
          if (sp.endpoint && closes && dist(b, a) > 0.05) {
            // continua encadeando, mas se tocou em uma ponta existente de outra parede, encerra a cadeia
            finishChain()
          }
        }
        downInfo.current = { p: b, sx, sy, moved: false }
      }
      redraw()
      return
    }
    if (T === 'room') {
      const sp = snapPoint(raw, { alt, noEnd: true })
      roomDrag.current = { a: sp.p, b: sp.p }
      S.set({ hint: 'Arraste para definir a área livre do ambiente (de parede a parede). Solte para criar.' })
      redraw()
      return
    }
    if (T === 'door' || T === 'window') {
      const stl = OPENING_STYLE_BY_ID[T === 'door' ? S.doorStyle : S.windowStyle]
      let best: { w: Wall; along: number; dd: number } | null = null
      for (const wl of Object.values(S.doc.walls)) {
        const c = closestOnSegment(raw, wl.a, wl.b)
        if (c.dist < wl.thickness / 2 + 0.35 && (!best || c.dist < best.dd)) best = { w: wl, along: c.along, dd: c.dist }
      }
      if (best && stl) placeOpening(stl.id, best.w.id, best.along)
      else S.toast('Clique sobre uma parede para posicionar.', 'info')
      return
    }
    if (T === 'place') {
      if (S.placeId) placeItem(S.placeId, raw.x, raw.y)
      return
    }
    const hit = hitTest(raw)
    if (T === 'erase') {
      if (hit) deleteEntities([hit.id])
      return
    }
    if (T === 'paint') {
      if (hit && S.brush) {
        if (hit.kind === 'wall') {
          const wl = S.doc.walls[hit.id]
          const side = cross(wallDir(wl), sub(raw, wl.a)) > 0 ? 'A' : 'B'
          applyMaterial([hit.id], S.brush, { wallSide: S.brushWallSide === 'both' ? 'both' : S.brushWallSide === 'A' || S.brushWallSide === 'B' ? S.brushWallSide : side })
        } else applyMaterial([hit.id], S.brush)
      } else if (!S.brush) S.toast('Escolha um acabamento na aba Materiais para usar o pincel.', 'info')
      return
    }

    // ----- seleção -----
    // alças de parede selecionada
    for (const id of S.selection) {
      const wl = S.doc.walls[id]
      if (!wl) continue
      for (const end of ['a', 'b'] as const) {
        if (dist(raw, wl[end]) < 9 / view.current.s) {
          dragMode.current = { type: 'endpoint', ids: [id], base: S.doc, start: raw, end, wallId: id, moved: false }
          S.set({ dragging: true })
          return
        }
      }
    }
    // alça de redimensionar ambiente
    for (const id of S.selection) {
      const rm = S.doc.rooms[id]
      if (!rm) continue
      if (dist(raw, { x: rm.x + rm.w, y: rm.y + rm.d }) < 10 / view.current.s) {
        dragMode.current = { type: 'roomResize', ids: [id], base: S.doc, start: raw, moved: false }
        S.set({ dragging: true })
        return
      }
    }
    if (hit) {
      const additive = e.shiftKey || e.ctrlKey || e.metaKey
      if (!S.selection.includes(hit.id)) S.select([hit.id], additive)
      else if (additive) S.select([hit.id], true)
      const ids = useStore.getState().selection
      if (!ids.length) return
      if (hit.kind === 'opening') {
        dragMode.current = { type: 'opening', ids: [hit.id], base: S.doc, start: raw, moved: false }
      } else {
        dragMode.current = { type: 'move', ids: ids.filter((i) => !S.doc.openings[i]), base: S.doc, start: raw, moved: false }
      }
      S.set({ dragging: true })
    } else {
      if (!(e.shiftKey || e.ctrlKey || e.metaKey)) S.select([])
      boxSel.current = { a: raw, b: raw }
    }
    redraw()
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const r = rectOf()
    const sx = e.clientX - r.left
    const sy = e.clientY - r.top
    mouseScreen.current = { x: sx, y: sy }
    if (pan.current) {
      view.current.ox = pan.current.ox + (e.clientX - pan.current.sx)
      view.current.oy = pan.current.oy + (e.clientY - pan.current.sy)
      redraw()
      return
    }
    const raw = toWorld(sx, sy)
    const S = useStore.getState()
    const T = S.tool
    const alt = e.altKey
    if (T === 'wall') {
      const sp = snapPoint(raw, { from: chain.current, shift: e.shiftKey, alt })
      mouse.current = sp.p
      guides.current = sp.guides
      redraw()
      return
    }
    if (T === 'room') {
      const sp = snapPoint(raw, { alt, noEnd: true })
      mouse.current = sp.p
      if (roomDrag.current) roomDrag.current.b = sp.p
      redraw()
      return
    }
    mouse.current = raw
    const dm = dragMode.current
    if (dm) {
      if (!dm.moved) {
        if (Math.hypot(e.movementX, e.movementY) === 0) return
        dm.moved = true
        S.checkpoint()
      }
      if (dm.type === 'endpoint' && dm.wallId && dm.end) {
        const sp = snapPoint(raw, { from: dm.base.walls[dm.wallId][dm.end === 'a' ? 'b' : 'a'], shift: e.shiftKey, alt })
        moveWallEndpoint(dm.wallId, dm.end, sp.p, { transient: true })
        guides.current = sp.guides
      } else if (dm.type === 'opening') {
        const o = dm.base.openings[dm.ids[0]]
        const wl = dm.base.walls[o.wallId]
        const c = closestOnSegment(raw, wl.a, wl.b)
        moveOpening(o.id, c.along, { transient: true })
      } else if (dm.type === 'roomResize') {
        const rm = dm.base.rooms[dm.ids[0]]
        const step = S.doc.settings.snap ? S.doc.settings.gridSize : 0
        resizeRoomTransient(rm.id, snapTo(Math.max(0.5, raw.x - rm.x), step), snapTo(Math.max(0.5, raw.y - rm.y), step))
      } else if (dm.type === 'move') {
        let dx = raw.x - dm.start.x
        let dy = raw.y - dm.start.y
        const step = S.doc.settings.snap ? S.doc.settings.gridSize : 0
        const first = dm.base.items[dm.ids[0]]
        if (dm.ids.length === 1 && first) {
          const p = snapItemPosition(dm.base, first, first.x + dx, first.z + dy, alt)
          dx = p.x - first.x
          dy = p.z - first.z
          moveEntities(dm.ids, dx, dy, dm.base, { transient: true })
          if (p.magnet && p.rot !== first.rot) S.mutate((d) => (d.items[first.id] ? { ...d, items: { ...d.items, [first.id]: { ...d.items[first.id], rot: p.rot } } } : d), { transient: true })
          else if (!p.magnet && S.doc.items[first.id]?.rot !== first.rot)
            S.mutate((d) => (d.items[first.id] ? { ...d, items: { ...d.items, [first.id]: { ...d.items[first.id], rot: first.rot } } } : d), { transient: true })
        } else {
          dx = snapTo(dx, step)
          dy = snapTo(dy, step)
          moveEntities(dm.ids, dx, dy, dm.base, { transient: true })
        }
      }
      redraw()
      return
    }
    if (boxSel.current) {
      boxSel.current.b = raw
      redraw()
      return
    }
    // hover
    if (T === 'select' || T === 'erase' || T === 'paint') {
      const h = hitTest(raw)
      const changed = h?.id !== hover.current?.id
      hover.current = h
      if (canvasRef.current) canvasRef.current.style.cursor = h ? (T === 'erase' ? 'not-allowed' : T === 'paint' ? 'copy' : 'move') : 'default'
      if (changed) redraw()
    } else {
      hover.current = null
      redraw()
    }
  }

  const onPointerUp = (e: React.PointerEvent) => {
    canvasRef.current?.releasePointerCapture(e.pointerId)
    const S = useStore.getState()
    if (pan.current) {
      pan.current = null
      return
    }
    if (S.tool === 'wall' && chain.current && downInfo.current) {
      // arrastar-e-soltar: cria a parede ao soltar se houve deslocamento significativo
      const r = rectOf()
      const sx = e.clientX - r.left
      const sy = e.clientY - r.top
      const moved = Math.hypot(sx - downInfo.current.sx, sy - downInfo.current.sy) > 8
      if (moved && dist(chain.current, mouse.current) > 0.05 && downInfo.current.p === chain.current) {
        const a = chain.current
        const b = typedPoint(a, mouse.current, typed.current) ?? mouse.current
        if (commitWall(a, b)) {
          chain.current = b
          typed.current = ''
        }
      }
      downInfo.current = null
      redraw()
      return
    }
    if (S.tool === 'room' && roomDrag.current) {
      const { a, b } = roomDrag.current
      roomDrag.current = null
      const rect = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), d: Math.abs(b.y - a.y) }
      if (rect.w > 0.3 && rect.d > 0.3) {
        createRoom(rect, S.roomType, S.wallKind === 'external' ? 'external' : 'internal')
        S.set({ tool: 'select', hint: '' })
      } else S.set({ hint: '' })
      redraw()
      return
    }
    if (dragMode.current) {
      if (dragMode.current.moved) S.endGesture()
      dragMode.current = null
      guides.current = {}
      S.set({ dragging: false })
      redraw()
      return
    }
    if (boxSel.current) {
      const { a, b } = boxSel.current
      boxSel.current = null
      const x0 = Math.min(a.x, b.x)
      const x1 = Math.max(a.x, b.x)
      const y0 = Math.min(a.y, b.y)
      const y1 = Math.max(a.y, b.y)
      if (x1 - x0 > 0.1 || y1 - y0 > 0.1) {
        const ids: string[] = []
        for (const it of Object.values(S.doc.items)) if (it.x >= x0 && it.x <= x1 && it.z >= y0 && it.z <= y1) ids.push(it.id)
        for (const w of Object.values(S.doc.walls)) {
          const mid = { x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }
          if (mid.x >= x0 && mid.x <= x1 && mid.y >= y0 && mid.y <= y1) ids.push(w.id)
        }
        for (const r of Object.values(S.doc.rooms)) {
          if (r.x >= x0 && r.x + r.w <= x1 && r.y >= y0 && r.y + r.d <= y1) ids.push(r.id)
        }
        if (e.shiftKey || e.ctrlKey || e.metaKey) S.set({ selection: [...new Set([...S.selection, ...ids])] })
        else S.select(ids)
      }
      redraw()
    }
  }

  const resizeRoomTransient = (id: string, w: number, d: number) => resizeRoom(id, round(w), round(d))

  const onWheel = useCallback(
    (e: WheelEvent) => {
      e.preventDefault()
      const r = canvasRef.current!.getBoundingClientRect()
      const sx = e.clientX - r.left
      const sy = e.clientY - r.top
      const before = toWorld(sx, sy)
      const k = Math.exp(-e.deltaY * 0.0015)
      view.current.s = Math.min(400, Math.max(8, view.current.s * k))
      view.current.ox = sx - before.x * view.current.s
      view.current.oy = sy - before.y * view.current.s
      redraw()
    },
    [redraw], // eslint-disable-line react-hooks/exhaustive-deps
  )
  useEffect(() => {
    const c = canvasRef.current
    if (!c) return
    c.addEventListener('wheel', onWheel, { passive: false })
    return () => c.removeEventListener('wheel', onWheel)
  }, [onWheel])

  const zoomBy = (k: number) => {
    const { w, h } = size.current
    const before = toWorld(w / 2, h / 2)
    view.current.s = Math.min(400, Math.max(8, view.current.s * k))
    view.current.ox = w / 2 - before.x * view.current.s
    view.current.oy = h / 2 - before.y * view.current.s
    redraw()
  }

  // teclado: comprimento digitado, Esc, espaço (pan)
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      const S = useStore.getState()
      if (e.code === 'Space') spaceDown.current = true
      if (S.tool === 'wall' && chain.current) {
        if (/^[0-9.,]$/.test(e.key) || (e.key === 'm' && typed.current) || (e.key === 'c' && typed.current)) {
          typed.current += e.key
          e.preventDefault()
          redraw()
        } else if (e.key === 'Backspace' && typed.current) {
          typed.current = typed.current.slice(0, -1)
          e.preventDefault()
          redraw()
        } else if (e.key === 'Enter') {
          const a = chain.current
          const b = typedPoint(a, mouse.current, typed.current)
          if (b) {
            if (commitWall(a, b)) {
              chain.current = b
              typed.current = ''
            }
          } else if (typed.current) S.toast('Medida inválida. Use por exemplo 400 (cm) ou 4,5 m.', 'error')
          e.preventDefault()
          redraw()
        } else if (e.key === 'Escape') {
          finishChain()
        }
      } else if (e.key === 'Escape') {
        roomDrag.current = null
        boxSel.current = null
        if (S.tool !== 'select') S.set({ tool: 'select', hint: '', placeId: null })
        else S.select([])
        redraw()
      }
    }
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') spaceDown.current = false
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [redraw])

  // ao trocar de ferramenta, cancela a cadeia
  useEffect(() => {
    if (tool !== 'wall') {
      chain.current = null
      typed.current = ''
    }
    guides.current = {}
    roomDrag.current = null
    redraw()
  }, [tool, wallKind, redraw])

  const typedPreview = chain.current && typed.current ? typed.current : ''
  const _unused = [selection, doc, norm, wallNormalA, parseLength]
  void _unused

  return (
    <div ref={wrapRef} className="relative h-full w-full overflow-hidden bg-[#171b24]">
      <canvas
        ref={canvasRef}
        className="absolute inset-0 touch-none"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onContextMenu={(e) => e.preventDefault()}
        onDragOver={(e) => e.dataTransfer.types.includes('application/x-sa3d-item') && e.preventDefault()}
        onDrop={(e) => {
          const id = e.dataTransfer.getData('application/x-sa3d-item')
          if (!id) return
          e.preventDefault()
          const r = canvasRef.current!.getBoundingClientRect()
          const p = toWorld(e.clientX - r.left, e.clientY - r.top)
          placeItem(id, p.x, p.y)
        }}
        onDoubleClick={() => {
          if (useStore.getState().tool === 'wall') finishChain()
        }}
        style={{ cursor: tool === 'select' ? 'default' : 'crosshair' }}
      />
      <div className="pointer-events-none absolute left-3 top-3 rounded-md bg-black/40 px-2 py-1 text-[11px] uppercase tracking-wider text-white/60">Planta baixa · medidas em metros</div>
      {typedPreview && (
        <div className="pointer-events-none absolute left-1/2 top-14 -translate-x-1/2 rounded-lg border border-amber-400/60 bg-[#10141b]/95 px-4 py-2 font-mono text-lg text-amber-300 shadow-xl">
          {typedPreview} <span className="text-xs text-white/50">Enter para confirmar</span>
        </div>
      )}
      <div className="absolute bottom-3 right-3 flex flex-col gap-1.5">
        <button className="btn-icon" title="Aproximar" onClick={() => zoomBy(1.25)}>
          <ZoomIn size={16} />
        </button>
        <button className="btn-icon" title="Afastar" onClick={() => zoomBy(0.8)}>
          <ZoomOut size={16} />
        </button>
        <button className="btn-icon" title="Enquadrar tudo (F)" onClick={fit}>
          <Maximize2 size={16} />
        </button>
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ utilitários de desenho
function pointInPoly(p: Vec2, poly: Vec2[]) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]
    const b = poly[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

function hexA(hex: string, a: number) {
  const h = hex.replace('#', '')
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}

const shorten = (s: string, n: number) => (s.length > n && n > 3 ? s.slice(0, n - 1) + '…' : s)

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number) {
  ctx.font = '600 12px Inter, sans-serif'
  ctx.textAlign = 'center'
  const w = ctx.measureText(text).width + 12
  ctx.fillStyle = 'rgba(12,15,21,0.88)'
  ctx.beginPath()
  ctx.roundRect(x - w / 2, y - 11, w, 20, 5)
  ctx.fill()
  ctx.fillStyle = '#fff'
  ctx.fillText(text, x, y + 3)
}

function typedPoint(a: Vec2, cursor: Vec2, typed: string): Vec2 | null {
  if (!typed) return null
  const L = parseLength(typed)
  if (!L || L < 0.05) return null
  const dir = norm(sub(cursor, a))
  if (dist(cursor, a) < 1e-6) return { x: a.x + L, y: a.y }
  return { x: round(a.x + dir.x * L), y: round(a.y + dir.y * L) }
}

function drawGhostWall(ctx: CanvasRenderingContext2D, a: Vec2, b: Vec2, t: number, kind: 'external' | 'internal' | 'partition', v: View) {
  const A = { x: a.x * v.s + v.ox, y: a.y * v.s + v.oy }
  const B = { x: b.x * v.s + v.ox, y: b.y * v.s + v.oy }
  const L = dist(a, b)
  const d = norm(sub(b, a))
  const n = { x: -d.y, y: d.x }
  const ht = (t / 2) * v.s
  ctx.beginPath()
  ctx.moveTo(A.x + n.x * ht, A.y + n.y * ht)
  ctx.lineTo(B.x + n.x * ht, B.y + n.y * ht)
  ctx.lineTo(B.x - n.x * ht, B.y - n.y * ht)
  ctx.lineTo(A.x - n.x * ht, A.y - n.y * ht)
  ctx.closePath()
  ctx.fillStyle = hexA(WALL_COL[kind], 0.55)
  ctx.fill()
  ctx.strokeStyle = ACCENT
  ctx.lineWidth = 1.5
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(A.x, A.y, 4, 0, 7)
  ctx.fillStyle = ACCENT
  ctx.fill()
  const ang = Math.round((Math.atan2(b.y - a.y, b.x - a.x) / DEG + 360) % 360)
  label(ctx, `${fmtM(L)}  ·  ${ang}°`, (A.x + B.x) / 2 + n.x * (ht + 20), (A.y + B.y) / 2 + n.y * (ht + 20))
}

function drawDimLabel(ctx: CanvasRenderingContext2D, ts: (p: Vec2) => Vec2, wl: Wall, L: number, v: View) {
  const mid = { x: (wl.a.x + wl.b.x) / 2, y: (wl.a.y + wl.b.y) / 2 }
  const n = wallNormalA(wl)
  const off = wl.thickness / 2 + 14 / v.s
  const p = ts({ x: mid.x - n.x * off, y: mid.y - n.y * off })
  let ang = Math.atan2(wl.b.y - wl.a.y, wl.b.x - wl.a.x)
  if (ang > Math.PI / 2 || ang < -Math.PI / 2) ang += Math.PI
  ctx.save()
  ctx.translate(p.x, p.y)
  ctx.rotate(ang)
  ctx.fillStyle = 'rgba(255,255,255,0.78)'
  ctx.font = '10.5px Inter, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(fmtM(L), 0, 3)
  ctx.restore()
}

function drawOpening2D(ctx: CanvasRenderingContext2D, wl: Wall, o: import('../types').Opening, v: View, selected: boolean) {
  const dir = wallDir(wl)
  const n = wallNormalA(wl)
  const c = add(wl.a, mul(dir, o.offset))
  const ts = (p: Vec2) => ({ x: p.x * v.s + v.ox, y: p.y * v.s + v.oy })
  const hw = o.width / 2
  const ht = wl.thickness / 2
  const corners = [add(add(c, mul(dir, -hw)), mul(n, ht + 0.002)), add(add(c, mul(dir, hw)), mul(n, ht + 0.002)), add(add(c, mul(dir, hw)), mul(n, -ht - 0.002)), add(add(c, mul(dir, -hw)), mul(n, -ht - 0.002))].map(ts)
  ctx.beginPath()
  corners.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
  ctx.closePath()
  ctx.fillStyle = BG
  ctx.fill()
  ctx.lineWidth = selected ? 2.5 : 1.2
  ctx.strokeStyle = selected ? ACCENT : '#e7ebf2'
  if (o.type === 'window') {
    const l1 = [add(c, add(mul(dir, -hw), mul(n, ht * 0.5))), add(c, add(mul(dir, hw), mul(n, ht * 0.5)))].map(ts)
    const l2 = [add(c, add(mul(dir, -hw), mul(n, -ht * 0.5))), add(c, add(mul(dir, hw), mul(n, -ht * 0.5)))].map(ts)
    const l3 = [add(c, mul(dir, -hw)), add(c, mul(dir, hw))].map(ts)
    ctx.strokeStyle = selected ? ACCENT : '#7fd0ff'
    for (const l of [l1, l2, l3]) {
      ctx.beginPath()
      ctx.moveTo(l[0].x, l[0].y)
      ctx.lineTo(l[1].x, l[1].y)
      ctx.stroke()
    }
    ctx.strokeStyle = selected ? ACCENT : '#e7ebf2'
    ctx.beginPath()
    corners.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
    ctx.closePath()
    ctx.stroke()
    return
  }
  const style = OPENING_STYLE_BY_ID[o.style]
  const kind = style?.kind ?? 'swing'
  const side = o.swing
  if (kind === 'sliding' || kind === 'balcony') {
    const l = [add(c, add(mul(dir, -hw), mul(n, ht * 0.4))), add(c, add(mul(dir, hw * 0.1), mul(n, ht * 0.4)))].map(ts)
    ctx.strokeStyle = selected ? ACCENT : '#e0a458'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(l[0].x, l[0].y)
    ctx.lineTo(l[1].x, l[1].y)
    ctx.stroke()
    return
  }
  const leaves = kind === 'double' ? 2 : 1
  for (let i = 0; i < leaves; i++) {
    const lw = kind === 'double' ? hw : o.width
    const hingeDir = kind === 'double' ? (i === 0 ? -1 : 1) : o.hinge === 'left' ? -1 : 1
    const hinge = add(c, mul(dir, hingeDir * hw))
    const open = add(hinge, mul(n, side * lw))
    const closedEnd = add(hinge, mul(dir, -hingeDir * lw))
    const h2 = ts(hinge)
    const o2 = ts(open)
    ctx.strokeStyle = selected ? ACCENT : '#e7ebf2'
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.moveTo(h2.x, h2.y)
    ctx.lineTo(o2.x, o2.y)
    ctx.stroke()
    const a0 = Math.atan2(o2.y - h2.y, o2.x - h2.x)
    const ce = ts(closedEnd)
    const a1 = Math.atan2(ce.y - h2.y, ce.x - h2.x)
    ctx.strokeStyle = selected ? ACCENT : 'rgba(231,235,242,0.55)'
    ctx.lineWidth = 1
    ctx.beginPath()
    const rad = lw * v.s
    let diff = a1 - a0
    while (diff > Math.PI) diff -= Math.PI * 2
    while (diff < -Math.PI) diff += Math.PI * 2
    ctx.arc(h2.x, h2.y, rad, a0, a0 + diff, diff < 0)
    ctx.stroke()
  }
}

function drawScaleBar(ctx: CanvasRenderingContext2D, v: View, h: number) {
  const nice = [0.1, 0.25, 0.5, 1, 2, 5, 10]
  let m = 1
  for (const n of nice) {
    if (n * v.s >= 70) {
      m = n
      break
    }
    m = n
  }
  const px = m * v.s
  const x = 16
  const y = h - 22
  ctx.strokeStyle = '#d7dbe4'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(x, y - 5)
  ctx.lineTo(x, y)
  ctx.lineTo(x + px, y)
  ctx.lineTo(x + px, y - 5)
  ctx.stroke()
  ctx.fillStyle = '#d7dbe4'
  ctx.font = '11px Inter, sans-serif'
  ctx.textAlign = 'left'
  ctx.fillText(m >= 1 ? `${m} m` : `${Math.round(m * 100)} cm`, x, y - 9)
}
