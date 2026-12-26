import { resumirCausas, somarReposicao, type CausaId } from '@/dominio/causas'
import { CASOS_POR_DIA, CHANCE_RECOMPRA, RECEITA_ALTO_VALOR } from '@/dominio/config'
import { comparar, filaPorChegada, filaPorRisco, riscoTotal } from '@/dominio/fila'
import { chanceCancelar, motivoCancelamento } from '@/dominio/risco'
import { TIPOS, type Caso } from '@/dominio/tipos'
import { NOME_DA_SITUACAO } from '@/componentes/textos'
import { avaliar, NOME_DA_ACAO } from '@/politica/avaliar'
import { reais } from '@/politica/valores'
import { MINUTOS_ATE_LIBERAR, type Estado, type Execucao, type Passo, type Repositorio } from './repositorio'

export type ExecucaoPublica = Omit<Execucao, 'sessao'>
/** Uma linha da resposta de /api/investigar. A última é sempre a execução, ou um erro. */
export type Evento = { passo: Passo } | { execucao: ExecucaoPublica } | { erro: string }
export type CasoPublico = ReturnType<typeof paraPublico>
export type PainelCausas = Awaited<ReturnType<typeof montarCausas>>
export type PainelResultado = Awaited<ReturnType<typeof montarResultado>>
export type Painel = Awaited<ReturnType<typeof montarPainel>>

const RESOLVIDO = new Set<Estado>(['executada', 'aprovada'])
/** Cobrar a transportadora não entrega o pedido: ele continua em risco até chegar. */
const emAberto = (c: Caso, e?: ExecucaoPublica) =>
  !e || !RESOLVIDO.has(e.estado) || (e.proposta?.acao === 'cobrar_transportadora' && !c.dataEntrega)
/** Sem cota, a investigação é encerrada antes do primeiro passo. */
const nemComecou = (e: Execucao) => e.estado === 'falhou' && !e.passos.length

/** Lista fechada de campos: o ID e a receita total do cliente não vão para o navegador. O ticket médio vai, para explicar o risco. */
export function paraPublico(c: Caso) {
  const altoValor = c.cliente.receita > RECEITA_ALTO_VALOR
  const motivos = [
    c.diasAtraso > 0 && `${c.diasAtraso} ${c.diasAtraso === 1 ? 'dia útil' : 'dias úteis'} de atraso`,
    altoValor && 'cliente de alto valor',
  ].filter(Boolean).join(', ') || `pedido de ${reais(c.valor)}`
  return {
    orderId: c.orderId, tipo: c.tipo, produto: c.descricao, marca: c.marca, valor: c.valor,
    transportadora: c.transportadora, uf: c.uf, diasAtraso: c.diasAtraso, foco: c.foco,
    risco: c.risco, riscoCancelamento: c.riscoCancelamento, riscoRecompra: c.riscoRecompra,
    chanceCancelar: c.riscoCancelamento ? chanceCancelar(c.diasAtraso) : 0,
    motivoCancelamento: motivoCancelamento(c),
    altoValor, nPedidos: c.cliente.nPedidos,
    ticketMedio: Math.round((c.cliente.receita / c.cliente.nPedidos) * 100) / 100,
    chanceRecompra: altoValor ? CHANCE_RECOMPRA.altoValor : CHANCE_RECOMPRA.comum,
    situacao: NOME_DA_SITUACAO[c.status] ?? c.status, emAndamento: c.status.startsWith('aguardando'),
    motivo: motivos[0].toUpperCase() + motivos.slice(1),
  }
}

export function execucaoPublica(e: Execucao, agora = Date.now()): ExecucaoPublica {
  const { id, orderId, passos, proposta, custo, modelo, gravada, criadaEm } = e
  // O visitante fechou a página e a investigação não terminou: o caso pode ser retomado.
  const abandonada = e.estado === 'investigando' && agora - Date.parse(criadaEm) > MINUTOS_ATE_LIBERAR * 60_000
  return { id, orderId, estado: abandonada ? 'falhou' : e.estado, passos, proposta, custo, modelo, gravada, criadaEm }
}

/** Tudo o que a tela Hoje mostra para um visitante. */
export async function montarPainel(repo: Repositorio, sessao: string, instante?: number) {
  const [todos, registro, limpeza] = await Promise.all([
    repo.todosOsCasos(), repo.registro(sessao), repo.falsosEncerrados(sessao),
  ])
  const falsosEncerrados = limpeza?.quantidade ?? 0
  const agora = instante ?? Date.now()
  const execucoes: Record<string, ExecucaoPublica> = {}
  for (const e of registro) {
    if (nemComecou(e)) continue
    execucoes[e.orderId] ??= execucaoPublica(e, agora)
  }
  const abertos = todos.filter(c => emAberto(c, execucoes[c.orderId]))
  const fila = filaPorRisco(todos)
  const doDia = fila.slice(0, CASOS_POR_DIA)
  return {
    casos: doDia.map(paraPublico),
    // O filtro só vê os casos do dia: a tela avisa quais tipos ficaram de fora.
    foraDoDia: TIPOS.filter(t => !doDia.some(c => c.tipo === t)).map(tipo => ({ tipo, casos: fila.filter(c => c.tipo === tipo).length })).filter(t => t.casos),
    execucoes,
    dia: comparar(todos, 1, 1),
    numeros: {
      risco: riscoTotal(abertos),
      pedidos: abertos.length - falsosEncerrados,
      falsos: todos.filter(c => c.falsoAtraso).length - falsosEncerrados,
      falsosEncerrados,
      aguardando: Object.values(execucoes).filter(e => e.estado === 'aguardando').length,
    },
  }
}

