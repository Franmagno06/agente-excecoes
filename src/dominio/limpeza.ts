import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'csv-parse/sync'
import { focoDo } from './focos'
import { calcularCaso } from './risco'
import { TIPOS, type Caso, type Cliente, type Pedido, type TipoExcecao, type Transporte } from './tipos'

type Linha = Record<string, string>
const ler = (dir: string, nome: string): Linha[] =>
  parse(readFileSync(join(dir, nome), 'utf8'), { columns: true, bom: true, skip_empty_lines: true })

function numero(l: Linha, campo: string): number {
  const n = l[campo] ? Number(l[campo]) : NaN
  if (!Number.isFinite(n)) throw new Error(`Valor inválido em ${campo}`)
  return n
}
function tipo(l: Linha): TipoExcecao {
  const t = TIPOS.find(t => t === l.tipo_excecao)
  if (!t) throw new Error(`Tipo de exceção desconhecido: ${l.tipo_excecao}`)
  return t
}

export function lerCsv(dir: string): { pedidos: Pedido[]; clientes: Cliente[]; transportes: Transporte[] } {
  return {
    pedidos: ler(dir, 'pedidos_excecao.csv').map(l => ({
      orderId: l.order_id, customerId: l.customer_id, marca: l.marca, dataPedido: l.data_pedido,
      valor: numero(l, 'valor'), sku: l.sku, descricao: l.descricao_produto, qtdItens: numero(l, 'qtd_itens'),
      brinde: l.brinde_no_pedido === 'True', tipo: tipo(l), status: l.status, transportadora: l.transportadora,
      uf: l.uf, cidade: l.cidade, dataPrometida: l.data_prometida, dataEntrega: l.data_entrega || null,
      maquina: l.maquina || null, turno: l.turno || null, cd: l.cd || null, lote: l.lote_produto || null,
      dataAbertura: l.data_abertura_excecao,
    })),
    clientes: ler(dir, 'clientes.csv').map(l => ({
      customerId: l.customer_id, nPedidos: numero(l, 'n_pedidos'), receita: numero(l, 'receita_acumulada'),
      nContatos: numero(l, 'n_contatos_atendimento'),
    })),
    transportes: ler(dir, 'transportadoras.csv').map(l => ({
      transportadora: l.transportadora, uf: l.uf_atendida, sla: numero(l, 'sla_contratado_dias_uteis'),
      frete: numero(l, 'custo_medio_frete'),
    })),
  }
}

const etapa = (status: string) => (status === 'aberta' ? 0 : status === 'em_analise' ? 1 : 2)

/** O mesmo pedido pode aparecer duas vezes, só com o status diferente: fica o mais avançado. */
export function removerDuplicados(pedidos: Pedido[]): Pedido[] {
  const unicos = new Map<string, Pedido>()
  for (const p of pedidos) {
    const atual = unicos.get(p.orderId)
    if (!atual || etapa(p.status) > etapa(atual.status)) unicos.set(p.orderId, p)
  }
  return [...unicos.values()]
}

export function montarCasos(dir: string): Caso[] {
  const { pedidos, clientes, transportes } = lerCsv(dir)
  const porCliente = new Map(clientes.map(c => [c.customerId, c]))
  const porRota = new Map(transportes.map(t => [`${t.transportadora}|${t.uf}`, t]))
  return removerDuplicados(pedidos).map(p => {
    const cliente = porCliente.get(p.customerId)
    const transporte = porRota.get(`${p.transportadora}|${p.uf}`)
    if (!cliente) throw new Error(`Cliente não encontrado no pedido ${p.orderId}`)
    if (!transporte) throw new Error(`Sem prazo contratado para ${p.transportadora} em ${p.uf}`)
    return { ...calcularCaso(p, cliente, transporte), foco: focoDo(p) }
  })
}
