import { HANDLES, handlePoint, startResize } from '../utils/resize'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DoorOpen, Eraser, Grid3x3, Magnet, Maximize2, MousePointer2, Minus, MoveHorizontal, MoveVertical, Pentagon, Ruler, ScanSearch, Slash, Square, SquareDashed, ZoomIn, ZoomOut } from 'lucide-react'
import { useStore } from '../store/useStore'
import type { Vec2, Wall } from '../types'
import {
  add, closestOnSegment, computeExtensions, cross, dist, fitOpening, fmtArea, fmtM, mul, norm, openingsOfWall, parseLength, round, snapTo, sub, wallDir, wallLength, wallNormalA, wallPolygon, bounds, DEG,
} from '../utils/geometry'
import { addDim, addWalls, applyMaterial, createPolygonRoom, createRoom, deleteEntities, detectRooms, moveEntities, moveOpening, moveWallEndpoint, placeOpening, resizeRoom } from '../store/actions'
import { CATALOG_BY_ID, OPENING_STYLE_BY_ID } from '../furniture/catalog'
import { itemCorners, itemOutline, snapItemPosition } from '../utils/placement'
import { placeItem } from '../scene/interaction'
import { ROOM_TYPES, openingDefaults } from '../store/defaults'
import { snapPlan, type SnapKind } from '../utils/snap'
import { polyArea, polyBBox, polyCentroid, polyPerimeter, roomPoly } from '../utils/poly'
import { fmtAreaU, fmtLen, toDisplay, unitLabel } from '../utils/units'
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

