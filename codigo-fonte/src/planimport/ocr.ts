// Leitura do texto escrito na planta (medidas, áreas e nomes), sem internet: o leitor (Tesseract)
// e o dicionário em português vão embutidos no próprio index.html.
import core from '../../node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js?raw'
import workerCode from '../../node_modules/tesseract.js/dist/worker.min.js?raw'
import langUrl from '../../node_modules/@tesseract.js-data/por/4.0.0_best_int/por.traineddata.gz?url&inline'
import { createWorker, PSM } from 'tesseract.js'

export interface TextLine {
  text: string
  /** centro e altura da linha, em pixels da imagem da planta */
  x: number
  y: number
  w: number
  h: number
  /** texto escrito de baixo para cima (cota vertical) */
  vertical: boolean
}

async function startWorker() {
  // o dicionário é entregue ao leitor por um "fetch" local, sem acessar a rede
  const shim = `self.__lang="${langUrl.slice(langUrl.indexOf(',') + 1)}";const __f=self.fetch.bind(self);self.fetch=(u,o)=>String(u).includes('.traineddata')?Promise.resolve(new Response(Uint8Array.from(atob(self.__lang),c=>c.charCodeAt(0)))):__f(u,o);`
  const url = URL.createObjectURL(new Blob([shim, '\n', core, '\n', workerCode], { type: 'text/javascript' }))
  const worker = await createWorker('por', 1, { workerPath: url, workerBlobURL: false, langPath: 'https://embutido.invalid', cacheMethod: 'none', gzip: true })
  await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT })
  return worker
}

/** máscara de nitidez: recupera o contorno das letras depois de ampliar muito */
function sharpen(g: CanvasRenderingContext2D, W: number, H: number, radius: number) {
  const img = g.getImageData(0, 0, W, H)
  const blur = document.createElement('canvas')
  blur.width = W
  blur.height = H
  const b = blur.getContext('2d')!
  b.filter = `blur(${Math.max(1, radius)}px)`
  b.drawImage(g.canvas, 0, 0)
  const soft = b.getImageData(0, 0, W, H).data
  for (let i = 0; i < img.data.length; i += 4) {
    const v = img.data[i] + 1.8 * (img.data[i] - soft[i])
    const c = Math.max(0, Math.min(255, (v - 128) * 1.6 + 128))
    img.data[i] = img.data[i + 1] = img.data[i + 2] = c
  }
  g.putImageData(img, 0, 0)
}

function rotated(src: HTMLCanvasElement) {
  const c = document.createElement('canvas')
  c.width = src.height
  c.height = src.width
  const g = c.getContext('2d')!
  g.translate(c.width, 0)
  g.rotate(Math.PI / 2)
  g.drawImage(src, 0, 0)
  return c
}

/** `detail`: segunda leitura, muito ampliada, para letras minúsculas em imagens pequenas */
export async function readText(source: HTMLCanvasElement, detail = false): Promise<TextLine[]> {
  // letras de planta são pequenas: amplia antes de ler
  const k = detail ? 4200 / Math.max(source.width, source.height) : Math.min(2.5, Math.max(1, 2800 / Math.max(source.width, source.height)))
  const big = document.createElement('canvas')
  big.width = Math.round(source.width * k)
  big.height = Math.round(source.height * k)
  const g = big.getContext('2d')!
  g.imageSmoothingQuality = 'high'
  g.filter = detail ? 'grayscale(1)' : 'grayscale(1) contrast(1.35)'
  g.drawImage(source, 0, 0, big.width, big.height)

  if (detail) sharpen(g, big.width, big.height, Math.round(k / 2))
  const worker = await startWorker()
  try {
    const out: TextLine[] = []
    for (const vertical of detail ? [false] : [false, true]) {
      const image = vertical ? rotated(big) : big
      const blocks = (await worker.recognize(image, {}, { blocks: true })).data.blocks ?? []
      if (detail) {
        // no texto minúsculo, a leitura "por blocos" acha linhas que a leitura esparsa perde
        await worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO })
        blocks.push(...((await worker.recognize(image, {}, { blocks: true })).data.blocks ?? []))
      }
      for (const block of blocks)
        for (const par of block.paragraphs)
          for (const line of par.lines) {
            const { x0, y0, x1, y1 } = line.bbox
            const text = line.text.trim()
            if (!text || line.confidence < (detail ? 0 : 25)) continue
            // na imagem girada 90° no sentido horário: (x, y) original = (y', altura - x')
            const x = vertical ? (y0 + y1) / 2 : (x0 + x1) / 2
            const y = vertical ? big.height - (x0 + x1) / 2 : (y0 + y1) / 2
            out.push({ text, x: x / k, y: y / k, w: (x1 - x0) / k, h: (y1 - y0) / k, vertical })
          }
    }
    return out
  } finally {
    await worker.terminate()
  }
}
