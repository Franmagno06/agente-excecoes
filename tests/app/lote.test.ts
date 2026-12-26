import { expect, test } from 'vitest'
import { tratarLote } from '@/componentes/lote'

const rodar = async (ids: string[], ...respostas: ('feito' | 'sem-cota' | 'erro')[]) => {
  const vistos: string[] = []
  const r = await tratarLote(ids, async id => { vistos.push(id); return respostas.shift() ?? 'feito' })
  return { ...r, vistos }
}
test('trata até 3, um depois do outro', async () =>
  expect(await rodar(['a', 'b', 'c', 'd'])).toEqual({ vistos: ['a', 'b', 'c'], aviso: '3 casos tratados.' }))
test('com 2 casos na fila, trata os 2', async () =>
  expect(await rodar(['a', 'b'])).toEqual({ vistos: ['a', 'b'], aviso: '2 casos tratados.' }))
test('com 1 crédito, trata 1 e explica', async () => {
  const r = await rodar(['a', 'b', 'c'], 'feito', 'sem-cota')
  expect(r.vistos).toEqual(['a', 'b'])
  expect(r.aviso).toMatch(/^1 caso tratado.*limite/)
})
test('um erro interrompe o lote e aparece no aviso', async () =>
  expect((await rodar(['a', 'b'], 'erro')).aviso).toMatch(/Nenhum caso tratado.*falha/))
