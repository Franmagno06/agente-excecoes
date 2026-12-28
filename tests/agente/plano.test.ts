import { expect, test } from 'vitest'
import type { Modelo } from '@/agente/groq'
import { comoMedir, fatosDaCausa } from '@/agente/fatos'
import { redigirPlano } from '@/agente/plano'
import { criarCaso } from '../app/apoio'

const casos = Array.from({ length: 3 }, (_, i) =>
  criarCaso({ orderId: `P${i}`, customerId: `C${i}`, tipo: 'falha_personalizacao', maquina: 'IMP-02' }))
const plano = { correcao: 'Parar a máquina.', responsavel: 'Manutenção' }
const medida = 'Casos por semana: ficar abaixo de 3 por três semanas seguidas. 3 é o menor número já registrado em uma semana inteira de pedidos.'
const falar = (...planos: object[]): Modelo => async () => {
  const p = planos.shift()
  if (!p) throw new Error('chamada a mais')
  return { modelo: 'm', tokens: 1, mensagem: { role: 'assistant', content: '', tool_calls: [{ id: '1', type: 'function', function: { name: 'propor_plano', arguments: JSON.stringify(p) } }] } }
}

test('devolve o plano redigido pelo agente', async () => {
  expect(await redigirPlano('imp-02', { modelo: falar(plano), casos })).toEqual({ plano: { ...plano, evidencia: '3 casos, 100% das falhas de personalização.', medida }, modelo: 'm' })
})
test('plano com número inventado ou incompleto tem uma nova tentativa, e depois falha', async () => {
  const inventado = { ...plano, correcao: 'Rever 88 falhas.' }
  expect((await redigirPlano('imp-02', { modelo: falar(inventado, plano), casos })).plano).toEqual({ ...plano, evidencia: '3 casos, 100% das falhas de personalização.', medida })
  await expect(redigirPlano('imp-02', { modelo: falar(inventado, { ...plano, correcao: '' }), casos })).rejects.toThrow('imp-02')
})
test('frase cortada no meio não vira plano', async () => {
  const cortado = { ...plano, correcao: 'Parar a máquina e passar parte do' }
  expect((await redigirPlano('imp-02', { modelo: falar(cortado, plano), casos })).plano.correcao).toBe(plano.correcao)
})
test.each(['Tratar a semana que concentra a maior parte dos casos.', 'Rever o turno, com a maioria das falhas.', 'Cortar metade das falhas.'])(
  'proporção sem conta não vira plano: %s', async correcao => {
    expect((await redigirPlano('imp-02', { modelo: falar({ ...plano, correcao }, plano), casos })).plano.correcao).toBe(plano.correcao)
  })
test('o plano do prazo não manda priorizar pedido que não está atrasado', async () => {
  const falsos = [criarCaso({ tipo: 'atraso_entrega', dataEntrega: '2026-09-08' })]
  const ruim = { ...plano, correcao: 'Corrigir a regra e priorizar os falsos atrasos.' }
  expect((await redigirPlano('prazo', { modelo: falar(ruim, plano), casos: falsos })).plano.correcao).toBe(plano.correcao)
})
test('a meta fica abaixo da melhor semana, para não nascer batida', () => {
  const porSemana = [1, 14, 13, 15, 13, 8, 10, 15, 7]
  const avarias = porSemana.flatMap((n, i) => Array.from({ length: n }, (_, j) => criarCaso({
    orderId: `A${i}-${j}`, tipo: 'avaria_transporte', transportadora: 'Carga Norte',
    dataPedido: ['2026-08-01', '2026-08-03', '2026-08-10', '2026-08-17', '2026-08-24', '2026-08-31', '2026-09-07', '2026-09-14', '2026-09-21'][i] })))
  expect(comoMedir('carga-norte', avarias)).toContain('ficar abaixo de 7 ')
})
test('quando os casos sobem, a meta é voltar ao nível de antes', () => {
  const semanas = ['2026-08-03', '2026-08-10', '2026-08-17', '2026-08-24', '2026-08-31', '2026-09-07', '2026-09-14', '2026-09-21']
  const subindo = semanas.flatMap((dataPedido, i) => Array.from({ length: i < 3 ? 2 : 8 }, (_, j) =>
    criarCaso({ orderId: `S${i}-${j}`, tipo: 'falha_personalizacao', maquina: 'IMP-02', dataPedido })))
  expect(comoMedir('imp-02', subindo)).toBe('Casos por semana: voltar a 2, a média antes da alta. Nas últimas três semanas foram 8.')
  expect(comoMedir('prazo', subindo)).toContain('zero')
})
test('na ruptura, os fatos trazem os produtos e o custo de reembolsar', () => {
  const falta = (orderId: string, descricao: string) => criarCaso({ orderId, descricao, marca: 'Kokeshi', tipo: 'ruptura_pos_venda', valor: 50 })
  const fatos = fatosDaCausa('ruptura-kokeshi', [falta('A', 'Óleo'), falta('B', 'Óleo'), falta('C', 'Sérum')])
  expect(fatos).toMatch(/Óleo: 2, Sérum: 1/)
  expect(fatos).toMatch(/Reembolsar todos custaria R\$\s150,00/)
})
test('o plano do lote diz qual é o produto, para não bloquear outros com o mesmo código', async () => {
  const doLote = [criarCaso({ tipo: 'vazamento_produto', sku: 'APC-1067', lote: 'L2607-B', descricao: 'Condicionador de exemplo' })]
  const vago = { correcao: 'Bloquear o estoque do lote L2607-B.', responsavel: 'Estoque' }
  const certo = { ...vago, correcao: 'Bloquear o condicionador SKU APC-1067 do lote L2607-B.' }
  expect(fatosDaCausa('lote-l2607b', doLote)).toContain('bloquear só o condicionador SKU APC-1067')
  const falas = falar(vago, certo), vistas: string[] = []
  const r = await redigirPlano('lote-l2607b', { modelo: (msgs, ...resto) => { vistas.push(msgs.at(-1)!.content); return falas(msgs, ...resto) }, casos: doLote })
  expect(vistas[1]).toContain('precisa dizer o produto')
  expect(r.plano.correcao).toBe(certo.correcao)
  expect(r.plano.evidencia).toContain('Condicionador de exemplo')
})
