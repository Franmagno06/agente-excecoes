import { describe, expect, test } from 'vitest'
import { CONSULTAS, executarConsulta } from '@/agente/ferramentas'
import { casosFicticios } from '@/dados/ficticios'
import { criarMemoria } from '@/dados/memoria'
import { focoDo } from '@/dominio/focos'
import { calcularCaso } from '@/dominio/risco'
import type { Pedido } from '@/dominio/tipos'
import { reais, valoresDesconhecidos } from '@/politica/valores'
import { cliente, pedido, transporte } from '../ficticios'

const caso = (p: Partial<Pedido> = {}, c = {}) => {
  const base = pedido(p)
  return { ...calcularCaso(base, cliente(c), transporte()), foco: focoDo(base) }
}
const consultar = (nome: string, alvo: ReturnType<typeof caso>, outros: ReturnType<typeof caso>[] = []) =>
  executarConsulta(nome, alvo, criarMemoria([alvo, ...outros]))

describe('em todos os casos fictícios', () => {
  const casos = casosFicticios(), repo = criarMemoria(casos)
  test.each(CONSULTAS.map(c => c.nome))('%s é curta, sem ID de cliente e lista todo valor em R$', async nome => {
    for (const c of casos) {
      const r = await executarConsulta(nome, c, repo)
      expect(r.texto.length).toBeGreaterThan(20)
      expect(r.texto.length).toBeLessThanOrEqual(600)
      expect(r.texto).not.toContain(c.customerId)
      expect(valoresDesconhecidos(r.texto, r.valores)).toEqual([])
    }
  })
})
test('as consultas não têm parâmetros: agem só sobre o caso atual', () =>
  expect(CONSULTAS.map(c => c.parametros)).toEqual(Array(3).fill({ type: 'object', properties: {}, additionalProperties: false })))

test('cliente: diz a faixa sem expor a receita e conta as outras exceções', async () => {
  const alvo = caso({}, { receita: 2345.67, nContatos: 3 })
  const { texto } = await consultar('consultar_cliente', alvo, [
    caso({ orderId: 'PED-2', tipo: 'extravio' }), caso({ orderId: 'PED-3', customerId: 'CLI-9' }),
    caso({ orderId: 'PED-4', dataEntrega: '2026-09-15' }),
  ])
  expect(texto).toMatch(/alto valor/)
  expect(texto).not.toMatch(/2\.?345/)
  expect(texto).toMatch(/10 pedidos/)
  expect(texto).toMatch(/3 contatos/)
  expect(texto).toMatch(/outras exceções abertas: 1 \(extravio\)/i)
})
test('cliente comum e tipos de problema saem em português, sem nome interno', async () => {
  const { texto } = await consultar('consultar_cliente', caso({}, { receita: 500 }), [caso({ orderId: 'PED-2', tipo: 'falha_personalizacao' })])
  expect(texto).toMatch(/^Cliente comum, com 28% de chance de recompra\./)
  expect(texto).toContain('(personalização)')
  expect((await consultar('buscar_padroes', caso({ tipo: 'endereco_divergente' }))).texto).toContain('(endereço divergente, ')
})
test('padrões: identifica o foco e quantos casos ele tem', async () => {
  const foco = { transportadora: 'Rota Express', uf: 'PE' }
  const { texto } = await consultar('buscar_padroes', caso(foco), [caso({ ...foco, orderId: 'PED-2', customerId: 'CLI-2' }), caso({ orderId: 'PED-3' })])
  expect(texto).toMatch(/Rota Express no Nordeste/)
  expect(texto).toMatch(/2 casos/)
})
test('padrões: fora de um foco, diz que é caso isolado e quantos parecidos há', async () => {
  const { texto } = await consultar('buscar_padroes', caso(), [caso({ orderId: 'PED-2' }), caso({ orderId: 'PED-3', uf: 'RJ' })])
  expect(texto).toMatch(/não faz parte/i)
  expect(texto).toMatch(/parecidos: 1\b/i)
})
test('custos: mostra valor e autonomia de cada opção, conforme a política', async () => {
  const { texto, valores } = await consultar('comparar_custos', caso({ tipo: 'extravio' }))
  expect(texto).toMatch(/Reenviar: R\$\s36,00.*sem aprovação/)
  expect(texto).toMatch(/Reembolsar: R\$\s100,00.*com aprovação/)
  expect(valores).toEqual(expect.arrayContaining([36, 100, 22, 70]))
})
test('custos: não resolver mostra a perda total, não só as partes', async () => {
  const alvo = caso({ tipo: 'extravio' })
  const total = Math.round((alvo.riscoCancelamento + alvo.riscoRecompra) * 100) / 100
  const { texto, valores } = await consultar('comparar_custos', alvo)
  expect(valores).toContain(total)
  expect(texto).toContain(`Não resolver: perda esperada de ${reais(total)} no total`)
})
test('custos: diz por que uma opção não é permitida', async () => {
  const { texto } = await consultar('comparar_custos', caso({ tipo: 'rastreio_parado' }))
  expect(texto).toMatch(/Reenviar: não permitido.*10 dias/)
})
test('custos: na ruptura, diz que não há estoque para reenviar', async () => {
  const { texto } = await consultar('comparar_custos', caso({ tipo: 'ruptura_pos_venda' }))
  expect(texto).toMatch(/Reenviar: não permitido.*estoque/)
})
test('consulta inexistente responde com as opções', async () => {
  const r = await consultar('apagar_tudo', caso())
  expect(r.texto).toMatch(/consultar_cliente/)
  expect(r.valores).toEqual([])
})
test('custos: mostra os outros problemas do mesmo cliente, que a consulta do cliente pode não trazer', async () => {
  const outros = [caso({ orderId: 'PED-2', tipo: 'extravio' }), caso({ orderId: 'PED-3', tipo: 'extravio' }), caso({ orderId: 'PED-4', customerId: 'CLI-9' })]
  expect((await consultar('comparar_custos', caso({ tipo: 'extravio' }), outros)).texto).toContain('O cliente tem mais 2 pedidos com problema: extravio.')
  expect((await consultar('comparar_custos', caso({ tipo: 'extravio' }), outros.slice(2))).texto).not.toMatch(/O cliente tem mais/)
})
