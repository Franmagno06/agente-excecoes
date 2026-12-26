import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import type { Proposta } from '@/politica/avaliar'
import type { Repositorio } from '@/dados/repositorio'

export type Ambiente = { repo: Repositorio; envelhecer(id: string, minutos: number): Promise<void> }
const proposta: Proposta = { acao: 'reenviar', motivo: 'Extravio', mensagem: 'Texto do agente' }

/** As mesmas regras valem para a versão em memória e para o banco. */
export function contrato(nome: string, criar: () => Ambiente) {
  describe(nome, () => {
    let repo: Repositorio, envelhecer: Ambiente['envelhecer'], a: string, b: string, pedido: string
    beforeEach(async () => {
      ({ repo, envelhecer } = criar())
      a = randomUUID(); b = randomUUID()
      pedido = (await repo.casosDoDia(a))[0].orderId
    })
    afterEach(async () => { await repo.reiniciar(a); await repo.reiniciar(b) })
    const aguardando = async (sessao = a) => {
      const e = (await repo.iniciar(sessao, pedido))!
      await repo.concluir(e.id, 'aguardando', proposta, 65.1, 'modelo-x')
      return e.id
    }
    const estado = async (id: string, sessao = a) => (await repo.registro(sessao)).find(e => e.id === id)?.estado
    const naFila = async (sessao = a) => (await repo.casosDoDia(sessao)).some(c => c.orderId === pedido)

    test('a fila do dia tem até 150 casos, por risco e sem falsos atrasos', async () => {
      const fila = await repo.casosDoDia(a)
      expect(fila.length).toBeLessThanOrEqual(150)
      expect(fila.some(c => c.falsoAtraso)).toBe(false)
      expect(fila.map(c => c.risco)).toEqual(fila.map(c => c.risco).sort((x, y) => y - x))
    })
    test('acha um caso pelo pedido e devolve null se não existe', async () => {
      expect((await repo.caso(pedido))?.orderId).toBe(pedido)
      expect(await repo.caso('PED-NAO-EXISTE')).toBeNull()
    })
    test('o mesmo pedido não é investigado duas vezes, nem com dois cliques juntos', async () => {
      const r = await Promise.all([repo.iniciar(a, pedido), repo.iniciar(a, pedido)])
      expect(r.filter(Boolean)).toHaveLength(1)
      expect(await repo.iniciar(a, pedido)).toBeNull()
    })
    test('um visitante não afeta o outro', async () => {
      await aguardando()
      expect(await naFila(a)).toBe(false)
      expect(await naFila(b)).toBe(true)
      expect(await repo.registro(b)).toEqual([])
      expect(await repo.iniciar(b, pedido)).not.toBeNull()
    })
    test('guarda os passos em ordem e o resultado', async () => {
      const e = (await repo.iniciar(a, pedido))!
      await repo.registrarPasso(e.id, { tipo: 'consulta', titulo: 'Um', detalhe: 'd1' })
      await repo.registrarPasso(e.id, { tipo: 'proposta', titulo: 'Dois', detalhe: 'd2' })
      expect(await repo.concluir(e.id, 'executada', proposta, 40.5, 'modelo-x')).toBe(true)
      expect((await repo.registro(a))[0]).toMatchObject({
        orderId: pedido, estado: 'executada', custo: 40.5, modelo: 'modelo-x', proposta, gravada: false,
        passos: [{ titulo: 'Um' }, { titulo: 'Dois' }],
      })
    })
    test('duas aprovações ao mesmo tempo valem uma vez', async () => {
      const id = await aguardando()
      const r = await Promise.all([repo.decidir(a, id, 'aprovada'), repo.decidir(a, id, 'aprovada')])
      expect(r.sort()).toEqual([false, true])
      expect(await estado(id)).toBe('aprovada')
    })
    test('não decide a execução de outro visitante', async () => {
      const id = await aguardando()
      expect(await repo.decidir(b, id, 'aprovada')).toBe(false)
      expect(await estado(id)).toBe('aguardando')
    })
    test('a mensagem editada substitui a do agente', async () => {
      const id = await aguardando()
      await repo.decidir(a, id, 'aprovada', 'Texto do analista')
      expect((await repo.registro(a))[0].proposta).toEqual({ ...proposta, mensagem: 'Texto do analista' })
    })
    test('caso recusado volta para a fila e pode ser investigado de novo', async () => {
      const id = await aguardando()
      await repo.decidir(a, id, 'recusada')
      expect(await naFila()).toBe(true)
      expect(await repo.iniciar(a, pedido)).not.toBeNull()
    })
    test('investigação parada há 7 minutos é liberada e não pode mais concluir', async () => {
      const velha = (await repo.iniciar(a, pedido))!
      await envelhecer(velha.id, 5)
      expect(await repo.iniciar(a, pedido)).toBeNull()
      await envelhecer(velha.id, 2)
      expect(await repo.iniciar(a, pedido)).not.toBeNull()
      expect(await estado(velha.id)).toBe('falhou')
      expect(await repo.concluir(velha.id, 'executada', proposta, 40, 'modelo-x')).toBe(false)
    })
    test('limpar falsos atrasos conta uma vez por visitante', async () => {
      const falsos = (await repo.todosOsCasos()).filter(c => c.falsoAtraso).length
      expect(falsos).toBeGreaterThan(0)
      expect(await repo.falsosEncerrados(a)).toBeNull()
      expect(await repo.limparFalsos(a)).toBe(falsos)
      expect(await repo.limparFalsos(a)).toBe(0)
      expect(await repo.falsosEncerrados(a)).toEqual({ quantidade: falsos, criadaEm: expect.any(String) })
      expect(await repo.falsosEncerrados(b)).toBeNull()
    })
    test('reiniciar limpa só o próprio visitante e não devolve a cota', async () => {
      await aguardando(a); const doB = await aguardando(b)
      await repo.limparFalsos(a); await repo.limparFalsos(b)
      expect(await repo.consumir(a, 'caso')).toEqual({ ok: true, restante: 4 })
      await repo.reiniciar(a)
      expect(await repo.registro(a)).toEqual([])
      expect(await repo.falsosEncerrados(a)).toBeNull()
      expect(await estado(doB, b)).toBe('aguardando')
      expect((await repo.falsosEncerrados(b))!.quantidade).toBeGreaterThan(0)
      expect(await repo.consumir(a, 'caso')).toEqual({ ok: true, restante: 3 })
    })
    test('a decisão sobre o plano vale uma vez, só para o visitante, e some ao reiniciar', async () => {
      const existe = Boolean((await repo.planos())['imp-02'])
      if (!existe) {
        expect(await repo.decidirPlano(a, 'imp-02', 'aprovada')).toBe(false)
        if (nome === 'no Supabase') return // Não grava plano de teste no banco real.
        await repo.guardarPlano('imp-02', { evidencia: 'e', correcao: 'c', responsavel: 'r', medida: 'm' }, 'modelo-x')
      }
      const r = await Promise.all([repo.decidirPlano(a, 'imp-02', 'aprovada'), repo.decidirPlano(a, 'imp-02', 'aprovada')])
      expect(r.sort()).toEqual([false, true])
      expect(await repo.decisoesPlanos(a)).toMatchObject([{ foco: 'imp-02', decisao: 'aprovada' }])
      expect(await repo.decisoesPlanos(b)).toEqual([])
      await repo.desfazerPlano(b, 'imp-02')
      expect(await repo.decisoesPlanos(a)).toHaveLength(1)
      await repo.desfazerPlano(a, 'imp-02')
      expect(await repo.decisoesPlanos(a)).toEqual([])
      expect(await repo.decidirPlano(a, 'imp-02', 'recusada')).toBe(true)
      await repo.reiniciar(a)
      expect(await repo.decisoesPlanos(a)).toEqual([])
      expect((await repo.planos())['imp-02']).toBeDefined()
    })
    test('a cota é de 5 casos, mesmo com pedidos simultâneos, e separada da de perguntas', async () => {
      const r = await Promise.all(Array.from({ length: 7 }, () => repo.consumir(a, 'caso')))
      expect(r.filter(x => x.ok)).toHaveLength(5)
      expect(await repo.consumir(a, 'caso')).toEqual({ ok: false, restante: 0 })
      expect(await repo.consumir(a, 'pergunta')).toEqual({ ok: true, restante: 9 })
      await repo.devolver(a, 'caso')
      expect(await repo.consumir(a, 'caso')).toEqual({ ok: true, restante: 0 })
      await repo.devolver(b, 'caso')
      expect(await repo.consumir(b, 'pergunta')).toEqual({ ok: true, restante: 9 })
    })
  })
}
