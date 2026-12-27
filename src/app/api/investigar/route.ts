import { z } from 'zod'
import { criarModelo, MODELOS_AGENTE } from '@/agente/groq'
import { investigar, SEM_ACAO } from '@/agente/investigar'
import { execucaoPublica, type Evento } from '@/dados/publico'
import { LIMITE_DIARIO } from '@/dados/repositorio'
import { CASOS_POR_DIA } from '@/dominio/config'
import { filaPorRisco } from '@/dominio/fila'
import { recusar, rota } from '../comum'

export const maxDuration = 300
/** Segundos para todas as chamadas da IA. A folga serve para registrar o resultado antes de a Vercel encerrar a rota. */
const PRAZO_DA_IA = 240

const linha = (e: Evento) => JSON.stringify(e) + '\n'
const NDJSON = { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store' }

export const POST = rota(z.object({ orderId: z.string().max(40) }), async (repo, sessao, { orderId }) => {
  const caso = filaPorRisco(await repo.todosOsCasos()).slice(0, CASOS_POR_DIA).find(c => c.orderId === orderId)
  if (!caso) return recusar(404, 'Este pedido não está na fila de hoje.')
  const execucao = await repo.iniciar(sessao, orderId)
  if (!execucao) return recusar(409, 'Este caso já foi tratado ou está em andamento.')

  const { ok, restante } = await repo.consumir(sessao, 'caso').catch(async erro => {
    // Sem isto, o caso ficaria preso como em andamento.
    await repo.concluir(execucao.id, 'falhou', null, 0, null).catch(console.error)
    throw erro
  })
  if (!ok) {
    await repo.concluir(execucao.id, 'falhou', null, 0, null)
    const gravacao = await repo.gravacao(orderId)
    return gravacao
      ? new Response(linha({ execucao: execucaoPublica(gravacao) }), { headers: NDJSON })
      : recusar(429, `Você já investigou ${LIMITE_DIARIO.caso} casos ao vivo hoje. O limite volta amanhã.`)
  }

  const texto = new TextEncoder()
  const corpo = new ReadableStream<Uint8Array>({
    async start(saida) {
      let aberta = true
      // Se o visitante fechar a página, a investigação termina assim mesmo.
      const enviar = (e: Evento) => {
        try { if (aberta) saida.enqueue(texto.encode(linha(e))) } catch { aberta = false }
      }
      try {
        for await (const passo of investigar(caso, execucao.id, { modelo: criarModelo(MODELOS_AGENTE, { prazo: PRAZO_DA_IA }), repo })) enviar({ passo })
        const final = (await repo.registro(sessao)).find(e => e.id === execucao.id)
        // A gravação cobre a falta da IA. Se ela respondeu sem chegar a uma ação, o visitante tenta de novo.
        const gravacao = final?.estado === 'falhou' && final.passos.at(-1)?.titulo !== SEM_ACAO ? await repo.gravacao(orderId) : null
        const mostrar = gravacao ?? final
        enviar(mostrar ? { execucao: execucaoPublica(mostrar) } : { erro: 'A demonstração foi reiniciada durante a investigação.' })
        // Só devolve se nenhum modelo respondeu: senão, repetir gastaria a IA sem limite.
        if (final?.estado === 'falhou' && !final.modelo) await repo.devolver(sessao, 'caso').catch(console.error)
      } catch (erro) {
        console.error(erro)
        enviar({ erro: 'A investigação foi interrompida por uma falha. Tente de novo em alguns minutos.' })
      }
      try { saida.close() } catch { /* o visitante já saiu */ }
    },
  })
  return new Response(corpo, { headers: { ...NDJSON, 'x-casos-restantes': String(restante) } })
})
