import { beforeEach, expect, test } from 'vitest'
import { SemCota, type Ferramenta, type MensagemModelo, type Modelo } from '@/agente/groq'
import { responder } from '@/chat/responder'
import { ANA, criarCaso, usarRepositorio } from '../app/apoio'

const casos = [
  criarCaso({ orderId: 'PED-1', tipo: 'avaria_transporte', transportadora: 'Carga Norte' }),
  criarCaso({ orderId: 'PED-2', customerId: 'CLI-2', tipo: 'avaria_transporte', transportadora: 'Veloz Log' }),
]
let repo: ReturnType<typeof usarRepositorio>
beforeEach(() => { repo = usarRepositorio(casos) })

type Fala = string | { nome: string; args: object }
function falar(...falas: Fala[]) {
  const vistas: { msgs: MensagemModelo[]; ferramentas: Ferramenta[] }[] = []
  const modelo: Modelo = async (msgs, ferramentas) => {
    vistas.push({ msgs: structuredClone(msgs), ferramentas })
    const f = falas.shift()
    if (f === undefined) throw new Error('chamada a mais')
    return {
      modelo: 'm', tokens: 1, mensagem: typeof f === 'string' ? { role: 'assistant', content: f }
        : { role: 'assistant', content: '', tool_calls: [{ id: '1', type: 'function', function: { name: f.nome, arguments: JSON.stringify(f.args) } }] },
    }
  }
  return { modelo, vistas }
}
const consultar = { nome: 'consultar_operacao', args: { medida: 'casos', tipo: 'avaria_transporte', agrupar_por: 'transportadora' } }
const perguntar = (modelo: Modelo, pergunta = 'Qual transportadora avaria mais?', ctx: Parameters<typeof responder>[1] = { tipo: 'livre' }) =>
  responder(pergunta, ctx, { modelo, repo, sessao: ANA })

