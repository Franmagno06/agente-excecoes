import { expect, test } from 'vitest'
import { montarAbertura, montarPainel, montarResultado, paraPublico } from '@/dados/publico'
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
test('a conta do risco se explica: ticket médio, pedidos e recompra', () => {
  const c = criarCaso({}, 2030.31)
  const p = paraPublico(c)
  expect(p.ticketMedio).toBe(Math.round((2030.31 / c.cliente.nPedidos) * 100) / 100)
  expect(p.nPedidos).toBe(c.cliente.nPedidos)
  expect(p.chanceRecompra).toBe(0.7)
  expect(paraPublico(criarCaso({}, 1500)).chanceRecompra).toBe(0.28)
  expect((p.chanceRecompra / 2) * p.ticketMedio).toBeCloseTo(p.riscoRecompra, 1)
})
test('a chance de cancelar vem com a faixa de atraso, ou com o motivo de não contar', () => {
  const motivo = (diasAtraso: number, p = {}) => paraPublico({ ...criarCaso(p), diasAtraso }).motivoCancelamento
  expect(motivo(1)).toBe('atraso de 1 a 2 dias úteis')
  expect(motivo(5)).toBe('atraso de 3 a 5 dias úteis')
  expect(motivo(10)).toBe('atraso de 6 a 10 dias úteis')
  expect(motivo(11)).toBe('atraso de mais de 10 dias úteis')
  expect(motivo(0)).toBe('o prazo ainda não venceu')
  expect(motivo(12, { tipo: 'endereco_divergente' })).toBe('atraso de mais de 10 dias úteis')
  expect(motivo(12, { tipo: 'pagamento_pendente' })).toMatch(/pagamento.*reembolsar.*escolha deste projeto/)
  expect(motivo(12, { tipo: 'atraso_entrega', dataEntrega: '2026-09-29' })).toBe('o pedido já foi entregue')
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
test('pedido cobrado da transportadora continua nos totais até ser entregue', async () => {
  const [a, b] = [{ orderId: 'A' }, { orderId: 'B', dataEntrega: '2026-09-25' }].map(p => criarCaso({ tipo: 'atraso_entrega', dataPedido: '2026-09-04', ...p }))
  const repo = usarRepositorio([a, b])
  for (const c of [a, b]) {
    const e = (await repo.iniciar(ANA, c.orderId))!
    await repo.concluir(e.id, 'executada', { acao: 'cobrar_transportadora', motivo: 'm', mensagem: 'x' }, 0, 'm')
  }
  const { numeros } = await montarPainel(repo, ANA)
  expect(numeros.pedidos).toBe(1)
  expect(numeros.risco).toBeCloseTo(a.risco)
})
test('pedir um dado ao cliente não tira o pedido do risco: ele ainda não respondeu', async () => {
  const a = criarCaso({ orderId: 'A', tipo: 'endereco_divergente' })
  const repo = usarRepositorio([a])
  const e = (await repo.iniciar(ANA, 'A'))!
  await repo.concluir(e.id, 'executada', { acao: 'pedir_dado_cliente', motivo: 'm', mensagem: 'x' }, 0, 'm')
  const { numeros } = await montarPainel(repo, ANA)
  expect(numeros.pedidos).toBe(1)
  expect(numeros.risco).toBeCloseTo(a.risco)
})
test('limpar os falsos atrasos aparece no histórico, só para quem limpou', async () => {
  const repo = usarRepositorio([criarCaso({ orderId: 'F', tipo: 'atraso_entrega', dataEntrega: '2026-09-08' })])
  await repo.limparFalsos(ANA)
  expect((await montarResultado(repo, ANA)).registro).toMatchObject([{ assunto: 'Falsos atrasos', estado: 'aprovada', texto: '1 pedido encerrado, sem atraso real' }])
  expect((await montarResultado(repo, BIA)).registro).toEqual([])
})
test('investigação que nem começou não aparece no histórico', async () => {
  const repo = usarRepositorio([criarCaso({ orderId: 'A' })])
  const e = (await repo.iniciar(ANA, 'A'))!
  await repo.concluir(e.id, 'falhou', null, 0, null)
  expect((await montarResultado(repo, ANA)).registro).toEqual([])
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

test('a abertura marca, na ordem de chegada, os casos de maior risco, sem expor pedidos', async () => {
  const casos = Array.from({ length: 200 }, (_, i) => criarCaso({ orderId: `P${String(i).padStart(3, '0')}`, customerId: `CLI-${i}`, valor: 100 + i }))
  const r = await montarAbertura(usarRepositorio(casos))
  expect(r.marcas).toBe('0'.repeat(50) + '1'.repeat(150))
  expect(r.entrePrimeiros).toBe(100)
  expect(JSON.stringify(r)).not.toMatch(/CLI-|P00/)
})
test('o caso diz a situação registrada e quem ele já espera', () => {
  expect(paraPublico(criarCaso({ status: 'aguardando_cliente' }))).toMatchObject({ situacao: 'Aguardando o cliente', emAndamento: true })
  expect(paraPublico(criarCaso({ status: 'em_analise' }))).toMatchObject({ situacao: 'Em análise', emAndamento: false })
})
test('o painel conta os tipos que não entraram na fila do dia', async () => {
  const fila = Array.from({ length: 150 }, (_, i) => criarCaso({ orderId: `Q${i}`, customerId: `C${i}`, valor: 1000 }))
  const falta = criarCaso({ orderId: 'Z', customerId: 'CZ', tipo: 'item_faltante', valor: 1, dataPedido: '2026-09-29' }, 10)
  expect((await montarPainel(usarRepositorio([...fila, falta]), ANA)).foraDoDia).toEqual([{ tipo: 'item_faltante', casos: 1 }])
  expect((await montarPainel(usarRepositorio(fila), ANA)).foraDoDia).toEqual([])
})
