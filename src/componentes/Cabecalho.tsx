'use client'

import { useRef, useState } from 'react'
import { enviar } from './enviar'

export function Cabecalho() {
  const dialogo = useRef<HTMLDialogElement>(null)
  const [erro, setErro] = useState<string | null>(null)

  async function reiniciar() {
    const falha = await enviar('/api/reiniciar')
    if (falha) setErro(falha)
    else window.location.reload()
  }

  return (
    <header className="cabecalho">
      <span className="marca">Destrava <small>central de exceções</small></span>
      <nav aria-label="Telas">
        <span className="aba ativa" aria-current="page">Hoje</span>
        {['Causas', 'Resultado', 'Perguntar'].map(nome => (
          <span key={nome} className="aba" title="Em construção" aria-disabled="true">{nome}</span>
        ))}
      </nav>
      <button className="reiniciar" onClick={() => dialogo.current?.showModal()}>Reiniciar demo</button>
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