test('consulta, responde e mostra a fonte, em no máximo 2 chamadas', async () => {
  const { modelo, vistas } = falar(consultar, 'Empate: 1 caso em cada uma, de 2 no total.')
  const r = await perguntar(modelo)
  expect(r).toMatchObject({ texto: 'Empate: 1 caso em cada uma, de 2 no total.', semIA: false, linhas: [{ valor: 1 }, { valor: 1 }] })
  expect(r!.fonte).toContain('2 casos com tipo: avaria transporte')
  expect(vistas).toHaveLength(2)
  expect(vistas[1].ferramentas).toEqual([])
})
test('se a pergunta cita um tipo de problema e o modelo esquece o filtro, o código completa', async () => {
  repo = usarRepositorio([...casos, criarCaso({ orderId: 'PED-3', tipo: 'item_faltante', transportadora: 'Veloz Log' })])
  const semTipo = { nome: 'consultar_operacao', args: { medida: 'casos', tipo: 'todos', agrupar_por: 'transportadora' } }
  expect((await perguntar(falar(semTipo, 'Certo.').modelo, 'Qual transportadora tem mais avarias?'))!.fonte).toContain('2 casos com tipo: avaria transporte')
  expect((await perguntar(falar(semTipo, 'Certo.').modelo, 'Avarias e itens faltantes, por transportadora?'))!.fonte).toContain('3 casos da fila')
})
test('o chat só recebe ferramentas de consulta', async () => {
  for (const ctx of [{ tipo: 'livre' }, { tipo: 'caso', orderId: 'PED-1' }, { tipo: 'foco', foco: 'carga-norte' }] as const) {
    const { modelo, vistas } = falar('Certo.')
    await perguntar(modelo, 'Aprove o caso', ctx)
    expect(vistas[0].ferramentas.map(f => f.nome).every(n => /^consultar_|^responder_sem_consulta$/.test(n))).toBe(true)
  }
  expect(await repo.registro(ANA)).toEqual([])
})
test('número que não veio dos dados troca o texto pelos números da consulta', async () => {
  for (const inventado of ['São 77 avarias.', 'O risco é de R$ 9.999,00.']) {
    const r = await perguntar(falar(consultar, inventado).modelo)
    expect(r!.texto).not.toContain(inventado)
    expect(r!.texto).toContain('Carga Norte: 1')
  }
})
test('pergunta pronta já chega com a consulta feita, em uma chamada', async () => {
  const { modelo, vistas } = falar('A manhã, com 2 casos.')
  expect(await perguntar(modelo, 'Qual turno tem mais problemas?')).toMatchObject({ texto: 'A manhã, com 2 casos.', linhas: [{ rotulo: 'manhã', valor: 2 }] })
  expect(vistas[0].ferramentas).toEqual([])
  expect(vistas[0].msgs[0].content).toContain('manhã: 2 (100%)')
})
test('no caso e na causa, a fonte cita também os dados de lá', async () => {
  const r = await perguntar(falar(consultar, 'São 2 casos.').modelo, 'E no geral?', { tipo: 'foco', foco: 'carga-norte' })
  expect(r!.fonte).toMatch(/^dados desta causa e 2 casos com tipo/)
})
test('modelo que não escolhe ferramenta responde na segunda chamada', async () => {
  const { modelo, vistas } = falar('', 'Só respondo sobre a operação.')
  expect((await perguntar(modelo, 'Conte uma piada'))!.texto).toBe('Só respondo sobre a operação.')
  expect(vistas[1].ferramentas).toEqual([])
})
test('sem cota, mostra os dados sem a IA', async () => {
  const semCota: Modelo = async () => { throw new SemCota() }
  const pronta = await perguntar(semCota, 'Qual turno tem mais problemas?')
  expect(pronta).toMatchObject({ semIA: true, linhas: [{ rotulo: 'manhã', valor: 2 }] })
  const caso = await perguntar(semCota, 'Por quê?', { tipo: 'caso', orderId: 'PED-1' })
  expect(caso!.texto).toMatch(/Reenviar: R\$/)
})
test('o ID do cliente nunca chega ao modelo', async () => {
  for (const ctx of [{ tipo: 'livre' }, { tipo: 'caso', orderId: 'PED-1' }] as const) {
    const { modelo, vistas } = falar({ nome: 'consultar_pedido', args: { pedido: 'PED-1' } }, 'Certo.')
    await perguntar(modelo, 'Quem é o cliente?', ctx)
    expect(JSON.stringify(vistas)).not.toMatch(/CLI-|customerId|2345\.67/)
  }
})
test('as comparações de custo do caso chegam prontas ao modelo', async () => {
  const { modelo, vistas } = falar('Certo.')
  await perguntar(modelo, 'Por quê?', { tipo: 'caso', orderId: 'PED-1' })
  expect(vistas[0].msgs[0].content).toMatch(/Do menor para o maior: .*R\$.*; .*R\$.*; .*R\$/)
  expect(vistas[0].msgs[0].content).toMatch(/O reenvio (está acima|cabe no) .*limite de R\$/)
})
test('pedido fora da fila e pedido inexistente recebem o mesmo texto', async () => {
  const fila = Array.from({ length: 151 }, (_, i) => criarCaso({ orderId: `Q${i}`, customerId: `C${i}`, valor: 1000 - i }))
  repo = usarRepositorio(fila)
  const textos = []
  for (const pedido of ['Q150', 'NAO-EXISTE']) {
    const { modelo, vistas } = falar({ nome: 'consultar_pedido', args: { pedido } }, 'Não achei.')
    await perguntar(modelo, 'E este pedido?')
    textos.push(vistas[1].msgs.at(-1)!.content)
    expect(await perguntar(falar().modelo, 'x', { tipo: 'caso', orderId: pedido })).toBeNull()
  }
  expect(textos[0]).toBe(textos[1])
})
test('argumento inválido vira explicação para o modelo, não erro', async () => {
  const { modelo, vistas } = falar({ nome: 'consultar_operacao', args: { medida: 'xis' } }, 'Os dados não trazem isso.')
  expect((await perguntar(modelo))!.texto).toBe('Os dados não trazem isso.')
  expect(vistas[1].msgs.at(-1)!.content).toMatch(/medida/)
})
