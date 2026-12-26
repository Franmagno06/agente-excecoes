import { expect, test } from 'vitest'
import { calcularCaso, chanceCancelar } from '@/dominio/risco'
import { cliente, pedido, transporte } from '../ficticios'

test.each([[0, 0], [1, 0.04], [2, 0.04], [3, 0.1], [5, 0.1], [6, 0.22], [10, 0.22], [11, 0.4]])(
  'chance de cancelar com %i dias', (d, p) => expect(chanceCancelar(d)).toBe(p))

test('atraso sem entrega soma cancelamento e recompra', () => {
  const c = calcularCaso(pedido(), cliente(), transporte())
  expect(c).toMatchObject({ prazoCorreto: '2026-09-16', diasAtraso: 10, falsoAtraso: false, foco: null })
  expect(c.riscoCancelamento).toBeCloseTo(22)
  expect(c.riscoRecompra).toBeCloseTo(70)
  expect(c.risco).toBeCloseTo(92)
})
test('já entregue não pode mais cancelar', () => {
  const c = calcularCaso(pedido({ dataEntrega: '2026-09-28' }), cliente(), transporte())
  expect(c.riscoCancelamento).toBe(0)
  expect(c.riscoRecompra).toBeCloseTo(70)
})
test('receita de exatamente 1500 ainda é cliente comum', () =>
  expect(calcularCaso(pedido(), cliente({ receita: 1500 }), transporte()).riscoRecompra).toBeCloseTo(21))
test('receita acima de 1500 é cliente de alto valor', () =>
  expect(calcularCaso(pedido(), cliente({ receita: 1500.1 }), transporte()).riscoRecompra).toBeCloseTo(52.5035))
test('atraso dentro do prazo correto é falso e não tem risco', () => {
  const c = calcularCaso(pedido({ dataEntrega: '2026-09-15' }), cliente(), transporte())
  expect(c).toMatchObject({ diasAtraso: 0, falsoAtraso: true, risco: 0, riscoRecompra: 0 })
})
test('só atraso de entrega pode ser falso', () =>
  expect(calcularCaso(pedido({ tipo: 'rastreio_parado', dataPedido: '2026-09-27' }), cliente(), transporte()))
    .toMatchObject({ diasAtraso: 0, falsoAtraso: false }))
test('avaria já entregue não tem risco de cancelamento, mas exige reposição', () =>
  expect(calcularCaso(pedido({ tipo: 'avaria_transporte', dataEntrega: '2026-09-28' }), cliente(), transporte()))
    .toMatchObject({ riscoCancelamento: 0, exigeReposicao: true }))
test.each(['rastreio_parado', 'extravio', 'devolvido_transportadora', 'falha_personalizacao', 'endereco_divergente', 'ruptura_pos_venda'] as const)(
  '%s atrasado e sem entrega tem risco de cancelamento', tipo =>
    expect(calcularCaso(pedido({ tipo }), cliente(), transporte()).riscoCancelamento).toBeCloseTo(22))
test('pagamento pendente não conta cancelamento: não há o que reembolsar', () =>
  expect(calcularCaso(pedido({ tipo: 'pagamento_pendente' }), cliente(), transporte())).toMatchObject({ riscoCancelamento: 0, diasAtraso: 10 }))
test('custo de reenvio é CMV mais frete', () => {
  const c = calcularCaso(pedido(), cliente(), transporte())
  expect(c.custoReenvio).toBeCloseTo(36)
  expect(c.exigeReposicao).toBe(false)
})
