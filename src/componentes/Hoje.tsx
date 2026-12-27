'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import type { CasoPublico, Evento, ExecucaoPublica, Painel } from '@/dados/publico'
import type { Passo } from '@/dados/repositorio'
import { TIPOS } from '@/dominio/tipos'
import { reais } from '@/politica/valores'
import { Caso } from './Caso'
import { enviar } from './enviar'
import { TAMANHO_DO_LOTE, tratarLote, type ResultadoDoCaso } from './lote'
import { useFocoNaDecisao } from './foco'
import { ETIQUETA, falsosAtrasos, inteiro, mil, NOME_DO_TIPO } from './textos'

const PRIMEIROS = 7

/** Lê a resposta do servidor linha a linha, conforme os passos chegam. */
async function* lerEventos(corpo: ReadableStream<Uint8Array<ArrayBuffer>>): AsyncGenerator<Evento> {
  const leitor = corpo.pipeThrough(new TextDecoderStream()).getReader()
  let resto = ''
  for (let parte = await leitor.read(); !parte.done; parte = await leitor.read()) {
    const linhas = (resto + parte.value).split('\n')
    resto = linhas.pop()!
    for (const l of linhas) if (l) yield JSON.parse(l)
  }
}

export function Etiqueta({ caso, execucao }: { caso: CasoPublico; execucao?: ExecucaoPublica }) {
  const [texto, classe] = (execucao && !execucao.gravada && ETIQUETA[execucao.estado])
    || (caso.foco ? ['Mudar processo', 'azul'] : ['Caso a caso', 'neutra'])
  return <span className={`etiqueta ${classe}`}>{texto}</span>
}

