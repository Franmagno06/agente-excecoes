import { NOME_DO_TIPO, porcento } from '@/componentes/textos'
import type { Repositorio } from '@/dados/repositorio'
import { CHANCE_RECOMPRA, DIAS_PARA_REPOR_PEDIDO_PARADO, RECEITA_ALTO_VALOR } from '@/dominio/config'
import { riscoTotal } from '@/dominio/fila'
import { NOME_DO_FOCO } from '@/dominio/focos'
import type { Caso } from '@/dominio/tipos'
import { avaliar, podeReporParado, reporCompensa, type Acao } from '@/politica/avaliar'
import { reais } from '@/politica/valores'
import type { Ferramenta } from './groq'

/** `valores` lista todo R$ citado no texto: é o que o agente pode repetir na mensagem. */
export type Consulta = { texto: string; valores: number[] }

const semParametros = { type: 'object', properties: {}, additionalProperties: false }
export const CONSULTAS: Ferramenta[] = [
  { nome: 'consultar_cliente', descricao: 'Histórico e valor do cliente deste pedido, e se ele tem outras exceções abertas.', parametros: semParametros },
  { nome: 'buscar_padroes', descricao: 'Diz se este caso faz parte de um problema que se repete (rota, máquina, turno, lote ou marca).', parametros: semParametros },
  { nome: 'comparar_custos', descricao: 'Custo de reenviar, reembolsar ou esperar neste caso, e o que exige aprovação.', parametros: semParametros },
]

const centavos = (v: number) => Math.round(v * 100) / 100
const nomeTipo = (c: Caso) => NOME_DO_TIPO[c.tipo].toLowerCase()

const outrasDoCliente = (caso: Caso, casos: Caso[]) =>
  casos.filter(c => c.customerId === caso.customerId && c.orderId !== caso.orderId && !c.falsoAtraso)
const tiposDe = (casos: Caso[]) => [...new Set(casos.map(nomeTipo))].slice(0, 5).join(', ')

function cliente(caso: Caso, casos: Caso[]): Consulta {
  const { nPedidos, receita, nContatos } = caso.cliente
  const outras = outrasDoCliente(caso, casos)
  const faixa = receita > RECEITA_ALTO_VALOR ? `de alto valor, com ${porcento(CHANCE_RECOMPRA.altoValor)}` : `comum, com ${porcento(CHANCE_RECOMPRA.comum)}`
  return {
    texto: [
      `Cliente ${faixa} de chance de recompra. Já fez ${nPedidos} ${nPedidos === 1 ? 'pedido' : 'pedidos'}.`,
      `Fez ${nContatos} ${nContatos === 1 ? 'contato' : 'contatos'} com o atendimento em 12 meses.`,
      `Outras exceções abertas: ${outras.length}${outras.length ? ` (${tiposDe(outras)})` : ''}.`,
    ].join('\n'),
    valores: [],
  }
}

function padroes(caso: Caso, casos: Caso[]): Consulta {
  if (caso.foco) {
    const grupo = casos.filter(c => c.foco === caso.foco)
    const risco = centavos(riscoTotal(grupo))
    return {
      texto: `Faz parte de um problema que se repete: ${NOME_DO_FOCO[caso.foco]}. São ${grupo.length} casos, com ${reais(risco)} em risco. A causa pede mudança de processo, mas este pedido ainda precisa ser resolvido.`,
      valores: [risco],
    }
  }
  const parecidos = casos.filter(c => c.orderId !== caso.orderId && !c.falsoAtraso &&
    c.tipo === caso.tipo && c.transportadora === caso.transportadora && c.uf === caso.uf).length
  return {
    texto: `Não faz parte de um foco conhecido. Casos parecidos: ${parecidos} (${nomeTipo(caso)}, ${caso.transportadora}, ${caso.uf}).`,
    valores: [],
  }
}

function custos(caso: Caso, casos: Caso[]): Consulta {
  const outras = outrasDoCliente(caso, casos)
  const opcao = (nome: string, acao: Acao, valor: number) => {
    const v = avaliar(caso, { acao, motivo: '', mensagem: '' })
    if (v.tipo === 'recusar') return `${nome}: não permitido agora. ${v.razao}`
    return `${nome}: ${reais(valor)}, ${v.tipo === 'executar' ? 'sem aprovação' : 'só com aprovação de uma pessoa'}.`
  }
  const [reenvio, cancelamento, recompra] = [caso.custoReenvio, caso.riscoCancelamento, caso.riscoRecompra].map(centavos)
  const perda = centavos(caso.riscoCancelamento + caso.riscoRecompra)
  return {
    texto: [
      opcao('Reenviar', 'reenviar', reenvio),
      opcao('Reembolsar', 'reembolsar', caso.valor),
      `Não resolver: perda esperada de ${reais(perda)} no total (${reais(cancelamento)} por cancelamento e ${reais(recompra)} por recompra), e o cliente fica sem solução.`,
      podeReporParado(caso) && `O pedido está com mais de ${DIAS_PARA_REPOR_PEDIDO_PARADO} dias úteis de atraso. Só cobrar a transportadora é a regra para até ${DIAS_PARA_REPOR_PEDIDO_PARADO} dias úteis. `
        + (reporCompensa(caso) ? 'Acima disso, o caminho é propor o reenvio a uma pessoa: ele custa menos que a perda esperada.' : 'Acima disso, cobrar ainda pode valer: reenviar não custa menos que a perda esperada.'),
      // O agente nem sempre consulta o cliente, e quem aprova também precisa saber.
      outras.length > 0 && `O cliente tem mais ${outras.length} ${outras.length === 1 ? 'pedido' : 'pedidos'} com problema: ${tiposDe(outras)}.`,
    ].filter(Boolean).join('\n'),
    valores: [reenvio, caso.valor, perda, cancelamento, recompra],
  }
}

export async function executarConsulta(nome: string, caso: Caso, repo: Pick<Repositorio, 'todosOsCasos'>): Promise<Consulta> {
  switch (nome) {
    case 'consultar_cliente': return cliente(caso, await repo.todosOsCasos())
    case 'buscar_padroes': return padroes(caso, await repo.todosOsCasos())
    case 'comparar_custos': return custos(caso, await repo.todosOsCasos())
    default: return { texto: `Consulta inexistente. Use: ${CONSULTAS.map(c => c.nome).join(', ')}.`, valores: [] }
  }
}
