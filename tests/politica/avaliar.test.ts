import { describe, expect, test } from 'vitest'
import { TIPOS, type Pedido, type TipoExcecao } from '@/dominio/tipos'
import { calcularCaso } from '@/dominio/risco'
import { ACOES, acoesAceitas, avaliar, type Acao, type Proposta } from '@/politica/avaliar'
import { cliente, pedido, transporte } from '../ficticios'

const caso = (p: Partial<Pedido> = {}, frete = 12) => calcularCaso(pedido(p), cliente(), transporte({ frete }))
const propor = (acao: Acao, extra: Partial<Proposta> = {}): Proposta => ({ acao, motivo: 'm', mensagem: 't', ...extra })

// Pedido de 06/09, com 10 dias úteis de atraso: atraso e rastreio ainda não podem ser repostos.
const ACEITAS: Record<TipoExcecao, Acao[]> = {
  atraso_entrega: ['cobrar_transportadora'], rastreio_parado: ['cobrar_transportadora'],
  extravio: ['reenviar', 'reembolsar'], avaria_transporte: ['reenviar', 'reembolsar'],
  vazamento_produto: ['reenviar', 'reembolsar'], item_faltante: ['reenviar', 'reembolsar'],
  falha_personalizacao: ['reenviar', 'reembolsar'], ruptura_pos_venda: ['reembolsar'],
  devolvido_transportadora: ['pedir_dado_cliente'], endereco_divergente: ['pedir_dado_cliente'],
  pagamento_pendente: ['pedir_dado_cliente'],
}
describe('ações aceitas por tipo de exceção', () => {
  for (const tipo of TIPOS) for (const acao of ACOES) {
    const aceita = acao === 'encaminhar' || ACEITAS[tipo].includes(acao)
    test(`${tipo}: ${acao} ${aceita ? 'aceita' : 'recusada'}`, () => {
      const v = avaliar(caso({ tipo }), propor(acao))
      expect(v.tipo !== 'recusar').toBe(aceita)
      expect(v.razao).not.toBe('')
    })
  }
})

test('cobrar e pedir dado executam sem custo', () => {
  expect(avaliar(caso(), propor('cobrar_transportadora'))).toMatchObject({ tipo: 'executar', custo: 0 })
  expect(avaliar(caso({ tipo: 'endereco_divergente' }), propor('pedir_dado_cliente'))).toMatchObject({ tipo: 'executar', custo: 0 })
})
test('as ações aceitas seguem o tipo, o atraso e a entrega', () => {
  expect(acoesAceitas(caso({ tipo: 'devolvido_transportadora' }))).toEqual(['pedir_dado_cliente'])
  expect(acoesAceitas(caso({ tipo: 'ruptura_pos_venda' }))).toEqual(['reembolsar'])
  expect(acoesAceitas(caso({ tipo: 'extravio' }))).toEqual(['reenviar', 'reembolsar'])
  expect(acoesAceitas(caso({ tipo: 'rastreio_parado', dataPedido: '2026-09-15' }))).toEqual(['cobrar_transportadora'])
  expect(acoesAceitas(caso({ tipo: 'rastreio_parado', dataPedido: '2026-08-07' }))).toEqual(['reenviar', 'reembolsar'])
  expect(acoesAceitas(caso({ tipo: 'vazamento_produto', sku: 'APC-1067', lote: 'L2607-B' }))).toContain('reenviar')
})
test('reenvio barato espera aprovação se o pedido já aguarda alguém', () => {
  for (const status of ['aguardando_cliente', 'aguardando_transportadora'])
    expect(avaliar(caso({ tipo: 'extravio', status }), propor('reenviar'))).toMatchObject({ tipo: 'aprovar', razao: expect.stringMatching(/já aguarda/) })
  expect(avaliar(caso({ tipo: 'extravio', status: 'em_analise' }), propor('reenviar')).tipo).toBe('executar')
})
test('reenvio de R$ 60,00 executa e de R$ 60,01 pede aprovação', () => {
  expect(avaliar(caso({ tipo: 'extravio' }, 36), propor('reenviar'))).toMatchObject({ tipo: 'executar', custo: 60 })
  expect(avaliar(caso({ tipo: 'extravio' }, 36.01), propor('reenviar'))).toMatchObject({ tipo: 'aprovar', custo: 60.01 })
})
test('reembolso sempre pede aprovação e custa o valor pago', () =>
  expect(avaliar(caso({ tipo: 'ruptura_pos_venda', valor: 5 }), propor('reembolsar'))).toMatchObject({ tipo: 'aprovar', custo: 5 }))

describe.each(['rastreio_parado', 'atraso_entrega'] as const)('%s há muito tempo', tipo => {
  const parado = { tipo, dataPedido: '2026-09-04' } // 11 dias úteis com SLA 5
  const onze = (p: Partial<Pedido> = {}) => calcularCaso(pedido({ ...parado, ...p }), cliente(), transporte({ sla: 5 }))
  test.each(['reenviar', 'reembolsar'] as const)('com 11 dias, %s pede aprovação mesmo barato', acao => {
    expect(onze().diasAtraso).toBe(11)
    expect(avaliar(onze(), propor(acao)).tipo).toBe('aprovar')
  })
  test('com 11 dias, só cobrar é recusado quando reenviar custa menos que a perda', () => {
    expect(avaliar(onze(), propor('cobrar_transportadora'))).toMatchObject({ tipo: 'recusar', razao: expect.stringMatching(/10 dias úteis.*custa menos/) })
    const freteCaro = calcularCaso(pedido(parado), cliente(), transporte({ sla: 5, frete: 200 }))
    expect(avaliar(freteCaro, propor('cobrar_transportadora')).tipo).toBe('executar')
  })
  test('com 10 dias, ou já entregue, cobrar continua valendo', () => {
    expect(caso({ tipo }).diasAtraso).toBe(10)
    expect(avaliar(caso({ tipo }), propor('cobrar_transportadora')).tipo).toBe('executar')
    expect(avaliar(onze({ dataPedido: '2026-08-03', dataEntrega: '2026-09-29' }), propor('cobrar_transportadora')).tipo).toBe('executar')
  })
  test('com 10 dias, reenviar é recusado', () => expect(avaliar(caso({ tipo }), propor('reenviar')).tipo).toBe('recusar'))
  test('se já foi entregue, reenviar é recusado', () => {
    const c = calcularCaso(pedido({ ...parado, dataPedido: '2026-08-03', dataEntrega: '2026-09-29' }), cliente(), transporte())
    expect(c.diasAtraso).toBeGreaterThan(10)
    expect(avaliar(c, propor('reenviar')).tipo).toBe('recusar')
  })
})

test('lote com vazamento só é reenviado com troca de lote', () => {
  const c = caso({ tipo: 'vazamento_produto', sku: 'APC-1067', lote: 'L2607-B' })
  expect(avaliar(c, propor('reenviar'))).toMatchObject({ tipo: 'recusar' })
  expect(avaliar(c, propor('reenviar')).razao).toMatch(/lote/i)
  expect(avaliar(c, propor('reenviar', { trocarLote: true })).tipo).toBe('executar')
})
test('falso atraso recusa toda ação', () => {
  const c = caso({ dataEntrega: '2026-09-15' })
  for (const acao of ACOES) expect(avaliar(c, propor(acao)).tipo).toBe('recusar')
})
test('encaminhar vai para uma pessoa, sem custo', () =>
  expect(avaliar(caso(), propor('encaminhar'))).toMatchObject({ tipo: 'aprovar', custo: 0 }))
