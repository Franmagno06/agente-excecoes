import { CASOS_POR_DIA, CHANCE_RECOMPRA, RECEITA_ALTO_VALOR } from '@/dominio/config'
import { comparar, filaPorRisco, riscoTotal } from '@/dominio/fila'
import { chanceCancelar, motivoCancelamento } from '@/dominio/risco'
import type { Caso } from '@/dominio/tipos'
import { reais } from '@/politica/valores'
import { MINUTOS_ATE_LIBERAR, type Estado, type Execucao, type Passo, type Repositorio } from './repositorio'

export type ExecucaoPublica = Omit<Execucao, 'sessao'>
/** Uma linha da resposta de /api/investigar. A última é sempre a execução, ou um erro. */
export type Evento = { passo: Passo } | { execucao: ExecucaoPublica } | { erro: string }
export type CasoPublico = ReturnType<typeof paraPublico>
export type Painel = Awaited<ReturnType<typeof montarPainel>>

const RESOLVIDO = new Set<Estado>(['executada', 'aprovada'])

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
export async function montarPainel(repo: Repositorio, sessao: string, agora = Date.now()) {
  const [todos, registro, falsosEncerrados] = await Promise.all([
    repo.todosOsCasos(), repo.registro(sessao), repo.falsosEncerrados(sessao),
  ])
  const execucoes: Record<string, ExecucaoPublica> = {}
  for (const e of registro) {
    if (e.estado === 'falhou' && !e.passos.length) continue
    execucoes[e.orderId] ??= execucaoPublica(e, agora)
  }
  const abertos = todos.filter(c => !RESOLVIDO.has(execucoes[c.orderId]?.estado))
  return {
    casos: filaPorRisco(todos).slice(0, CASOS_POR_DIA).map(paraPublico),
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
