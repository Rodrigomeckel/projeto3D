import { sceneApi } from '../scene/sceneApi'

/** Miniatura 320×200 (JPEG) do que está na tela 3D agora. */
export function makeThumb(): string | null {
  try {
    const { gl } = sceneApi
    if (!gl) return null
    const src = gl.domElement
    const c = document.createElement('canvas')
    c.width = 320
    c.height = 200
    const ctx = c.getContext('2d')!
    const ar = src.width / src.height
    const tar = 320 / 200
    let sw = src.width
    let sh = src.height
    if (ar > tar) sw = sh * tar
    else sh = sw / tar
    ctx.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, 0, 0, 320, 200)
    return c.toDataURL('image/jpeg', 0.7)
  } catch {
    return null
  }
}
