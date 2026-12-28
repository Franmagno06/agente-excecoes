import { DIAS_PARA_REPOR_PEDIDO_PARADO, TETO_REENVIO_SEM_APROVACAO } from '@/dominio/config'
import type { Caso, TipoExcecao } from '@/dominio/tipos'
import { reais } from './valores'

export const ACOES = ['cobrar_transportadora', 'pedir_dado_cliente', 'reenviar', 'reembolsar', 'encaminhar'] as const
export type Acao = (typeof ACOES)[number]
export const NOME_DA_ACAO: Record<Acao, string> = {
  cobrar_transportadora: 'Cobrar a transportadora', pedir_dado_cliente: 'Pedir um dado ao cliente',
  reenviar: 'Reenviar o pedido', reembolsar: 'Reembolsar', encaminhar: 'Encaminhar a uma pessoa',
}
export type Proposta = { acao: Acao; motivo: string; mensagem: string; trocarLote?: boolean }
export type Veredito = { tipo: 'executar' | 'aprovar' | 'recusar'; custo: number; razao: string }

export const REPOR: Acao[] = ['reenviar', 'reembolsar']
const ACEITAS: Record<TipoExcecao, Acao[]> = {
  atraso_entrega: ['cobrar_transportadora', ...REPOR],
  rastreio_parado: ['cobrar_transportadora', ...REPOR],
  extravio: REPOR, avaria_transporte: REPOR, vazamento_produto: REPOR,
  item_faltante: REPOR, falha_personalizacao: REPOR,
  ruptura_pos_venda: ['reembolsar'],
  devolvido_transportadora: ['pedir_dado_cliente'],
  endereco_divergente: ['pedir_dado_cliente'],
  pagamento_pendente: ['pedir_dado_cliente'],
}
const LOTE_COM_VAZAMENTO = { sku: 'APC-1067', lote: 'L2607-B' }

/** Atraso longo, sem entrega: esperar deixa de ser a única saída. */
export const podeReporParado = (c: Caso) =>
  (c.tipo === 'atraso_entrega' || c.tipo === 'rastreio_parado') && !c.dataEntrega && c.diasAtraso > DIAS_PARA_REPOR_PEDIDO_PARADO

/** Reenviar custa menos que a perda esperada: só cobrar deixa o cliente sem solução. */
export const reporCompensa = (c: Caso) => podeReporParado(c) && c.custoReenvio < c.risco

export const ESPERA: Record<string, string> = { aguardando_cliente: 'o cliente', aguardando_transportadora: 'a transportadora' }

/** O que a pessoa precisa conferir e a conta não mostra. Não muda o veredito. */
export const conferir = (caso: Caso) =>
  ESPERA[caso.status] ? `Este pedido já aguarda ${ESPERA[caso.status]}. Os dados não dizem o que falta.` : ''

/** Vai junto com o reenvio, também quando o agente age sozinho e ninguém confere. */
export const instrucaoDeProducao = (caso: Caso, acao: Acao) =>
  acao === 'reenviar' && caso.foco === 'imp-02' ? 'Produzir o item novo em outra impressora, porque a IMP-02 concentra as falhas.' : ''

const recusar = (razao: string): Veredito => ({ tipo: 'recusar', custo: 0, razao })

/** Última palavra sobre a ação proposta pelo agente. Não depende do modelo e não pode ser contornada por ele. */
export function avaliar(caso: Caso, { acao, trocarLote }: Proposta): Veredito {
  if (caso.falsoAtraso) return recusar('O pedido está dentro do prazo correto: não há o que tratar.')
  if (acao === 'encaminhar') return { tipo: 'aprovar', custo: 0, razao: 'O caso precisa da análise de uma pessoa.' }
  if (caso.tipo === 'ruptura_pos_venda' && acao === 'reenviar') return recusar('Não há estoque para reenviar.')
  if (!ACEITAS[caso.tipo].includes(acao)) return recusar('Esta ação não resolve este tipo de exceção.')
  if (acao === 'cobrar_transportadora' && reporCompensa(caso))
    return recusar(`O atraso passa de ${DIAS_PARA_REPOR_PEDIDO_PARADO} dias úteis, e reenviar custa menos que a perda esperada: só cobrar não basta.`)
  if (!REPOR.includes(acao)) return {
    tipo: 'executar', custo: 0,
    razao: `Só ${acao === 'pedir_dado_cliente' ? 'pede um dado ao cliente' : 'cobra a transportadora'}: não gasta dinheiro nem altera o pedido.`,
  }

  const parado = caso.tipo === 'atraso_entrega' || caso.tipo === 'rastreio_parado'
  if (parado && caso.dataEntrega) return recusar('O pedido já foi entregue.')
  if (parado && caso.diasAtraso <= DIAS_PARA_REPOR_PEDIDO_PARADO)
    return recusar(`Só é possível repor ou reembolsar com mais de ${DIAS_PARA_REPOR_PEDIDO_PARADO} dias úteis de atraso.`)

  if (acao === 'reembolsar')
    return { tipo: 'aprovar', custo: caso.valor, razao: 'Todo reembolso passa por uma pessoa.' }

  if (caso.sku === LOTE_COM_VAZAMENTO.sku && caso.lote === LOTE_COM_VAZAMENTO.lote && !trocarLote)
    return recusar('Este lote tem casos de vazamento: o reenvio precisa trocar o lote.')

  const custo = Math.round(caso.custoReenvio * 100) / 100
  if (parado) return { tipo: 'aprovar', custo, razao: 'O pedido original ainda pode chegar.' }
  const teto = reais(TETO_REENVIO_SEM_APROVACAO)
  if (custo <= TETO_REENVIO_SEM_APROVACAO && ESPERA[caso.status])
    return { tipo: 'aprovar', custo, razao: `O pedido já aguarda ${ESPERA[caso.status]}: confirme antes de reenviar.` }
  return custo <= TETO_REENVIO_SEM_APROVACAO
    ? { tipo: 'executar', custo, razao: `Reenvio dentro do limite de ${teto}.` }
    : { tipo: 'aprovar', custo, razao: `Reenvio acima do limite de ${teto}.` }
}

/** O que a política não recusa neste pedido, além de encaminhar. Evita que o agente gaste chamadas com ações sem saída. */
export const acoesAceitas = (caso: Caso): Acao[] =>
  ACOES.filter(acao => acao !== 'encaminhar' && avaliar(caso, { acao, motivo: '', mensagem: '', trocarLote: true }).tipo !== 'recusar')
