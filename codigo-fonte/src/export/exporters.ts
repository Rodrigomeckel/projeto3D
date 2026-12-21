import { packModels, unpackModels } from '../furniture/custom'
import { withConnections } from '../utils/connections'
import * as THREE from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { jsPDF } from 'jspdf'
import type { ProjectDoc } from '../types'
import { useStore } from '../store/useStore'
import { captureImage, sceneApi } from '../scene/sceneApi'
import { migrateDoc } from '../projects/migrate'
import { saveProject } from '../projects/db'
import { openDoc } from '../projects/session'
import { uid } from '../utils/id'
import { polyCentroid, roomPoly } from '../utils/poly'
import { bounds, computeExtensions, fmtArea, fmtM, roomArea, roomPerimeter, wallLength, wallPolygon, wallDir, wallNormalA, add, mul } from '../utils/geometry'
import { OPENING_STYLE_BY_ID } from '../furniture/catalog'

const safeName = (s: string) => s.replace(/[^\p{L}\p{N} ._-]/gu, '').trim().replace(/\s+/g, '-') || 'projeto'

export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export function exportJSON(doc: ProjectDoc) {
  const blob = new Blob([JSON.stringify({ ...withConnections(doc), updatedAt: Date.now(), models: packModels(Object.values(doc.items).map((i) => i.catalogId)) }, null, 2)], { type: 'application/json' })
  download(blob, `${safeName(doc.name)}.studioarch.json`)
}

export async function importJSONFile(file: File) {
  const S = useStore.getState()
  try {
    const text = await file.text()
    const raw = JSON.parse(text)
    const doc = migrateDoc(raw)
    const restored = await unpackModels((raw as { models?: unknown }).models)
    // novo id: nunca sobrescreve um projeto existente
    const imported: ProjectDoc = { ...doc, id: uid('proj'), name: doc.name + ' (importado)', updatedAt: Date.now() }
    await saveProject(imported)
    openDoc(imported)
    S.toast(`Projeto "${doc.name}" importado${restored ? ` (${restored} modelo(s) 3D restaurado(s))` : ''}.`, 'success')
  } catch (e) {
    const msg = e instanceof SyntaxError ? 'O arquivo não é um JSON válido.' : e instanceof Error ? e.message : 'Falha ao importar.'
    S.toast(msg, 'error')
  }
}

export function exportPNG(name: string, scale = 2) {
  const url = captureImage(scale)
  if (!url) {
    useStore.getState().toast('A cena 3D não está disponível. Volte para a visualização 3D e tente novamente.', 'error')
    return
  }
  fetch(url)
    .then((r) => r.blob())
    .then((b) => download(b, `${safeName(name)}.png`))
}

export function exportGLB(name: string, ascii = false) {
  const root = sceneApi.modelRoot
  const S = useStore.getState()
  if (!root) {
    S.toast('A cena 3D não está disponível para exportação. Abra a visualização 3D.', 'error')
    return
  }
  const exporter = new GLTFExporter()
  // exporta somente a geometria visível (sem seleção)
  const hidden: THREE.Object3D[] = []
  root.traverse((o) => {
    const m = o as THREE.Mesh
    if (m.isMesh && (m.material as THREE.Material)?.type === 'MeshBasicMaterial') {
      hidden.push(o)
      o.visible = false
    }
  })
  exporter.parse(
    root,
    (res) => {
      hidden.forEach((o) => (o.visible = true))
      if (res instanceof ArrayBuffer) download(new Blob([res], { type: 'model/gltf-binary' }), `${safeName(name)}.glb`)
      else download(new Blob([JSON.stringify(res)], { type: 'model/gltf+json' }), `${safeName(name)}.gltf`)
      S.toast('Modelo 3D exportado.', 'success')
    },
    (err) => {
      hidden.forEach((o) => (o.visible = true))
      console.error(err)
      S.toast('Falha ao exportar o modelo 3D.', 'error')
    },
    { binary: !ascii, onlyVisible: true, maxTextureSize: 1024 },
  )
}

// ------------------------------------------------------------------ PDF da planta baixa
const SCALES = [20, 25, 50, 75, 100, 125, 150, 200, 250, 500]

