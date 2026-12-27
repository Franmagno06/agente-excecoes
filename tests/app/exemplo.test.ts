import { expect, test } from 'vitest'
import { EXEMPLO, FILA_DE_EXEMPLO } from '@/dados/exemplo'
import { avaliar } from '@/politica/avaliar'

// A página inicial explica o agente com este pedido. Se uma regra mudar, o texto da página precisa mudar junto.
test('o pedido de exemplo soma as duas perdas e passa do limite de reenvio', () => {
  expect(EXEMPLO).toMatchObject({ diasAtraso: 12, riscoCancelamento: 80, riscoRecompra: 70, risco: 150, custoReenvio: 70 })
  expect(avaliar(EXEMPLO, { acao: 'reenviar', motivo: '', mensagem: '' })).toMatchObject({ tipo: 'aprovar', custo: 70, razao: expect.stringContaining('acima do limite') })
})
test('o pedido de exemplo é o primeiro da fila mostrada', () => {
  expect(FILA_DE_EXEMPLO.map(p => p.risco)).toEqual(FILA_DE_EXEMPLO.map(p => p.risco).toSorted((a, b) => b - a))
  expect(FILA_DE_EXEMPLO[0]).toEqual({ orderId: EXEMPLO.orderId, risco: EXEMPLO.risco })
})
