import { CMV } from '@/dominio/config'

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

/** Desconto, cupom ou porcentagem: promessas que o agente não pode fazer sozinho. */
export const prometeDesconto = (texto: string) => /%|por cento|desconto|cupom|cupons/i.test(texto)

/** Valores em R$ citados no texto que não vieram das consultas do agente. */
export function valoresDesconhecidos(texto: string, permitidos: number[]): number[] {
  return [...texto.matchAll(EM_REAIS)]
    .map(m => paraNumero(m[1] ?? m[2]))
    .filter(v => !permitidos.some(p => Math.abs(p - v) < 0.005))
}
