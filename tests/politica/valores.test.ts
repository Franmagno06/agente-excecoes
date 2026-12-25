import { expect, test } from 'vitest'
import { valoresDesconhecidos } from '@/politica/valores'

test.each<[string, number[], number[]]>([
  ['Reenvio de R$ 65,14', [65.14], []],
  ['cupom de R$ 20', [65.14], [20]],
  ['Total de R$ 1.234,50', [], [1234.5]],
  ['Total de R$ 1.234', [1234], []],
  ['custo R$65.14', [65.14], []],
  ['Devolvemos 20 reais', [], [20]],
  ['R$ 10,00 e R$ 30,00', [10], [30]],
  ['Pedido com 11 dias de atraso', [], []],
])('%s', (texto, permitidos, esperado) => expect(valoresDesconhecidos(texto, permitidos)).toEqual(esperado))
