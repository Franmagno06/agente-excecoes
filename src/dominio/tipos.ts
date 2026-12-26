export const TIPOS = [
  'atraso_entrega', 'extravio', 'rastreio_parado', 'devolvido_transportadora', 'avaria_transporte',
  'vazamento_produto', 'item_faltante', 'falha_personalizacao', 'pagamento_pendente',
  'ruptura_pos_venda', 'endereco_divergente',
] as const
export type TipoExcecao = (typeof TIPOS)[number]
export type FocoId = 'rota-nordeste' | 'noite-cd2' | 'carga-norte' | 'imp-02' | 'lote-l2607b' | 'ruptura-kokeshi'

export type Pedido = {
  orderId: string; customerId: string; marca: string; dataPedido: string
  valor: number; sku: string; descricao: string; qtdItens: number; brinde: boolean
  tipo: TipoExcecao; status: string; transportadora: string; uf: string; cidade: string
  dataPrometida: string; dataEntrega: string | null; maquina: string | null
  turno: string | null; cd: string | null; lote: string | null; dataAbertura: string
}
export type Cliente = { customerId: string; nPedidos: number; receita: number; nContatos: number }
export type Transporte = { transportadora: string; uf: string; sla: number; frete: number }
export type Caso = Pedido & {
  prazoCorreto: string; diasAtraso: number; falsoAtraso: boolean
  riscoCancelamento: number; riscoRecompra: number; risco: number
  custoReenvio: number; exigeReposicao: boolean; foco: FocoId | null; cliente: Cliente
}
