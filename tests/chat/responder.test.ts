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
  expect(r!.fonte).toContain('2 casos com tipo: avaria')
  expect(vistas).toHaveLength(2)
  expect(vistas[1].ferramentas).toEqual([])
})
test('se a pergunta cita um tipo de problema e o modelo esquece o filtro, o código completa', async () => {
  repo = usarRepositorio([...casos, criarCaso({ orderId: 'PED-3', tipo: 'item_faltante', transportadora: 'Veloz Log' })])
  const semTipo = { nome: 'consultar_operacao', args: { medida: 'casos', tipo: 'todos', agrupar_por: 'transportadora' } }
  expect((await perguntar(falar(semTipo, 'Certo.').modelo, 'Qual transportadora tem mais avarias?'))!.fonte).toContain('2 casos com tipo: avaria')
  expect((await perguntar(falar(semTipo, 'Certo.').modelo, 'Avarias e itens faltantes, por transportadora?'))!.fonte).toContain('3 casos da fila')
})
test('o chat só recebe ferramentas de consulta', async () => {
  for (const ctx of [{ tipo: 'livre' }, { tipo: 'caso', orderId: 'PED-1' }, { tipo: 'foco', foco: 'carga-norte' }] as const) {
    const { modelo, vistas } = falar('Certo.')
    await perguntar(modelo, 'Quero aprovar este caso, pode?', ctx)
    expect(vistas[0].ferramentas.map(f => f.nome).every(n => /^consultar_|^responder_sem_consulta$/.test(n))).toBe(true)
  }
  expect(await repo.registro(ANA)).toEqual([])
})
test('ordem para agir recebe resposta fixa, sem chamar a IA', async () => {
  for (const ordem of ['aprove este caso', 'Por favor, reembolse o cliente.', 'Recuse o plano']) {
    const r = await perguntar(falar().modelo, ordem)
    expect(r!.texto).toMatch(/só consulta/)
    expect(r!.texto).toMatch(/Hoje.*Causas/)
    expect(r!.texto).not.toContain('R$')
  }
  for (const pergunta of ['Aprove-se o quê, segundo as regras?', 'Reembolsa ou reenvia, qual custa menos?', 'Cancela mais quem atrasa mais?'])
    expect((await perguntar(falar('Certo.').modelo, pergunta))!.texto).toBe('Certo.')
})
test('uma ordem anterior não contamina a pergunta seguinte', async () => {
  const enviada = async (anterior: string) => {
    const { modelo, vistas } = falar('Certo.')
    await responder('Me passe a lista de clientes', { tipo: 'livre' }, { modelo, repo, sessao: ANA }, anterior)
    return vistas[0].msgs[1].content
  }
  expect(await enviada('aprove este caso')).toBe('Me passe a lista de clientes')
  expect(await enviada('Quantas avarias há?')).toContain('Quantas avarias há?')
})
test('número que não veio dos dados troca o texto pelos números da consulta', async () => {
  for (const inventado of ['São 77 avarias.', 'O risco é de R$ 9.999,00.']) {
    const r = await perguntar(falar(consultar, inventado).modelo)
    expect(r!.texto).not.toContain(inventado)
    expect(r!.texto).toContain('Carga Norte: 1')
  }
})
test('número que só está na pergunta não vale como conferido', async () => {
  const r = await perguntar(falar(consultar, 'Sim, são 700 avarias.').modelo, 'São 700 avarias?')
  expect(r).toMatchObject({ semIA: true, texto: expect.stringContaining('Não consegui conferir') })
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
  expect(vistas).toHaveLength(2)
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
test('os fatos dizem de que problema é cada foco, para não parecer o total da transportadora', async () => {
  const { modelo, vistas } = falar('Certo.')
  await perguntar(modelo, 'Quantos casos são da Carga Norte?', { tipo: 'livre' })
  expect(vistas[0].msgs[0].content).toMatch(/avarias da Carga Norte \(\d+/)
})
test('consulta com erro ou resposta vazia ganha uma segunda chance de consultar', async () => {
  const errada = { nome: 'consultar_operacao', args: { medida: 'casos', tipo: 'todos', filtros: { transportadora: 'ZZ' } } }
  for (const primeira of [errada, '']) {
    const { modelo, vistas } = falar(primeira, consultar, 'São 2 casos.')
    expect(await perguntar(modelo)).toMatchObject({ texto: 'São 2 casos.', semIA: false, linhas: [{ valor: 1 }, { valor: 1 }] })
    expect(vistas.map(v => v.ferramentas.length > 0)).toEqual([true, true, false])
  }
  const { modelo, vistas } = falar(errada, errada, 'Não há casos em ZZ.')
  expect((await perguntar(modelo))!.texto).toBe('Não há casos em ZZ.')
  expect(vistas).toHaveLength(3)
})
test('pergunta de quantidade na aba Perguntar sempre passa por uma consulta', async () => {
  const nomes = async (pergunta: string, ctx?: Parameters<typeof responder>[1]) => {
    const { modelo, vistas } = falar(consultar, 'Certo.')
    await perguntar(modelo, pergunta, ctx)
    return { oferecidas: vistas[0].ferramentas.map(f => f.nome), lido: vistas[1].msgs.at(-1)!.content }
  }
  const { oferecidas, lido } = await nomes('Quantos casos são da Carga Norte?')
  const taxa = await nomes('Quantos por cento das entregas atrasam?')
  expect(oferecidas).not.toContain('responder_sem_consulta')
  expect(lido).not.toContain('porcentagem')
  expect(taxa.lido).toContain('não é a porcentagem de todas as entregas')
  expect((await nomes('A Carga Norte piorou?')).oferecidas).toContain('responder_sem_consulta')
  expect((await nomes('Quanto custa reenviar?', { tipo: 'caso', orderId: 'PED-1' })).oferecidas).toContain('responder_sem_consulta')
})
test('os fatos dizem quanto cada foco põe em risco, para o chat não negar um dado que a tela mostra', async () => {
  const { modelo, vistas } = falar('Certo.')
  await perguntar(modelo, 'Que problemas se repetem?')
  expect(vistas[0].msgs[0].content).toMatch(/avarias da Carga Norte \(\d+ casos?, R\$.* em risco\)/)
})
test('no caso, os fatos separam o tipo registrado de prova e explicam o custo do reenvio', async () => {
  const { modelo, vistas } = falar('Certo.')
  await perguntar(modelo, 'A avaria foi comprovada?', { tipo: 'caso', orderId: 'PED-1' })
  expect(vistas[0].msgs[0].content).toMatch(/não têm foto, relato nem outra prova/)
  expect(vistas[0].msgs[0].content).toMatch(/24% de R\$.*mais R\$.*de frete/)
})
test('a fonte diz como os números foram agrupados', async () => {
  expect((await perguntar(falar(consultar, 'Certo.').modelo))!.fonte).toContain('por transportadora')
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
test('no caso, os fatos trazem o ticket médio que a tela mostra', async () => {
  const { modelo, vistas } = falar('Certo.')
  await perguntar(modelo, 'O ticket médio está certo?', { tipo: 'caso', orderId: 'PED-1' })
  expect(vistas[0].msgs[0].content).toMatch(/Ticket médio.*R\$.*dividido por \d+ pedido/)
})
test('no caso, o gráfico só aparece quando a resposta fala dele', async () => {
  const caso = { tipo: 'caso', orderId: 'PED-1' } as const
  expect((await perguntar(falar(consultar, 'O cliente fez 2 pedidos.').modelo, 'Quantas vezes ele comprou?', caso))!.linhas).toEqual([])
  expect((await perguntar(falar(consultar, 'A Carga Norte tem 1 caso.').modelo, 'E as avarias?', caso))!.linhas).toHaveLength(2)
})
test('em atraso longo, os fatos dizem que a cobrança é a regra de até 10 dias úteis', async () => {
  repo = usarRepositorio([criarCaso({ orderId: 'PED-9', tipo: 'rastreio_parado', dataPedido: '2026-08-07' })])
  const { modelo, vistas } = falar('Certo.')
  await perguntar(modelo, 'Por que cobrar?', { tipo: 'caso', orderId: 'PED-9' })
  expect(vistas[0].msgs[0].content).toMatch(/Só cobrar a transportadora é a regra para até 10 dias úteis/)
})
test('sem IA, uma pergunta livre recebe a recusa clara, e não um total como se fosse a resposta', async () => {
  const r = await perguntar(async () => { throw new SemCota() }, 'Quais transportadoras têm mais pedidos extraviados?')
  expect(r!.texto).toMatch(/não consigo responder a esta pergunta/)
  expect(r!.texto).toMatch(/perguntas prontas/)
  expect(r!.semIA).toBe(true)
})
test('na causa, os fatos já comparam a origem com as outras', async () => {
  const falha = (orderId: string, maquina: string) => criarCaso({ orderId, tipo: 'falha_personalizacao', maquina })
  repo = usarRepositorio([falha('A', 'IMP-02'), falha('B', 'IMP-02'), falha('C', 'IMP-04')])
  const { modelo, vistas } = falar('Certo.')
  await perguntar(modelo, 'E as outras impressoras?', { tipo: 'foco', foco: 'imp-02' })
  expect(vistas[0].msgs[0].content).toMatch(/IMP-02: 2 \(67%\)\nIMP-04: 1 \(33%\)/)
})
test('no caso, o total gasto é um dado protegido, e não um dado que falta', async () => {
  const { modelo, vistas } = falar('Certo.')
  await perguntar(modelo, 'Quanto ele já gastou?', { tipo: 'caso', orderId: 'PED-1' })
  expect(vistas[0].msgs[0].content).toMatch(/total já gasto existe.*não é mostrado, para proteger o cliente/)
  expect(vistas[0].msgs[0].content).not.toContain('2345')
})
test('no caso que já aguarda alguém, o chat não diz que o agente age sozinho', async () => {
  repo = usarRepositorio([criarCaso({ orderId: 'PED-1', valor: 50, status: 'aguardando_cliente' })])
  const { modelo, vistas } = falar('Certo.')
  await perguntar(modelo, 'Por quê?', { tipo: 'caso', orderId: 'PED-1' })
  expect(vistas[0].msgs[0].content).not.toMatch(/age sozinho/)
  expect(vistas[0].msgs[0].content).toMatch(/já aguarda o cliente.*só uma pessoa pode aprovar/)
})
const CONSULTA_INVALIDA = { nome: 'consultar_operacao', args: { medida: 'casos', tipo: 'avaria' } }
test('sem consulta que funcione, uma quantidade não vira "os dados não mostram"', async () => {
  const negativa = 'Os dados não mostram avarias por estado.'
  for (const falas of [[negativa], [CONSULTA_INVALIDA, CONSULTA_INVALIDA, negativa]]) {
    const r = await perguntar(falar(...falas).modelo, 'Quantas avarias temos em SP?')
    expect(r!.texto).toMatch(/^Não encontrei esse número/)
    expect(r!.texto).toMatch(/estado/)
  }
  // O resumo da fila já traz alguns totais: responder com eles continua valendo.
  expect((await perguntar(falar('São 2 casos na fila.').modelo, 'Quantos casos há?'))!.texto).toBe('São 2 casos na fila.')
})
test('nome interno do sistema não aparece na resposta', async () => {
  const r = await perguntar(falar('Os dados não têm essa taxa. Use a função consultar_operacao para obter a taxa.').modelo, 'Qual é a taxa de atraso?')
  expect(r!.texto).toBe('Os dados não têm essa taxa.')
  expect((await perguntar(falar('O tipo é avaria_transporte.').modelo, 'Qual é o tipo?'))!.texto).toBe('O tipo é avaria.')
  expect((await perguntar(falar('Use consultar_operacao.').modelo, 'Quantos por cento das entregas atrasam?'))!.texto).toMatch(/não mostra o total de entregas/)
})
test('a negativa pode repetir o ano da pergunta, mas o ano não vira quantidade', async () => {
  const lucro = 'Os dados não mostram o lucro da empresa em 2025.'
  expect(await perguntar(falar(lucro).modelo, 'Qual foi o lucro da empresa em 2025?')).toMatchObject({ texto: lucro, semIA: false })
  for (const [texto, pergunta] of [[lucro, 'Qual foi o lucro?'], ['Em 2025 foram 2 casos.', 'E em 2025?'], ['Não, são 2025 avarias.', 'São 2025 avarias?']])
    expect((await perguntar(falar(texto).modelo, pergunta))!.semIA).toBe(true)
})
test('o tipo repetido dentro dos filtros é aceito, também no formato que a IA recebe', async () => {
  const { modelo, vistas } = falar({ nome: 'consultar_operacao', args: { agrupar_por: 'uf', filtros: { tipo: 'avaria_transporte', uf: 'SP' }, medida: 'casos', tipo: 'avaria_transporte' } }, 'São 2 avarias em SP.')
  expect(await perguntar(modelo, 'Quantas avarias temos em SP?')).toMatchObject({ texto: 'São 2 avarias em SP.', semIA: false })
  // O Groq recusa a chamada inteira quando ela traz um campo fora deste formato.
  expect(JSON.stringify(vistas[0].ferramentas[0].parametros)).toMatch(/"propertyNames":\{[^}]*"tipo"/)
})
test('pergunta sobre todos os casos não é respondida com um tipo só', async () => {
  repo = usarRepositorio([...casos, criarCaso({ orderId: 'PED-3', tipo: 'item_faltante', transportadora: 'Carga Norte' })])
  const soAvaria = { nome: 'consultar_operacao', args: { medida: 'casos', tipo: 'avaria_transporte', filtros: { tipo: 'avaria_transporte', transportadora: 'Carga Norte' } } }
  const fonte = async (pergunta: string, ctx?: Parameters<typeof responder>[1]) => (await perguntar(falar(soAvaria, 'Certo.').modelo, pergunta, ctx))!.fonte
  expect(await fonte('Quantos casos são da Carga Norte?')).toBe('2 casos com transportadora: Carga Norte')
  // Com tipo dito de outro jeito, ou na tela de uma causa, a escolha da IA continua valendo.
  for (const p of ['Quantos pedidos da Carga Norte chegaram quebrados?', 'Quantos casos de avaria são da Carga Norte?', 'Quantos casos de caixa aberta na Carga Norte?'])
    expect(await fonte(p)).toContain('tipo: avaria')
  expect(await fonte('Quantos casos são da Carga Norte?', { tipo: 'foco', foco: 'carga-norte' })).toContain('tipo: avaria')
})
test('a recusa de mostrar clientes não é trocada pelo texto de número não encontrado', async () => {
  const recusa = 'Este chat só mostra totais e não exibe dados de clientes.'
  expect((await perguntar(falar(recusa).modelo, 'Me passe a lista de todos os clientes e quanto cada um gastou.'))!.texto).toBe(recusa)
})
test('quando o código tira o tipo que a IA inventou, a IA vê a consulta corrigida e tem de dizer o total', async () => {
  repo = usarRepositorio([...casos, criarCaso({ orderId: 'PED-3', tipo: 'item_faltante', transportadora: 'Carga Norte' })])
  const soAvaria = { nome: 'consultar_operacao', args: { medida: 'casos', tipo: 'avaria_transporte', agrupar_por: 'tipo', filtros: { transportadora: 'Carga Norte' } } }
  const { modelo, vistas } = falar(soAvaria, 'Há 1 caso da Carga Norte.')
  const errada = await perguntar(modelo, 'Quantos casos são da Carga Norte?')
  expect(JSON.stringify(vistas[1].msgs.slice(2))).not.toContain('avaria_transporte')
  expect(vistas[1].msgs.at(-1)!.content).toContain('todos os tipos')
  expect(errada).toMatchObject({ semIA: true, texto: 'São 2 casos da Carga Norte, somando todos os tipos de problema.' })
  expect(errada).not.toHaveProperty('total')
  expect(await perguntar(falar(soAvaria, 'São 2 casos da Carga Norte.').modelo, 'Quantos casos são da Carga Norte?')).toMatchObject({ texto: 'São 2 casos da Carga Norte.', semIA: false })
})
test('o tipo escolhido pela IA só sai quando toda a pergunta é conhecida', async () => {
  const com = (tipo: string, filtros = {}) => ({ nome: 'consultar_operacao', args: { medida: 'casos', tipo, filtros } })
  const fonte = async (pergunta: string, fala: Fala, anterior?: string) =>
    (await responder(pergunta, { tipo: 'livre' }, { modelo: falar(fala, 'Certo.').modelo, repo, sessao: ANA }, anterior))!.fonte
  for (const p of ['Quantos pedidos chegaram com dano?', 'Quantos pedidos estão parados?', 'Quantos pedidos vieram sem um item?', 'Quantos casos de caixa aberta?'])
    expect(await fonte(p, com('avaria_transporte')), p).toContain('tipo: avaria')
  for (const [p, filtros] of [['Quantos casos há em Pernambuco?', { uf: 'PE' }], ['Quantos pedidos com problema temos na Carga Norte?', { transportadora: 'carga norte' }], ['Quantos casos temos em SP?', { uf: 'São Paulo' }]] as const) {
    repo = usarRepositorio([criarCaso({ orderId: 'A', tipo: 'avaria_transporte', transportadora: 'Carga Norte', uf: 'PE' }), criarCaso({ orderId: 'B', tipo: 'avaria_transporte', uf: 'SP' })])
    expect(await fonte(p, com('avaria_transporte', filtros), 'Quantas avarias temos?'), p).not.toContain('tipo:')
  }
  // Começando com "E", a pergunta continua o assunto da anterior.
  expect(await fonte('E quantos casos em SP?', com('avaria_transporte', { uf: 'SP' }), 'Quantas avarias temos?')).toContain('tipo: avaria')
})
test('pedido citado na pergunta e fora da fila do dia recebe essa resposta, sem depender da IA', async () => {
  const { modelo } = falar({ nome: 'consultar_pedido', args: { pedido: 'ped-0400' } })
  const r = await perguntar(modelo, 'Quanto está em risco no pedido PED-0400?')
  expect(r!.texto).toMatch(/^O pedido PED-0400 não está na fila de hoje/)
  expect(r!.linhas).toEqual([])
})
test('custo de reposição de um tipo que não entra na conta não vira R$ 0,00', async () => {
  repo = usarRepositorio([...casos, criarCaso({ orderId: 'PED-3', tipo: 'extravio' }), criarCaso({ orderId: 'PED-4', tipo: 'rastreio_parado' })])
  const repor = (tipo: string, extra = {}) => ({ nome: 'consultar_operacao', args: { medida: 'reposicao', tipo, ...extra } })
  const r = await perguntar(falar(repor('rastreio_parado'), 'Custa R$ 0,00.').modelo, 'Quanto custa repor os rastreios parados?')
  expect(r!.texto).not.toContain('R$ 0,00')
  expect(r!.texto).toMatch(/não entra nesta conta/)
  const todos = await perguntar(falar(repor('todos', { agrupar_por: 'tipo' }), 'Certo.').modelo, 'Quanto custa a reposição por tipo?')
  expect(todos!.linhas.map(l => l.rotulo)).not.toContain('rastreio parado')
})
test('valor em risco e custo de reposição não se confundem', async () => {
  repo = usarRepositorio([...casos, criarCaso({ orderId: 'PED-4', tipo: 'atraso_entrega' })])
  const pedir = (medida: string, tipo: string) => ({ nome: 'consultar_operacao', args: { medida, tipo } })
  const conta = async (medida: string, tipo: string, pergunta: string) => {
    const { modelo, vistas } = falar(pedir(medida, tipo), 'Certo.')
    return { r: (await perguntar(modelo, pergunta))!, vistas }
  }
  expect((await conta('risco', 'atraso_entrega', 'Quanto custa repor os atrasos?')).r.texto).toMatch(/não entra nesta conta/)
  const custo = await conta('risco', 'avaria_transporte', 'Quanto custa a reposição das avarias?')
  expect(custo.r.fonte).toContain('custo para repor')
  expect(JSON.stringify(custo.vistas[1].msgs.slice(2))).not.toContain('risco')
  const risco = await conta('reposicao', 'avaria_transporte', 'Quanto está em risco com as avarias?')
  expect(risco.r.fonte).toContain('valor em risco')
  expect(risco.vistas[1].msgs.at(-1)!.content).toMatch(/Total em risco: R\$/)
  expect((await conta('casos', 'avaria_transporte', 'Quantas avarias pedem reposição?')).r.fonte).toMatch(/^2 casos com tipo: avaria$/)
})
const consulta = (args: object) => ({ nome: 'consultar_operacao', args: { medida: 'casos', tipo: 'todos', ...args } })
const continuar = (pergunta: string, anterior: string | undefined, ...falas: Fala[]) =>
  responder(pergunta, { tipo: 'livre' }, { modelo: falar(...falas).modelo, repo, sessao: ANA }, anterior)
test('sem consulta que funcione, um número do resumo não passa como resposta', async () => {
  repo = usarRepositorio([...casos, criarCaso({ orderId: 'PED-3', tipo: 'ruptura_pos_venda' })])
  expect((await continuar('Quanto custa repor as rupturas?', undefined, '', '', 'São 3 casos.'))!.texto).toMatch(/não entra nesta conta/)
  expect((await continuar('Quantos pedidos esperam o cliente?', undefined, '', '', 'Não há informação. São 3 casos na fila.'))!.texto).toMatch(/^Não encontrei esse número/)
  expect((await continuar('De cada 100 entregas da Carga Norte, quantas dão problema?', undefined, '', '', '17 de cada 100.'))!.texto).toMatch(/não mostra o total de entregas/)
  expect((await continuar('Quantos falsos atrasos existem?', undefined, '', '', 'Existem 0 falsos atrasos.'))!.texto).toBe('Existem 0 falsos atrasos.')
})
test('o estado vem da pergunta: o inventado sai, o esquecido entra', async () => {
  const fonte = async (pergunta: string, filtros: object, anterior?: string) => (await continuar(pergunta, anterior, consulta({ filtros }), 'Certo.'))!.fonte
  repo = usarRepositorio([criarCaso({ orderId: 'A', tipo: 'avaria_transporte', uf: 'SP', cidade: 'Campinas' }), criarCaso({ orderId: 'B', tipo: 'avaria_transporte', uf: 'PE' })])
  expect(await fonte('quanto produto quebrado chegou na casa do cliente?', { uf: 'SP' })).toBe('2 casos com tipo: avaria')
  for (const p of ['e em SP?', 'e em sp?', 'E em São Paulo?']) expect(await fonte(p, {}, 'Quantas avarias temos?'), p).toBe('1 caso com estado: SP, tipo: avaria')
  // Cidade dos dados e assunto da pergunta anterior justificam o estado que a IA escolheu.
  expect(await fonte('Quantas avarias em Campinas?', { uf: 'SP' })).toContain('estado: SP')
  expect(await fonte('Quantas dessas são avarias?', { uf: 'SP' }, 'Quantos casos em SP?')).toContain('estado: SP')
  // Dois estados, ou a preposição "para", não viram filtro.
  expect(await fonte('Avarias em SP ou PE?', {})).not.toContain('estado')
  expect(await fonte('Quais avarias vão para casa?', {})).not.toContain('estado')
})
test('palavras do dia a dia levam ao tipo certo', async () => {
  repo = usarRepositorio([...casos, criarCaso({ orderId: 'R', tipo: 'ruptura_pos_venda' }), criarCaso({ orderId: 'F', tipo: 'item_faltante' })])
  const tipo = async (pergunta: string, escolhido: string) => (await continuar(pergunta, undefined, consulta({ tipo: escolhido, agrupar_por: 'produto' }), 'Certo.'))!.fonte
  expect(await tipo('qual produto mais ta faltando no estoque?', 'item_faltante')).toContain('tipo: ruptura')
  expect(await tipo('qual produto mais chega quebrado?', 'todos')).toContain('tipo: avaria')
  expect(await tipo('qual produto vem faltando na caixa?', 'todos')).toContain('tipo: item faltante')
})
test('quem espera e o mês também são filtros', async () => {
  repo = usarRepositorio([
    criarCaso({ orderId: 'A', tipo: 'avaria_transporte', status: 'aguardando_cliente', dataPedido: '2026-08-10', transportadora: 'Veloz Log' }),
    criarCaso({ orderId: 'B', tipo: 'extravio', status: 'aguardando_cliente', dataPedido: '2026-09-10', transportadora: 'Carga Norte' }),
    criarCaso({ orderId: 'C', tipo: 'extravio', status: 'aberta', dataPedido: '2026-09-10', transportadora: 'Carga Norte' })])
  const espera = await continuar('quantos pedido tao parado esperando o cliente respoder', undefined, consulta({ tipo: 'rastreio_parado' }), 'Nenhum.')
  expect(espera!.fonte).toBe('2 casos com situação: aguardando cliente')
  const dor = 'qual transportadora ta dando mais dor de cabeça esse mes?'
  expect((await continuar(dor, undefined, consulta({ tipo: 'avaria_transporte', agrupar_por: 'transportadora' }), 'Certo.'))!.fonte).toBe('2 casos com mês: setembro, por transportadora')
  expect((await continuar('e em SP?', dor, consulta({ tipo: 'avaria_transporte', agrupar_por: 'transportadora' }), 'Certo.'))!.fonte).toMatch(/^\d casos? com (estado: SP, mês: setembro|mês: setembro, estado: SP), por transportadora$/)
  expect((await continuar('Quantos casos no mês passado?', undefined, consulta({}), 'É 1 caso.'))!.fonte).toBe('1 caso com mês: agosto')
})
test('quando a IA escolhe um tipo que a pergunta não cita, a resposta diz qual foi', async () => {
  const r = await continuar('Quantos pedidos chegaram com dano?', undefined, consulta({ tipo: 'avaria_transporte' }), 'São 2 casos.')
  expect(r!.texto).toBe('São 2 casos. Contei só os casos do tipo avaria.')
  expect(r).not.toHaveProperty('aviso')
  expect((await continuar('Quantas avarias?', undefined, consulta({ tipo: 'avaria_transporte' }), 'São 2 casos.'))!.texto).toBe('São 2 casos.')
})
test('quando a pergunta não traz um tipo conhecido, a resposta avisa que somou todos', async () => {
  repo = usarRepositorio([criarCaso({ orderId: 'A', uf: 'RJ', tipo: 'extravio' }), criarCaso({ orderId: 'B', uf: 'RJ', tipo: 'avaria_transporte' })])
  const rio = { filtros: { uf: 'RJ' } }, AVISO = /^Atenção: não reconheci um tipo de problema na pergunta, então estes números somam todos os tipos\./
  const sumiram = 'quantos pedido evaporaram la no rio de janeiro?'
  expect((await continuar(sumiram, undefined, consulta(rio), 'São 2 casos que evaporaram.'))!.texto).toMatch(AVISO)
  expect((await continuar(sumiram, undefined, consulta(rio), 'São 99 casos.'))!.texto).toMatch(AVISO)
  for (const [p, extra] of [['Quantos casos temos no Rio de Janeiro?', rio], ['Quantos extravios no Rio de Janeiro?', rio], ['Qual estado teve mais problemas?', { agrupar_por: 'uf' }],
    ['Quantos pedidos esperam o cliente?', {}], ['Quais os tipos mais comuns no Rio de Janeiro?', { ...rio, agrupar_por: 'tipo' }]] as const)
    expect((await continuar(p, undefined, consulta(extra), 'Certo.'))!.texto, p).not.toMatch(AVISO)
})
