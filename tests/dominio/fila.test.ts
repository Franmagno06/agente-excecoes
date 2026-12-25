import { expect, test } from 'vitest'
import { comparar, filaPorChegada, filaPorRisco, riscoTotal } from '@/dominio/fila'
import { calcularCaso } from '@/dominio/risco'
import type { Pedido } from '@/dominio/tipos'
import { cliente, pedido, transporte } from '../ficticios'

const caso = (p: Partial<Pedido>, receita = 2000) => calcularCaso(
  pedido({ customerId: `CLI-${p.orderId}`, ...p }),
  cliente({ customerId: p.customerId ?? `CLI-${p.orderId}`, receita }), transporte())
const ids = (l: { orderId: string }[]) => l.map(c => c.orderId)

test('maior risco primeiro; empate usa data e depois ID', () => {
  const l = [
    caso({ orderId: 'D', dataAbertura: '2026-09-15' }), caso({ orderId: 'C', dataAbertura: '2026-09-14' }),
    caso({ orderId: 'B', dataAbertura: '2026-09-14' }), caso({ orderId: 'A', valor: 500, dataAbertura: '2026-09-20' }),
  ]
  expect(ids(filaPorRisco(l))).toEqual(['A', 'B', 'C', 'D'])
  expect(ids(l)).toEqual(['D', 'C', 'B', 'A'])
})
test('falso atraso sai da fila por risco e ocupa lugar na de chegada', () => {
  const l = [caso({ orderId: 'A' }), caso({ orderId: 'F', dataEntrega: '2026-09-15', dataAbertura: '2026-09-01' })]
  expect(ids(filaPorRisco(l))).toEqual(['A'])
  expect(ids(filaPorChegada(l))).toEqual(['F', 'A'])
})
test('recompra do mesmo cliente conta uma vez, pela maior', () => {
  const l = [caso({ orderId: 'A', customerId: 'CLI-X' }), caso({ orderId: 'B', customerId: 'CLI-X' })]
  expect(riscoTotal(l)).toBeCloseTo(22 + 22 + 70)
})
test('compara o que cada ordem cobre na capacidade do período', () => {
  const l = Array.from({ length: 160 }, (_, i) => caso({
    orderId: `P${String(i).padStart(3, '0')}`, valor: i >= 150 ? 1000 : 100, dataAbertura: i >= 150 ? '2026-09-20' : '2026-09-01',
  }))
  const r = comparar(l, 1, 0.5)
  expect(r.chegada).toBeCloseTo(150 * 92)
  expect(r.risco).toBeCloseTo(140 * 92 + 10 * 290)
  expect(r.protegidoRisco).toBeCloseTo(r.risco / 2)
  expect(r.protegidoChegada).toBeCloseTo(r.chegada / 2)
})
