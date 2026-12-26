import { randomUUID } from 'node:crypto'
import type { Caso } from '@/dominio/tipos'
import { filaDoVisitante } from './casos'
import { LIMITE_DIARIO, MINUTOS_ATE_LIBERAR, type Execucao, type Repositorio } from './repositorio'

const diaEmSaoPaulo = (ms: number) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
const LIVRE = new Set(['recusada', 'falhou'])

/** Usada nos testes e quando o projeto roda sem banco. */
export function criarMemoria(casos: Caso[], agora: () => number = Date.now): Repositorio {
  let execucoes: Execucao[] = []
  const falsos = new Map<string, number>()
  const usos = new Map<string, number>()
  const achar = (id: string) => execucoes.find(e => e.id === id)
  const doVisitante = (sessao: string) => execucoes.filter(e => e.sessao === sessao && !e.gravada)

  return {
    todosOsCasos: async () => casos,
    caso: async orderId => casos.find(c => c.orderId === orderId) ?? null,
    casosDoDia: async sessao => filaDoVisitante(casos, doVisitante(sessao)),
    async iniciar(sessao, orderId) {
      const ativa = doVisitante(sessao).find(e => e.orderId === orderId && !LIVRE.has(e.estado))
      if (ativa) {
        const minutos = (agora() - Date.parse(ativa.criadaEm)) / 60_000
        if (ativa.estado !== 'investigando' || minutos <= MINUTOS_ATE_LIBERAR) return null
        ativa.estado = 'falhou'
      }
      const nova: Execucao = {
        id: randomUUID(), sessao, orderId, estado: 'investigando', passos: [], proposta: null,
        custo: 0, modelo: null, gravada: false, criadaEm: new Date(agora()).toISOString(),
      }
      execucoes.push(nova)
      return structuredClone(nova)
    },
    async registrarPasso(id, passo) {
      const e = achar(id)
      if (e?.estado === 'investigando') e.passos.push(passo)
    },
    async concluir(id, estado, proposta, custo, modelo) {
      const e = achar(id)
      if (e?.estado !== 'investigando') return false
      Object.assign(e, { estado, proposta, custo, modelo })
      return true
    },
    async decidir(sessao, id, decisao, mensagem) {
      const e = achar(id)
      if (e?.sessao !== sessao || e.estado !== 'aguardando') return false
      e.estado = decisao
      if (mensagem && e.proposta) e.proposta = { ...e.proposta, mensagem }
      return true
    },
    registro: async sessao => structuredClone(doVisitante(sessao)).reverse(),
    gravacao: async orderId => structuredClone(execucoes.findLast(e => e.gravada && e.orderId === orderId) ?? null),
    async limparFalsos(sessao) {
      if (falsos.has(sessao)) return 0
      const total = casos.filter(c => c.falsoAtraso).length
      falsos.set(sessao, total)
      return total
    },
    falsosEncerrados: async sessao => falsos.get(sessao) ?? 0,
    async reiniciar(sessao) {
      execucoes = execucoes.filter(e => e.gravada || e.sessao !== sessao)
      falsos.delete(sessao)
    },
    async consumir(sessao, tipo) {
      const chave = `${sessao}|${diaEmSaoPaulo(agora())}|${tipo}`
      const usado = usos.get(chave) ?? 0
      if (usado >= LIMITE_DIARIO[tipo]) return { ok: false, restante: 0 }
      usos.set(chave, usado + 1)
      return { ok: true, restante: LIMITE_DIARIO[tipo] - usado - 1 }
    },
  }
}
