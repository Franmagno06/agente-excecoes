import { NOME_DO_TIPO } from '@/componentes/textos'
import { diaMes, somarReposicao } from '@/dominio/causas'
import { riscoTotal } from '@/dominio/fila'
import { semanaDe } from '@/dominio/prazo'
import { TIPOS, type Caso } from '@/dominio/tipos'

const LIMITE = 10
const LER = {
  tipo: c => c.tipo.replaceAll('_', ' '), transportadora: c => c.transportadora, uf: c => c.uf, cd: c => c.cd, turno: c => c.turno,
  maquina: c => c.maquina, lote: c => c.lote, produto: c => c.descricao, marca: c => c.marca, semana: c => diaMes(semanaDe(c.dataPedido)),
} satisfies Record<string, (c: Caso) => string | null>

export type Dimensao = keyof typeof LER
export const DIMENSOES = Object.keys(LER) as [Dimensao, ...Dimensao[]]
export const MEDIDAS = ['casos', 'risco', 'reposicao'] as const
export type Consulta = { medida: (typeof MEDIDAS)[number]; filtros: Partial<Record<Dimensao, string>>; agruparPor?: Dimensao }
export type Linha = { rotulo: string; valor: number }
export type Resultado = { linhas: Linha[]; total: number; fonte: string }

const simples = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').replaceAll('_', ' ').trim().toLowerCase()

export const nomeDaDimensao = (d: Dimensao) => (d === 'maquina' ? 'máquina' : d === 'uf' ? 'estado' : d)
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
  const pares = Object.entries(filtros) as [Dimensao, string][]
  for (const d of [...pares.map(p => p[0]), ...(agruparPor ? [agruparPor] : [])])
    if (!DIMENSOES.includes(d)) return { erro: `Os dados não têm "${d}". Existem: ${DIMENSOES.join(', ')}.` }

  let escolhidos = casos
  for (const [d, valor] of pares) {
    const restantes = escolhidos.filter(c => simples(LER[d](c) ?? '') === simples(valor))
    if (!restantes.length) {
      const opcoes = agrupar(casos, d).sort((a, b) => b[1].length - a[1].length).map(g => g[0]).slice(0, 12)
      return { erro: `Nenhum caso com ${d} "${valor}" e os outros filtros. Exemplos de ${d}: ${opcoes.join(', ')}.` }
    }
    escolhidos = restantes
  }
  const reais = escolhidos.filter(c => !c.falsoAtraso)
  const falsos = escolhidos.length - reais.length
  const medir = { casos: (l: Caso[]) => l.length, risco: riscoTotal, reposicao: somarReposicao }[medida]
  const linhas = agruparPor ? agrupar(reais, agruparPor).map(([rotulo, grupo]) => ({ rotulo: nomeDoValor(agruparPor, rotulo), valor: medir(grupo) })) : []
  if (agruparPor !== 'semana') linhas.sort((a, b) => b.valor - a.valor)
  return {
    linhas: linhas.slice(0, LIMITE), total: medir(reais),
    fonte: `${reais.length.toLocaleString('pt-BR')} ${reais.length === 1 ? 'caso' : 'casos'}${pares.length ? ` com ${pares.map(([d, v]) => `${nomeDaDimensao(d)}: ${nomeDoValor(d, v)}`).join(', ')}` : ' da fila'}`
      + (falsos ? `, sem contar ${falsos} ${falsos === 1 ? 'falso atraso' : 'falsos atrasos'}` : ''),
  }
}
