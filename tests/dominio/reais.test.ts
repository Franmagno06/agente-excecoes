import { existsSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { resumirCausas } from '@/dominio/causas'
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
    perto(riscoTotal(casos), 54601)
    perto(cancelamento, 29027)
    perto(riscoTotal(casos) - cancelamento, 25574)
    perto(soma(c => (c.exigeReposicao ? c.custoReenvio : 0)), 34649)
  })
  test('focos', () => {
    const n = (id: string | null) => casos.filter(c => c.foco === id).length
    expect(['rota-nordeste', 'noite-cd2', 'carga-norte', 'imp-02', 'lote-l2607b', 'ruptura-kokeshi'].map(n)).toEqual([390, 210, 98, 77, 74, 59])
    expect(casos.filter(c => !c.foco && !c.falsoAtraso)).toHaveLength(1023)
    expect(casos.filter(c => !c.foco && c.falsoAtraso)).toHaveLength(69)
  })
  test('causas', () => {
    const { processo, casoACaso, focos, prazo } = resumirCausas(casos)
    expect([processo.casos, casoACaso.casos, prazo.casos, prazo.emTransito]).toEqual([977, 1023, 147, 72])
    perto(processo.risco, 23455)
    perto(casoACaso.risco, 31147)
    expect(focos.map(f => [f.id, f.casos, f.universo])).toEqual([
      ['rota-nordeste', 390, 666], ['noite-cd2', 210, 278], ['carga-norte', 98, 186], ['imp-02', 77, 130], ['lote-l2607b', 74, 111], ['ruptura-kokeshi', 59, 121]])
  })
  test.each([[1, 15901, 6610], [3, 32827, 18715], [5, 42739, 28975], [10, 52599, 49798]])(
    'cobertura em %i dia(s)', (dias, risco, chegada) => {
      const r = comparar(casos, dias, 0.5)
      perto(r.risco, risco)
      perto(r.chegada, chegada)
    })
})
