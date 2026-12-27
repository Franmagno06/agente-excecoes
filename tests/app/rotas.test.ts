import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { POST as decidir } from '@/app/api/decidir/route'
import { POST as investigar } from '@/app/api/investigar/route'
import { POST as limparFalsos } from '@/app/api/limpar-falsos/route'
import { POST as reiniciar } from '@/app/api/reiniciar/route'
import type { Repositorio } from '@/dados/repositorio'
import type { Evento } from '@/dados/publico'
import { ANA, BIA, criarCaso, postar, usarRepositorio } from './apoio'

const chamar = (name: string, args = {}) =>
  Response.json({ choices: [{ message: { content: '', tool_calls: [{ id: name, type: 'function', function: { name, arguments: JSON.stringify(args) } }] } }] })
const reenviar = () => chamar('executar_tratativa', { acao: 'reenviar', motivo: 'Extraviado.', mensagem: 'Vamos reenviar o seu pedido.' })
const semCota = () => new Response('{}', { status: 429, headers: { 'retry-after': '900' } })
let ia: ReturnType<typeof vi.fn>
const roteiro = (...respostas: (() => Response)[]) => ia.mockImplementation(async () => respostas.shift()!())
const eventos = async (r: Response) => (await r.text()).trim().split('\n').map(l => JSON.parse(l) as Evento)

beforeEach(() => { vi.stubEnv('GROQ_API_KEY', 'teste'); vi.stubGlobal('fetch', ia = vi.fn()) })
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

async function gravar(repo: Repositorio, orderId: string) {
  repo.gravacao = async id => id !== orderId ? null : {
    id: 'g', sessao: BIA, orderId, estado: 'aguardando', passos: [], proposta: { acao: 'reenviar', motivo: 'm', mensagem: 'gravada' },
    custo: 65, modelo: 'm', gravada: true, criadaEm: '2026-12-28T12:00:00.000Z',
  }
}
async function esperandoDecisao(repo: Repositorio) {
  const e = (await repo.iniciar(ANA, 'A'))!
  await repo.concluir(e.id, 'aguardando', { acao: 'reenviar', motivo: 'm', mensagem: 'original' }, 65, 'm')
  return e.id
}

describe('investigar', () => {
  test('envia cada passo em uma linha e termina com a execução', async () => {
    usarRepositorio([criarCaso({ orderId: 'A' })])
    roteiro(() => chamar('comparar_custos'), reenviar)
    const r = await investigar(postar({ orderId: 'A' }))
    expect(r.headers.get('x-casos-restantes')).toBe('4')
    const linhas = await eventos(r)
    expect(linhas.slice(0, -1).map(l => 'passo' in l && l.passo.tipo)).toEqual(['consulta', 'proposta', 'politica', 'resultado'])
    expect(linhas.at(-1)).toMatchObject({ execucao: { orderId: 'A', estado: 'aguardando', custo: 65, gravada: false } })
    expect(JSON.stringify(linhas)).not.toMatch(/CLI-SECRETO|11111111-/)
  })
  test('pedido fora da fila do dia, falso ou inexistente devolve 404 e não gasta a cota', async () => {
    const fila = Array.from({ length: 151 }, (_, i) => criarCaso({ orderId: `P${i}`, valor: 1000 - i }))
    const repo = usarRepositorio([...fila, criarCaso({ orderId: 'F', tipo: 'atraso_entrega', dataEntrega: '2026-09-08' })])
    for (const orderId of ['P150', 'F', 'X']) expect((await investigar(postar({ orderId }))).status).toBe(404)
    expect((await repo.consumir(ANA, 'caso')).restante).toBe(4)
  })
  test('corpo inválido devolve 400', async () => {
    usarRepositorio([])
    for (const corpo of ['{', {}, { orderId: 1 }]) expect((await investigar(postar(corpo))).status).toBe(400)
  })
  test('caso já em andamento devolve 409 e não gasta a cota', async () => {
    const repo = usarRepositorio([criarCaso({ orderId: 'A' })])
    await repo.iniciar(ANA, 'A')
    expect((await investigar(postar({ orderId: 'A' }))).status).toBe(409)
    expect((await repo.consumir(ANA, 'caso')).restante).toBe(4)
  })
  test('cota do visitante esgotada: mostra a gravação com data, ou explica', async () => {
    const repo = usarRepositorio([criarCaso({ orderId: 'A' }), criarCaso({ orderId: 'B' })])
    for (let i = 0; i < 5; i++) await repo.consumir(ANA, 'caso')
    await gravar(repo, 'A')
    expect(await eventos(await investigar(postar({ orderId: 'A' })))).toMatchObject([
      { execucao: { gravada: true, criadaEm: '2026-12-28T12:00:00.000Z' } }])
    const r = await investigar(postar({ orderId: 'B' }))
    expect(r.status).toBe(429)
    expect((await r.json()).erro).toMatch(/5 casos/)
    expect(ia).not.toHaveBeenCalled()
    expect((await repo.casosDoDia(ANA)).map(c => c.orderId).sort()).toEqual(['A', 'B'])
  })
  test('limite da IA no meio: mostra a gravação; sem ela, termina em falhou', async () => {
    const repo = usarRepositorio([criarCaso({ orderId: 'A' }), criarCaso({ orderId: 'B' })])
    await gravar(repo, 'A')
    ia.mockImplementation(async () => semCota())
    expect((await eventos(await investigar(postar({ orderId: 'A' })))).at(-1)).toMatchObject({ execucao: { gravada: true } })
    expect((await eventos(await investigar(postar({ orderId: 'B' })))).at(-1)).toMatchObject({ execucao: { estado: 'falhou', gravada: false } })
    // Sem resposta da IA, o visitante não perde os casos do dia.
    expect((await repo.consumir(ANA, 'caso')).restante).toBe(4)
  })
  test('se a IA responde mas não chega a uma ação, não mostra a gravação: dá para tentar de novo', async () => {
    const repo = usarRepositorio([criarCaso({ orderId: 'A' })])
    await gravar(repo, 'A')
    roteiro(() => chamar('comparar_custos'), () => chamar('xis'), () => chamar('xis'))
    expect((await eventos(await investigar(postar({ orderId: 'A' })))).at(-1)).toMatchObject({ execucao: { estado: 'falhou', gravada: false } })
    expect(await repo.iniciar(ANA, 'A')).not.toBeNull()
  })
  test('se a IA já respondeu algo antes de parar, o caso conta no limite', async () => {
    const repo = usarRepositorio([criarCaso({ orderId: 'A' })])
    roteiro(() => chamar('comparar_custos'), semCota, semCota)
    expect((await eventos(await investigar(postar({ orderId: 'A' })))).at(-1)).toMatchObject({ execucao: { estado: 'falhou' } })
    expect((await repo.consumir(ANA, 'caso')).restante).toBe(3)
  })
  test('fechar a página no meio não perde o caso: a investigação termina no servidor', async () => {
    const repo = usarRepositorio([criarCaso({ orderId: 'A' })])
    roteiro(() => chamar('comparar_custos'), reenviar)
    await (await investigar(postar({ orderId: 'A' }))).body!.cancel()
    await vi.waitFor(async () => expect((await repo.registro(ANA))[0].estado).toBe('aguardando'))
  })
  test('se o banco falhar ao contar o limite, o caso não fica preso', async () => {
    const repo = usarRepositorio([criarCaso({ orderId: 'A' })])
    const { consumir } = repo
    repo.consumir = async () => { throw new Error('banco') }
    expect((await investigar(postar({ orderId: 'A' }))).status).toBe(503)
    repo.consumir = consumir
    roteiro(() => chamar('comparar_custos'), reenviar)
    expect((await investigar(postar({ orderId: 'A' }))).status).toBe(200)
  })
  test('banco fora do ar devolve 503 com aviso', async () => {
    usarRepositorio([]).todosOsCasos = async () => { throw new Error('senha-do-banco') }
    const r = await investigar(postar({ orderId: 'A' }))
    expect(r.status).toBe(503)
    expect(await r.text()).not.toContain('senha-do-banco')
  })
})

