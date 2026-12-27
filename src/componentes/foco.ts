import { useEffect, useRef, type RefObject } from 'react'

/** Depois de agir, o botão clicado some. Leva o teclado e o leitor de tela para a decisão. Devolve a função que avisa que a pessoa agiu. */
export function useFocoNaDecisao(area: RefObject<HTMLElement | null>, mudou: string) {
  const agiu = useRef(false)
  useEffect(() => {
    if (agiu.current && document.activeElement === document.body)
      area.current?.querySelector<HTMLElement>('.decisao, .acoes button')?.focus({ preventScroll: true })
  }, [area, mudou])
  return () => { agiu.current = true }
}
