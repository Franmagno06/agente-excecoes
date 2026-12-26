import { expect, test } from 'vitest'
import { resumirCausas } from '@/dominio/causas'
import { riscoTotal } from '@/dominio/fila'
import { semanaDe } from '@/dominio/prazo'
import { criarCaso } from '../app/apoio'

const falha = (orderId: string, dataPedido: string, maquina = 'IMP-02') =>
  criarCaso({ orderId, customerId: `CLI-${orderId}`, tipo: 'falha_personalizacao', maquina, dataPedido })
const falso = criarCaso({ orderId: 'F', customerId: 'CLI-F', tipo: 'atraso_entrega', dataEntrega: '2026-09-08' })

test('a semana começa na segunda-feira', () => {
  expect(['2026-08-24', '2026-08-30', '2026-08-31'].map(d => semanaDe(d))).toEqual(['2026-08-24', '2026-08-24', '2026-08-31'])
})
test('cada foco traz casos, participação no tipo e semanas, inclusive as vazias', () => {
  const casos = [falha('A', '2026-08-03'), falha('B', '2026-08-18'), falha('C', '2026-08-19'), falha('D', '2026-08-19', 'IMP-01')]
  const foco = resumirCausas(casos).focos.find(f => f.id === 'imp-02')!
  expect(foco).toMatchObject({ casos: 3, universo: 4, falsos: 0 })
  expect(foco.semanas).toEqual([{ rotulo: '03/08', valor: 1 }, { rotulo: '10/08', valor: 0 }, { rotulo: '17/08', valor: 2 }])
  expect(foco.risco).toBeCloseTo(riscoTotal(casos.slice(0, 3)))
  expect(foco.reposicao).toBeCloseTo(casos.slice(0, 3).reduce((s, c) => s + c.custoReenvio, 0))
})
test('processo e caso a caso somam o total, sem contar o mesmo cliente duas vezes', () => {
  const doFoco = falha('A', '2026-08-03')
  const casos = [doFoco, criarCaso({ orderId: 'B', customerId: doFoco.customerId }), falso]
  const { processo, casoACaso, prazo } = resumirCausas(casos)
  expect([processo.casos, casoACaso.casos, prazo.casos]).toEqual([2, 1, 1])
  expect(processo.risco + casoACaso.risco).toBeCloseTo(riscoTotal(casos))
})
