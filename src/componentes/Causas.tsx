'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import { DA_CAUSA } from '@/chat/prontas'
import type { PainelCausas } from '@/dados/publico'
import { reais } from '@/politica/valores'
import { Semanas } from './Barras'
import { enviar } from './enviar'
import { useFocoNaDecisao } from './foco'
import { Pergunte } from './Pergunte'
import { falsosAtrasos, inteiro, mil, porcento } from './textos'

export function Causas({ painel: { causas, processo, casoACaso, prazo, total } }: { painel: PainelCausas }) {
  const router = useRouter()
  const [escolhida, setEscolhida] = useState(causas[0].id)
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState('')
  const detalhe = useRef<HTMLElement>(null)
  const causa = causas.find(c => c.id === escolhida)!
  const avisarQueAgiu = useFocoNaDecisao(detalhe, `${escolhida} ${causa.decisao}`)
  const focos = causas.filter(c => c.id !== 'prazo')
  const nosFocos = focos.reduce((s, f) => s + f.casos, 0)
  const maior = Math.max(...focos.map(f => f.casos), 1)
  const maisCaro = focos.toSorted((a, b) => b.risco - a.risco)[0]

  function abrir(id: typeof escolhida) {
    setEscolhida(id)
    setAviso('')
    if (window.matchMedia('(max-width: 900px)').matches) detalhe.current?.scrollIntoView()
  }
  async function decidir(decisao: 'aprovada' | 'recusada' | 'desfazer') {
    avisarQueAgiu()
    setOcupado(true)
    const erro = await enviar('/api/plano', { foco: causa.id, decisao })
    setAviso(erro ?? '')
    setOcupado(false)
    router.refresh()
  }

  return (
    <>
      <div className="abertura">
        <div>
          <h1>O que está causando as exceções?</h1>
          <p>{focos.length} focos concentram {inteiro(nosFocos)} dos {inteiro(total)} casos. {maisCaro && <>O que mais pode custar é <strong>{maisCaro.nome}</strong>: {inteiro(maisCaro.casos)} casos e {mil(maisCaro.risco)} em risco.</>}</p>
          <p>Foco é onde o mesmo problema se repete: uma rota, um turno, uma máquina, um lote ou uma marca. Em risco é o que a loja pode perder se os clientes cancelarem ou não comprarem de novo.</p>
        </div>
      </div>

      <section className="cartao divisao" aria-labelledby="titulo-divisao">
        <h2 id="titulo-divisao">O que se resolve caso a caso, e o que exige mudar o processo?</h2>
        <div className="faixa" aria-hidden="true"><span style={{ flexGrow: processo.casos }} /><span style={{ flexGrow: casoACaso.casos }} /></div>
        <dl>
          <div><dt><i className="cor-azul" />Mudar o processo</dt><dd><strong>{inteiro(processo.casos)} casos, {mil(processo.risco)} em risco</strong></dd><dd>{inteiro(nosFocos)} nos {focos.length} focos e {prazo.foraDosFocos} falsos atrasos fora deles</dd></div>
          <div><dt><i className="cor-cinza" />Caso a caso</dt><dd><strong>{inteiro(casoACaso.casos)} casos, {mil(casoACaso.risco)} em risco</strong></dd><dd>Sem origem em comum: cada pedido se resolve sozinho, na tela Hoje</dd></div>
        </dl>
      </section>

      <div className="colunas">
        <section className="cartao focos" aria-labelledby="titulo-focos">
          <h2 id="titulo-focos">Focos</h2>
          <ul>
            {focos.map(f => (
              <li key={f.id}>
                <button className="foco" aria-current={f.id === escolhida} onClick={() => abrir(f.id)}>
                  <strong>{f.nome}</strong><strong>{inteiro(f.casos)} casos</strong>
                  <small>{porcento(f.casos / f.universo)} {f.grupo}. {mil(f.risco)} em risco</small>
                  {f.decisao && <span className={`etiqueta ${f.decisao === 'aprovada' ? 'verde' : 'neutra'}`}>{f.decisao === 'aprovada' ? 'Plano aprovado' : 'Plano recusado'}</span>}
                  <span className="medidor"><span style={{ width: `${(f.casos / maior) * 100}%` }} /></span>
                </button>
              </li>
            ))}
            <li>
              <button className="foco prazo" aria-current={escolhida === 'prazo'} onClick={() => abrir('prazo')}>
                <strong>O prazo está calculado errado</strong><strong>{falsosAtrasos(prazo.casos)}</strong>
                <small>O sistema conta dias corridos, mas a promessa ao cliente é em dias úteis.</small>
              </button>
            </li>
          </ul>
        </section>

        <section className="cartao caso" ref={detalhe} aria-labelledby="titulo-causa">
          <h2 id="titulo-causa">{causa.nome}</h2>
          <dl className="fatos">
            <div><dt>Casos</dt><dd>{inteiro(causa.casos)}</dd></div>
            {causa.risco > 0 && <div><dt>Em risco</dt><dd>{reais(causa.risco)}</dd></div>}
            {causa.reposicao > 0 && <div><dt>Para repor os produtos</dt><dd>{reais(causa.reposicao)}</dd></div>}
            {causa.id === 'prazo' && <div><dt>Ainda em trânsito, no prazo</dt><dd>{inteiro(prazo.emTransito)}</dd></div>}
          </dl>
          {causa.id === 'prazo' && <p className="ajuda">Falso atraso é o pedido entregue até o prazo correto, ou que ainda está dentro dele. Entrega no fim de semana logo depois do prazo não entra aqui: conta como 1 dia de atraso. É uma escolha deste projeto.</p>}
          <Semanas semanas={causa.semanas} titulo="Casos por semana do pedido" />
          {causa.plano ? (
            <>
              <div>
                <h3>Plano proposto pelo agente</h3>
                <dl className="plano">
                  <div><dt>Evidência</dt><dd>{causa.plano.evidencia}</dd></div>
                  <div><dt>Correção</dt><dd>{causa.plano.correcao}</dd></div>
                  <div><dt>Responsável</dt><dd>{causa.plano.responsavel}</dd></div>
                  <div><dt>Como medir</dt><dd>{causa.plano.medida}</dd></div>
                </dl>
                <p className="ajuda">Correção e responsável foram escritos pelo agente em {new Date(causa.plano.criadoEm).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}. Evidência e meta são calculadas dos dados.</p>
              </div>
              <Pergunte key={causa.id} contexto={{ tipo: 'foco', foco: causa.id }} prontas={DA_CAUSA} exemplo="Pergunte sobre este plano" titulo={causa.decisao ? 'Pergunte sobre este plano' : 'Pergunte antes de aprovar'} />
              <div role="status">
                {causa.decisao && <div className={`decisao ${causa.decisao === 'aprovada' ? 'verde' : 'neutra'}`} tabIndex={-1}>
                  <strong>{causa.decisao === 'aprovada' ? 'Plano aprovado por você' : 'Plano recusado por você'}</strong>
                  <p>{causa.decisao === 'aprovada' ? `Registrado para: ${causa.plano.responsavel} (simulação). Aparece na tela Resultado.` : 'Nada muda no processo. Os casos continuam na fila.'}</p>
                </div>}
                {aviso && <p className="aviso">{aviso}</p>}
              </div>
              {causa.decisao ? (
                <div className="acoes"><button className="botao" disabled={ocupado} onClick={() => decidir('desfazer')}>Desfazer decisão</button></div>
              ) : (
                <div className="acoes">
                  <button className="botao principal" disabled={ocupado} onClick={() => decidir('aprovada')}>Aprovar plano</button>
                  <button className="botao" disabled={ocupado} onClick={() => decidir('recusada')}>Recusar</button>
                </div>
              )}
            </>
          ) : <p className="ajuda">O agente ainda não escreveu o plano desta causa.</p>}
        </section>
      </div>
      <p className="nota">Os totais são da fila inteira e não mudam com o que você trata na tela Hoje. A base só tem pedidos com problema. Os focos mostram concentração, não prova de causa. Um cliente com casos dos dois lados conta uma vez no dinheiro em risco, do lado do processo.</p>
    </>
  )
}
