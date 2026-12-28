import { z } from 'zod'
import { temNumeroSemFonte } from '@/chat/numeros'
import type { Plano } from '@/dados/repositorio'
import type { CausaId } from '@/dominio/causas'
import type { Caso } from '@/dominio/tipos'
import { comoMedir, evidencia, fatosDaCausa } from './fatos'
import type { MensagemModelo, Modelo } from './groq'

const texto = (limite: number, descricao: string) => z.string().trim().min(1).max(limite).describe(descricao)
const PlanoRedigido = z.object({
  correcao: texto(400, 'A mudança de processo proposta, concreta. Até 2 frases, 250 letras no total, terminando com ponto.').regex(/[.!]$/),
  responsavel: texto(80, 'A área que cuida do que falha, como manutenção, transportes, qualidade, estoque, sistemas ou um centro de distribuição. Sem nome de pessoa.'),
})
const PROPOR = { nome: 'propor_plano', descricao: 'Registra o plano de ação para esta causa.', parametros: z.toJSONSchema(PlanoRedigido) }

const INSTRUCOES = `Você ajuda a operação de uma loja online a corrigir a origem de problemas que se repetem.
Com os fatos abaixo, escreva um plano de ação curto e chame propor_plano.
- Português do Brasil, simples e direto, para quem decide na operação.
- Use só os fatos. Copie os números como estão, sem fazer contas nem inventar metas.
- A correção é uma ordem clara: o que fazer primeiro e o que fazer se a causa se confirmar. Escolha entre as opções da operação.
- Os dados mostram concentração, não prova: não afirme a causa como certa.
- Não escreva "maior parte", "maioria" nem "metade": cite o número dos fatos.`

// O conferidor de números não pega proporção escrita em palavras: 48% já virou "a maior parte".
const PROPORCAO = /\b(maior parte|maioria|metade|dobro|triplo)\b/i
/** Falso atraso não está atrasado: não há o que priorizar. */
const semBase = (id: CausaId, texto: string, fatos: string) =>
  temNumeroSemFonte(texto, fatos) || PROPORCAO.test(texto) || (id === 'prazo' && /prioriz/i.test(texto))
  // Outros produtos usam o mesmo código de lote: sem o produto, o plano bloquearia estoque bom.
  || (id === 'lote-l2607b' && !/condicionador|APC-1067/i.test(texto))

/** Uma chamada por causa, com uma nova tentativa se o plano vier incompleto ou com número sem fonte. */
export async function redigirPlano(id: CausaId, { modelo, casos }: { modelo: Modelo; casos: Caso[] }): Promise<{ plano: Plano; modelo: string }> {
  const fatos = fatosDaCausa(id, casos)
  const msgs: MensagemModelo[] = [{ role: 'system', content: INSTRUCOES }, { role: 'user', content: fatos }]
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    const r = await modelo(msgs, [PROPOR])
    try {
      const plano = PlanoRedigido.parse(JSON.parse(r.mensagem.tool_calls?.[0]?.function.arguments ?? ''))
      if (!semBase(id, Object.values(plano).join(' '), fatos)) return { plano: { evidencia: evidencia(id, casos), ...plano, medida: comoMedir(id, casos) }, modelo: r.modelo }
    } catch { /* incompleto: tenta de novo */ }
    msgs.push({ role: 'user', content: 'O plano veio incompleto, com um número que não está nos fatos, com uma proporção em palavras ou priorizando pedidos sem atraso.' + (id === 'lote-l2607b' ? ' A correção precisa dizer o produto: condicionador SKU APC-1067.' : '') + ' Chame propor_plano de novo.' })
  }
  throw new Error(`O agente não chegou a um plano válido para ${id}.`)
}
