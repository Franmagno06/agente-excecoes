import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { CausaId } from '@/dominio/causas'
import type { Caso } from '@/dominio/tipos'
import type { Proposta } from '@/politica/avaliar'
import { filaDoVisitante } from './casos'
import { diaEmSaoPaulo, LIMITE_DIARIO, MINUTOS_ATE_LIBERAR, type DecisaoPlano, type Execucao, type Passo, type Plano, type Repositorio } from './repositorio'

const VIOLACAO_UNICA = '23505'
const SEM_REFERENCIA = '23503'
const PAGINA = 1000

type Linha = {
  id: string; sessao: string; order_id: string; estado: Execucao['estado']; passos: Passo[]
  proposta: Proposta | null; custo: number; modelo: string | null; gravada: boolean; criada_em: string
}
const paraExecucao = (l: Linha): Execucao => ({
  id: l.id, sessao: l.sessao, orderId: l.order_id, estado: l.estado, passos: l.passos, proposta: l.proposta,
  custo: Number(l.custo), modelo: l.modelo, gravada: l.gravada, criadaEm: l.criada_em,
})

type Resultado<T> = { data: T; error: { message: string } | null }
function conferir<T>({ data, error }: Resultado<T>): T {
  if (error) throw new Error(`Falha no banco: ${error.message}`)
  return data
}

const LIMITE_DA_LEITURA = 3000

/** Depois de o site ficar parado, uma leitura às vezes trava. Falhar logo deixa a biblioteca pedir de novo. */
const comLimite = (buscar: typeof fetch): typeof fetch => async (url, opcoes) => {
  if (opcoes?.method !== 'GET') return buscar(url, opcoes)
  const r = await buscar(url, { ...opcoes, signal: AbortSignal.timeout(LIMITE_DA_LEITURA) })
  return new Response((await r.text()) || null, r)
}

/** Usa a chave secreta: só pode ser criado no servidor. */
export const criarCliente = (url: string, chave: string, buscar: typeof fetch = (...a) => fetch(...a)) =>
  createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: comLimite(buscar) } })

