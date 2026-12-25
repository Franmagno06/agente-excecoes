import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, onTestFinished, test } from 'vitest'
import { lerCsv, montarCasos, removerDuplicados } from '@/dominio/limpeza'
import { pedido } from '../ficticios'

test.each([['aberta', 'em_analise'], ['em_analise', 'aguardando_cliente'], ['aberta', 'aguardando_transportadora']])(
  'entre %s e %s fica o mais avançado, em qualquer ordem', (antes, depois) => {
    const a = pedido({ status: antes }), b = pedido({ status: depois })
    expect(removerDuplicados([a, b])).toEqual([b])
    expect(removerDuplicados([b, a])).toEqual([b])
  })

function pastaFicticia(transportadora = 'Veloz Log') {
  const dir = mkdtempSync(join(tmpdir(), 'excecoes-'))
  onTestFinished(() => rmSync(dir, { recursive: true }))
  writeFileSync(join(dir, 'pedidos_excecao.csv'),
    'order_id,customer_id,marca,data_pedido,valor,sku,descricao_produto,qtd_itens,brinde_no_pedido,tipo_excecao,status,transportadora,uf,cidade,data_prometida,data_entrega,maquina,turno,cd,lote_produto,data_abertura_excecao\n' +
    `PED-0001,CLI-0001,Marca A,2026-09-06,100.50,SKU-1,"Kit, grande",2,True,atraso_entrega,aberta,${transportadora},SP,Campinas,2026-09-13,,,manhã,CD1,L1,2026-09-14\n`)
  writeFileSync(join(dir, 'clientes.csv'),
    'customer_id,n_pedidos,receita_acumulada,data_primeiro_pedido,n_contatos_atendimento\nCLI-0001,10,2000,2025-01-01,3\n')
  writeFileSync(join(dir, 'transportadoras.csv'),
    'transportadora,uf_atendida,sla_contratado_dias_uteis,custo_medio_frete\nVeloz Log,SP,6,12\n')
  return dir
}

test('lê números, booleanos e campos vazios', () => {
  const { pedidos } = lerCsv(pastaFicticia())
  expect(pedidos[0]).toMatchObject({
    valor: 100.5, qtdItens: 2, brinde: true, descricao: 'Kit, grande', dataEntrega: null, maquina: null, lote: 'L1',
  })
})
test('monta o caso com cliente e transportadora', () =>
  expect(montarCasos(pastaFicticia())[0]).toMatchObject({ diasAtraso: 10, cliente: { nContatos: 3 } }))
test('avisa quando falta a rota em vez de calcular errado', () =>
  expect(() => montarCasos(pastaFicticia('Outra'))).toThrow(/Outra/))
