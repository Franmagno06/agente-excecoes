export const MODELOS_AGENTE = ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b']
export const MODELOS_CHAT = ['openai/gpt-oss-20b', 'qwen/qwen3.8-27b']

export type ChamadaFerramenta = { id: string; type: 'function'; function: { name: string; arguments: string } }
export type MensagemModelo =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string; tool_calls?: ChamadaFerramenta[] }
  | { role: 'tool'; content: string; tool_call_id: string }
export type Ferramenta = { nome: string; descricao: string; parametros: Record<string, unknown> }
export type Resposta = { mensagem: Extract<MensagemModelo, { role: 'assistant' }>; modelo: string; tokens: number }
export type Modelo = (msgs: MensagemModelo[], ferramentas: Ferramenta[], obrigatoria?: boolean) => Promise<Resposta>

export class SemCota extends Error {
  constructor(aviso = 'O limite gratuito da IA acabou por enquanto.') { super(aviso) }
}

const ENDERECO = 'https://api.groq.com/openai/v1/chat/completions'
const dormir = (segundos: number) => new Promise(r => setTimeout(r, segundos * 1000))

/**
 * Tenta os modelos em ordem. Espera limites curtos (até esperaMaxima segundos por chamada) antes de trocar.
 * prazo: segundos que todas as chamadas deste modelo têm, somadas, para caber no tempo da rota.
 */
export function criarModelo(modelos: string[], opcoes: { fetch?: typeof fetch; esperaMaxima?: number; prazo?: number } = {}): Modelo {
  const buscar = opcoes.fetch ?? fetch
  const fim = Date.now() + (opcoes.prazo ?? Infinity) * 1000
  const resta = () => Math.max(0, fim - Date.now())
  return async (msgs, ferramentas, obrigatoria) => {
    const chave = process.env.GROQ_API_KEY
    if (!chave) throw new Error('Defina GROQ_API_KEY no .env.local.')
    let esperaRestante = opcoes.esperaMaxima ?? 60
    let soFaltouCota = true
    let codigo = ''

    for (const modelo of modelos) {
      for (let falhas = 0; falhas < 2; ) {
        // O erro de rede é descartado de propósito: pode trazer dados da requisição.
        const res = await buscar(ENDERECO, {
          method: 'POST',
          headers: { authorization: `Bearer ${chave}`, 'content-type': 'application/json' },
          body: JSON.stringify({
            model: modelo, messages: msgs, temperature: 0.2,
            // A cota gratuita do qwen é de 1.000 tokens de resposta por minuto: um pedido maior é sempre recusado.
            ...(modelo.startsWith('qwen/') ? { max_completion_tokens: 450, reasoning_effort: 'none' } : { max_completion_tokens: 1500 }),
            ...(modelo.startsWith('openai/gpt-oss') && { reasoning_effort: 'low' }),
            ...(ferramentas.length && {
              ...(obrigatoria && { tool_choice: 'required' }),
              tools: ferramentas.map(f => ({
                type: 'function', function: { name: f.nome, description: f.descricao, parameters: f.parametros },
              })),
            }),
          }),
          // Metade do que resta: uma chamada travada nunca consome o tempo da próxima.
          signal: AbortSignal.timeout(Math.floor(Math.min(60_000, resta() / 2))),
        }).catch(() => null)

        if (res?.status === 429) {
          const espera = Math.max(1, Number(res.headers.get('retry-after') ?? Infinity))
          if (!(espera <= Math.min(esperaRestante, resta() / 1000))) break
          esperaRestante -= espera
          await dormir(espera)
          continue
        }
        if (!res || res.status >= 500) {
          falhas++
          soFaltouCota = false
          continue
        }
        const corpo = await res.json().catch(() => null)
        if (corpo?.error?.code === 'tool_use_failed')
          return { mensagem: { role: 'assistant', content: '' }, modelo, tokens: 0 }
        // Recusado (modelo retirado, pedido grande demais): repetir não ajuda, mas a reserva pode aceitar.
        if (!res.ok) {
          soFaltouCota = false
          codigo = ` (código ${res.status})`
          break
        }

        const m = corpo?.choices?.[0]?.message
        return {
          // O raciocínio fica de fora: o modelo reserva não aceita recebê-lo de volta.
          mensagem: { role: 'assistant', content: m?.content ?? '', ...(m?.tool_calls?.length && { tool_calls: m.tool_calls }) },
          modelo, tokens: corpo?.usage?.total_tokens ?? 0,
        }
      }
    }
    throw soFaltouCota ? new SemCota() : new Error(`A IA está indisponível no momento${codigo}.`)
  }
}
