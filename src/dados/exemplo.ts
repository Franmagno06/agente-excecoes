import { calcularCaso } from '@/dominio/risco'

export const FRETE_DO_EXEMPLO = 22
/** Pedido inventado da página inicial, calculado pelas mesmas regras da fila. */
export const EXEMPLO = calcularCaso({
  orderId: 'PED-0001', customerId: 'CLI-0001', marca: 'Marca A', dataPedido: '2026-09-04', valor: 200,
  sku: 'SKU-1', descricao: 'Produto de exemplo', qtdItens: 1, brinde: false, tipo: 'extravio', status: 'aberta',
  transportadora: 'Veloz Log', uf: 'SP', cidade: 'Cidade de exemplo', dataPrometida: '2026-09-14', dataEntrega: null,
  maquina: null, turno: null, cd: null, lote: null, dataAbertura: '2026-09-22',
}, { customerId: 'CLI-0001', nPedidos: 8, receita: 1600, nContatos: 1 }, { transportadora: 'Veloz Log', uf: 'SP', sla: 4, frete: FRETE_DO_EXEMPLO })

export const FILA_DE_EXEMPLO = [
  { orderId: EXEMPLO.orderId, risco: EXEMPLO.risco }, { orderId: 'PED-0002', risco: 90 }, { orderId: 'PED-0003', risco: 15 },
]
