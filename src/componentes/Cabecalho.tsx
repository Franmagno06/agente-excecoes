'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { enviar } from './enviar'

const TELAS = [['/', 'Início'], ['/hoje', 'Hoje'], ['/causas', 'Causas'], ['/resultado', 'Resultado'], ['/perguntar', 'Perguntar']]

export function Cabecalho() {
  const caminho = usePathname()
  const dialogo = useRef<HTMLDialogElement>(null)
  const [erro, setErro] = useState<string | null>(null)

  // Um link comum com # cria uma entrada no histórico que o Next ignora ao voltar. O replaceState dele a completa.
  useEffect(() => {
    const completar = () => { if (!history.state) history.replaceState(null, '', location.href) }
    window.addEventListener('hashchange', completar)
    return () => window.removeEventListener('hashchange', completar)
  }, [])

  async function reiniciar() {
    const falha = await enviar('/api/reiniciar')
    if (falha) setErro(falha)
    else window.location.reload()
  }

  return (
    <header className="cabecalho">
      <Link href="/" className="marca" translate="no">Destrava <small>central de exceções</small></Link>
      <nav aria-label="Telas">
        {TELAS.map(([href, nome]) => (
          <Link key={href} href={href} className="aba" aria-current={caminho === href ? 'page' : undefined}>{nome}</Link>
        ))}
      </nav>
      {caminho !== '/' && <button className="reiniciar" onClick={() => dialogo.current?.showModal()}>Reiniciar demo</button>}
      <dialog ref={dialogo} aria-labelledby="titulo-reiniciar">
        <h2 id="titulo-reiniciar">Reiniciar a demonstração?</h2>
        <p>As suas ações serão apagadas e a fila volta ao começo. O limite de casos ao vivo de hoje não muda.</p>
        {erro && <p role="alert">{erro}</p>}
        <div className="acoes">
          <button className="botao principal" onClick={reiniciar}>Reiniciar</button>
          <button className="botao" onClick={() => dialogo.current?.close()}>Cancelar</button>
        </div>
      </dialog>
    </header>
  )
}
