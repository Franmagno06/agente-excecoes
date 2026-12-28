import { expect, test } from 'vitest'
import { consultarOperacao, type Consulta } from '@/chat/consulta'
import { riscoTotal } from '@/dominio/fila'
import { criarCaso } from '../app/apoio'

const avaria = (orderId: string, transportadora: string, uf = 'SP', customerId = `CLI-${orderId}`) =>
  criarCaso({ orderId, customerId, tipo: 'avaria_transporte', transportadora, uf })
const casos = [
  avaria('A', 'Carga Norte'), avaria('B', 'Carga Norte'), avaria('C', 'Veloz Log'), avaria('D', 'Veloz Log', 'PE', 'CLI-A'),
  criarCaso({ orderId: 'F', tipo: 'atraso_entrega', dataEntrega: '2026-09-08' }),
]
const certo = (q: Consulta) => {
  const r = consultarOperacao(casos, q)
  if ('erro' in r) throw new Error(r.erro)
  return r
}

test('conta e agrupa com filtros, aceitando o nome sem acento ou maiúscula', () => {
  expect(certo({ medida: 'casos', filtros: { tipo: 'avaria transporte', uf: 'sp' }, agruparPor: 'transportadora' })).toMatchObject({
    linhas: [{ rotulo: 'Carga Norte', valor: 2 }, { rotulo: 'Veloz Log', valor: 1 }], total: 3,
  })
})
test('o risco agrupado não conta a recompra do mesmo cliente duas vezes no total', () => {
  const r = certo({ medida: 'risco', filtros: {}, agruparPor: 'uf' })
  expect(r.total).toBeCloseTo(riscoTotal(casos))
  expect(r.linhas.find(l => l.rotulo === 'SP')!.valor).toBeCloseTo(riscoTotal(casos.filter(c => c.uf === 'SP')))
})
test('falsos atrasos ficam de fora, e a fonte avisa', () => {
  const r = certo({ medida: 'casos', filtros: {} })
  expect(r.total).toBe(4)
  expect(r.fonte).toMatch(/4 casos.*sem contar 1 falso atraso/)
})
test('dimensão ou valor inexistente devolve erro com as opções', () => {
  expect(consultarOperacao(casos, { medida: 'casos', filtros: {}, agruparPor: 'carga' as never })).toMatchObject({ erro: expect.stringContaining('transportadora') })
  expect(consultarOperacao(casos, { medida: 'casos', filtros: { transportadora: 'Xis' } })).toMatchObject({ erro: expect.stringContaining('Carga Norte') })
})
test('nunca passa de 10 linhas', () => {
  const muitos = Array.from({ length: 25 }, (_, i) => criarCaso({ orderId: `P${i}`, descricao: `Produto ${i}` }))
  expect(consultarOperacao(muitos, { medida: 'casos', filtros: {}, agruparPor: 'produto' })).toMatchObject({ linhas: { length: 10 }, total: 25 })
})
test('a fonte e as linhas usam nomes escritos como na tela', () => {
  const falha = criarCaso({ orderId: 'G', tipo: 'falha_personalizacao', maquina: 'IMP-02' })
  expect(consultarOperacao([falha], { medida: 'casos', filtros: { tipo: 'falha personalizacao', maquina: 'IMP-02' }, agruparPor: 'tipo' }))
    .toMatchObject({ fonte: '1 caso com tipo: personalização, máquina: IMP-02', linhas: [{ rotulo: 'personalização', valor: 1 }] })
})
test('o estado pode vir pelo nome, e uma combinação sem casos vale zero, não erro', () => {
  expect(certo({ medida: 'casos', filtros: { uf: 'São Paulo' } })).toMatchObject({ total: 3, fonte: expect.stringContaining('estado: SP') })
  expect(certo({ medida: 'casos', filtros: { tipo: 'avaria transporte', transportadora: 'Carga Norte', uf: 'PE' } })).toMatchObject({ total: 0, linhas: [] })
  expect(certo({ medida: 'casos', filtros: { uf: 'Roraima' } }).total).toBe(0)
  expect(certo({ medida: 'casos', filtros: { tipo: 'extravio' } }).total).toBe(0)
  expect(consultarOperacao(casos, { medida: 'casos', filtros: { uf: 'ZZ' } })).toHaveProperty('erro')
})
