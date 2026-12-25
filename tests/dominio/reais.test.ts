import { existsSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { comparar, riscoTotal } from '@/dominio/fila'
import { montarCasos } from '@/dominio/limpeza'

// Confere os totais com os dados do desafio, que ficam fora do repositório. Sem DADOS_DIR, é pulado.
const dir = process.env.DADOS_DIR ?? ''
describe.skipIf(!dir || !existsSync(dir))('totais com os dados reais', () => {
  const casos = dir ? montarCasos(dir) : []
  const soma = (f: (c: (typeof casos)[number]) => number) => casos.reduce((s, c) => s + f(c), 0)
  const perto = (valor: number, esperado: number) => expect(Math.abs(valor - esperado)).toBeLessThanOrEqual(1)

  test('quantidades', () => {
    expect(casos).toHaveLength(2000)
    expect(casos.filter(c => c.tipo === 'atraso_entrega')).toHaveLength(497)
    expect(casos.filter(c => c.falsoAtraso)).toHaveLength(147)
    expect(casos.filter(c => c.falsoAtraso && !c.dataEntrega)).toHaveLength(72)
  })
  test('valores em R$', () => {
    const cancelamento = soma(c => c.riscoCancelamento)
    perto(riscoTotal(casos), 36944)
    perto(cancelamento, 11370)
    perto(riscoTotal(casos) - cancelamento, 25574)
    perto(soma(c => (c.exigeReposicao ? c.custoReenvio : 0)), 34649)
  })
  test('focos', () => {
    const n = (id: string | null) => casos.filter(c => c.foco === id).length
    expect(['rota-nordeste', 'noite-cd2', 'carga-norte', 'imp-02', 'lote-l2607b'].map(n)).toEqual([390, 210, 98, 77, 74])
    expect(casos.filter(c => !c.foco && !c.falsoAtraso)).toHaveLength(1082)
    expect(casos.filter(c => !c.foco && c.falsoAtraso)).toHaveLength(69)
  })
  test.each([[1, 11466, 3017], [3, 21971, 11171], [5, 27079, 17369], [10, 34806, 32297]])(
    'cobertura em %i dia(s)', (dias, risco, chegada) => {
      const r = comparar(casos, dias, 0.5)
      perto(r.risco, risco)
      perto(r.chegada, chegada)
    })
})
