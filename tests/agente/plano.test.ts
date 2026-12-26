import { expect, test } from 'vitest'
import type { Modelo } from '@/agente/groq'
import { comoMedir } from '@/agente/fatos'
import { redigirPlano } from '@/agente/plano'
import { criarCaso } from '../app/apoio'

const casos = Array.from({ length: 3 }, (_, i) =>
  criarCaso({ orderId: `P${i}`, customerId: `C${i}`, tipo: 'falha_personalizacao', maquina: 'IMP-02' }))
const plano = { correcao: 'Parar a máquina.', responsavel: 'Manutenção' }
const medida = 'Casos por semana: ficar abaixo de 3, a média do período, e seguir caindo.'
const falar = (...planos: object[]): Modelo => async () => {
  const p = planos.shift()
  if (!p) throw new Error('chamada a mais')
  return { modelo: 'm', tokens: 1, mensagem: { role: 'assistant', content: '', tool_calls: [{ id: '1', type: 'function', function: { name: 'propor_plano', arguments: JSON.stringify(p) } }] } }
}

test('devolve o plano redigido pelo agente', async () => {
  expect(await redigirPlano('imp-02', { modelo: falar(plano), casos })).toEqual({ plano: { ...plano, evidencia: '3 casos, 100% das falhas de personalização.', medida }, modelo: 'm' })
})
test('plano com número inventado ou incompleto tem uma nova tentativa, e depois falha', async () => {
  const inventado = { ...plano, correcao: 'Rever 88 falhas.' }
  expect((await redigirPlano('imp-02', { modelo: falar(inventado, plano), casos })).plano).toEqual({ ...plano, evidencia: '3 casos, 100% das falhas de personalização.', medida })
  await expect(redigirPlano('imp-02', { modelo: falar(inventado, { ...plano, correcao: '' }), casos })).rejects.toThrow('imp-02')
})
test('frase cortada no meio não vira plano', async () => {
  const cortado = { ...plano, correcao: 'Parar a máquina e passar parte do' }
  expect((await redigirPlano('imp-02', { modelo: falar(cortado, plano), casos })).plano.correcao).toBe(plano.correcao)
})
test('quando os casos sobem, a meta é voltar ao nível de antes', () => {
  const semanas = ['2026-08-03', '2026-08-10', '2026-08-17', '2026-08-24', '2026-08-31', '2026-09-07', '2026-09-14', '2026-09-21']
  const subindo = semanas.flatMap((dataPedido, i) => Array.from({ length: i < 3 ? 2 : 8 }, (_, j) =>
    criarCaso({ orderId: `S${i}-${j}`, tipo: 'falha_personalizacao', maquina: 'IMP-02', dataPedido })))
  expect(comoMedir('imp-02', subindo)).toBe('Casos por semana: voltar a 2, a média antes da alta. Nas últimas três semanas foram 8.')
  expect(comoMedir('prazo', subindo)).toContain('zero')
})
