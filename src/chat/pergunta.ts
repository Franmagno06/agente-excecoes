import { DATA_REFERENCIA } from '@/dominio/config'
import type { Caso } from '@/dominio/tipos'
import { ESTADOS, nomeDoMes, nomesDoEstado, SIGLAS, simples, type Consulta } from './consulta'

/** "E em SP?" continua o assunto da pergunta anterior. */
export const continuaAnterior = (pergunta: string, anterior?: string): anterior is string => !!anterior && /^\s*e\b/i.test(pergunta)

const palavras = (t: string) => ` ${simples(t).replace(/[^\p{L}\p{N}-]+/gu, ' ')} `

/** Siglas dos estados citados. Sigla minúscula só vale depois de "em", "no" ou "na", e "Pará" só com acento: "para" é preposição. */
function estadosCitados(pergunta: string): string[] {
  const siglas = [...pergunta.matchAll(/\b([A-Z]{2})\b|\b(?:em|no|na) ([a-z]{2})\b/g)].map(m => (m[1] ?? m[2]).toLowerCase()).filter(s => ESTADOS.has(s))
  let resto = palavras(pergunta)
  const nomes = Object.keys(SIGLAS).toSorted((a, b) => b.length - a.length).filter(nome => {
    const cita = nome === 'para' ? /(?<!\p{L})pará(?!\p{L})/iu.test(pergunta) : resto.includes(` ${nome} `)
    if (cita) resto = resto.replaceAll(` ${nome} `, ' ')
    return cita
  })
  return [...new Set([...siglas, ...nomes.map(n => SIGLAS[n])])]
}

/** O estado pode vir por sigla, parte do nome, cidade dos dados ou gentílico. */
function justificaEstado(texto: string, uf: string, casos: Caso[]): boolean {
  const t = palavras(texto), nomes = nomesDoEstado(uf)
  return [...nomes, ...nomes.flatMap(n => n.split(' ')).filter(p => p.length > 3)].some(n => t.includes(` ${n} `))
    || /paulist|carioc|mineir|baian|gauch|pernambucan|cearens|paranaens|catarinens|nordest/.test(t)
    || casos.some(c => simples(c.uf) === nomes[0] && t.includes(` ${simples(c.cidade)} `))
}

const ESPERA = /\b(?:esper|aguard)\p{L}*\s+(?:\S+\s+){0,3}?(client|transportador)/iu
const COMPARA = /rela[cç]|compar|contra|\bque (o|no) m[eê]s/i
const [ano, mes] = DATA_REFERENCIA.split('-').map(Number)
export const MES_ATUAL = nomeDoMes(DATA_REFERENCIA)
const MES_PASSADO = nomeDoMes(new Date(Date.UTC(ano, mes - 2, 1)).toISOString())

export const quemEspera = (texto: string) => {
  const quem = texto.match(ESPERA)?.[1].toLowerCase()
  return quem && (quem === 'client' ? 'aguardando cliente' : 'aguardando transportadora')
}

/** O modelo pequeno inventa ou esquece filtros. O que a pergunta diz às claras vale mais que a escolha dele. */
export function acertarFiltros({ filtros, agruparPor }: Pick<Consulta, 'filtros' | 'agruparPor'>, pergunta: string, anterior: string | undefined, casos: Caso[]): Consulta['filtros'] {
  const certos = { ...filtros }
  const assunto = continuaAnterior(pergunta, anterior) ? `${anterior} ${pergunta}` : pergunta
  const estados = estadosCitados(pergunta)
  if (estados.length === 1 && agruparPor !== 'uf') certos.uf = estados[0].toUpperCase()
  else if (certos.uf && !justificaEstado(`${anterior ?? ''} ${pergunta}`, certos.uf, casos)) delete certos.uf
  const espera = quemEspera(assunto)
  if (espera && agruparPor !== 'situacao') certos.situacao = espera
  const atual = /\b(n?est?e|n?esse) m[eê]s/i.test(assunto), passado = /\bm[eê]s passado/i.test(assunto)
  if (atual !== passado && agruparPor !== 'mes' && !COMPARA.test(assunto)) certos.mes = atual ? MES_ATUAL : MES_PASSADO
  return certos
}
