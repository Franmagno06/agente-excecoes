import type { FocoId, Pedido } from './tipos'

const NORDESTE_COM_ATRASO = new Set(['PB', 'PE', 'BA', 'CE', 'RN'])

const REGRAS: [FocoId, (p: Pedido) => boolean][] = [
  ['rota-nordeste', p => p.transportadora === 'Rota Express' && NORDESTE_COM_ATRASO.has(p.uf) &&
    (p.tipo === 'atraso_entrega' || p.tipo === 'rastreio_parado')],
  ['noite-cd2', p => p.cd === 'CD2' && p.turno === 'noite' && p.tipo === 'item_faltante'],
  ['carga-norte', p => p.transportadora === 'Carga Norte' && p.tipo === 'avaria_transporte'],
  ['imp-02', p => p.maquina === 'IMP-02' && p.tipo === 'falha_personalizacao'],
  ['lote-l2607b', p => p.sku === 'APC-1067' && p.lote === 'L2607-B' && p.tipo === 'vazamento_produto'],
]

/** Concentração de casos com a mesma origem provável. Cada tipo de exceção cabe em no máximo um foco. */
export const focoDo = (p: Pedido): FocoId | null => REGRAS.find(([, regra]) => regra(p))?.[0] ?? null
