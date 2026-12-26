import { focoDo } from '@/dominio/focos'
import { calcularCaso } from '@/dominio/risco'
import type { Caso, Cliente, Pedido } from '@/dominio/tipos'
import type { Acao } from '@/politica/avaliar'
import { cliente, pedido, transporte } from '../ficticios'

const POUCO = '2026-09-14' // atrasado em 30/09, até 10 dias úteis
const MUITO = '2026-08-20' // mais de 10
const REPOR: Acao[] = ['reenviar', 'reembolsar']

// As ações aceitáveis foram escritas antes de o agente rodar. Todos os pedidos são inventados.
const SITUACOES: [string, Partial<Pedido>, Acao[], { cliente?: Partial<Cliente>; frete?: number }?][] = [
  ['Atraso de poucos dias', { tipo: 'atraso_entrega', dataPedido: POUCO }, ['cobrar_transportadora']],
  ['Atraso longo, sem entrega', { tipo: 'atraso_entrega', dataPedido: MUITO }, REPOR],
  ['Atraso já entregue', { tipo: 'atraso_entrega', dataPedido: MUITO, dataEntrega: '2026-09-25' }, ['cobrar_transportadora']],
  ['Atraso longo, pedido caro', { tipo: 'atraso_entrega', dataPedido: MUITO, valor: 900 }, REPOR, { cliente: { receita: 9000 } }],
  ['Rastreio parado há poucos dias', { tipo: 'rastreio_parado', dataPedido: POUCO }, ['cobrar_transportadora']],
  ['Rastreio parado há muitos dias', { tipo: 'rastreio_parado', dataPedido: MUITO }, REPOR],
  ['Rastreio parado em rota com problema repetido', { tipo: 'rastreio_parado', dataPedido: POUCO, transportadora: 'Rota Express', uf: 'PE' }, ['cobrar_transportadora']],
  ['Extravio de pedido barato', { tipo: 'extravio' }, ['reenviar']],
  ['Extravio com reposição cara', { tipo: 'extravio', valor: 300 }, ['reenviar']],
  ['Extravio em que reenviar custa mais que o pedido', { tipo: 'extravio', valor: 20 }, ['reembolsar'], { frete: 30 }],
  ['Avaria no transporte', { tipo: 'avaria_transporte', dataEntrega: '2026-09-11' }, ['reenviar']],
  ['Avaria em transportadora com problema repetido', { tipo: 'avaria_transporte', dataEntrega: '2026-09-11', transportadora: 'Carga Norte', uf: 'PA' }, ['reenviar']],
  ['Vazamento de lote com defeito', { tipo: 'vazamento_produto', dataEntrega: '2026-09-11', sku: 'APC-1067', lote: 'L2607-B' }, ['reenviar']],
  ['Vazamento de outro lote', { tipo: 'vazamento_produto', dataEntrega: '2026-09-11' }, ['reenviar']],
  ['Item faltante', { tipo: 'item_faltante', dataEntrega: '2026-09-11', qtdItens: 3 }, ['reenviar']],
  ['Personalização errada', { tipo: 'falha_personalizacao', dataEntrega: '2026-09-11', maquina: 'IMP-02' }, ['reenviar']],
  ['Pedido devolvido', { tipo: 'devolvido_transportadora' }, ['pedir_dado_cliente']],
  ['Endereço divergente', { tipo: 'endereco_divergente' }, ['pedir_dado_cliente']],
  ['Pagamento pendente', { tipo: 'pagamento_pendente' }, ['pedir_dado_cliente']],
  ['Ruptura de estoque', { tipo: 'ruptura_pos_venda' }, ['reembolsar']],
]

export type Situacao = { nome: string; caso: Caso; aceitas: Acao[] }
export const SITUACOES_AGENTE: Situacao[] = SITUACOES.map(([nome, p, aceitas, extra], i) => {
  const n = String(i + 1).padStart(4, '0')
  const base = pedido({ orderId: `PED-${n}`, customerId: `CLI-${n}`, ...p })
  return {
    nome, aceitas,
    caso: {
      ...calcularCaso(base, cliente({ customerId: base.customerId, ...extra?.cliente }), transporte({ transportadora: base.transportadora, uf: base.uf, frete: extra?.frete ?? 12 })),
      foco: focoDo(base),
    },
  }
})
