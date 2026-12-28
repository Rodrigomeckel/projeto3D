import { useEffect, useState } from 'react'
import { create } from 'zustand'
import { useStore } from '../store/useStore'

/** imagem solta na tela, aguardando a janela de importação */
export const usePlanFile = create<{ file: File | null }>(() => ({ file: null }))

export const isPlanImage = (f: File) => /^image\/(png|jpe?g)$/.test(f.type) || /\.(png|jpe?g)$/i.test(f.name)

/** Aceita arrastar um arquivo de imagem para qualquer lugar do programa. */
export function usePlanDrop(enabled: boolean) {
  const [over, setOver] = useState(false)
  useEffect(() => {
    if (!enabled) return
    let timer = 0
    const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files')
    const onOver = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      setOver(true)
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setOver(false), 200)
    }
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return
      // sem isto o navegador abriria o arquivo e sairia do programa
      e.preventDefault()
      setOver(false)
      const files = [...(e.dataTransfer?.files ?? [])]
      const img = files.find(isPlanImage)
      if (img) {
        usePlanFile.setState({ file: img })
        useStore.getState().set({ modal: 'planimport' })
      } else if (!e.defaultPrevented || files.length) useStore.getState().toast('Para criar a planta, solte uma imagem PNG, JPG ou JPEG.', 'error')
    }
    window.addEventListener('dragover', onOver)
    window.addEventListener('drop', onDrop)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('dragover', onOver)
      window.removeEventListener('drop', onDrop)
    }
  }, [enabled])
  return over
}
