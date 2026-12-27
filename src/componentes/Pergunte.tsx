'use client'

import { useId, useRef, useState } from 'react'
import type { Contexto } from '@/chat/prontas'
import type { RespostaDoChat } from '@/chat/responder'
import { LIMITE_DIARIO } from '@/dados/repositorio'
import { reais } from '@/politica/valores'
import { Barras } from './Barras'
import { inteiro } from './textos'

type Troca = { pergunta: string; resposta?: RespostaDoChat; erro?: string }

/** Chat só de consulta. O mesmo no caso, na causa e na aba Perguntar. */
export function Pergunte({ contexto, prontas, exemplo, titulo }: { contexto: Contexto; prontas: string[]; exemplo: string; titulo?: string }) {
  const [trocas, setTrocas] = useState<Troca[]>([])
  const [texto, setTexto] = useState('')
  const [esperando, setEsperando] = useState(false)
  const trava = useRef(false)
  const caixa = useRef<HTMLElement>(null)
  const campo = useId()

  async function perguntar(pergunta: string) {
    if (trava.current || !pergunta.trim()) return
    trava.current = true
    setEsperando(true)
    setTexto('')
    setTrocas(t => [...t, { pergunta }])
    const r = await fetch('/api/perguntar', { method: 'POST', body: JSON.stringify({ pergunta, contexto, anterior: trocas.at(-1)?.pergunta }) }).catch(() => null)
    const corpo = await r?.json().catch(() => null)
    const fim = r?.ok ? { resposta: corpo as RespostaDoChat } : { erro: corpo?.erro ?? 'Sem conexão com o site. Tente de novo.' }
    setTrocas(t => [...t.slice(0, -1), { pergunta, ...fim }])
    setEsperando(false)
    trava.current = false
  }

  const restantes = prontas.filter(p => !trocas.some(t => t.pergunta === p))
  return (
    <section ref={caixa} tabIndex={-1} className={titulo ? 'pergunte' : 'pergunte cartao'} aria-label={titulo ?? 'Conversa'}>
      {titulo && <h3>{titulo}</h3>}
      <div className="conversa" aria-live="polite" aria-busy={esperando}>
        {trocas.map((t, i) => (
          <div key={i} className="troca">
            <p className="pergunta">{t.pergunta}</p>
            {t.erro && <p role="alert">{t.erro}</p>}
            {t.resposta && (
              <div className="resposta">
                <p>{t.resposta.texto}</p>
                {t.resposta.linhas.length > 1 && <Barras linhas={t.resposta.linhas} formatar={t.resposta.emReais ? reais : inteiro} />}
                <small>Fonte: {t.resposta.fonte}</small>
              </div>
            )}
            {!t.erro && !t.resposta && <p className="pensando">Consultando os dados…</p>}
          </div>
        ))}
      </div>
      {restantes.length > 0 && (
        <div className="prontas">
          {restantes.map(p => <button key={p} type="button" className="botao" disabled={esperando} onClick={() => { caixa.current?.focus({ preventScroll: true }); perguntar(p) }}>{p}</button>)}
        </div>
      )}
      <form onSubmit={e => { e.preventDefault(); perguntar(texto) }}>
        <label className="so-leitor" htmlFor={campo}>{exemplo}</label>
        <input id={campo} name="pergunta" value={texto} maxLength={300} placeholder={`${exemplo}…`} autoComplete="off" onChange={e => setTexto(e.target.value)} />
        <button className="link" disabled={esperando || !texto.trim()}>Enviar</button>
      </form>
      <p className="limite">Até {LIMITE_DIARIO.pergunta} perguntas com IA por visitante, por dia, somando todas as telas.</p>
    </section>
  )
}