type Hit = { kind: 'opening' | 'item' | 'wall' | 'room' | 'dim'; id: string } | null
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
  ;(window as unknown as { __planView: unknown }).__planView = view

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
  const polyPts = useRef<Vec2[]>([]) // vértices do ambiente livre / polígono de medição
  const measureA = useRef<Vec2 | null>(null) // 1º ponto da medição de distância
  const areaDone = useRef<Vec2[] | null>(null) // polígono de área medido (fica visível)
  const snapKind = useRef<SnapKind>('free')

  const doc = useStore((s) => s.doc)
  const selection = useStore((s) => s.selection)
  const tool = useStore((s) => s.tool)
  const showGrid = useStore((s) => s.showGrid)
  const showDims = useStore((s) => s.showDims)
  const cameraCmd = useStore((s) => s.cameraCmd)
  const wallKind = useStore((s) => s.wallKind)
  const wallMode = useStore((s) => s.wallMode)
  const measureMode = useStore((s) => s.measureMode)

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
    (raw: Vec2, opts: { from?: Vec2 | null; shift?: boolean; alt?: boolean; ctrl?: boolean; noEnd?: boolean; mode?: 'free' | 'h' | 'v' | 'diag' } = {}): { p: Vec2; guides: Guides; endpoint: boolean; kind: SnapKind } => {
      const r = snapPlan(useStore.getState().doc, raw, { from: opts.from, shift: opts.shift, alt: opts.alt, precise: opts.ctrl, noEnd: opts.noEnd, mode: opts.mode, tol: 12 / view.current.s })
      snapKind.current = r.kind
      return r
    },
    [],
  )

  // ------------------------------------------------ hit test
  const hitTest = useCallback((p: Vec2, preferSelected = false): Hit => {
    const d = useStore.getState().doc
    const tol = 7 / view.current.s
    // cotas manuais
    for (const dm of Object.values(d.dims ?? {})) {
      const n = dimNormal(dm.a, dm.b)
      const a = { x: dm.a.x + n.x * dm.offset, y: dm.a.y + n.y * dm.offset }
      const b = { x: dm.b.x + n.x * dm.offset, y: dm.b.y + n.y * dm.offset }
      if (closestOnSegment(p, a, b).dist < tol) return { kind: 'dim', id: dm.id }
    }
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
      const cs = itemOutline(it)
      if (pointInPoly(p, cs)) return { kind: 'item', id: it.id }
    }
    let bestW: { id: string; dd: number } | null = null
    for (const w of Object.values(d.walls)) {
      const c = closestOnSegment(p, w.a, w.b)
      if (c.dist < w.thickness / 2 + tol && (!bestW || c.dist < bestW.dd)) bestW = { id: w.id, dd: c.dist }
    }
    if (bestW) return { kind: 'wall', id: bestW.id }
    for (const r of Object.values(d.rooms)) {
      if (pointInPoly(p, roomPoly(r))) return { kind: 'room', id: r.id }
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

    // ambientes (polígonos reais)
    for (const r of Object.values(D.rooms)) {
      const poly = roomPoly(r).map(toScreen)
      const path = () => {
        ctx.beginPath()
        poly.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
        ctx.closePath()
      }
      path()
      ctx.fillStyle = hexA(swatchColor(r.floor.id, r.floor.color), 0.35)
      ctx.fill()
      path()
      ctx.fillStyle = hexA(ROOM_TYPES[r.type].color, 0.1)
      ctx.fill()
      if (hover.current?.id === r.id && !sel.has(r.id)) {
        path()
        ctx.strokeStyle = 'rgba(255,255,255,0.35)'
        ctx.lineWidth = 1.5
        ctx.stroke()
      }
      if (sel.has(r.id)) {
        path()
        ctx.strokeStyle = ACCENT
        ctx.lineWidth = 2
        ctx.setLineDash([6, 4])
        ctx.stroke()
        ctx.setLineDash([])
        ctx.fillStyle = ACCENT
        if (r.poly) for (const p of poly) ctx.fillRect(p.x - 4, p.y - 4, 8, 8)
        else ctx.fillRect(poly[2].x - 6, poly[2].y - 6, 12, 12)
      }
    }
    ctx.setLineDash([6, 4])
    ctx.strokeStyle = TEAL
    ctx.lineWidth = 1.5
    for (const d of Object.values(D.dividers ?? {})) {
      const a = toScreen(d.a)
      const b = toScreen(d.b)
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
      ctx.stroke()
    }
    ctx.setLineDash([])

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
      const cs = itemOutline(it).map(toScreen)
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
    // alças e medidas do móvel selecionado (desenhadas por cima de tudo)
    const one = sel.size === 1 ? D.items[[...sel][0]] : undefined
    if (one && useStore.getState().tool === 'select') {
      for (const [hx, hz] of HANDLES) {
        const p = handlePoint(one, hx, hz)
        const q = toScreen({ x: p.x, y: p.z })
        ctx.fillStyle = hx && hz ? '#ffffff' : ACCENT
        ctx.strokeStyle = '#0e1117'
        ctx.lineWidth = 1
        ctx.fillRect(q.x - 4, q.y - 4, 8, 8)
        ctx.strokeRect(q.x - 4, q.y - 4, 8, 8)
      }
      const c = toScreen({ x: one.x, y: one.z })
      const label = `${Math.round(one.w * 100)} × ${Math.round(one.d * 100)} cm`
      ctx.font = '600 11px Inter, sans-serif'
      ctx.textAlign = 'center'
      const tw = ctx.measureText(label).width + 10
      const top = c.y - (Math.max(one.w, one.d) * v.s) / 2 - 22
      ctx.fillStyle = 'rgba(0,0,0,0.8)'
      ctx.fillRect(c.x - tw / 2, top, tw, 16)
      ctx.fillStyle = '#fff'
      ctx.fillText(label, c.x, top + 12)
    }
    // rótulos de ambientes
    for (const r of Object.values(D.rooms)) {
      const rp = roomPoly(r)
      const bb = polyBBox(rp)
      if (bb.w * v.s < 60 || bb.d * v.s < 40) continue
      const cen = r.poly ? polyCentroid(rp) : { x: r.x + r.w / 2, y: r.y + r.d / 2 }
      const c = toScreen(cen)
      const big = bb.d * v.s > 120
      const off = big ? 28 : 0
      ctx.textAlign = 'center'
      ctx.fillStyle = 'rgba(255,255,255,0.95)'
      ctx.font = '600 13px Inter, sans-serif'
      ctx.shadowColor = 'rgba(0,0,0,0.8)'
      ctx.shadowBlur = 4
      ctx.fillText(r.name, c.x, c.y - 14 - off)
      ctx.font = '11px Inter, sans-serif'
      ctx.fillStyle = TEAL
      const area = r.poly ? polyArea(rp) : r.w * r.d
      ctx.fillText(r.poly ? `${fmtLen(bb.w)} × ${fmtLen(bb.d)} (caixa)` : `${fmtLen(r.w)} × ${fmtLen(r.d)}`, c.x, c.y + 2 - off)
      ctx.fillStyle = 'rgba(255,255,255,0.75)'
      ctx.fillText(`${fmtAreaU(area)}  ·  perím. ${fmtLen(r.poly ? polyPerimeter(rp) : 2 * (r.w + r.d))}`, c.x, c.y + 16 - off)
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
      // cota total da construção (linhas de extensão + marcadores)
      const wl = Object.values(D.walls)
      if (wl.length) {
        const bb = bounds(wl.flatMap((q) => [q.a, q.b]))
        const mx = Math.max(...wl.map((q) => q.thickness)) / 2
        const o = 0.9
        if (bb.maxX - bb.minX > 0.3) drawDimLine(ctx, { x: bb.minX - mx, y: bb.maxY + mx }, { x: bb.maxX + mx, y: bb.maxY + mx }, { x: 0, y: 1 }, o, v, undefined, '#9fb0c8')
        if (bb.maxY - bb.minY > 0.3) drawDimLine(ctx, { x: bb.maxX + mx, y: bb.minY - mx }, { x: bb.maxX + mx, y: bb.maxY + mx }, { x: 1, y: 0 }, o, v, undefined, '#9fb0c8')
      }
    }
    // parede selecionada: linha de cota completa
    for (const id of S.selection) {
      const wl = D.walls[id]
      if (!wl) continue
      const n = wallNormalA(wl)
      drawDimLine(ctx, wl.a, wl.b, { x: -n.x, y: -n.y }, wl.thickness / 2 + 0.35, v, undefined, ACCENT)
    }
    // cotas manuais (ferramenta Medir)
    for (const dm of Object.values(D.dims ?? {})) {
      const n = dimNormal(dm.a, dm.b)
      drawDimLine(ctx, dm.a, dm.b, n, dm.offset, v, undefined, sel.has(dm.id) ? ACCENT : hover.current?.id === dm.id ? '#fff' : TEAL)
    }
    if (areaDone.current && areaDone.current.length >= 3) drawAreaPoly(ctx, areaDone.current, v, true)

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
      const stl0 = OPENING_STYLE_BY_ID[stId]
      const stl = stl0 ? { ...stl0, width: openingDefaults(stId, D.settings).width } : stl0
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
        label(ctx, fmtLen(stl.width), mid.x, mid.y - 18)
      }
    }
    if (T === 'polyroom') {
      const pts = polyPts.current
      const col = ROOM_TYPES[S.roomType].color
      const all = pts.length ? [...pts, typedPoint(pts[pts.length - 1], m, typed.current) ?? m] : []
      if (all.length) {
        const sp = all.map(toScreen)
        ctx.beginPath()
        sp.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
        if (all.length >= 3) ctx.closePath()
        ctx.fillStyle = hexA(col, 0.2)
        if (all.length >= 3) ctx.fill()
        ctx.strokeStyle = col
        ctx.lineWidth = 2
        ctx.stroke()
        for (let i = 0; i < all.length - 1; i++) {
          const mid = { x: (sp[i].x + sp[i + 1].x) / 2, y: (sp[i].y + sp[i + 1].y) / 2 }
          label(ctx, fmtLen(dist(all[i], all[i + 1])), mid.x, mid.y - 12)
        }
        for (const p of sp.slice(0, -1)) {
          ctx.fillStyle = col
          ctx.fillRect(p.x - 4, p.y - 4, 8, 8)
        }
        if (all.length >= 4) label(ctx, `${fmtAreaU(polyArea(all))}  ·  perím. ${fmtLen(polyPerimeter(all))}`, sp[sp.length - 1].x, sp[sp.length - 1].y + 24)
      } else {
        const s2 = toScreen(m)
        ctx.strokeStyle = col
        ctx.beginPath()
        ctx.arc(s2.x, s2.y, 5, 0, 7)
        ctx.stroke()
      }
    }
    if (T === 'measure') {
      if (S.measureMode === 'distance') {
        if (measureA.current) {
          const a = measureA.current
          const b = typedPoint(a, m, typed.current) ?? m
          const n = dimNormal(a, b)
          drawDimLine(ctx, a, b, n, 0.4, v, undefined, ACCENT)
          const dx = Math.abs(b.x - a.x)
          const dy = Math.abs(b.y - a.y)
          const sb = toScreen(b)
          label(ctx, `Δx ${fmtLen(dx)}  ·  Δy ${fmtLen(dy)}`, sb.x, sb.y + 24)
        }
      } else if (polyPts.current.length) {
        drawAreaPoly(ctx, [...polyPts.current, m], v, false)
      }
    }
    if (T === 'place' && S.placeId) {
      const cat = CATALOG_BY_ID[S.placeId] ?? (CUSTOM[customId(S.placeId)] ? { ...CUSTOM[customId(S.placeId)], id: S.placeId } : undefined)
      if (cat) {
        const ghost = { catalogId: cat.id, x: m.x, z: m.y, rot: 0, w: cat.w, d: cat.d, h: cat.h } as any
        const p = snapItemPosition(D, ghost, m.x, m.y, false)
        const cs = itemOutline({ ...ghost, x: p.x, z: p.z, rot: p.rot }).map(toScreen)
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
    // indicador de snap
    if (['wall', 'room', 'polyroom', 'measure'].includes(T) && snapKind.current !== 'free') {
      const q = toScreen(m)
      ctx.lineWidth = 2
      ctx.strokeStyle = snapKind.current === 'endpoint' ? '#ff7a59' : snapKind.current === 'mid' ? '#7ad0ff' : snapKind.current === 'body' ? '#c59bff' : TEAL
      ctx.beginPath()
      if (snapKind.current === 'endpoint') ctx.strokeRect(q.x - 6, q.y - 6, 12, 12)
      else if (snapKind.current === 'mid') {
        ctx.moveTo(q.x, q.y - 7)
        ctx.lineTo(q.x + 7, q.y + 6)
        ctx.lineTo(q.x - 7, q.y + 6)
        ctx.closePath()
        ctx.stroke()
      } else if (snapKind.current === 'body') {
        ctx.moveTo(q.x - 6, q.y - 6)
        ctx.lineTo(q.x + 6, q.y + 6)
        ctx.moveTo(q.x + 6, q.y - 6)
        ctx.lineTo(q.x - 6, q.y + 6)
        ctx.stroke()
      } else {
        ctx.arc(q.x, q.y, 3.5, 0, 7)
        ctx.stroke()
      }
    }
    // barra de escala
    drawScaleBar(ctx, v, h)
    if (D.settings.showRulers) drawRulers(ctx, v, w, h, mouse.current)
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

  const closePolyRoom = () => {
    const S = useStore.getState()
    const pts = polyPts.current
    if (pts.length < 3) {
      S.toast('Defina pelo menos 3 vértices.', 'error')
      return
    }
    const id = createPolygonRoom(pts, S.roomType, S.wallKind === 'external' ? 'external' : 'internal')
    polyPts.current = []
    typed.current = ''
    S.set({ hint: '' })
    if (id) S.set({ tool: 'select', selection: [id] })
    redraw()
  }
  const closeMeasureArea = () => {
    const S = useStore.getState()
    const pts = polyPts.current
    if (pts.length < 3) {
      S.toast('Defina pelo menos 3 pontos.', 'error')
      return
    }
    areaDone.current = [...pts]
    polyPts.current = []
    S.toast(`Área: ${fmtAreaU(polyArea(pts))} · Perímetro: ${fmtLen(polyPerimeter(pts))}`, 'info')
    S.set({ hint: '' })
    redraw()
  }
  const resetTools = () => {
    polyPts.current = []
    measureA.current = null
    typed.current = ''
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

    if (T === 'polyroom') {
      const sp = snapPoint(raw, { from: polyPts.current.length ? polyPts.current[polyPts.current.length - 1] : null, shift: e.shiftKey, alt, ctrl: e.ctrlKey })
      const pts = polyPts.current
      const p = typedPoint(pts[pts.length - 1] ?? sp.p, sp.p, typed.current) ?? sp.p
      typed.current = ''
      if (pts.length >= 3 && dist(p, pts[0]) < 12 / view.current.s) closePolyRoom()
      else if (!pts.length || dist(p, pts[pts.length - 1]) > 0.02) {
        pts.push(p)
        S.set({ hint: 'Clique para os próximos vértices. Clique no 1º ponto, duplo clique ou Enter fecha o ambiente. Backspace remove o último vértice. Esc cancela.' })
      }
      redraw()
      return
    }
    if (T === 'measure') {
      const sp = snapPoint(raw, { alt, ctrl: e.ctrlKey })
      if (S.measureMode === 'distance') {
        if (!measureA.current) {
          measureA.current = sp.p
          S.set({ hint: 'Clique no segundo ponto (ou digite a distância e Enter). A cota fica salva no projeto.' })
        } else {
          const b = typedPoint(measureA.current, sp.p, typed.current) ?? sp.p
          typed.current = ''
          if (addDim(measureA.current, b)) S.toast(`Distância: ${fmtLen(dist(measureA.current, b))}`, 'info')
          measureA.current = null
          S.set({ hint: '' })
        }
      } else {
        areaDone.current = null
        const pts = polyPts.current
        if (pts.length >= 3 && dist(sp.p, pts[0]) < 12 / view.current.s) closeMeasureArea()
        else if (!pts.length || dist(sp.p, pts[pts.length - 1]) > 0.02) pts.push(sp.p)
        S.set({ hint: 'Clique nos vértices da área; clique no 1º ponto, duplo clique ou Enter para calcular área e perímetro.' })
      }
      redraw()
      return
    }
    if (T === 'wall') {
      const sp = snapPoint(raw, { from: chain.current, shift: e.shiftKey, alt, ctrl: e.ctrlKey, mode: S.wallMode })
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
      const sp = snapPoint(raw, { alt, ctrl: e.ctrlKey, noEnd: true })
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
    // alças de tamanho do móvel selecionado
    if (S.selection.length === 1 && S.doc.items[S.selection[0]] && !(e.shiftKey || e.ctrlKey || e.metaKey)) {
      const it = S.doc.items[S.selection[0]]
      // em itens pequenos na tela a área de toque encolhe, para o meio continuar movendo
      const reach = Math.min(9, (Math.min(it.w, it.d) * view.current.s) / 3.5) / view.current.s
      const h = HANDLES.find(([hx, hz]) => {
        const p = handlePoint(it, hx, hz)
        return dist(raw, { x: p.x, y: p.z }) < Math.max(reach, 4 / view.current.s)
      })
      if (h) {
        canvasRef.current?.releasePointerCapture(e.pointerId)
        startResize(it.id, h[0], h[1], e.clientX, e.clientY, (cx, cy) => {
          const r = rectOf()
          const w = toWorld(cx - r.left, cy - r.top)
          return { x: w.x, z: w.y }
        })
        return
      }
    }
    // alça de redimensionar ambiente
    for (const id of S.selection) {
      const rm = S.doc.rooms[id]
      if (!rm || rm.poly) continue
      if (dist(raw, { x: rm.x + rm.w, y: rm.y + rm.d }) < 10 / view.current.s) {
        dragMode.current = { type: 'roomResize', ids: [id], base: S.doc, start: raw, moved: false }
        S.set({ dragging: true })
        return
      }
    }
    if (hit) {
      const additive = e.shiftKey || e.ctrlKey || e.metaKey
      if (additive) {
        // Ctrl/Shift só altera a seleção; não inicia arraste (evita mover outros objetos sem querer)
        S.select([hit.id], true)
        redraw()
        return
      }
      const grouped = hit.kind === 'item' && S.groupMove && S.selection.length > 1 && S.selection.includes(hit.id)
      if (hit.kind === 'item' && !grouped) {
        // arraste de um móvel move SOMENTE ele
        if (!(S.selection.length === 1 && S.selection[0] === hit.id)) S.select([hit.id])
      } else if (!S.selection.includes(hit.id)) S.select([hit.id])
      let ids = useStore.getState().selection
      if (hit.kind === 'item' && grouped) ids = ids.filter((i) => !!S.doc.items[i])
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
      const sp = snapPoint(raw, { from: chain.current, shift: e.shiftKey, alt, ctrl: e.ctrlKey, mode: S.wallMode })
      mouse.current = sp.p
      guides.current = sp.guides
      redraw()
      return
    }
    if (T === 'polyroom' || T === 'measure') {
      const from = T === 'polyroom' ? polyPts.current[polyPts.current.length - 1] ?? null : S.measureMode === 'distance' ? measureA.current : polyPts.current[polyPts.current.length - 1] ?? null
      const sp = snapPoint(raw, { from: T === 'polyroom' ? from : null, shift: e.shiftKey, alt, ctrl: e.ctrlKey })
      mouse.current = sp.p
      guides.current = sp.guides
      redraw()
      return
    }
    if (T === 'room') {
      const sp = snapPoint(raw, { alt, ctrl: e.ctrlKey, noEnd: true })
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
        const sp = snapPoint(raw, { from: dm.base.walls[dm.wallId][dm.end === 'a' ? 'b' : 'a'], shift: e.shiftKey, alt, ctrl: e.ctrlKey })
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
    snapKind.current = 'free'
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
      const anchor: Vec2 | null = S.tool === 'wall' ? chain.current : S.tool === 'polyroom' ? polyPts.current[polyPts.current.length - 1] ?? null : S.tool === 'measure' && S.measureMode === 'distance' ? measureA.current : null
      const multi = (S.tool === 'polyroom' || (S.tool === 'measure' && S.measureMode === 'area')) && polyPts.current.length > 0
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (anchor || multi) {
        if (anchor && (/^[0-9.,]$/.test(e.key) || (e.key === 'm' && typed.current) || (e.key === 'c' && typed.current))) {
          typed.current += e.key
          e.preventDefault()
          redraw()
        } else if (e.key === 'Backspace' && typed.current) {
          typed.current = typed.current.slice(0, -1)
          e.preventDefault()
          redraw()
        } else if (e.key === 'Backspace' && multi) {
          polyPts.current.pop()
          e.preventDefault()
          redraw()
        } else if (e.key === 'Enter') {
          e.preventDefault()
          if (S.tool === 'wall' && anchor) {
            const b = typedPoint(anchor, mouse.current, typed.current)
            if (b) {
              if (commitWall(anchor, b)) {
                chain.current = b
                typed.current = ''
              }
            } else if (typed.current) S.toast('Medida inválida. Use por exemplo 450 (cm) ou 4,5 m.', 'error')
          } else if (S.tool === 'polyroom') {
            const b = anchor ? typedPoint(anchor, mouse.current, typed.current) : null
            if (b) {
              polyPts.current.push(b)
              typed.current = ''
            } else closePolyRoom()
          } else if (S.tool === 'measure' && S.measureMode === 'distance' && anchor) {
            const b = typedPoint(anchor, mouse.current, typed.current) ?? mouse.current
            if (addDim(anchor, b)) S.toast(`Distância: ${fmtLen(dist(anchor, b))}`, 'info')
            measureA.current = null
            typed.current = ''
          } else if (S.tool === 'measure') closeMeasureArea()
          redraw()
        } else if (e.key === 'Escape') {
          if (S.tool === 'wall') finishChain()
          else {
            resetTools()
            S.set({ hint: '' })
            redraw()
          }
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
    resetTools()
    areaDone.current = null
    snapKind.current = 'free'
    guides.current = {}
    roomDrag.current = null
    redraw()
  }, [tool, wallKind, wallMode, measureMode, redraw])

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
          const t = useStore.getState().tool
          if (t === 'wall') finishChain()
          else if (t === 'polyroom') closePolyRoom()
          else if (t === 'measure' && useStore.getState().measureMode === 'area') closeMeasureArea()
        }}
        style={{ cursor: tool === 'select' ? 'default' : 'crosshair' }}
      />
      <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-md bg-black/40 px-2 py-1 text-[11px] uppercase tracking-wider text-white/60">Planta · {unitLabel() === 'cm' ? 'centímetros' : 'metros'} · X {fmtLen(mouse.current.x)}  Y {fmtLen(mouse.current.y)}</div>
      {typedPreview && (
        <div className="pointer-events-none absolute left-1/2 top-14 -translate-x-1/2 rounded-lg border border-amber-400/60 bg-[#10141b]/95 px-4 py-2 font-mono text-lg text-amber-300 shadow-xl">
          {typedPreview} <span className="text-xs text-white/50">Enter para confirmar</span>
        </div>
      )}
      <PlanToolbar />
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
  ctx.fillText(unitLabel() === 'cm' ? `${Math.round(m * 100)} cm` : m >= 1 ? `${m} m` : `${Math.round(m * 100)} cm`, x, y - 9)
}

// ------------------------------------------------------------------ barra de ferramentas flutuante
function PlanToolbar() {
  const tool = useStore((s) => s.tool)
  const wallMode = useStore((s) => s.wallMode)
  const wallKind = useStore((s) => s.wallKind)
  const measureMode = useStore((s) => s.measureMode)
  const settings = useStore((s) => s.doc.settings)
  const showDims = useStore((s) => s.showDims)
  const showGrid = useStore((s) => s.showGrid)
  const set = useStore((s) => s.set)
  const setSettings = (p: Partial<typeof settings>) => useStore.getState().mutate((d) => ({ ...d, settings: { ...d.settings, ...p } }))
  type B = { id: string; title: string; icon: React.ReactNode; active: boolean; on: () => void }
  const wall = (mode: 'free' | 'h' | 'v' | 'diag', kind: 'external' | 'internal' | 'partition' = wallKind) => () => set({ tool: 'wall', wallMode: mode, wallKind: kind, hint: '' })
  const groups: B[][] = [
    [
      { id: 'select', title: 'Selecionar (V)', icon: <MousePointer2 size={16} />, active: tool === 'select', on: () => set({ tool: 'select', hint: '' }) },
      { id: 'erase', title: 'Apagar (E)', icon: <Eraser size={16} />, active: tool === 'erase', on: () => set({ tool: 'erase', hint: '' }) },
    ],
    [
      { id: 'wall', title: 'Parede livre (W)', icon: <Minus size={16} />, active: tool === 'wall' && wallMode === 'free' && wallKind !== 'partition', on: wall('free', wallKind === 'partition' ? 'internal' : wallKind) },
      { id: 'wallh', title: 'Parede horizontal (H)', icon: <MoveHorizontal size={16} />, active: tool === 'wall' && wallMode === 'h', on: wall('h') },
      { id: 'wallv', title: 'Parede vertical (U)', icon: <MoveVertical size={16} />, active: tool === 'wall' && wallMode === 'v', on: wall('v') },
      { id: 'walld', title: 'Parede diagonal 45° (L)', icon: <Slash size={16} />, active: tool === 'wall' && wallMode === 'diag', on: wall('diag') },
      { id: 'part', title: 'Divisória (P)', icon: <SquareDashed size={16} />, active: tool === 'wall' && wallKind === 'partition', on: wall('free', 'partition') },
    ],
    [
      { id: 'room', title: 'Ambiente retangular (R)', icon: <Square size={16} />, active: tool === 'room', on: () => set({ tool: 'room', hint: '' }) },
      { id: 'poly', title: 'Ambiente de forma livre (A)', icon: <Pentagon size={16} />, active: tool === 'polyroom', on: () => set({ tool: 'polyroom', hint: '' }) },
      { id: 'detect', title: 'Detectar ambientes fechados pelas paredes', icon: <ScanSearch size={16} />, active: false, on: () => detectRooms() },
    ],
    [
      { id: 'door', title: 'Porta (D)', icon: <DoorOpen size={16} />, active: tool === 'door', on: () => set({ tool: 'door', hint: '' }) },
      { id: 'win', title: 'Janela (J)', icon: <span className="text-[11px] font-bold">▭</span>, active: tool === 'window', on: () => set({ tool: 'window', hint: '' }) },
      { id: 'measure', title: 'Medir (M) — distância; clique de novo para alternar para área', icon: <Ruler size={16} />, active: tool === 'measure', on: () => (tool === 'measure' ? set({ measureMode: measureMode === 'distance' ? 'area' : 'distance', hint: '' }) : set({ tool: 'measure', hint: '' })) },
    ],
    [
      { id: 'snap', title: 'Snap à grade (S)', icon: <Magnet size={16} />, active: settings.snap, on: () => setSettings({ snap: !settings.snap }) },
      { id: 'snapgeo', title: 'Snap geométrico: pontas, pontos médios, alinhamentos', icon: <span className="text-[10px] font-bold">◇</span>, active: settings.snapGeo, on: () => setSettings({ snapGeo: !settings.snapGeo, snapObjects: !settings.snapGeo }) },
      { id: 'grid', title: 'Grade (G)', icon: <Grid3x3 size={16} />, active: showGrid, on: () => set({ showGrid: !showGrid }) },
      { id: 'dims', title: 'Cotas', icon: <span className="text-[10px] font-bold">↔</span>, active: showDims, on: () => set({ showDims: !showDims }) },
      { id: 'ruler', title: 'Réguas', icon: <span className="text-[10px] font-bold">┗</span>, active: settings.showRulers, on: () => setSettings({ showRulers: !settings.showRulers }) },
    ],
  ]
  const sub =
    tool === 'wall'
      ? `Parede ${{ free: 'livre', h: 'horizontal', v: 'vertical', diag: 'diagonal 45°' }[wallMode]}${wallKind === 'partition' ? ' (divisória)' : ''}`
      : tool === 'measure'
        ? measureMode === 'distance'
          ? 'Medir distância (clique 2 pontos)'
          : 'Medir área e perímetro'
        : ''
  return (
    <div className="pointer-events-none absolute left-1/2 top-7 flex -translate-x-1/2 flex-col items-center gap-1">
      <div className="pointer-events-auto flex items-center gap-1 rounded-xl border border-white/10 bg-[#10141b]/92 p-1 shadow-xl backdrop-blur" data-testid="plan-toolbar">
        {groups.map((g, gi) => (
          <div key={gi} className={`flex items-center gap-0.5 ${gi ? 'border-l border-white/10 pl-1' : ''}`}>
            {g.map((b) => (
              <button key={b.id} data-testid={`pt-${b.id}`} title={b.title} onClick={b.on} className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${b.active ? 'bg-amber-400/90 text-black' : 'text-white/75 hover:bg-white/10'}`}>
                {b.icon}
              </button>
            ))}
          </div>
        ))}
      </div>
      {sub && <div className="rounded-md bg-black/50 px-2 py-0.5 text-[11px] text-amber-300">{sub}</div>}
    </div>
  )
}

// ------------------------------------------------------------------ cotas, réguas e medições
const dimNormal = (a: Vec2, b: Vec2): Vec2 => {
  const d = norm(sub(b, a))
  return { x: -d.y, y: d.x }
}

/** Linha de cota: linhas de extensão, linha principal, marcadores oblíquos e valor com unidade. */
function drawDimLine(ctx: CanvasRenderingContext2D, a: Vec2, b: Vec2, n: Vec2, off: number, v: View, text: string | undefined, col: string) {
  const ts = (p: Vec2) => ({ x: p.x * v.s + v.ox, y: p.y * v.s + v.oy })
  const A = ts(a)
  const B = ts(b)
  const A2 = ts({ x: a.x + n.x * off, y: a.y + n.y * off })
  const B2 = ts({ x: b.x + n.x * off, y: b.y + n.y * off })
  const over = 0.08 * v.s
  const gap = 0.05 * v.s
  const ext = (P: { x: number; y: number }, P2: { x: number; y: number }) => {
    const dx = P2.x - P.x
    const dy = P2.y - P.y
    const L = Math.hypot(dx, dy) || 1
    ctx.moveTo(P.x + (dx / L) * gap, P.y + (dy / L) * gap)
    ctx.lineTo(P2.x + (dx / L) * over, P2.y + (dy / L) * over)
  }
  ctx.save()
  ctx.strokeStyle = col
  ctx.fillStyle = col
  ctx.lineWidth = 1
  ctx.beginPath()
  ext(A, A2)
  ext(B, B2)
  ctx.moveTo(A2.x, A2.y)
  ctx.lineTo(B2.x, B2.y)
  const ang = Math.atan2(B2.y - A2.y, B2.x - A2.x)
  for (const P of [A2, B2]) {
    const k = 5
    ctx.moveTo(P.x - Math.cos(ang + Math.PI / 4) * k, P.y - Math.sin(ang + Math.PI / 4) * k)
    ctx.lineTo(P.x + Math.cos(ang + Math.PI / 4) * k, P.y + Math.sin(ang + Math.PI / 4) * k)
  }
  ctx.stroke()
  const mx = (A2.x + B2.x) / 2
  const my = (A2.y + B2.y) / 2
  let ta = ang
  if (ta > Math.PI / 2 || ta < -Math.PI / 2) ta += Math.PI
  ctx.translate(mx, my)
  ctx.rotate(ta)
  ctx.font = '600 11px Inter, sans-serif'
  ctx.textAlign = 'center'
  const t = text ?? fmtLen(dist(a, b))
  const tw = ctx.measureText(t).width + 8
  ctx.fillStyle = 'rgba(16,20,27,0.85)'
  ctx.fillRect(-tw / 2, -8, tw, 15)
  ctx.fillStyle = col
  ctx.fillText(t, 0, 3)
  ctx.restore()
}

function drawAreaPoly(ctx: CanvasRenderingContext2D, pts: Vec2[], v: View, done: boolean) {
  if (!pts.length) return
  const sp = pts.map((p) => ({ x: p.x * v.s + v.ox, y: p.y * v.s + v.oy }))
  ctx.save()
  ctx.beginPath()
  sp.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
  if (pts.length >= 3) ctx.closePath()
  ctx.fillStyle = 'rgba(224,164,88,0.18)'
  if (pts.length >= 3) ctx.fill()
  ctx.strokeStyle = ACCENT
  ctx.lineWidth = 2
  ctx.setLineDash(done ? [] : [6, 4])
  ctx.stroke()
  ctx.setLineDash([])
  for (const p of sp) ctx.fillRect(p.x - 3, p.y - 3, 6, 6)
  ctx.restore()
  for (let i = 0; i < pts.length - 1 + (done ? 1 : 0); i++) {
    const a = sp[i]
    const b = sp[(i + 1) % sp.length]
    label(ctx, fmtLen(dist(pts[i], pts[(i + 1) % pts.length])), (a.x + b.x) / 2, (a.y + b.y) / 2 - 12)
  }
  if (pts.length >= 3) {
    const c = polyCentroid(pts)
    label(ctx, `Área ${fmtAreaU(polyArea(pts))} · Perím. ${fmtLen(polyPerimeter(pts))}`, c.x * v.s + v.ox, c.y * v.s + v.oy)
  }
}

function drawRulers(ctx: CanvasRenderingContext2D, v: View, w: number, h: number, cursor: Vec2) {
  const R = 20
  const steps = [0.01, 0.02, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 50]
  const major = steps.find((s) => s * v.s >= 60) ?? 50
  const div = ({ 0.02: 2, 0.05: 5, 0.25: 5, 0.5: 5, 2: 4, 5: 5, 20: 4, 50: 5 } as Record<number, number>)[major] ?? 10
  const minor = major / div
  ctx.save()
  ctx.fillStyle = 'rgba(16,20,27,0.96)'
  ctx.fillRect(0, 0, w, R)
  ctx.fillRect(0, 0, R, h)
  ctx.strokeStyle = '#3b4560'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(0, R + 0.5)
  ctx.lineTo(w, R + 0.5)
  ctx.moveTo(R + 0.5, 0)
  ctx.lineTo(R + 0.5, h)
  ctx.stroke()
  ctx.fillStyle = '#9aa6bd'
  ctx.font = '9.5px Inter, sans-serif'
  const decimals = unitLabel() === 'cm' ? (major < 0.01 ? 1 : 0) : major < 0.1 ? 2 : major < 1 ? 2 : 0
  const lab = (m: number) => (toDisplay(m)).toFixed(decimals).replace('.', ',')
  const x0 = Math.floor((-v.ox / v.s) / minor) * minor
  const x1 = (w - v.ox) / v.s
  ctx.beginPath()
  ctx.textAlign = 'left'
  for (let x = x0; x <= x1; x += minor) {
    const sx = Math.round(x * v.s + v.ox) + 0.5
    if (sx < R) continue
    const isMajor = Math.abs(x / major - Math.round(x / major)) < 1e-6
    ctx.moveTo(sx, R)
    ctx.lineTo(sx, isMajor ? 4 : R - 5)
    if (isMajor) ctx.fillText(lab(x), sx + 3, 11)
  }
  const y0 = Math.floor((-v.oy / v.s) / minor) * minor
  const y1 = (h - v.oy) / v.s
  for (let y = y0; y <= y1; y += minor) {
    const sy = Math.round(y * v.s + v.oy) + 0.5
    if (sy < R) continue
    const isMajor = Math.abs(y / major - Math.round(y / major)) < 1e-6
    ctx.moveTo(R, sy)
    ctx.lineTo(isMajor ? 4 : R - 5, sy)
    if (isMajor) {
      ctx.save()
      ctx.translate(11, sy - 3)
      ctx.rotate(-Math.PI / 2)
      ctx.fillText(lab(y), 0, 0)
      ctx.restore()
    }
  }
  ctx.strokeStyle = '#6b7792'
  ctx.stroke()
  // marcador do cursor
  const cx = cursor.x * v.s + v.ox
  const cy = cursor.y * v.s + v.oy
  ctx.fillStyle = ACCENT
  ctx.fillRect(cx - 0.5, 0, 1.5, R)
  ctx.fillRect(0, cy - 0.5, R, 1.5)
  ctx.fillStyle = '#10141b'
  ctx.fillRect(0, 0, R, R)
  ctx.fillStyle = '#9aa6bd'
  ctx.textAlign = 'center'
  ctx.fillText(unitLabel(), R / 2, 13)
  ctx.restore()
}
