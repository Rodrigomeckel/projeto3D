// Texturas fotográficas (PBR) embutidas no programa. Todas CC0, do acervo Poly Haven
// (distribuídas no pacote npm "fitout-assets"). Cada conjunto tem cor (_c), relevo (_n)
// e um mapa combinado (_r): R = oclusão, G = rugosidade, B = metalizado.
const URLS = import.meta.glob('../assets/tex/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>

const images = new Map<string, HTMLImageElement>()
let pending: Promise<void> | null = null

/** Decodifica todas as fotos uma única vez (antes de montar a tela), para os materiais serem síncronos. */
export function preloadPhotos(): Promise<void> {
  pending ??= Promise.all(
    Object.entries(URLS).map(
      ([path, url]) =>
        new Promise<void>((done) => {
          const name = path.split('/').pop()!.replace('.webp', '')
          const im = new Image()
          im.onload = () => {
            images.set(name, im)
            done()
          }
          im.onerror = () => done()
          im.src = url
        }),
    ),
  ).then(() => undefined)
  return pending
}

export const photo = (name: string): HTMLImageElement | null => images.get(name) ?? null