export function criarRepositorioSupabase(db: SupabaseClient): Repositorio {
  let casos: Caso[] | null = null

  async function lerCasos(): Promise<Caso[]> {
    const todos: Caso[] = []
    for (let inicio = 0; ; inicio += PAGINA) {
      const linhas = conferir(await db.from('casos').select('dados').order('order_id').range(inicio, inicio + PAGINA - 1)) as { dados: Caso }[]
      todos.push(...linhas.map(l => l.dados))
      if (linhas.length < PAGINA) return todos
    }
  }
  // Os casos não mudam: guarda depois de lidos. Guardar a leitura em andamento prenderia todos os visitantes se ela travasse.
  const todosOsCasos = async () => (casos ??= await lerCasos())

  return {
    todosOsCasos,
    caso: async orderId => (await todosOsCasos()).find(c => c.orderId === orderId) ?? null,
    async casosDoDia(sessao) {
      const [todos, linhas] = await Promise.all([
        todosOsCasos(),
        db.from('execucoes').select('order_id, estado').eq('sessao', sessao).eq('gravada', false).then(conferir),
      ])
      return filaDoVisitante(todos, (linhas as Pick<Linha, 'order_id' | 'estado'>[])
        .map(l => ({ orderId: l.order_id, estado: l.estado })))
    },
    async iniciar(sessao, orderId) {
      const limite = new Date(Date.now() - MINUTOS_ATE_LIBERAR * 60_000).toISOString()
      conferir(await db.from('execucoes').update({ estado: 'falhou' }).eq('sessao', sessao)
        .eq('order_id', orderId).eq('gravada', false).eq('estado', 'investigando').lt('criada_em', limite))
      const { data, error } = await db.from('execucoes').insert({ sessao, order_id: orderId }).select().single()
      if (error?.code === VIOLACAO_UNICA) return null
      return paraExecucao(conferir({ data, error }) as Linha)
    },
    async registrarPasso(id, passo) {
      conferir(await db.rpc('registrar_passo', { p_id: id, p_passo: passo }))
    },
    async concluir(id, estado, proposta, custo, modelo) {
      const linhas = conferir(await db.from('execucoes').update({ estado, proposta, custo, modelo })
        .eq('id', id).eq('estado', 'investigando').select('id'))
      return linhas!.length === 1
    },
    decidir: async (sessao, id, decisao, mensagem) => conferir(await db.rpc('decidir_execucao', {
      p_sessao: sessao, p_id: id, p_decisao: decisao, p_mensagem: mensagem || null,
    })) as boolean,
    registro: async sessao => (conferir(await db.from('execucoes').select().eq('sessao', sessao)
      .eq('gravada', false).order('criada_em', { ascending: false })) as Linha[]).map(paraExecucao),
    async gravacao(orderId) {
      const linha = conferir(await db.from('execucoes').select().eq('order_id', orderId).eq('gravada', true)
        .order('criada_em', { ascending: false }).limit(1).maybeSingle())
      return linha ? paraExecucao(linha as Linha) : null
    },
    async limparFalsos(sessao) {
      const quantidade = (await todosOsCasos()).filter(c => c.falsoAtraso).length
      const { error } = await db.from('falsos_encerrados').insert({ sessao, quantidade })
      if (error?.code === VIOLACAO_UNICA) return 0
      conferir({ data: null, error })
      return quantidade
    },
    async falsosEncerrados(sessao) {
      const linha = conferir(await db.from('falsos_encerrados').select('quantidade, criado_em').eq('sessao', sessao).maybeSingle()) as { quantidade: number; criado_em: string } | null
      return linha && { quantidade: linha.quantidade, criadaEm: linha.criado_em }
    },
    async planos() {
      const linhas = conferir(await db.from('planos').select('foco, conteudo, criado_em')) as { foco: CausaId; conteudo: Plano; criado_em: string }[]
      return Object.fromEntries(linhas.map(l => [l.foco, { ...l.conteudo, criadoEm: l.criado_em }]))
    },
    async guardarPlano(foco, plano, modelo) {
      conferir(await db.from('planos').upsert({ foco, conteudo: plano, modelo, criado_em: new Date().toISOString() }))
    },
    decisoesPlanos: async sessao => (conferir(await db.from('decisoes_plano').select('foco, decisao, criada_em').eq('sessao', sessao)
      .order('criada_em', { ascending: false })) as { foco: CausaId; decisao: DecisaoPlano['decisao']; criada_em: string }[])
      .map(l => ({ foco: l.foco, decisao: l.decisao, criadaEm: l.criada_em })),
    async decidirPlano(sessao, foco, decisao) {
      const { error } = await db.from('decisoes_plano').insert({ sessao, foco, decisao })
      if (error?.code === VIOLACAO_UNICA || error?.code === SEM_REFERENCIA) return false
      conferir({ data: null, error })
      return true
    },
    async desfazerPlano(sessao, foco) {
      conferir(await db.from('decisoes_plano').delete().eq('sessao', sessao).eq('foco', foco))
    },
    async reiniciar(sessao) {
      conferir(await db.from('decisoes_plano').delete().eq('sessao', sessao))
      conferir(await db.from('execucoes').delete().eq('sessao', sessao).eq('gravada', false))
      conferir(await db.from('falsos_encerrados').delete().eq('sessao', sessao))
    },
    async consumir(sessao, tipo) {
      const restante = conferir(await db.rpc('consumir_uso', {
        p_sessao: sessao, p_tipo: tipo, p_limite: LIMITE_DIARIO[tipo],
      })) as number
      return { ok: restante >= 0, restante: Math.max(restante, 0) }
    },
    async devolver(sessao, tipo) {
      const chave = { sessao, dia: diaEmSaoPaulo(Date.now()), tipo }
      const uso = conferir(await db.from('usos').select('usado').match(chave).maybeSingle()) as { usado: number } | null
      // Se outro pedido mudou a contagem no meio, nada é devolvido: nunca passa do limite.
      if (uso?.usado) conferir(await db.from('usos').update({ usado: uso.usado - 1 }).match({ ...chave, usado: uso.usado }))
    },
  }
}
