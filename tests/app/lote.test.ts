import { expect, test } from 'vitest'
import { tratarLote, type ResultadoDoCaso } from '@/componentes/lote'

const rodar = async (ids: string[], ...respostas: ResultadoDoCaso[]) => {
  const vistos: string[] = []
  const r = await tratarLote(ids, async id => { vistos.push(id); return respostas.shift() ?? 'feito' })
  return { ...r, vistos }
}
test('trata até 3, um depois do outro', async () =>
  expect(await rodar(['a', 'b', 'c', 'd'])).toEqual({ vistos: ['a', 'b', 'c'], aviso: '3 casos investigados.', abrir: 'c' }))
test('com 2 casos na fila, trata os 2', async () =>
  expect(await rodar(['a', 'b'])).toEqual({ vistos: ['a', 'b'], aviso: '2 casos investigados.', abrir: 'b' }))
test('com 1 crédito, trata 1 e explica', async () => {
  const r = await rodar(['a', 'b', 'c'], 'feito', 'sem-cota')
  expect(r.vistos).toEqual(['a', 'b'])
  expect(r.aviso).toMatch(/^1 caso investigado.*limite/)
})
test('um erro interrompe o lote e aparece no aviso', async () =>
  expect((await rodar(['a', 'b'], 'erro')).aviso).toMatch(/Nenhum caso investigado.*falha/))
test('no fim, abre o primeiro que espera a decisão; sem nenhum, o último tratado', async () => {
  expect((await rodar(['a', 'b', 'c'], 'feito', 'aguardando', 'sem-cota')).abrir).toBe('b')
  expect((await rodar(['a', 'b'], 'feito', 'sem-cota')).abrir).toBe('a')
  expect((await rodar(['a'], 'sem-cota')).abrir).toBeUndefined()
})
test('o aviso diz quantos ainda esperam a decisão', async () => {
  expect((await rodar(['a', 'b', 'c'], 'aguardando', 'feito', 'aguardando')).aviso).toBe('3 casos investigados: 2 esperam a sua decisão.')
  expect((await rodar(['a'], 'aguardando')).aviso).toBe('1 caso investigado: 1 espera a sua decisão.')
})
