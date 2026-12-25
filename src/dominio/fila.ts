import { CASOS_POR_DIA } from './config'
import type { Caso } from './tipos'

const texto = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
const chegada = (a: Caso, b: Caso) => texto(a.dataAbertura, b.dataAbertura) || texto(a.orderId, b.orderId)

export const filaPorRisco = (casos: Caso[]): Caso[] =>
  casos.filter(c => !c.falsoAtraso).sort((a, b) => b.risco - a.risco || chegada(a, b))

/** Como o time trabalha hoje: os falsos atrasos também ocupam a capacidade. */
export const filaPorChegada = (casos: Caso[]): Caso[] => [...casos].sort(chegada)

/** Soma o risco contando a recompra uma vez por cliente (a maior), para não inflar o total. */
export function riscoTotal(casos: Caso[]): number {
  const recompra = new Map<string, number>()
  let total = 0
  for (const c of casos) {
    total += c.riscoCancelamento
    recompra.set(c.customerId, Math.max(recompra.get(c.customerId) ?? 0, c.riscoRecompra))
  }
  for (const valor of recompra.values()) total += valor
  return total
}

export function comparar(casos: Caso[], dias: number, taxa: number) {
  const n = dias * CASOS_POR_DIA
  const chegada = riscoTotal(filaPorChegada(casos).slice(0, n))
  const risco = riscoTotal(filaPorRisco(casos).slice(0, n))
  return { chegada, risco, protegidoChegada: chegada * taxa, protegidoRisco: risco * taxa }
}
