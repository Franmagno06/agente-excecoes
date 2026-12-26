import { expect, test } from 'vitest'
import { casosFicticios } from '@/dados/ficticios'
import { criarMemoria } from '@/dados/memoria'
import { TIPOS } from '@/dominio/tipos'
import { contrato } from './contrato'

contrato('em memória', () => {
  let agora = Date.parse('2026-12-28T15:00:00Z')
  const repo = criarMemoria(casosFicticios(), () => agora)
  return { repo, envelhecer: async (_id, minutos) => { agora += minutos * 60_000 } }
})

test('a cota volta no dia seguinte, no horário de São Paulo', async () => {
  let agora = Date.parse('2026-12-29T02:50:00Z') // ainda dia 28 em São Paulo
  const repo = criarMemoria(casosFicticios(), () => agora)
  for (let i = 0; i < 5; i++) await repo.consumir('s', 'caso')
  expect((await repo.consumir('s', 'caso')).ok).toBe(false)
  agora += 20 * 60_000
  expect((await repo.consumir('s', 'caso')).ok).toBe(true)
})
test('os casos fictícios cobrem os 11 tipos e têm falsos atrasos', () => {
  const casos = casosFicticios()
  expect(new Set(casos.map(c => c.tipo)).size).toBe(TIPOS.length)
  expect(casos.some(c => c.falsoAtraso)).toBe(true)
  expect(casos.every(c => c.orderId.startsWith('PED-') && c.customerId.startsWith('CLI-'))).toBe(true)
})