export function Hoje({ painel }: { painel: Painel }) {
  const router = useRouter()
  const { casos, numeros, dia, foraDoDia } = painel
  const [selecionado, setSelecionado] = useState((casos.find(c => !painel.execucoes[c.orderId]) ?? casos[0])?.orderId)
  const [filtro, setFiltro] = useState('')
  const [quantos, setQuantos] = useState(PRIMEIROS)
  const [aoVivo, setAoVivo] = useState<{ orderId: string; passos: Passo[] } | null>(null)
  const [recebidas, setRecebidas] = useState<Record<string, ExecucaoPublica>>({})
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [semCota, setSemCota] = useState(false)
  // Por execução: o texto editado sobrevive à troca de caso.
  const [rascunhos, setRascunhos] = useState<Record<string, string | null>>({})
  const trava = useRef(false)
  const painelDoCaso = useRef<HTMLDivElement>(null)
  const fila = useRef<HTMLElement>(null)

  // A do servidor vale, a menos que a recém-chegada seja mais nova ou uma gravação.
  const execucaoDe = (id: string): ExecucaoPublica | undefined => {
    const [salva, nova] = [painel.execucoes[id], recebidas[id]]
    return nova && (nova.gravada || !salva || nova.criadaEm > salva.criadaEm) ? nova : salva
  }
  const livre = (c: CasoPublico) => ['falhou', undefined].includes(execucaoDe(c.orderId)?.estado)

  // Investigação iniciada em outra aba ou antes de recarregar: acompanha até terminar.
  const emOutroLugar = !aoVivo && Object.values(painel.execucoes).some(e => e.estado === 'investigando')
  useEffect(() => {
    if (!emOutroLugar) return
    const relogio = setInterval(() => router.refresh(), 4000)
    return () => clearInterval(relogio)
  }, [emOutroLugar, router])

  async function investigar(orderId: string): Promise<ResultadoDoCaso> {
    setSelecionado(orderId)
    setAoVivo({ orderId, passos: [] })
    let resultado: ResultadoDoCaso = 'erro'
    try {
      const r = await fetch('/api/investigar', { method: 'POST', body: JSON.stringify({ orderId }) })
      if (!r.ok || !r.body) {
        setAviso((await r.json()).erro)
        if (r.status !== 429) return 'erro'
        setSemCota(true)
        return 'sem-cota'
      }
      const restantes = r.headers.get('x-casos-restantes')
      for await (const e of lerEventos(r.body)) {
        if ('passo' in e) setAoVivo(a => a && { ...a, passos: [...a.passos, e.passo] })
        else if ('erro' in e) setAviso(e.erro)
        else {
          const { execucao } = e
          setRecebidas(antes => ({ ...antes, [orderId]: execucao }))
          const limite = execucao.gravada || execucao.passos.at(-1)?.titulo.startsWith('Limite')
          if (limite) setSemCota(true)
          resultado = limite ? 'sem-cota' : execucao.estado === 'falhou' ? 'erro' : execucao.estado === 'aguardando' ? 'aguardando' : 'feito'
          setAviso(limite ? 'O limite de uso da IA foi atingido.'
            : execucao.estado === 'falhou' ? `A IA não terminou a investigação.${execucao.modelo ? '' : ' Este caso não conta no seu limite de hoje.'}`
            : restantes ? `Investigação concluída. Casos ao vivo que restam hoje: ${restantes}.` : '')
        }
      }
    } catch {
      setAviso('A conexão caiu durante a investigação. O agente termina no servidor, e o caso aparece aqui em instantes.')
    } finally {
      setAoVivo(null)
      router.refresh()
    }
    return resultado
  }

  /** Uma operação por vez: evita cliques repetidos. */
  async function fazer(acao: () => Promise<string | void>) {
    if (trava.current) return
    trava.current = true
    avisarQueAgiu()
    setOcupado(true)
    setAviso('')
    try {
      const texto = await acao()
      if (texto) setAviso(texto)
    } finally {
      trava.current = false
      setOcupado(false)
    }
  }

  const tratarProximos = () => fazer(async () => {
    const { aviso, abrir } = await tratarLote(filtrados.map(f => f.caso).filter(livre).map(c => c.orderId), investigar)
    if (abrir) setSelecionado(abrir)
    return aviso
  })
  const limparFalsos = () => fazer(async () => {
    const erro = await enviar('/api/limpar-falsos')
    router.refresh()
    return erro ?? `${falsosAtrasos(numeros.falsos)} ${numeros.falsos === 1 ? 'encerrado' : 'encerrados'}: pelo prazo correto, não há atraso. Nenhum cliente foi avisado.`
  })
  const decidir = (id: string, decisao: 'aprovada' | 'recusada', mensagem?: string) => fazer(async () => {
    const erro = await enviar('/api/decidir', { id, decisao, mensagem })
    router.refresh()
    return erro ?? (decisao === 'aprovada' ? 'Aprovado. A mensagem foi para a caixa de saída (simulação).' : 'Recusado. Nada foi feito.')
  })

  function abrir(orderId: string) {
    setSelecionado(orderId)
    if (window.matchMedia('(max-width: 900px)').matches) painelDoCaso.current?.scrollIntoView()
  }

  const passa = (caso: CasoPublico, f: string) =>
    !f || (f === 'aguardando' ? execucaoDe(caso.orderId)?.estado === 'aguardando' : f === 'andamento' ? caso.emAndamento : caso.tipo === f)
  /** O caso aberto acompanha o filtro, para ninguém agir em um pedido fora da lista. */
  function filtrar(f: string) {
    setFiltro(f)
    setQuantos(PRIMEIROS)
    const primeiro = casos.find(c => passa(c, f))
    if (primeiro && !ocupado && !(atual && passa(atual, f))) setSelecionado(primeiro.orderId)
  }

  const filtrados = casos.map((caso, i) => ({ caso, posicao: i + 1 })).filter(({ caso }) => passa(caso, filtro))
  const indice = casos.findIndex(c => c.orderId === selecionado)
  const atual = casos[indice]
  const execucaoAtual = atual && execucaoDe(atual.orderId)
  const avisarQueAgiu = useFocoNaDecisao(painelDoCaso, `${selecionado} ${aoVivo ? '' : execucaoAtual?.estado}`)
  const tiposNaFila = TIPOS.filter(t => casos.some(c => c.tipo === t))

  return (
    <>
      <div className="abertura">
        <div>
          <h1>Quais pedidos tratar hoje, e por quê?</h1>
          <p>Os {casos.length} de maior risco cobrem {mil(dia.risco)}. Por ordem de chegada, seriam {mil(dia.chegada)}.</p>
        </div>
        {numeros.falsos > 0
          ? <button className="botao" onClick={limparFalsos} disabled={ocupado}>Limpar {falsosAtrasos(numeros.falsos)}</button>
          : numeros.falsosEncerrados > 0 && <span className="etiqueta verde">{falsosAtrasos(numeros.falsosEncerrados)} {numeros.falsosEncerrados === 1 ? 'encerrado' : 'encerrados'}</span>}
      </div>

      <dl className="cartao numeros">
        <div><dt>em risco na fila</dt><dd>{mil(numeros.risco)}</dd></div>
        <div><dt>pedidos na fila</dt><dd>{inteiro(numeros.pedidos)}</dd></div>
        <div><dt>falsos atrasos: no prazo, em dias úteis</dt><dd>{inteiro(numeros.falsos)}</dd></div>
        <div><dt>aguardando sua aprovação</dt><dd>{inteiro(numeros.aguardando)}</dd></div>
      </dl>

      <p className="aviso" role="status">{aviso}</p>

      <div className="colunas">
        <section className="cartao fila" ref={fila} aria-labelledby="titulo-fila">
          <div className="topo-fila">
            <h2 id="titulo-fila">Fila de hoje</h2>
            <select aria-label="Filtrar a fila" value={filtro} onChange={e => filtrar(e.target.value)}>
              <option value="">Todos os casos</option>
              <option value="aguardando">Aguardando você</option>
              <option value="andamento">Aguardando cliente ou transportadora</option>
              {tiposNaFila.map(t => <option key={t} value={t}>{NOME_DO_TIPO[t]}</option>)}
            </select>
            <span>Em risco</span>
          </div>
          <ol>
            {filtrados.slice(0, quantos).map(({ caso, posicao }) => (
              <li key={caso.orderId}>
                <button className="linha" aria-current={caso.orderId === selecionado} onClick={() => abrir(caso.orderId)}>
                  <span className="posicao">{posicao}</span>
                  <span className="descricao">
                    <strong>{NOME_DO_TIPO[caso.tipo]} · {caso.orderId}</strong>
                    <small>{caso.motivo}{caso.emAndamento && ` · ${caso.situacao.toLowerCase()}`}</small>
                  </span>
                  <Etiqueta caso={caso} execucao={execucaoDe(caso.orderId)} />
                  <strong className="valor">{reais(caso.risco)}</strong>
                </button>
              </li>
            ))}
          </ol>
          {!filtrados.length && <p className="vazio">Nenhum caso com este filtro.</p>}
          {foraDoDia.length > 0 && <p className="fora-do-dia">Estes são os {casos.length} de maior risco, o que o time trata em um dia. Nenhum caso destes tipos entrou, porque cada um põe menos dinheiro em risco: {foraDoDia.map(t => `${NOME_DO_TIPO[t.tipo].toLowerCase()} (${inteiro(t.casos)})`).join(', ')}.</p>}
          <div className="rodape-fila">
            <span>{Math.min(quantos, filtrados.length)} de {filtrados.length} casos</span>
            {quantos < filtrados.length && <button className="link" onClick={() => setQuantos(q => q + 20)}>Ver mais</button>}
            <button className="botao" onClick={tratarProximos} disabled={ocupado || semCota || !filtrados.some(f => livre(f.caso))}>
              {ocupado && aoVivo ? 'O agente está trabalhando…' : semCota ? 'Limite da IA atingido' : `Tratar os próximos ${TAMANHO_DO_LOTE}`}
            </button>
          </div>
        </section>

        <div className="lado" ref={painelDoCaso}>
        <button className="voltar" onClick={() => fila.current?.scrollIntoView()}>↑ Voltar à fila</button>
        <section className="cartao caso" aria-label="Caso selecionado">
          {atual ? (
            <Caso
              key={`${atual.orderId}-${execucaoAtual?.id}`}
              caso={atual} posicao={indice + 1} execucao={execucaoAtual}
              passosAoVivo={aoVivo?.orderId === atual.orderId ? aoVivo.passos : null} ocupado={ocupado} semCota={semCota}
              aoInvestigar={() => fazer(async () => { await investigar(atual.orderId) })} aoDecidir={decidir}
              rascunho={rascunhos[execucaoAtual?.id ?? ''] ?? null} aoEditar={texto => execucaoAtual && setRascunhos(r => ({ ...r, [execucaoAtual.id]: texto }))}
            />
          ) : <p>A fila está vazia.</p>}
        </section>
        </div>
      </div>
    </>
  )
}
