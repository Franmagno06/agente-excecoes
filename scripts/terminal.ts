import { criarModelo, MODELOS_AGENTE, type Modelo } from '../src/agente/groq'
import { investigar } from '../src/agente/investigar'
import { casosFicticios } from '../src/dados/ficticios'
import { criarMemoria } from '../src/dados/memoria'
import type { Caso } from '../src/dominio/tipos'

// Mostra o agente tratando 4 casos inventados. Uso: npm run terminal
const SITUACOES: [string, (c: Caso) => boolean][] = [
  ['Rastreio parado há mais de 10 dias úteis', c => c.tipo === 'rastreio_parado' && c.diasAtraso > 10],
  ['Extravio', c => c.tipo === 'extravio'],
  ['Ruptura', c => c.tipo === 'ruptura_pos_venda'],
  ['Endereço divergente', c => c.tipo === 'endereco_divergente'],
]

async function principal() {
  const casos = casosFicticios()
  const repo = criarMemoria(casos)
  const groq = criarModelo(MODELOS_AGENTE)
  for (const [titulo, serve] of SITUACOES) {
    const caso = casos.find(serve)
    const execucao = caso && await repo.iniciar('terminal', caso.orderId)
    if (!execucao) throw new Error(`Sem caso fictício para: ${titulo}`)
    let tokens = 0, chamadas = 0
    const modelo: Modelo = async (msgs, ferramentas) => {
      const r = await groq(msgs, ferramentas)
      tokens += r.tokens
      chamadas++
      return r
    }
    console.log(`\n=== ${titulo} (${caso.orderId}, ${caso.diasAtraso} dias úteis de atraso)`)
    const inicio = Date.now()
    for await (const p of investigar(caso, execucao.id, { modelo, repo }))
      console.log(`[${p.tipo}] ${p.titulo}\n    ${p.detalhe.replaceAll('\n', '\n    ')}`)
    const [e] = await repo.registro('terminal')
    if (e.proposta?.mensagem) console.log(`[mensagem, simulação]\n    ${e.proposta.mensagem.replaceAll('\n', '\n    ')}`)
    console.log(`--> ${e.estado} | ${e.modelo} | ${chamadas} chamadas | ${tokens} tokens | ${Math.round((Date.now() - inicio) / 1000)} s`)
  }
}
principal().catch(e => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1 })
