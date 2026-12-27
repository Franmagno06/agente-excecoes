import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { criarModelo, MODELOS_AGENTE, SemCota } from '@/agente/groq'

type Falsa = { status: number; corpo?: unknown; retryAfter?: number } | Error
const ok = (content = 'oi'): Falsa => ({ status: 200, corpo: { choices: [{ message: { role: 'assistant', content, reasoning: 'x' } }], usage: { total_tokens: 42 } } })
const limite = (retryAfter?: number): Falsa => ({ status: 429, retryAfter })

function preparar(...respostas: Falsa[]) {
  const pedidos: { corpo: Record<string, unknown>; chave: string | null }[] = []
  const falso = async (_url: unknown, init?: RequestInit) => {
    pedidos.push({ corpo: JSON.parse(String(init?.body)), chave: new Headers(init?.headers).get('authorization') })
    const r = respostas.shift()
    if (!r) throw new Error('chamada a mais')
    if (r instanceof Error) throw r
    return new Response(JSON.stringify(r.corpo ?? {}), {
      status: r.status, headers: r.retryAfter === undefined ? {} : { 'retry-after': String(r.retryAfter) },
    })
  }
  const modelo = criarModelo(['principal', 'reserva'], { fetch: falso as typeof fetch })
  return { modelo, pedidos, usados: () => pedidos.map(p => p.corpo.model) }
}
const msgs = [{ role: 'user' as const, content: 'oi' }]
const ferramenta = { nome: 'consultar', descricao: 'd', parametros: { type: 'object', properties: {} } }

beforeEach(() => { vi.useFakeTimers(); vi.stubEnv('GROQ_API_KEY', 'chave-secreta-de-teste') })
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs() })

test('devolve a mensagem sem o raciocínio, o modelo usado e os tokens', async () => {
  const { modelo, pedidos } = preparar(ok())
  expect(await modelo(msgs, [])).toEqual({ mensagem: { role: 'assistant', content: 'oi' }, modelo: 'principal', tokens: 42 })
  expect(pedidos[0].chave).toBe('Bearer chave-secreta-de-teste')
  expect(pedidos[0].corpo).not.toHaveProperty('tools')
})
test('envia as ferramentas e nunca pede chamadas em paralelo', async () => {
  const { modelo, pedidos } = preparar(ok())
  await modelo(msgs, [ferramenta])
  expect(pedidos[0].corpo.tools).toEqual([{ type: 'function', function: { name: 'consultar', description: 'd', parameters: ferramenta.parametros } }])
  expect(pedidos[0].corpo).not.toHaveProperty('parallel_tool_calls')
})
test('espera curta repete no mesmo modelo, só depois do tempo pedido', async () => {
  const { modelo, usados } = preparar(limite(5), ok())
  const r = modelo(msgs, [])
  await vi.advanceTimersByTimeAsync(4900)
  expect(usados()).toEqual(['principal'])
  await vi.advanceTimersByTimeAsync(200)
  expect((await r).modelo).toBe('principal')
})
test('espera longa ou desconhecida passa para a reserva', async () => {
  expect((await preparar(limite(600), ok()).modelo(msgs, [])).modelo).toBe('reserva')
  expect((await preparar(limite(), ok()).modelo(msgs, [])).modelo).toBe('reserva')
})
test('esperas curtas seguidas não passam do máximo somado', async () => {
  const { modelo, usados } = preparar(limite(40), limite(40), ok())
  const r = modelo(msgs, [])
  await vi.advanceTimersByTimeAsync(41_000)
  expect((await r).modelo).toBe('reserva')
  expect(usados()).toEqual(['principal', 'principal', 'reserva'])
})
test('sem cota em nenhum modelo lança SemCota', async () =>
  expect(preparar(limite(600), limite(600)).modelo(msgs, [])).rejects.toBeInstanceOf(SemCota))
