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
  test('causas', () => {
    const { processo, casoACaso, focos, prazo } = resumirCausas(casos)
    expect([processo.casos, casoACaso.casos, prazo.casos, prazo.emTransito]).toEqual([918, 1082, 147, 72])
    perto(processo.risco, 19454)
    perto(casoACaso.risco, 17490)
    expect(focos.map(f => [f.id, f.casos, f.universo])).toEqual([
      ['rota-nordeste', 390, 666], ['noite-cd2', 210, 278], ['carga-norte', 98, 186], ['imp-02', 77, 130], ['lote-l2607b', 74, 111]])
  })
  test.each([[1, 11466, 3017], [3, 21971, 11171], [5, 27079, 17369], [10, 34806, 32297]])(
    'cobertura em %i dia(s)', (dias, risco, chegada) => {
      const r = comparar(casos, dias, 0.5)
      perto(r.risco, risco)
      perto(r.chegada, chegada)
    })
})
