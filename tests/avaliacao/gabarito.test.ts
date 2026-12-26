import { expect, test } from 'vitest'
import { casosFicticios } from '@/dados/ficticios'
import { riscoTotal } from '@/dominio/fila'
import { TIPOS } from '@/dominio/tipos'
import { avaliar } from '@/politica/avaliar'
import { reais } from '@/politica/valores'
import { SITUACOES_AGENTE } from './casos'
import { PERGUNTAS } from './perguntas'

test('os 20 casos da avaliação cobrem os 11 tipos, e a política permite toda ação do gabarito', () => {
  expect(SITUACOES_AGENTE).toHaveLength(20)
  expect(new Set(SITUACOES_AGENTE.map(s => s.caso.tipo))).toEqual(new Set(TIPOS))
  for (const { nome, caso, aceitas } of SITUACOES_AGENTE)
    for (const acao of aceitas)
      expect(avaliar(caso, { acao, motivo: '', mensagem: '', trocarLote: true }).tipo, `${nome}: ${acao}`).not.toBe('recusar')
})

test('o gabarito do chat aceita o número certo, inteiro, e recusa outro', () => {
  const casos = casosFicticios()
  expect(PERGUNTAS.map(p => p.grupo).filter(g => g === 'os dados respondem')).toHaveLength(7)
  expect(PERGUNTAS).toHaveLength(12)
  const [extravio] = PERGUNTAS
  expect(extravio.aceita('São 3 casos.', casos)).toBe(true)
  expect(extravio.aceita('São 30 casos.', casos)).toBe(false)
  expect(extravio.aceita('São 13 casos.', casos)).toBe(false)
  expect(PERGUNTAS[5].aceita('Há R$ 1,00 em risco.', casos)).toBe(false)
  const total = reais(riscoTotal(casos.filter(c => c.uf === 'PA')))
  expect(PERGUNTAS[5].aceita(`${total} está em risco.`, casos)).toBe(true)
})
