import type { PlanoSalvo } from '@/dados/repositorio'
import { resumirCausas, type CausaId } from '@/dominio/causas'
import type { Caso } from '@/dominio/tipos'
import { reais } from '@/politica/valores'

const semanas = (l: { rotulo: string; valor: number }[]) => l.map(s => `${s.rotulo}: ${s.valor}`).join(', ')
const porcento = (parte: number, todo: number) => `${Math.round((parte / todo) * 100)}%`

/** Tudo o que se sabe de uma causa, já calculado, para a IA redigir ou explicar. */
export function fatosDaCausa(id: CausaId, casos: Caso[]): string {
  const { focos, prazo } = resumirCausas(casos)
  if (id === 'prazo') return [
    `Problema: o sistema calcula a data prometida em dias corridos, mas a promessa ao cliente é em dias úteis (1 de separação mais o prazo da transportadora).`,
    `Efeito: ${prazo.casos} falsos atrasos, pedidos que entraram na fila sem estar atrasados. ${prazo.emTransito} ainda estão em trânsito, dentro do prazo correto. Nenhum precisa de tratativa: não proponha priorizar estes pedidos.`,
    `Falsos atrasos por semana do pedido: ${semanas(prazo.semanas)}.`,
    `Opções da operação: corrigir a regra do cálculo no sistema e recalcular as datas dos pedidos abertos.`,
    `Cada tratativa leva 12 minutos, e o time faz 150 por dia.`,
  ].join('\n')
  const f = focos.find(x => x.id === id)!
  return [
    `Problema: ${f.nome}. São ${f.casos} casos, ${porcento(f.casos, f.universo)} ${f.grupo}, que somam ${f.universo}.`,
    f.falsos > 0 && `Destes, ${f.falsos} são falsos atrasos, por erro no cálculo do prazo. Os outros ${f.casos - f.falsos} são reais.`,
    f.risco > 0 && `Dinheiro em risco: ${reais(f.risco)}.`,
    f.reposicao > 0 && `Custo para repor os produtos: ${reais(f.reposicao)}.`,
    `Casos por semana do pedido (a data é a segunda-feira): ${semanas(f.semanas)}.`,
    CONHECIDO[id],
    id === 'noite-cd2' && brindes(casos),
    id === 'lote-l2607b' && produtoDoLote(casos),
    id === 'ruptura-kokeshi' && semEstoque(casos),
    subiu(f.semanas) ?? `Média: ${media(f.semanas)} casos por semana, sem mudança clara no período.`,
    `Limite: a base só tem pedidos com problema. Mostra onde os casos se concentram, não prova a causa nem dá a taxa de falha.`,
  ].filter(Boolean).join('\n')
}

const media = (l: { valor: number }[]) => Math.round(l.reduce((s, x) => s + x.valor, 0) / l.length)

/** Compara as três primeiras semanas completas com as três últimas. */
function subiu(todas: { rotulo: string; valor: number }[]): string | null {
  const antes = todas.slice(-8, -5), depois = todas.slice(-3)
  if (antes.length < 3 || media(depois) < 1.5 * media(antes)) return null
  return `Houve alta: no começo eram ${media(antes)} por semana, em média (${antes[0].rotulo} a ${antes[2].rotulo}). Nas três últimas semanas foram ${media(depois)}. O normal era ${media(antes)}.`
}

function brindes(casos: Caso[]): string {
  const parte = (l: Caso[]) => porcento(l.filter(c => c.brinde).length, l.length)
  return `${parte(casos.filter(c => c.foco === 'noite-cd2'))} destes pedidos tinham brinde, contra ${parte(casos.filter(c => c.tipo !== 'item_faltante'))} nos outros problemas da fila. O brinde pode ser o item que falta, mas isso ainda precisa ser confirmado.`
}

const produtoDoLote = (casos: Caso[]) =>
  `Todos são de um só produto: ${casos.find(c => c.foco === 'lote-l2607b')?.descricao}, SKU APC-1067. Outros produtos usam o mesmo código de lote.`

