import { expect, test } from 'vitest'
import { focoDo } from '@/dominio/focos'
import type { FocoId, Pedido } from '@/dominio/tipos'
import { pedido } from '../ficticios'

const casos: [FocoId, Partial<Pedido>, Partial<Pedido>][] = [
  ['rota-nordeste', { transportadora: 'Rota Express', uf: 'PE', tipo: 'rastreio_parado' }, { uf: 'SP' }],
  ['noite-cd2', { cd: 'CD2', turno: 'noite', tipo: 'item_faltante' }, { turno: 'tarde' }],
  ['carga-norte', { transportadora: 'Carga Norte', tipo: 'avaria_transporte' }, { tipo: 'extravio' }],
  ['imp-02', { maquina: 'IMP-02', tipo: 'falha_personalizacao' }, { maquina: 'IMP-03' }],
  ['lote-l2607b', { sku: 'APC-1067', lote: 'L2607-B', tipo: 'vazamento_produto' }, { sku: 'APC-9999' }],
  ['ruptura-kokeshi', { marca: 'Kokeshi', tipo: 'ruptura_pos_venda' }, { marca: 'Marca A' }],
]
test.each(casos)('%s inclui o caso certo e exclui o quase igual', (id, dentro, fora) => {
  expect(focoDo(pedido(dentro))).toBe(id)
  expect(focoDo(pedido({ ...dentro, ...fora }))).toBeNull()
})