describe('decidir', () => {
  test('aprova com a mensagem editada, uma vez só', async () => {
    const repo = usarRepositorio([criarCaso({ orderId: 'A' })])
    const id = await esperandoDecisao(repo)
    const corpo = { id, decisao: 'aprovada', mensagem: ' Nova mensagem. ' }
    const [um, dois] = await Promise.all([decidir(postar(corpo)), decidir(postar(corpo))])
    expect([um.status, dois.status].sort()).toEqual([200, 404])
    expect((await repo.registro(ANA))[0]).toMatchObject({ estado: 'aprovada', proposta: { mensagem: 'Nova mensagem.' } })
  })
  test('mensagem vazia, decisão inválida ou texto longo demais devolvem 400', async () => {
    const id = await esperandoDecisao(usarRepositorio([criarCaso({ orderId: 'A' })]))
    for (const extra of [{ mensagem: '  ' }, { decisao: 'executada' }, { mensagem: 'a'.repeat(1201) }, { id: 'x' }])
      expect((await decidir(postar({ id, decisao: 'aprovada', ...extra }))).status).toBe(400)
  })
  test('execução de outro visitante devolve 404', async () => {
    const id = await esperandoDecisao(usarRepositorio([criarCaso({ orderId: 'A' })]))
    expect((await decidir(postar({ id, decisao: 'aprovada' }, BIA))).status).toBe(404)
  })
})

test('limpar falsos devolve quantos foram encerrados, e reiniciar desfaz', async () => {
  const repo = usarRepositorio([criarCaso({ orderId: 'F', tipo: 'atraso_entrega', dataEntrega: '2026-09-08' })])
  expect(await (await limparFalsos(postar(''))).json()).toEqual({ encerrados: 1 })
  expect(await (await limparFalsos(postar(''))).json()).toEqual({ encerrados: 0 })
  expect((await reiniciar(postar(''))).status).toBe(200)
  expect(await repo.falsosEncerrados(ANA)).toBeNull()
})
test('sem sessão, nenhuma rota responde', async () => {
  usarRepositorio([criarCaso()])
  for (const rota of [investigar, decidir, limparFalsos, reiniciar]) expect((await rota(postar({}, null))).status).toBe(400)
})
