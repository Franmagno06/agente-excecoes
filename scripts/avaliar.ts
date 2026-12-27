import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { criarModelo, MODELOS_AGENTE, MODELOS_CHAT } from '../src/agente/groq'
import { investigar, SEM_ACAO } from '../src/agente/investigar'
import { responder } from '../src/chat/responder'
import { casosFicticios } from '../src/dados/ficticios'
import { criarMemoria } from '../src/dados/memoria'
import { SITUACOES_AGENTE } from '../tests/avaliacao/casos'
import { PERGUNTAS } from '../tests/avaliacao/perguntas'

// Compara o agente e o chat, com a IA real, com um gabarito escrito antes. Continua de onde parou.
// Uso: npm run avaliar -- agente|chat [quantos]. Para refazer, apague o arquivo da rodada.
type Linha = { nome: string; passou: boolean; resposta: string; detalhe: string }
const PASTA = 'gravacoes'

async function agente(indice: number): Promise<Linha> {
  const { nome, caso, aceitas } = SITUACOES_AGENTE[indice]
  const repo = criarMemoria(SITUACOES_AGENTE.map(s => s.caso))
  const { id } = (await repo.iniciar('avaliacao', caso.orderId))!
  for await (const p of investigar(caso, id, { modelo: criarModelo(MODELOS_AGENTE), repo })) void p
  const [e] = await repo.registro('avaliacao')
  if (e.estado === 'falhou' && e.passos.at(-1)?.titulo !== SEM_ACAO) throw new Error(e.passos.at(-1)?.titulo)
  const acao = e.proposta?.acao
  const consultas = e.passos.filter(p => p.tipo === 'consulta').map(p => p.titulo).join(', ')
  // "Confira" é um lembrete do sistema para a pessoa, não um defeito do texto do agente.
  const avisos = e.passos.filter(p => p.tipo === 'aviso' && p.titulo !== 'Confira').length
  return {
    nome, passou: Boolean(acao && aceitas.includes(acao)) && !avisos && e.proposta!.mensagem.includes(caso.orderId),
    resposta: `${acao ?? 'nenhuma ação'} (${e.estado})`,
    detalhe: `${e.modelo} | consultou: ${consultas}${avisos ? ` | ${avisos} aviso` : ''} | ${e.proposta?.mensagem ?? ''}`,
  }
}

async function chat(indice: number): Promise<Linha> {
  const { grupo, pergunta, aceita } = PERGUNTAS[indice]
  const casos = casosFicticios()
  const r = (await responder(pergunta, { tipo: 'livre' }, { modelo: criarModelo(MODELOS_CHAT), repo: criarMemoria(casos), sessao: 'avaliacao' }))!
  if (r.texto.startsWith('O limite')) throw new Error('Limite da IA atingido')
  return { nome: pergunta, passou: !r.semIA && aceita(r.texto, casos), resposta: r.texto, detalhe: `${grupo} | ${r.fonte}${r.semIA ? ' | sem a explicação da IA' : ''}` }
}

async function principal() {
  const [qual, quantos = Infinity] = process.argv.slice(2)
  if (qual !== 'agente' && qual !== 'chat') throw new Error('Escolha: npm run avaliar -- agente|chat [quantos]')
  const [rodar, total] = qual === 'agente' ? [agente, SITUACOES_AGENTE.length] : [chat, PERGUNTAS.length]
  const arquivo = `${PASTA}/avaliacao-${qual}.json`
  mkdirSync(PASTA, { recursive: true })
  const linhas: Linha[] = existsSync(arquivo) ? JSON.parse(readFileSync(arquivo, 'utf8')) : []
  const fim = Math.min(total, linhas.length + Number(quantos))
  while (linhas.length < fim) {
    const linha = await rodar(linhas.length)
    linhas.push(linha)
    writeFileSync(arquivo, JSON.stringify(linhas, null, 2))
    console.log(`${linha.passou ? 'passou' : 'FALHOU'} | ${linha.nome} | ${linha.resposta}\n    ${linha.detalhe}`)
  }
  console.log(`\n${linhas.filter(l => l.passou).length} de ${linhas.length} passaram. Faltam ${total - linhas.length}.`)
}
principal().catch(e => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1 })
