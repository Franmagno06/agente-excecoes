import { CMV, DATA_REFERENCIA } from '@/dominio/config'

export const reais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
/** De onde vem o custo de um reenvio, em palavras. */
export const contaDoReenvio = (valor: number, custo: number) =>
  `${Math.round(CMV * 100)}% de ${reais(valor)}, o custo médio do produto, mais ${reais(custo - CMV * valor)} de frete`

const NUMERO = String.raw`\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?(?!\d)`
const EM_REAIS = new RegExp(String.raw`R\$\s*(${NUMERO})|(${NUMERO})\s*reais`, 'gi')

export function paraNumero(texto: string): number {
  const milhar = /^\d{1,3}(\.\d{3})+/.test(texto)
  return Number((milhar ? texto.replaceAll('.', '') : texto).replace(',', '.'))
}

/** Desconto, cupom, frete grátis ou porcentagem: promessas que o agente não pode fazer sozinho. */
export const prometeDesconto = (texto: string) => /%|por cento|desconto|cupom|cupons|frete gr[aá]t/i.test(texto)
/** Dinheiro de volta. "Devolvido pela transportadora" é o pedido, não o dinheiro. */
export const prometeReembolso = (texto: string) =>
  /reembols|estorn|devol[^.!?]*(valor|dinheiro|pagamento)|(valor|dinheiro|pagamento)[^.!?]*(devol|de volta)/i.test(texto)

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const PRAZO = /amanhã|(?:em|dentro de) (?:até )?(?:\d+|um|uma|dois|duas|três|cinco|poucos|poucas|alguns|algumas) (?:dia|hora|semana)|nos próximos|na próxima semana|(?:segunda|terça|quarta|quinta|sexta)-feira|sábado|domingo|(?:cheg|entreg|receb)[^.!?]*(?<!até )hoje/i
const DATA = new RegExp(String.raw`(?<!\d)(\d{1,2})(?:/(\d{1,2})(?!\d)| de (${MESES.join('|')}))`, 'gi')
/** Data ou prazo de chegada. Datas entre o pedido e hoje são fatos já ocorridos. */
export function prometeData(texto: string, dataPedido: string): boolean {
  return PRAZO.test(texto) || [...texto.matchAll(DATA)].some(([, dia, mes, nome]) => {
    const data = `${String(mes ?? MESES.indexOf(nome.toLowerCase()) + 1).padStart(2, '0')}-${dia.padStart(2, '0')}`
    return data < dataPedido.slice(5) || data > DATA_REFERENCIA.slice(5)
  })
}

/** Valores em R$ citados no texto que não vieram das consultas do agente. */
export function valoresDesconhecidos(texto: string, permitidos: number[]): number[] {
  return [...texto.matchAll(EM_REAIS)]
    .map(m => paraNumero(m[1] ?? m[2]))
    .filter(v => !permitidos.some(p => Math.abs(p - v) < 0.005))
}