/** Tudo o que a tela Causas mostra: os focos e o erro no prazo, com o plano de cada um. */
export async function montarCausas(repo: Repositorio, sessao: string) {
  const [casos, planos, decisoes] = await Promise.all([repo.todosOsCasos(), repo.planos(), repo.decisoesPlanos(sessao)])
  const { focos, prazo, ...totais } = resumirCausas(casos)
  const comPlano = (id: CausaId) => ({ plano: planos[id] ?? null, decisao: decisoes.find(d => d.foco === id)?.decisao ?? null })
  return {
    ...totais, prazo,
    causas: [
      ...focos.map(f => ({ ...f, id: f.id as CausaId, ...comPlano(f.id) })),
      { id: 'prazo' as CausaId, nome: 'Prazo calculado errado', grupo: '', universo: 0, casos: prazo.casos, falsos: prazo.casos, risco: 0, reposicao: 0, semanas: prazo.semanas, ...comPlano('prazo') },
    ],
  }
}

const PERIODOS = [1, 3, 5, 10]

/** Tudo o que a tela Resultado mostra. A taxa de casos resolvidos é aplicada no navegador. */
export async function montarResultado(repo: Repositorio, sessao: string) {
  const [casos, execucoes, decisoes, limpeza] = await Promise.all([repo.todosOsCasos(), repo.registro(sessao), repo.decisoesPlanos(sessao), repo.falsosEncerrados(sessao)])
  const nomes = Object.fromEntries(resumirCausas(casos).focos.map(f => [f.id, f.nome])) as Partial<Record<CausaId, string>>
  const agora = Date.now()
  const publicas = execucoes.filter(e => !nemComecou(e)).map(e => execucaoPublica(e, agora))
  return {
    risco: riscoTotal(casos),
    reposicao: somarReposicao(casos),
    periodos: PERIODOS.map(dias => { const { risco, chegada } = comparar(casos, dias, 1); return { dias, risco, chegada } }),
    registro: [
      ...publicas.map(e => ({
        quando: e.criadaEm, assunto: e.orderId, estado: e.estado,
        texto: e.proposta ? `${NOME_DA_ACAO[e.proposta.acao]}${e.custo ? `, ${reais(e.custo)}` : ''}` : 'Investigação sem ação',
      })),
      ...decisoes.map(d => ({ quando: d.criadaEm, assunto: nomes[d.foco] ?? 'Cálculo do prazo', estado: d.decisao, texto: 'Plano de ação' })),
      ...(limpeza ? [{
        quando: limpeza.criadaEm, assunto: 'Falsos atrasos', estado: 'aprovada' as const,
        texto: `${limpeza.quantidade} ${limpeza.quantidade === 1 ? 'pedido encerrado' : 'pedidos encerrados'}, sem atraso real`,
      }] : []),
    ].sort((a, b) => Date.parse(b.quando) - Date.parse(a.quando)),
    mensagens: publicas.filter(e => RESOLVIDO.has(e.estado) && e.proposta?.mensagem).map(e => ({
      orderId: e.orderId, quando: e.criadaEm, texto: e.proposta!.mensagem,
      para: e.proposta!.acao === 'cobrar_transportadora' ? 'Transportadora' : 'Cliente',
    })),
  }
}

/** A página inicial: a fila inteira na ordem de chegada, '1' para os casos de maior risco do dia. */
export async function montarAbertura(repo: Repositorio) {
  const casos = await repo.todosOsCasos()
  const doDia = new Set(filaPorRisco(casos).slice(0, CASOS_POR_DIA))
  const marcas = filaPorChegada(casos).map(c => (doDia.has(c) ? '1' : '0')).join('')
  const reenvios = casos.filter(c => c.exigeReposicao)
  const { risco, chegada } = comparar(casos, 1, 1)
  return {
    marcas, risco, chegada, porDia: CASOS_POR_DIA,
    entrePrimeiros: marcas.slice(0, CASOS_POR_DIA).replaceAll('0', '').length,
    semAprovacao: reenvios.filter(c => avaliar(c, { acao: 'reenviar', motivo: '', mensagem: '', trocarLote: true }).tipo === 'executar').length / (reenvios.length || 1),
  }
}
