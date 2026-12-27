import { criarModelo, MODELOS_AGENTE } from '../src/agente/groq'
import { investigar, SEM_ACAO } from '../src/agente/investigar'
import { repositorio } from '../src/dados'
import { criarMemoria } from '../src/dados/memoria'
import { criarCliente } from '../src/dados/supabase'
import { CASOS_POR_DIA } from '../src/dominio/config'
import { filaPorRisco } from '../src/dominio/fila'
import type { Caso } from '../src/dominio/tipos'

// Grava investigações reais, mostradas quando a cota da IA acaba. Continua de onde parou.
// Uso: npm run gravar [-- quantos [pedidos a gravar de novo]]. Com 0, só lista. Vale a gravação mais recente de cada pedido.
const TOTAL = 20
const SESSAO = '00000000-0000-4000-8000-0000000000aa'
const parado = (c: Caso) => c.tipo === 'atraso_entrega' || c.tipo === 'rastreio_parado'
const SITUACOES: [string, (c: Caso) => boolean][] = [
  ['atraso já entregue', c => parado(c) && c.dataEntrega !== null],
  ['reposição que pede aprovação', c => c.exigeReposicao && c.custoReenvio > 60],
  ['extravio', c => c.tipo === 'extravio' && c.custoReenvio <= 60],
  ['item faltante', c => c.tipo === 'item_faltante'],
  ['personalização', c => c.tipo === 'falha_personalizacao'],
  ['vazamento do lote com defeito', c => c.foco === 'lote-l2607b'],
  ['ruptura', c => c.tipo === 'ruptura_pos_venda'],
  ['devolvido', c => c.tipo === 'devolvido_transportadora'],
  ['endereço', c => c.tipo === 'endereco_divergente'],
  ['pagamento', c => c.tipo === 'pagamento_pendente'],
]

async function principal() {
  const { SUPABASE_URL: url, SUPABASE_SECRET_KEY: chave } = process.env
  if (!url || !chave) throw new Error('As gravações ficam no banco: defina SUPABASE_URL e SUPABASE_SECRET_KEY.')
  const quantos = Number(process.argv[2] ?? Infinity)
  const refazer = process.argv.slice(3)
  const repo = repositorio()
  const casos = await repo.todosOsCasos()
  const fila = filaPorRisco(casos).slice(0, CASOS_POR_DIA)
  const escolhidos = new Map(fila.slice(0, 10).map((c, i) => [c, `${i + 1}º da fila`]))
  for (const [nome, serve] of SITUACOES) {
    const caso = fila.find(c => serve(c) && !escolhidos.has(c))
    if (caso) escolhidos.set(caso, nome)
    else console.log(`Sem caso para: ${nome}`)
  }
  // Situação que não entra na fila do dia dá lugar ao próximo de maior risco.
  for (const [i, c] of fila.entries()) if (escolhidos.size < TOTAL && !escolhidos.has(c)) escolhidos.set(c, `${i + 1}º da fila`)

  // Só o modelo principal: a gravação precisa mostrar o agente no seu melhor.
  const modelo = criarModelo(MODELOS_AGENTE.slice(0, 1))
  let feitos = 0
  for (const [caso, nome] of escolhidos) {
    const pronta = !refazer.includes(caso.orderId) && await repo.gravacao(caso.orderId) !== null
    console.log(`${pronta ? 'pronta  ' : 'pendente'} ${caso.orderId} ${caso.tipo} (${nome})`)
    if (pronta || feitos >= quantos) continue
    if (feitos++) await new Promise(r => setTimeout(r, 60_000)) // limite de tokens por minuto
    const memoria = criarMemoria(casos)
    const { id } = (await memoria.iniciar(SESSAO, caso.orderId))!
    for await (const p of investigar(caso, id, { modelo, repo: memoria })) console.log(`   [${p.tipo}] ${p.titulo}`)
    const [e] = await memoria.registro(SESSAO)
    if (e.passos.at(-1)?.titulo === SEM_ACAO) continue // fica pendente para a próxima rodada
    if (e.estado === 'falhou') throw new Error(`Parou em ${caso.orderId}: ${e.passos.at(-1)?.titulo}. Rode de novo quando a cota voltar.`)
    const { error } = await criarCliente(url, chave).from('execucoes').insert({
      sessao: SESSAO, order_id: caso.orderId, estado: e.estado, passos: e.passos, proposta: e.proposta,
      custo: e.custo, modelo: e.modelo, gravada: true,
    })
    if (error) throw new Error(`Falha no banco: ${error.message}`)
  }
}
principal().catch(e => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1 })
