import { expect, test } from 'vitest'
import { diasUteisAtraso, prazoCorreto } from '@/dominio/prazo'

test('domingo antes do feriado', () => expect(prazoCorreto('2026-09-06', 6)).toBe('2026-09-16'))
test.each(['2026-09-11', '2026-09-12', '2026-09-13'])('sexta a domingo: segunda é o dia 1 (%s)', d =>
  expect(prazoCorreto(d, 1)).toBe('2026-09-15'))
test('conta dias úteis de [prazo, fim)', () => expect(diasUteisAtraso('2026-09-16', '2026-09-30')).toBe(10))
test('entrega no sábado após prazo na sexta é 1 dia', () => expect(diasUteisAtraso('2026-09-18', '2026-09-19')).toBe(1))
test('adiantado é zero', () => expect(diasUteisAtraso('2026-09-30', '2026-09-28')).toBe(0))
test('entrega no fim de semana logo após o prazo conta como 1 dia de atraso, como a tela explica', () => {
  expect(diasUteisAtraso('2026-09-11', '2026-09-11')).toBe(0)
  expect(diasUteisAtraso('2026-09-11', '2026-09-12')).toBe(1)
  expect(diasUteisAtraso('2026-09-11', '2026-09-14')).toBe(1)
})
