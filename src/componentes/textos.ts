import type { Estado } from '@/dados/repositorio'
import type { TipoExcecao } from '@/dominio/tipos'

export const NOME_DO_TIPO: Record<TipoExcecao, string> = {
  atraso_entrega: 'Atraso', extravio: 'Extravio', rastreio_parado: 'Rastreio parado',
  devolvido_transportadora: 'Devolvido', avaria_transporte: 'Avaria', vazamento_produto: 'Vazamento',
  item_faltante: 'Item faltante', falha_personalizacao: 'Personalização', pagamento_pendente: 'Pagamento pendente',
  ruptura_pos_venda: 'Ruptura', endereco_divergente: 'Endereço divergente',
}
/** A situação que veio nos dados, antes de o agente agir. */
export const NOME_DA_SITUACAO: Record<string, string> = {
  aberta: 'Aberta', em_analise: 'Em análise', aguardando_cliente: 'Aguardando o cliente', aguardando_transportadora: 'Aguardando a transportadora',
}
/** Situações que aparecem no lugar da etiqueta do caso. */
export const ETIQUETA: Partial<Record<Estado, [texto: string, classe: string]>> = {
  investigando: ['Investigando', 'azul'], aguardando: ['Aguardando você', 'ambar'],
  executada: ['Feito pelo agente', 'verde'], aprovada: ['Aprovado', 'verde'],
  encaminhada: ['Com uma pessoa', 'ambar'], recusada: ['Recusado', 'neutra'],
}
export const mil = (v: number) =>
  `R$\u00a0${(v / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}\u00a0mil`
export const inteiro = (v: number) => v.toLocaleString('pt-BR')
export const falsosAtrasos = (n: number) => `${inteiro(n)} ${n === 1 ? 'falso atraso' : 'falsos atrasos'}`
export const porcento = (v: number) => `${Math.round(v * 100)}%`
