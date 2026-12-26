import { CASOS_POR_DIA } from '@/dominio/config'
import { filaPorRisco } from '@/dominio/fila'
import type { Caso } from '@/dominio/tipos'
import type { Execucao } from './repositorio'

export function filaDoVisitante(casos: Caso[], execucoes: Pick<Execucao, 'orderId' | 'estado'>[]): Caso[] {
  const ocupados = new Set(
    execucoes.filter(e => e.estado !== 'recusada' && e.estado !== 'falhou').map(e => e.orderId))
  return filaPorRisco(casos).slice(0, CASOS_POR_DIA).filter(c => !ocupados.has(c.orderId))
}