function semEstoque(casos: Caso[]): string {
  const doFoco = casos.filter(c => c.foco === 'ruptura-kokeshi')
  const produtos = Map.groupBy(doFoco, c => c.descricao)
  const maiores = [...produtos].sort((a, b) => b[1].length - a[1].length).slice(0, 3).map(([nome, l]) => `${nome}: ${l.length}`)
  return `Produtos com mais casos: ${maiores.join(', ')}. Reembolsar todos custaria ${reais(doFoco.reduce((s, c) => s + c.valor, 0))}.`
}

const CONHECIDO: Record<Exclude<CausaId, 'prazo'>, string> = {
  'rota-nordeste': 'São 5 estados: PB, PE, BA, CE e RN. Tipos: atraso na entrega e rastreio parado. Opções da operação: cobrar da Rota Express o prazo contratado, com plano de recuperação, e passar parte do volume destes estados para outra transportadora que os atenda.',
  'noite-cd2': 'Turno da noite, no centro de distribuição CD2. Pedidos com brinde são separados junto com os itens comprados. Opções da operação: acompanhar a separação no turno, conferir item e brinde antes de fechar a caixa, comparar com o turno da manhã.',
  'carga-norte': 'Avarias em pedidos levados pela transportadora Carga Norte. Opções da operação: inspecionar a carga na coleta e na entrega, cobrar o manuseio da transportadora, reforçar a embalagem nesta rota, passar produtos frágeis para outra.',
  'imp-02': 'A IMP-02 fica no CD1, com a IMP-01 e a IMP-03. O CD2 tem a IMP-04, a IMP-05 e a IMP-06. Opções da operação: parar a máquina para inspeção e dividir a produção entre as outras cinco até o conserto.',
  'lote-l2607b': 'Produto SKU APC-1067 (condicionador), lote L2607-B. Opções da operação: bloquear só o condicionador SKU APC-1067 do lote L2607-B, sem parar os outros produtos com o mesmo código de lote, reenviar só de outro lote, testar a vedação e acionar o fabricante.',
  'ruptura-kokeshi': 'Ruptura é a compra paga de um produto sem estoque. Os dados não mostram o estoque. Opções da operação: conferir se o estoque do site bate com o estoque físico dos produtos com mais casos, pausar a venda deles até a conferência e, se a diferença se confirmar, corrigir a atualização do estoque.',
}

export const descreverPlano = (p: PlanoSalvo) =>
  `Plano proposto pelo agente. Evidência: ${p.evidencia} Correção: ${p.correcao} Responsável: ${p.responsavel}. Como medir: ${p.medida}`

/** A evidência também sai do cálculo: a IA às vezes troca o sentido dos números. */
export function evidencia(id: CausaId, casos: Caso[]): string {
  const { focos, prazo } = resumirCausas(casos)
  if (id === 'prazo') return `${prazo.casos} pedidos entraram na fila sem estar atrasados. O sistema conta dias corridos, e a promessa é em dias úteis.`
  const f = focos.find(x => x.id === id)!
  return [
    `${f.casos} casos, ${porcento(f.casos, f.universo)} ${f.grupo}.`,
    f.falsos > 0 && `${f.falsos} deles são falsos atrasos.`,
    id === 'noite-cd2' && brindes(casos),
    id === 'lote-l2607b' && produtoDoLote(casos),
    subiu(f.semanas) && `Eram ${media(f.semanas.slice(-8, -5))} por semana no começo e ${media(f.semanas.slice(-3))} nas últimas três.`,
  ].filter(Boolean).join(' ')
}

/** A meta sai do cálculo, não da IA. */
export function comoMedir(id: CausaId, casos: Caso[]): string {
  const { focos } = resumirCausas(casos)
  if (id === 'prazo') return 'Falsos atrasos por semana: chegar a zero depois da correção.'
  const { semanas: l } = focos.find(f => f.id === id)!
  // A primeira das nove semanas começa antes do período e fica de fora.
  const melhor = Math.min(...l.slice(-8).map(s => s.valor))
  return subiu(l)
    ? `Casos por semana: voltar a ${media(l.slice(-8, -5))}, a média antes da alta. Nas últimas três semanas foram ${media(l.slice(-3))}.`
    : `Casos por semana: ficar abaixo de ${melhor} por três semanas seguidas. ${melhor} é o menor número já registrado em uma semana inteira de pedidos.`
}
