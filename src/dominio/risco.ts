import { CMV, DATA_REFERENCIA, PERDA_RECOMPRA, RECEITA_ALTO_VALOR } from './config'
import { diasUteisAtraso, prazoCorreto } from './prazo'
import type { Caso, Cliente, Pedido, TipoExcecao, Transporte } from './tipos'

const PODE_CANCELAR = new Set<TipoExcecao>(['atraso_entrega', 'rastreio_parado', 'extravio'])
const EXIGE_REPOSICAO = new Set<TipoExcecao>([
  'extravio', 'avaria_transporte', 'vazamento_produto', 'item_faltante', 'falha_personalizacao',
])

export function chanceCancelar(dias: number): number {
  if (dias <= 0) return 0
  if (dias <= 2) return 0.04
  if (dias <= 5) return 0.1
  if (dias <= 10) return 0.22
  return 0.4
}

export function calcularCaso(p: Pedido, c: Cliente, t: Transporte): Caso {
  const prazo = prazoCorreto(p.dataPedido, t.sla)
  const diasAtraso = diasUteisAtraso(prazo, p.dataEntrega ?? DATA_REFERENCIA)
  const falsoAtraso = p.tipo === 'atraso_entrega' && diasAtraso === 0
  const riscoCancelamento =
    PODE_CANCELAR.has(p.tipo) && !p.dataEntrega ? chanceCancelar(diasAtraso) * p.valor : 0
  const perda = c.receita > RECEITA_ALTO_VALOR ? PERDA_RECOMPRA.altoValor : PERDA_RECOMPRA.comum
  const riscoRecompra = falsoAtraso ? 0 : (perda * c.receita) / c.nPedidos
  return {
    ...p, prazoCorreto: prazo, diasAtraso, falsoAtraso, riscoCancelamento, riscoRecompra,
    risco: riscoCancelamento + riscoRecompra, custoReenvio: CMV * p.valor + t.frete,
    exigeReposicao: EXIGE_REPOSICAO.has(p.tipo), foco: null, cliente: c,
  }
}
