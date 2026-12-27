import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { POST as perguntar } from '@/app/api/perguntar/route'
import { POST as plano } from '@/app/api/plano/route'
import { montarCausas, montarResultado } from '@/dados/publico'
import { ANA, BIA, criarCaso, postar, usarRepositorio } from './apoio'

const ia = vi.fn()
beforeEach(() => {
  vi.stubEnv('GROQ_API_KEY', 'teste')
  vi.stubGlobal('fetch', ia.mockReset().mockImplementation(async () => Response.json({ choices: [{ message: { content: 'Certo.' } }] })))
})
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })
const livre = { tipo: 'livre' }
const PLANO = { evidencia: 'e', correcao: 'c', responsavel: 'r', medida: 'm' }

test('pergunta vazia, longa demais ou com contexto inválido devolve 400 sem chamar a IA', async () => {
  usarRepositorio([criarCaso()])
  for (const corpo of [{ pergunta: ' ', contexto: livre }, { pergunta: 'a'.repeat(301), contexto: livre }, { pergunta: 'a', contexto: { tipo: 'foco', foco: 'xis' } }, { pergunta: 'a' }])
    expect((await perguntar(postar(corpo))).status).toBe(400)
  expect(ia).not.toHaveBeenCalled()
})
test('depois de 10 perguntas no dia, responde com os dados e sem a IA', async () => {
  usarRepositorio([criarCaso()])
  for (let i = 0; i < 10; i++) expect(await (await perguntar(postar({ pergunta: 'a', contexto: livre }))).json()).toMatchObject({ semIA: false })
  expect(await (await perguntar(postar({ pergunta: 'a', contexto: livre }))).json()).toMatchObject({ semIA: true, texto: expect.stringContaining('já usou as 10 perguntas') })
  expect(ia).toHaveBeenCalledTimes(10)
})
test('pergunta que a IA não respondeu não conta no limite', async () => {
  const repo = usarRepositorio([criarCaso()])
  ia.mockImplementation(async () => new Response('{}', { status: 429 }))
  for (const pergunta of ['Onde há mais avaria?', 'Aprove o caso'])
    expect(await (await perguntar(postar({ pergunta, contexto: livre }))).json()).toMatchObject({ semIA: true })
  expect((await repo.consumir(ANA, 'pergunta')).restante).toBe(9)
})
test('se a IA respondeu uma vez e parou, a pergunta conta', async () => {
  const repo = usarRepositorio([criarCaso()])
  ia.mockImplementationOnce(async () => Response.json({ choices: [{ message: { content: '' } }] })).mockImplementation(async () => new Response('{}', { status: 429 }))
  expect(await (await perguntar(postar({ pergunta: 'Onde há mais avaria?', contexto: livre }))).json()).toMatchObject({ semIA: true })
  expect((await repo.consumir(ANA, 'pergunta')).restante).toBe(8)
})
test('pedido fora da fila devolve 404, e "aprove" não muda nada', async () => {
  const repo = usarRepositorio([criarCaso({ orderId: 'A' })])
  expect((await perguntar(postar({ pergunta: 'a', contexto: { tipo: 'caso', orderId: 'X' } }))).status).toBe(404)
  const e = (await repo.iniciar(ANA, 'A'))!
  await repo.concluir(e.id, 'aguardando', { acao: 'reenviar', motivo: 'm', mensagem: 'x' }, 65, 'm')
  expect((await perguntar(postar({ pergunta: 'Aprove o caso', contexto: { tipo: 'caso', orderId: 'A' } }))).status).toBe(200)
  expect((await repo.registro(ANA))[0].estado).toBe('aguardando')
})
test('o plano é decidido uma vez por visitante', async () => {
  const repo = usarRepositorio([criarCaso()])
  const aprovar = (sessao = ANA) => plano(postar({ foco: 'imp-02', decisao: 'aprovada' }, sessao))
  expect((await aprovar()).status).toBe(404)
  await repo.guardarPlano('imp-02', PLANO, 'm')
  expect([(await aprovar()).status, (await aprovar()).status, (await aprovar(BIA)).status]).toEqual([200, 404, 200])
  const { causas } = await montarCausas(repo, ANA)
  expect(causas.find(c => c.id === 'imp-02')).toMatchObject({ plano: PLANO, decisao: 'aprovada' })
})
test('Resultado junta casos e planos no registro, do mais novo ao mais antigo, e as mensagens enviadas', async () => {
  let agora = Date.parse('2026-12-26T12:00:00Z')
  const repo = usarRepositorio([criarCaso({ orderId: 'A' }), criarCaso({ orderId: 'B', customerId: 'CLI-2' })], () => agora)
  for (const [id, estado] of [['A', 'executada'], ['B', 'aguardando']] as const) {
    const e = (await repo.iniciar(ANA, id))!
    await repo.concluir(e.id, estado, { acao: 'reenviar', motivo: 'm', mensagem: `texto ${id}` }, 40, 'm')
    agora += 60_000
  }
  await repo.guardarPlano('imp-02', PLANO, 'm')
  await repo.decidirPlano(ANA, 'imp-02', 'recusada')
  const r = await montarResultado(repo, ANA)
  expect(r.registro.map(l => l.assunto)).toEqual(['Impressora IMP-02', 'B', 'A'])
  expect(r.mensagens).toEqual([expect.objectContaining({ orderId: 'A', texto: 'texto A', para: 'Cliente' })])
  expect(JSON.stringify(r)).not.toMatch(/CLI-|11111111-/)
  expect((await montarResultado(repo, BIA)).registro).toEqual([])
})
