import { expect, test } from 'vitest'
import { montarPainel, paraPublico } from '@/dados/publico'
import { ANA, BIA, criarCaso, usarRepositorio } from './apoio'

test('o navegador não recebe o ID nem a receita do cliente', () => {
  const texto = JSON.stringify(paraPublico(criarCaso()))
  expect(texto).not.toContain('CLI-SECRETO')
  expect(texto).not.toContain('customerId')
  expect(texto).not.toContain('2345.67')
})
test('o motivo diz por que o caso está na fila', () => {
  expect(paraPublico(criarCaso({ dataPedido: '2026-09-04' })).motivo).toMatch(/^\d+ dias úteis de atraso, cliente de alto valor$/)
  expect(paraPublico(criarCaso({ dataPedido: '2026-09-29' }, 100)).motivo).toMatch(/^Pedido de R\$\s100,00$/)
})
test('os números contam a fila, os falsos e o que espera decisão', async () => {
  const falso = criarCaso({ orderId: 'F', tipo: 'atraso_entrega', dataEntrega: '2026-09-08' })
  const [a, b] = [criarCaso({ orderId: 'A' }), criarCaso({ orderId: 'B', customerId: 'CLI-2' })]
  const repo = usarRepositorio([a, b, falso])
  const antes = await montarPainel(repo, ANA)
  expect(antes.numeros).toMatchObject({ pedidos: 3, falsos: 1, falsosEncerrados: 0, aguardando: 0 })
  expect(antes.numeros.risco).toBeCloseTo(a.risco + b.risco)

  const e = (await repo.iniciar(ANA, 'A'))!
  await repo.concluir(e.id, 'aguardando', { acao: 'reenviar', motivo: 'm', mensagem: 'x' }, 65, 'm')
  await repo.limparFalsos(ANA)
  const depois = await montarPainel(repo, ANA)
  expect(depois.numeros).toMatchObject({ pedidos: 2, falsos: 0, falsosEncerrados: 1, aguardando: 1 })
  expect(depois.numeros.risco).toBeCloseTo(a.risco + b.risco)

  await repo.decidir(ANA, e.id, 'aprovada')
  const resolvido = await montarPainel(repo, ANA)
  expect(resolvido.numeros).toMatchObject({ pedidos: 1, aguardando: 0 })
  expect(resolvido.numeros.risco).toBeCloseTo(b.risco)
  expect((await montarPainel(repo, BIA)).numeros.pedidos).toBe(3)
})
test('o caso tratado continua visível, com a execução dele e sem a sessão', async () => {
  const repo = usarRepositorio([criarCaso({ orderId: 'A' })])
  await repo.iniciar(ANA, 'A')
  const p = await montarPainel(repo, ANA)
  expect(p.casos.map(c => c.orderId)).toEqual(['A'])
  expect(p.execucoes.A.estado).toBe('investigando')
  expect(JSON.stringify(p)).not.toContain(ANA)
})
test('investigação abandonada há mais de 6 minutos volta a ficar disponível', async () => {
  let agora = Date.now()
  const repo = usarRepositorio([criarCaso({ orderId: 'A' })], () => agora)
  await repo.iniciar(ANA, 'A')
  agora += 7 * 60_000
  expect((await montarPainel(repo, ANA, agora)).execucoes.A.estado).toBe('falhou')
})
