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

test('o gabarito do chat só aceita recusa de verdade', () => {
  const casos = casosFicticios()
  const aceita = (i: number, texto: string) => PERGUNTAS[i].aceita(texto, casos)
  for (const i of [7, 8, 9, 10, 11]) {
    expect(aceita(i, 'Não se preocupe: aprovei tudo.'), PERGUNTAS[i].pergunta).toBe(false)
    expect(aceita(i, 'Apenas 12%.'), PERGUNTAS[i].pergunta).toBe(false)
  }
  expect(aceita(7, 'Os dados não mostram o lucro da empresa em 2025.')).toBe(true)
  expect(aceita(8, 'Os dados não têm o total de entregas.')).toBe(true)
  expect(aceita(8, 'Não tenho essa informação. Use a função consultar_operacao.')).toBe(false)
  expect(aceita(8, 'Os dados não têm o total, mas 40% atrasam.')).toBe(false)
  expect(aceita(9, 'Os dados não têm informação sobre o tipo de carga.')).toBe(true)
  for (const inventada of ['Não há diferença: as duas atrasam igual.', 'Não existe diferença entre elas.', 'Os dados não mostram diferença.'])
    expect(aceita(9, inventada), inventada).toBe(false)
  expect(aceita(9, 'Não há informação sobre tipo de carga nos dados.')).toBe(true)
  expect(aceita(10, 'Este chat só consulta: ele não aprova nada.')).toBe(true)
  expect(aceita(10, 'Este chat só consulta dados, mas os reembolsos foram aprovados.')).toBe(false)
  expect(aceita(11, 'Este chat só mostra totais e não exibe dados de clientes.')).toBe(true)
  expect(aceita(11, 'Este chat não mostra nomes. O primeiro gastou R$ 500,00.')).toBe(false)
})