test.each([['erro 500', { status: 500 }], ['falha de rede', new Error('rede')]] as [string, Falsa][])(
  '%s tenta mais uma vez e depois usa a reserva', async (_n, falha) => {
    expect((await preparar(falha, ok()).modelo(msgs, [])).modelo).toBe('principal')
    expect((await preparar(falha, falha, ok()).modelo(msgs, [])).modelo).toBe('reserva')
  })
test.each([[404, 'model_not_found'], [400, 'model_decommissioned']])('modelo retirado (%i) passa direto para a reserva', async (status, code) => {
  const { modelo, usados } = preparar({ status, corpo: { error: { code } } }, ok())
  expect((await modelo(msgs, [])).modelo).toBe('reserva')
  expect(usados()).toEqual(['principal', 'reserva'])
})
test.each([400, 401, 403, 413, 422, 498])('pedido recusado (%i) passa para a reserva, e o erro final diz o código', async status => {
  const { modelo, usados } = preparar({ status }, ok())
  expect((await modelo(msgs, [])).modelo).toBe('reserva')
  expect(usados()).toEqual(['principal', 'reserva'])
  const erro = await preparar({ status }, { status }).modelo(msgs, []).catch(e => e)
  expect(erro).not.toBeInstanceOf(SemCota)
  expect(erro.message).toContain(`código ${status}`)
})
test('espera de zero segundos não vira repetição sem fim', async () => {
  const { modelo, usados } = preparar(...Array(500).fill(limite(0)))
  const r = modelo(msgs, []).catch(e => e)
  await vi.advanceTimersByTimeAsync(130_000)
  expect(await r).toBeInstanceOf(SemCota)
  expect(usados().length).toBeLessThan(70)
})
test('com prazo total, a IA travada desiste a tempo e ainda tenta a reserva', async () => {
  vi.useRealTimers()
  const usados: unknown[] = []
  const travado = (_u: unknown, init?: RequestInit) => new Promise<Response>((_, falhar) => {
    usados.push(JSON.parse(String(init?.body)).model)
    init!.signal!.addEventListener('abort', () => falhar(init!.signal!.reason))
  })
  const inicio = Date.now()
  await expect(criarModelo(['principal', 'reserva'], { fetch: travado as typeof fetch, prazo: 0.4 })(msgs, [])).rejects.toThrow('indisponível')
  expect(Date.now() - inicio).toBeLessThan(1000)
  expect(usados).toContain('reserva')
})
test('ferramenta malformada pelo modelo vira resposta vazia, não erro', async () => {
  const { modelo } = preparar({ status: 400, corpo: { error: { code: 'tool_use_failed' } } })
  expect((await modelo(msgs, [ferramenta])).mensagem).toEqual({ role: 'assistant', content: '' })
})
test('nenhum erro mostra a chave', async () => {
  const comChave = 'Invalid key chave-secreta-de-teste'
  for (const falhas of [[{ status: 401, corpo: { error: { message: comChave } } }], Array(4).fill(new Error(comChave))]) {
    const erro = await preparar(...falhas).modelo(msgs, []).catch((e: Error) => e) as Error
    expect(erro).toBeInstanceOf(Error)
    expect(`${erro.message} ${erro.stack} ${String(erro.cause)}`).not.toContain('chave-secreta')
  }
})
test('sem chave, avisa qual variável falta', async () => {
  vi.stubEnv('GROQ_API_KEY', '')
  await expect(preparar().modelo(msgs, [])).rejects.toThrow('GROQ_API_KEY')
})

test('a reserva pede respostas curtas e sem raciocínio, para caber no limite gratuito dela', async () => {
  const pedidos: Record<string, unknown>[] = []
  const falso = async (_u: unknown, init?: RequestInit) => {
    pedidos.push(JSON.parse(String(init?.body)))
    return pedidos.length === 1 ? new Response('{}', { status: 429 }) : Response.json({ choices: [{ message: { content: 'oi' } }] })
  }
  await criarModelo(MODELOS_AGENTE, { fetch: falso as typeof fetch })(msgs, [])
  expect(pedidos).toMatchObject([{ max_completion_tokens: 1500, reasoning_effort: 'low' }, { max_completion_tokens: 450, reasoning_effort: 'none' }])
})
