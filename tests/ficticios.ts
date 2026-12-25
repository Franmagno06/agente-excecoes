import type { Cliente, Pedido, Transporte } from '@/dominio/tipos'

export const pedido = (p: Partial<Pedido> = {}): Pedido => ({
  orderId: 'PED-0001', customerId: 'CLI-0001', marca: 'Marca A', dataPedido: '2026-09-06',
  valor: 100, sku: 'SKU-1', descricao: 'Produto de teste', qtdItens: 1, brinde: false,
  tipo: 'atraso_entrega', status: 'aberta', transportadora: 'Veloz Log', uf: 'SP', cidade: 'Campinas',
  dataPrometida: '2026-09-13', dataEntrega: null, maquina: null, turno: 'manhã', cd: 'CD1',
  lote: 'L2600-A', dataAbertura: '2026-09-14', ...p,
})
export const cliente = (c: Partial<Cliente> = {}): Cliente =>
  ({ customerId: 'CLI-0001', nPedidos: 10, receita: 2000, nContatos: 1, ...c })
export const transporte = (t: Partial<Transporte> = {}): Transporte =>
  ({ transportadora: 'Veloz Log', uf: 'SP', sla: 6, frete: 12, ...t })
