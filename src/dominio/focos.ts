import type { FocoId, Pedido } from './tipos'

export const NOME_DO_FOCO: Record<FocoId, string> = {
  'rota-nordeste': 'atrasos da Rota Express no Nordeste',
  'noite-cd2': 'itens faltantes no turno da noite do CD2',
  'carga-norte': 'avarias da Carga Norte',
  'imp-02': 'falhas de personalização na impressora IMP-02',
  'lote-l2607b': 'vazamentos do lote L2607-B do SKU APC-1067',
  'ruptura-kokeshi': 'falta de estoque em produtos da Kokeshi',
}

const NORDESTE_COM_ATRASO = new Set(['PB', 'PE', 'BA', 'CE', 'RN'])

const REGRAS: [FocoId, (p: Pedido) => boolean][] = [
  ['rota-nordeste', p => p.transportadora === 'Rota Express' && NORDESTE_COM_ATRASO.has(p.uf) &&
    (p.tipo === 'atraso_entrega' || p.tipo === 'rastreio_parado')],
  ['noite-cd2', p => p.cd === 'CD2' && p.turno === 'noite' && p.tipo === 'item_faltante'],
  ['carga-norte', p => p.transportadora === 'Carga Norte' && p.tipo === 'avaria_transporte'],
  ['imp-02', p => p.maquina === 'IMP-02' && p.tipo === 'falha_personalizacao'],
  ['lote-l2607b', p => p.sku === 'APC-1067' && p.lote === 'L2607-B' && p.tipo === 'vazamento_produto'],
  ['ruptura-kokeshi', p => p.marca === 'Kokeshi' && p.tipo === 'ruptura_pos_venda'],
]

/** Concentração de casos com a mesma origem provável. Cada tipo de exceção cabe em no máximo um foco. */
export const focoDo = (p: Pedido): FocoId | null => REGRAS.find(([, regra]) => regra(p))?.[0] ?? null
