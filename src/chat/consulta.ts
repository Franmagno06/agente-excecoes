import { NOME_DO_TIPO } from '@/componentes/textos'
import { diaMes, somarReposicao } from '@/dominio/causas'
import { riscoTotal } from '@/dominio/fila'
import { semanaDe } from '@/dominio/prazo'
import { TIPOS, type Caso } from '@/dominio/tipos'

const LIMITE = 10
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
export const nomeDoMes = (data: string) => MESES[Number(data.slice(5, 7)) - 1]
const LER = {
  tipo: c => c.tipo.replaceAll('_', ' '), transportadora: c => c.transportadora, uf: c => c.uf, cd: c => c.cd, turno: c => c.turno,
  maquina: c => c.maquina, lote: c => c.lote, produto: c => c.descricao, marca: c => c.marca, semana: c => diaMes(semanaDe(c.dataPedido)),
  mes: c => nomeDoMes(c.dataPedido), situacao: c => c.status.replaceAll('_', ' '),
} satisfies Record<string, (c: Caso) => string | null>

export type Dimensao = keyof typeof LER
export const DIMENSOES = Object.keys(LER) as [Dimensao, ...Dimensao[]]
export const MEDIDAS = ['casos', 'risco', 'reposicao'] as const
export type Consulta = { medida: (typeof MEDIDAS)[number]; filtros: Partial<Record<Dimensao, string>>; agruparPor?: Dimensao }
export type Linha = { rotulo: string; valor: number }
/** semConta: há casos, mas nenhum de um tipo que entra no custo de reposição. */
export type Resultado = { linhas: Linha[]; total: number; fonte: string; semConta?: boolean }

export const simples = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').replaceAll('_', ' ').trim().toLowerCase()

export const SIGLAS: Record<string, string> = {
  acre: 'ac', alagoas: 'al', amapa: 'ap', amazonas: 'am', bahia: 'ba', ceara: 'ce', 'distrito federal': 'df', 'espirito santo': 'es', goias: 'go',
  maranhao: 'ma', 'mato grosso': 'mt', 'mato grosso do sul': 'ms', 'minas gerais': 'mg', para: 'pa', paraiba: 'pb', parana: 'pr', pernambuco: 'pe', piaui: 'pi',
  'rio de janeiro': 'rj', 'rio grande do norte': 'rn', 'rio grande do sul': 'rs', rondonia: 'ro', roraima: 'rr', 'santa catarina': 'sc', 'sao paulo': 'sp', sergipe: 'se', tocantins: 'to',
}
export const ESTADOS = new Set(Object.values(SIGLAS))
/** Sigla e nome do estado, sem acento: "SP" e "São Paulo" dão ["sp", "sao paulo"]. */
export const nomesDoEstado = (uf: string) => {
  const sigla = SIGLAS[simples(uf)] ?? simples(uf)
  return [sigla, ...Object.keys(SIGLAS).filter(nome => SIGLAS[nome] === sigla)]
}

const NOMES: Partial<Record<Dimensao, string>> = { maquina: 'máquina', uf: 'estado', mes: 'mês', situacao: 'situação' }
export const nomeDaDimensao = (d: Dimensao) => NOMES[d] ?? d
const nomeDoValor = (d: Dimensao, v: string) => {
  const tipo = d === 'tipo' && TIPOS.find(t => simples(t) === simples(v))
  return tipo ? NOME_DO_TIPO[tipo].toLowerCase() : v
}

function agrupar(casos: Caso[], dimensao: Dimensao) {
  const grupos = new Map<string, Caso[]>()
  for (const c of [...casos].sort((a, b) => (a.dataPedido < b.dataPedido ? -1 : 1))) {
    const chave = LER[dimensao](c) ?? 'não informado'
    grupos.set(chave, [...(grupos.get(chave) ?? []), c])
  }
  return [...grupos]
}

/** Só devolve totais: nenhum pedido ou cliente aparece aqui. Falsos atrasos ficam de fora. */
export function consultarOperacao(casos: Caso[], { medida, filtros, agruparPor }: Consulta): Resultado | { erro: string } {
  const pares = (Object.entries(filtros) as [Dimensao, string][])
    .map(([d, v]): [Dimensao, string] => [d, d === 'uf' ? (SIGLAS[simples(v)] ?? v).toUpperCase() : v])
  for (const d of [...pares.map(p => p[0]), ...(agruparPor ? [agruparPor] : [])])
    if (!DIMENSOES.includes(d)) return { erro: `Os dados não têm "${d}". Existem: ${DIMENSOES.join(', ')}.` }

  let escolhidos = casos
  for (const [d, valor] of pares) {
    const tem = (c: Caso) => simples(LER[d](c) ?? '') === simples(valor)
    // Valor que existe, mas sem casos nesta combinação, é zero. Só o valor desconhecido é erro.
    if (!casos.some(tem) && !(d === 'uf' && ESTADOS.has(simples(valor))) && !(d === 'tipo' && TIPOS.some(t => simples(t) === simples(valor)))) {
      const opcoes = agrupar(casos, d).sort((a, b) => b[1].length - a[1].length).map(g => g[0]).slice(0, 12)
      return { erro: `Nenhum caso com ${d} "${valor}". Exemplos de ${d}: ${opcoes.join(', ')}.` }
    }
    escolhidos = escolhidos.filter(tem)
  }
  const semFalsos = escolhidos.filter(c => !c.falsoAtraso)
  const falsos = escolhidos.length - semFalsos.length
  // Nos outros tipos, repor depende de cada caso: somar R$ 0,00 pareceria que não custa nada.
  const reais = medida === 'reposicao' ? semFalsos.filter(c => c.exigeReposicao) : semFalsos
  const medir = { casos: (l: Caso[]) => l.length, risco: riscoTotal, reposicao: somarReposicao }[medida]
  const semConta = semFalsos.length > 0 && !reais.length
  const contados = semConta ? semFalsos : reais
  const linhas = agruparPor ? agrupar(reais, agruparPor).map(([rotulo, grupo]) => ({ rotulo: nomeDoValor(agruparPor, rotulo), valor: medir(grupo) })) : []
  if (agruparPor !== 'semana') linhas.sort((a, b) => b.valor - a.valor)
  return {
    linhas: linhas.slice(0, LIMITE), total: medir(reais), ...(semConta && { semConta }),
    fonte: `${contados.length.toLocaleString('pt-BR')} ${contados.length === 1 ? 'caso' : 'casos'}${pares.length ? ` com ${pares.map(([d, v]) => `${nomeDaDimensao(d)}: ${nomeDoValor(d, v)}`).join(', ')}` : ' da fila'}`
      + (falsos ? `, sem contar ${falsos} ${falsos === 1 ? 'falso atraso' : 'falsos atrasos'}` : '')
      + (contados.length < semFalsos.length ? ', só dos tipos que sempre pedem reposição' : ''),
  }
}
