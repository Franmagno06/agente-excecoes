/** Chama uma rota do site. Devolve o texto do erro, ou null se deu certo. */
export async function enviar(caminho: string, corpo: unknown = {}): Promise<string | null> {
  const r = await fetch(caminho, { method: 'POST', body: JSON.stringify(corpo) }).catch(() => null)
  if (r?.ok) return null
  return (await r?.json().catch(() => null))?.erro ?? 'Sem conexão com o site. Tente de novo.'
}