export function exportPDF(doc: ProjectDoc) {
  const S = useStore.getState()
  const walls = Object.values(doc.walls)
  if (!walls.length) {
    S.toast('Desenhe ao menos uma parede antes de exportar a planta.', 'error')
    return
  }
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a3' })
  const PW = 420
  const PH = 297
  const margin = 18
  const titleH = 34
  const areaW = PW - margin * 2
  const areaH = PH - margin * 2 - titleH
  const pts = walls.flatMap((w) => [w.a, w.b])
  const b = bounds(pts)
  const pad = 1.0
  const wM = b.maxX - b.minX + pad * 2
  const hM = b.maxY - b.minY + pad * 2
  // maior escala 1:N (N inteiro padrão) em que o desenho cabe: 1 m real = 1000/N mm no papel
  let N = SCALES[SCALES.length - 1]
  for (const n of SCALES) {
    if ((wM * 1000) / n <= areaW && (hM * 1000) / n <= areaH) {
      N = n
      break
    }
  }
  const k = 1000 / N // mm de papel por metro
  const ox = margin + (areaW - (b.maxX - b.minX) * k) / 2 - b.minX * k
  const oy = margin + (areaH - (b.maxY - b.minY) * k) / 2 - b.minY * k
  const X = (x: number) => ox + x * k
  const Y = (y: number) => oy + y * k

  pdf.setDrawColor(40)
  pdf.setLineWidth(0.4)
  pdf.rect(8, 8, PW - 16, PH - 16)

  // ambientes
  pdf.setFont('helvetica', 'normal')
  for (const r of Object.values(doc.rooms)) {
    pdf.setFillColor(244, 244, 241)
    const rp = roomPoly(r)
    pdf.lines(rp.slice(1).map((p, i) => [(p.x - rp[i].x) * k, (p.y - rp[i].y) * k] as [number, number]), X(rp[0].x), Y(rp[0].y), [1, 1], 'F', true)
  }
  // paredes
  const ext = computeExtensions(doc.walls)
  pdf.setFillColor(60, 60, 64)
  pdf.setDrawColor(20)
  pdf.setLineWidth(0.25)
  for (const w of walls) {
    const p = wallPolygon(w, ext[w.id])
    pdf.lines([[(p[1].x - p[0].x) * k, (p[1].y - p[0].y) * k], [(p[2].x - p[1].x) * k, (p[2].y - p[1].y) * k], [(p[3].x - p[2].x) * k, (p[3].y - p[2].y) * k]], X(p[0].x), Y(p[0].y), [1, 1], 'FD', true)
  }
  // aberturas
  for (const o of Object.values(doc.openings)) {
    const w = doc.walls[o.wallId]
    if (!w) continue
    const dir = wallDir(w)
    const n = wallNormalA(w)
    const c = add(w.a, mul(dir, o.offset))
    const hw = o.width / 2
    const ht = w.thickness / 2
    const q = [add(add(c, mul(dir, -hw)), mul(n, ht)), add(add(c, mul(dir, hw)), mul(n, ht)), add(add(c, mul(dir, hw)), mul(n, -ht)), add(add(c, mul(dir, -hw)), mul(n, -ht))]
    pdf.setFillColor(255, 255, 255)
    pdf.lines([[(q[1].x - q[0].x) * k, (q[1].y - q[0].y) * k], [(q[2].x - q[1].x) * k, (q[2].y - q[1].y) * k], [(q[3].x - q[2].x) * k, (q[3].y - q[2].y) * k]], X(q[0].x), Y(q[0].y), [1, 1], 'F', true)
    pdf.setLineWidth(0.2)
    pdf.setDrawColor(20)
    if (o.type === 'window') {
      for (const off of [-0.5, 0, 0.5]) {
        const a = add(add(c, mul(dir, -hw)), mul(n, ht * off))
        const bb = add(add(c, mul(dir, hw)), mul(n, ht * off))
        pdf.line(X(a.x), Y(a.y), X(bb.x), Y(bb.y))
      }
    } else {
      const kind = OPENING_STYLE_BY_ID[o.style]?.kind
      if (kind === 'sliding' || kind === 'balcony') {
        const a = add(add(c, mul(dir, -hw)), mul(n, ht * 0.4))
        const bb = add(add(c, mul(dir, hw * 0.1)), mul(n, ht * 0.4))
        pdf.setLineWidth(0.4)
        pdf.line(X(a.x), Y(a.y), X(bb.x), Y(bb.y))
      } else {
        const hingeDir = o.hinge === 'left' ? -1 : 1
        const hinge = add(c, mul(dir, hingeDir * hw))
        const open = add(hinge, mul(n, o.swing * o.width))
        pdf.line(X(hinge.x), Y(hinge.y), X(open.x), Y(open.y))
        // arco por segmentos
        const closed = add(hinge, mul(dir, -hingeDir * o.width))
        const a0 = Math.atan2(open.y - hinge.y, open.x - hinge.x)
        let diff = Math.atan2(closed.y - hinge.y, closed.x - hinge.x) - a0
        while (diff > Math.PI) diff -= Math.PI * 2
        while (diff < -Math.PI) diff += Math.PI * 2
        let prev = { x: open.x, y: open.y }
        for (let i = 1; i <= 12; i++) {
          const a = a0 + (diff * i) / 12
          const pnt = { x: hinge.x + Math.cos(a) * o.width, y: hinge.y + Math.sin(a) * o.width }
          pdf.setLineWidth(0.12)
          pdf.line(X(prev.x), Y(prev.y), X(pnt.x), Y(pnt.y))
          prev = pnt
        }
      }
    }
  }
  // textos dos ambientes
  pdf.setTextColor(20)
  for (const r of Object.values(doc.rooms)) {
    const cen = r.poly ? polyCentroid(roomPoly(r)) : { x: r.x + r.w / 2, y: r.y + r.d / 2 }
    const cx = X(cen.x)
    const cy = Y(cen.y)
    pdf.setFontSize(10)
    pdf.setFont('helvetica', 'bold')
    pdf.text(r.name, cx, cy - 3, { align: 'center' })
    pdf.setFont('helvetica', 'normal')
    pdf.setFontSize(8)
    pdf.text(r.poly ? `perim. ${fmtM(roomPerimeter(r))}` : `${fmtM(r.w)} x ${fmtM(r.d)}`, cx, cy + 1, { align: 'center' })
    pdf.text(fmtArea(roomArea(r)), cx, cy + 5, { align: 'center' })
  }
  // cotas externas (comprimento do eixo de cada parede externa)
  pdf.setFontSize(7)
  pdf.setTextColor(60)
  for (const w of walls) {
    if (w.kind !== 'external') continue
    const mid = { x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }
    const n = wallNormalA(w)
    // empurra para fora do contorno
    const cxm = (b.minX + b.maxX) / 2
    const cym = (b.minY + b.maxY) / 2
    const out = Math.sign((mid.x - cxm) * n.x + (mid.y - cym) * n.y) || 1
    const off = w.thickness / 2 + 0.55
    const px = mid.x + n.x * off * out
    const py = mid.y + n.y * off * out
    const ang = (Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x) * 180) / Math.PI
    pdf.text(fmtM(wallLength(w)), X(px), Y(py), { align: 'center', angle: -(Math.abs(ang) > 90 ? ang - 180 : ang) })
  }

  // legenda / carimbo
  const ty = PH - margin - titleH + 6
  pdf.setDrawColor(40)
  pdf.setLineWidth(0.4)
  pdf.line(margin, ty - 4, PW - margin, ty - 4)
  pdf.setTextColor(20)
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(16)
  pdf.text(doc.name, margin, ty + 6)
  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(10)
  pdf.text('PLANTA BAIXA', margin, ty + 13)
  pdf.text(`Escala 1:${N}  (A3 paisagem)`, margin, ty + 19)
  pdf.text(`Data: ${new Date().toLocaleDateString('pt-BR')}`, margin, ty + 25)
  const total = Object.values(doc.rooms).reduce((s, r) => s + roomArea(r), 0)
  pdf.text(`Área útil (soma dos ambientes): ${fmtArea(total)}`, 130, ty + 6)
  pdf.text('Medidas em metros. Paredes cotadas pelo eixo; ambientes pela área livre.', 130, ty + 13)
  pdf.text('Gerado pelo Studio Arch 3D. Estudo preliminar — não substitui projeto técnico.', 130, ty + 19)
  // barra gráfica
  const barX = PW - margin - 70
  pdf.setLineWidth(0.5)
  for (let i = 0; i < 4; i++) {
    pdf.setFillColor(i % 2 ? 255 : 30, i % 2 ? 255 : 30, i % 2 ? 255 : 30)
    pdf.rect(barX + i * k, ty + 6, k, 3, 'FD')
  }
  pdf.setFontSize(8)
  pdf.text('0', barX, ty + 13)
  pdf.text('4 m', barX + 4 * k, ty + 13, { align: 'center' })
  pdf.save(`${safeName(doc.name)}-planta.pdf`)
  S.toast(`Planta exportada em escala 1:${N}.`, 'success')
}
