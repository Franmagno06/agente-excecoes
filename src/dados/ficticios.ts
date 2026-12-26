import { focoDo } from '@/dominio/focos'
import { calcularCaso } from '@/dominio/risco'
import { TIPOS, type Caso, type Pedido } from '@/dominio/tipos'

// Pedidos inventados: permitem rodar o projeto sem os dados do desafio.
const ROTAS = [['Veloz Log', 'SP', 3], ['Rota Express', 'PE', 6], ['Carga Norte', 'PA', 8]] as const
const DATAS = ['2026-08-20', '2026-09-04', '2026-09-10', '2026-09-15']

export function casosFicticios(): Caso[] {
  return Array.from({ length: 33 }, (_, i) => {
    const n = String(i + 1).padStart(4, '0')
    const [transportadora, uf, sla] = ROTAS[i % ROTAS.length]
    const tipo = TIPOS[i % TIPOS.length]
    // Um terço dos atrasos foi entregue logo: são os falsos atrasos.
    const falso = tipo === 'atraso_entrega' && i >= 22
    const pedido: Pedido = {
      orderId: `PED-${n}`, customerId: `CLI-${n}`, marca: tipo === 'ruptura_pos_venda' ? 'Kokeshi' : i % 2 ? 'Marca A' : 'Marca B',
      dataPedido: DATAS[i % DATAS.length], valor: 60 + i * 9.5, sku: `SKU-${i % 5}`, descricao: `Produto de exemplo ${(i % 5) + 1}`,
      qtdItens: (i % 3) + 1, brinde: i % 4 === 0, tipo, status: i % 3 ? 'aberta' : 'aguardando_cliente', transportadora, uf, cidade: 'Cidade de exemplo',
      dataPrometida: '2026-09-18', dataEntrega: falso ? DATAS[i % DATAS.length] : null,
      maquina: tipo === 'falha_personalizacao' ? 'IMP-02' : null, turno: i % 2 ? 'noite' : 'manhã',
      cd: i % 2 ? 'CD2' : 'CD1', lote: 'L2600-A', dataAbertura: '2026-09-22',
    }
    const cliente = { customerId: `CLI-${n}`, nPedidos: 2 + (i % 6), receita: 250 + i * 70, nContatos: i % 4 }
    return { ...calcularCaso(pedido, cliente, { transportadora, uf, sla, frete: 12 + (i % 3) * 6 }), foco: focoDo(pedido) }
  })
}
