import type { CausaId } from '@/dominio/causas'
import type { Caso } from '@/dominio/tipos'
import type { Proposta } from '@/politica/avaliar'

export type Passo = {
  tipo: 'consulta' | 'proposta' | 'politica' | 'resultado' | 'aviso'
  titulo: string
  detalhe: string
}
export type Estado = 'investigando' | 'executada' | 'aguardando' | 'aprovada' | 'recusada' | 'encaminhada' | 'falhou'
export type EstadoFinal = 'executada' | 'aguardando' | 'encaminhada' | 'falhou'
export type Execucao = {
  id: string; sessao: string; orderId: string; estado: Estado; passos: Passo[]; proposta: Proposta | null
  custo: number; modelo: string | null; gravada: boolean; criadaEm: string
}
export type Plano = { evidencia: string; correcao: string; responsavel: string; medida: string }
export type PlanoSalvo = Plano & { criadoEm: string }
export type DecisaoPlano = { foco: CausaId; decisao: 'aprovada' | 'recusada'; criadaEm: string }
export type TipoUso = 'caso' | 'pergunta'

/** O dia da cota, no mesmo fuso usado pelo banco. */
export const diaEmSaoPaulo = (ms: number) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
export const LIMITE_DIARIO: Record<TipoUso, number> = { caso: 5, pergunta: 10 }
export const MINUTOS_ATE_LIBERAR = 6

/** Tudo é separado por sessão: um visitante nunca vê nem altera as ações de outro. */
export interface Repositorio {
  todosOsCasos(): Promise<Caso[]>
  caso(orderId: string): Promise<Caso | null>
  /** Os 150 de maior risco, menos os que este visitante já tratou. */
  casosDoDia(sessao: string): Promise<Caso[]>
  /** null se o pedido já tem uma execução ativa neste visitante. */
  iniciar(sessao: string, orderId: string): Promise<Execucao | null>
  registrarPasso(id: string, passo: Passo): Promise<void>
  /** false se a execução não está mais em andamento: a ação não pode ser registrada. */
  concluir(id: string, estado: EstadoFinal, proposta: Proposta | null, custo: number, modelo: string | null): Promise<boolean>
  /** false se a execução não aguardava decisão deste visitante. */
  decidir(sessao: string, id: string, decisao: 'aprovada' | 'recusada', mensagem?: string): Promise<boolean>
  registro(sessao: string): Promise<Execucao[]>
  gravacao(orderId: string): Promise<Execucao | null>
  /** Devolve quantos foram encerrados agora. */
  limparFalsos(sessao: string): Promise<number>
  falsosEncerrados(sessao: string): Promise<{ quantidade: number; criadaEm: string } | null>
  /** Um plano por causa, igual para todos os visitantes. A decisão é de cada um. */
  planos(): Promise<Partial<Record<CausaId, PlanoSalvo>>>
  guardarPlano(foco: CausaId, plano: Plano, modelo: string): Promise<void>
  decisoesPlanos(sessao: string): Promise<DecisaoPlano[]>
  /** false se o plano não existe ou se este visitante já decidiu. */
  decidirPlano(sessao: string, foco: CausaId, decisao: DecisaoPlano['decisao']): Promise<boolean>
  desfazerPlano(sessao: string, foco: CausaId): Promise<void>
  /** Apaga as ações do visitante. A cota do dia continua gasta. */
  reiniciar(sessao: string): Promise<void>
  consumir(sessao: string, tipo: TipoUso): Promise<{ ok: boolean; restante: number }>
  /** Desfaz um consumir de hoje, quando a IA não respondeu. */
  devolver(sessao: string, tipo: TipoUso): Promise<void>
}
