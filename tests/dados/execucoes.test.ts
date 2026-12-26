import { describe, expect, test } from 'vitest'
import { casosFicticios } from '@/dados/ficticios'
import { criarMemoria } from '@/dados/memoria'
import { criarCliente, criarRepositorioSupabase } from '@/dados/supabase'
import { TIPOS } from '@/dominio/tipos'
import { contrato } from './contrato'

contrato('em memória', () => {
  let agora = Date.parse('2026-12-28T15:00:00Z')
  const repo = criarMemoria(casosFicticios(), () => agora)
  return { repo, envelhecer: async (_id, minutos) => { agora += minutos * 60_000 } }
})

describe('leitura do banco que falha', () => {
  const boa = () => Response.json([{ dados: { orderId: 'PED-1' } }])
  const abrir = (primeira: (signal?: AbortSignal | null) => Response | Promise<Response>) => {
    let pedidos = 0
    return criarRepositorioSupabase(criarCliente('https://banco.test', 'chave', async (_, o) => (pedidos++ ? boa() : primeira(o?.signal))))
  }
  test.concurrent('resposta que cai no meio é pedida de novo', async () => {
    const cortada = () => new Response(new ReadableStream({ start: c => c.error(new Error('conexão caiu')) }))
    expect(await abrir(cortada).todosOsCasos()).toEqual([{ orderId: 'PED-1' }])
  })
  test.concurrent('leitura travada é abandonada e pedida de novo', async () => {
    const travada = (signal?: AbortSignal | null) => new Promise<Response>((_, falhar) => signal?.addEventListener('abort', () => falhar(signal.reason)))
    expect(await abrir(travada).todosOsCasos()).toEqual([{ orderId: 'PED-1' }])
  }, 8000)
  test.concurrent('a leitura travada de um visitante não prende o seguinte', async () => {
    const repo = abrir(() => new Promise(() => {}))
    void repo.todosOsCasos()
    expect(await repo.todosOsCasos()).toEqual([{ orderId: 'PED-1' }])
  }, 1000)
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
