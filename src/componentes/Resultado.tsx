'use client'

import { useState } from 'react'
import type { PainelResultado } from '@/dados/publico'
import { ETIQUETA, mil, porcento } from './textos'

const hora = (data: string) => new Date(data).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

export function Resultado({ painel: { risco, reposicao, periodos, registro, mensagens } }: { painel: PainelResultado }) {
  const [taxa, setTaxa] = useState(0.5)
  const [dia1] = periodos
  const maior = Math.max(...periodos.map(p => p.risco), 1)
  return (
    <>
      <div className="abertura">
        <div>
          <h1>Quanto dinheiro está em risco, e quanto recuperamos?</h1>
          <p>No primeiro dia, tratar por risco protege {mil(dia1.risco * taxa)}. Por ordem de chegada, {mil(dia1.chegada * taxa)}.</p>
        </div>
      </div>

      <dl className="cartao numeros tres">
        <div><dt>em risco: cancelamentos e clientes que não voltam</dt><dd>{mil(risco)}</dd></div>
        <div><dt>para reenviar o que sempre pede reposição: extravio, avaria, vazamento, item faltante e personalização</dt><dd>{mil(reposicao)}</dd></div>
        <div><dt>protegidos no dia 1, se {porcento(taxa)} dos casos forem resolvidos</dt><dd>{mil(dia1.risco * taxa)}</dd></div>
      </dl>

      <div className="colunas largas">
        <section className="cartao caso" aria-labelledby="titulo-coberto">
          <h2 id="titulo-coberto">Dinheiro protegido, acumulado</h2>
          <p className="legenda"><span><i className="cor-azul" />Por risco</span><span><i className="cor-cinza" />Por ordem de chegada, como hoje</span></p>
          <ul className="periodos">
            {periodos.map(p => (
              <li key={p.dias}>
                <strong>Dia {p.dias}</strong>
                <div>
                  {([['Por risco', p.risco, ''], ['Por ordem de chegada', p.chegada, 'cinza']] as const).map(([nome, valor, classe]) => (
                    <span key={nome} className="trilho"><span className="so-leitor">{nome}: </span><span className={`barra ${classe}`} style={{ width: `${(valor / maior) * 100}%` }} /><span>{mil(valor * taxa)}</span></span>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          <p className="ajuda">O time trata 150 casos por dia. Cinco dias equivalem a uma semana de trabalho.</p>
        </section>

        <section className="cartao caso" aria-labelledby="titulo-premissa">
          <h2 id="titulo-premissa">Premissa: taxa de casos resolvidos</h2>
          <label htmlFor="taxa">De cada 100 casos tratados, quantos terminam bem?</label>
          <input id="taxa" type="range" min={10} max={90} step={5} value={Math.round(taxa * 100)} aria-valuetext={porcento(taxa)} onChange={e => setTaxa(Number(e.target.value) / 100)} />
          <output htmlFor="taxa">{porcento(taxa)}</output>
          <p className="ajuda">Os dados da empresa não trazem esse número: 50% é uma escolha deste projeto. Vale igual para as duas formas de atender: mudar a taxa muda os valores em reais, mas não quantas vezes um lado protege mais que o outro.</p>
        </section>
      </div>

      <section className="cartao caso" aria-labelledby="titulo-registro">
        <h2 id="titulo-registro">O que foi feito nesta demonstração</h2>
        {registro.length > 0 && <p className="ajuda">Nos pedidos, o horário é o da investigação, não o da sua decisão.</p>}
        {registro.length ? (
          <ul className="registro">
            {registro.map((l, i) => (
              <li key={i}>
                <time dateTime={l.quando}>{hora(l.quando)}</time><strong>{l.assunto}</strong><span>{l.texto}</span>
                <span className={`etiqueta ${(ETIQUETA[l.estado] ?? ['', 'neutra'])[1]}`}>{(ETIQUETA[l.estado] ?? ['Não terminou'])[0]}</span>
              </li>
            ))}
          </ul>
        ) : <p className="ajuda">Nada ainda. Investigue um caso na tela Hoje ou aprove um plano em Causas.</p>}
      </section>

      <section className="cartao caso" aria-labelledby="titulo-saida">
        <h2 id="titulo-saida">Caixa de saída <span className="etiqueta ambar">Simulação</span></h2>
        <p className="ajuda">Nenhuma mensagem é enviada de verdade.{!mensagens.length && ' Está vazia porque nenhum caso foi resolvido ainda. As mensagens para clientes e transportadoras aparecem aqui; decisões sobre planos ficam no quadro acima.'}</p>
        {mensagens.map(m => (
          <article key={`${m.orderId}-${m.quando}`}>
            <h3>{m.para} · {m.orderId}</h3>
            <p className="mensagem">{m.texto}</p>
          </article>
        ))}
      </section>
      <p className="nota">Retrato de 30/09/2026, com a fila inteira: não muda com o que você trata na tela Hoje. Não inclui atrasos que pioram nem casos novos. O custo de repor produtos aparece à parte: priorizar melhor não o evita, corrigir a causa sim.</p>
    </>
  )
}
