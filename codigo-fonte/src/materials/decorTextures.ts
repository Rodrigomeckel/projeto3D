// Texturas geradas para objetos de decoração: folhas com nervuras, telas de quadros e tecido de caixa de som.
import * as THREE from 'three'

const rnd = (seed: number) => {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!, w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** Folha: nervura central, nervuras laterais e manchas sutis (u = largura, v = comprimento). */
export function leafTexture(base: string, vein: string, seed: number) {
  return canvasTex(256, 512, (c, w, h) => {
    const r = rnd(seed)
    c.fillStyle = base
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = r() > 0.5 ? 'rgba(255,255,220,0.035)' : 'rgba(0,20,0,0.06)'
      c.beginPath()
      c.ellipse(r() * w, r() * h, 2 + r() * 7, 2 + r() * 10, 0, 0, 7)
      c.fill()
    }
    // a borda é um pouco mais escura
    const g = c.createLinearGradient(0, 0, w, 0)
    g.addColorStop(0, 'rgba(0,25,0,0.35)')
    g.addColorStop(0.5, 'rgba(0,0,0,0)')
    g.addColorStop(1, 'rgba(0,25,0,0.35)')
    c.fillStyle = g
    c.fillRect(0, 0, w, h)
    c.strokeStyle = vein
    c.lineCap = 'round'
    c.lineWidth = 7
    c.beginPath()
    c.moveTo(w / 2, h)
    c.quadraticCurveTo(w / 2 + 6, h / 2, w / 2, 8)
    c.stroke()
    for (let i = 1; i < 9; i++) {
      const y = h - (i / 9.5) * h
      for (const s of [-1, 1]) {
        c.lineWidth = 3.2 - i * 0.22
        c.beginPath()
        c.moveTo(w / 2, y)
        c.quadraticCurveTo(w / 2 + s * w * 0.24, y - h * 0.025, w / 2 + s * w * 0.46, y - h * 0.085)
        c.stroke()
      }
    }
  })
}

/** Telas originais de quadros (composições abstratas com textura de pincel). */
export function artTexture(kind: 1 | 2 | 3) {
  const [w, h] = kind === 2 ? [1024, 672] : [720, 960]
  return canvasTex(w, h, (c) => {
    const r = rnd(kind * 977)
    const palettes: Record<number, string[]> = {
      1: ['#e9e1d3', '#b8643f', '#2f4a5c', '#d9a441', '#8a9a7b', '#1f1f1f'],
      2: ['#e6ddcd', '#31505f', '#7e97a3', '#c8b595', '#9d5b3c', '#23262a'],
      3: ['#ede7dc', '#6f7f5c', '#c9bfa8', '#b07d56', '#4a4f45', '#22221f'],
    }
    const p = palettes[kind]
    c.fillStyle = p[0]
    c.fillRect(0, 0, w, h)
    const blob = (x: number, y: number, rx: number, ry: number, color: string, alpha: number) => {
      c.save()
      c.globalAlpha = alpha
      c.fillStyle = color
      c.beginPath()
      const n = 14
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2
        const k = 0.82 + r() * 0.36
        const px = x + Math.cos(a) * rx * k
        const py = y + Math.sin(a) * ry * k
        if (i === 0) c.moveTo(px, py)
        else c.quadraticCurveTo(x + Math.cos(a - Math.PI / n) * rx * 1.08, y + Math.sin(a - Math.PI / n) * ry * 1.08, px, py)
      }
      c.fill()
      c.restore()
    }
    if (kind === 2) {
      // paisagem abstrata em faixas
      for (let i = 0; i < 6; i++) {
        c.fillStyle = p[1 + (i % 4)]
        c.globalAlpha = 0.82
        c.beginPath()
        const y0 = h * (0.42 + i * 0.1)
        c.moveTo(0, y0)
        for (let x = 0; x <= w; x += 64) c.lineTo(x, y0 + Math.sin(x * 0.006 + i * 2) * 34 + (r() - 0.5) * 18)
        c.lineTo(w, h)
        c.lineTo(0, h)
        c.fill()
      }
      c.globalAlpha = 1
      blob(w * 0.7, h * 0.24, h * 0.13, h * 0.13, p[4], 0.92)
    } else {
      blob(w * 0.4, h * 0.34, w * 0.3, h * 0.2, p[1], 0.92)
      blob(w * 0.62, h * 0.62, w * 0.28, h * 0.24, p[2], 0.88)
      blob(w * 0.32, h * 0.72, w * 0.2, h * 0.12, p[3], 0.85)
      blob(w * 0.7, h * 0.26, w * 0.1, w * 0.1, p[4], 0.9)
      c.strokeStyle = p[5]
      c.lineWidth = 5
      c.globalAlpha = 0.85
      c.beginPath()
      c.moveTo(w * 0.14, h * 0.86)
      c.bezierCurveTo(w * 0.34, h * 0.4, w * 0.66, h * 0.9, w * 0.86, h * 0.3)
      c.stroke()
      c.globalAlpha = 1
    }
    // pinceladas e granulação da tela
    for (let i = 0; i < 1800; i++) {
      c.strokeStyle = r() > 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.05)'
      c.lineWidth = 1 + r() * 3
      const x = r() * w
      const y = r() * h
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + 10 + r() * 36, y + (r() - 0.5) * 8)
      c.stroke()
    }
    for (let i = 0; i < 16000; i++) {
      c.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.07)'
      c.fillRect(r() * w, r() * h, 1.5, 1.5)
    }
  })
}

/** Trama fina de tecido de alto-falante. */
export function grilleTexture() {
  const t = canvasTex(128, 128, (c, w, h) => {
    c.fillStyle = '#2b2b2e'
    c.fillRect(0, 0, w, h)
    for (let y = 0; y < h; y += 4)
      for (let x = 0; x < w; x += 4) {
        c.fillStyle = ((x + y) / 4) % 2 ? '#3a3a3f' : '#202023'
        c.fillRect(x, y, 3, 3)
      }
  })
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(12, 12)
  return t
}
