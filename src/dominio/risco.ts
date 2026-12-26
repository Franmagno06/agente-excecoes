import { CHANCE_RECOMPRA, CMV, DATA_REFERENCIA, PERDA_POR_EXCECAO, RECEITA_ALTO_VALOR } from './config'
import { diasUteisAtraso, prazoCorreto } from './prazo'
import type { Caso, Cliente, Pedido, TipoExcecao, Transporte } from './tipos'

const PODE_CANCELAR = new Set<TipoExcecao>(['atraso_entrega', 'rastreio_parado', 'extravio'])
const EXIGE_REPOSICAO = new Set<TipoExcecao>([
  'extravio', 'avaria_transporte', 'vazamento_produto', 'item_faltante', 'falha_personalizacao',
])

// Tabela da empresa: dias úteis de atraso e chance de o cliente cancelar.
export const FAIXAS = [
  { ate: 0, chance: 0, texto: 'o prazo ainda não venceu' },
  { ate: 2, chance: 0.04, texto: 'atraso de 1 a 2 dias úteis' },
  { ate: 5, chance: 0.1, texto: 'atraso de 3 a 5 dias úteis' },
  { ate: 10, chance: 0.22, texto: 'atraso de 6 a 10 dias úteis' },
  { ate: Infinity, chance: 0.4, texto: 'atraso de mais de 10 dias úteis' },
]
const faixa = (dias: number) => FAIXAS.find(f => dias <= f.ate)!

export const chanceCancelar = (dias: number): number => faixa(dias).chance

/** De onde vem a chance de cancelar, ou por que ela não conta neste caso. */
export function motivoCancelamento({ tipo, dataEntrega, diasAtraso }: Pick<Caso, 'tipo' | 'dataEntrega' | 'diasAtraso'>): string {
  if (!PODE_CANCELAR.has(tipo)) return 'este projeto só conta cancelamento em atraso, rastreio parado e extravio. É uma escolha do projeto, não uma regra da empresa'
  if (dataEntrega) return 'o pedido já foi entregue'
  return faixa(diasAtraso).texto
}

export function calcularCaso(p: Pedido, c: Cliente, t: Transporte): Caso {
  const prazo = prazoCorreto(p.dataPedido, t.sla)
  const diasAtraso = diasUteisAtraso(prazo, p.dataEntrega ?? DATA_REFERENCIA)
  const falsoAtraso = p.tipo === 'atraso_entrega' && diasAtraso === 0
  const riscoCancelamento =
    PODE_CANCELAR.has(p.tipo) && !p.dataEntrega ? chanceCancelar(diasAtraso) * p.valor : 0
  const recompra = c.receita > RECEITA_ALTO_VALOR ? CHANCE_RECOMPRA.altoValor : CHANCE_RECOMPRA.comum
  const riscoRecompra = falsoAtraso ? 0 : (recompra * PERDA_POR_EXCECAO * c.receita) / c.nPedidos
  return {
    ...p, prazoCorreto: prazo, diasAtraso, falsoAtraso, riscoCancelamento, riscoRecompra,
    risco: riscoCancelamento + riscoRecompra, custoReenvio: CMV * p.valor + t.frete,
    exigeReposicao: EXIGE_REPOSICAO.has(p.tipo), foco: null, cliente: c,
  }
}
