import { casosFicticios } from './ficticios'
import { criarMemoria } from './memoria'
import type { Repositorio } from './repositorio'
import { criarCliente, criarRepositorioSupabase } from './supabase'

const guardado = globalThis as typeof globalThis & { repositorio?: Repositorio }

/** Banco quando configurado; senão, casos fictícios em memória. Configuração pela metade é erro, não silêncio. */
export function repositorio(): Repositorio {
  const { SUPABASE_URL: url, SUPABASE_SECRET_KEY: chave } = process.env
  if (Boolean(url) !== Boolean(chave)) throw new Error('Defina SUPABASE_URL e SUPABASE_SECRET_KEY, ou nenhuma das duas.')
  return (guardado.repositorio ??= url && chave
    ? criarRepositorioSupabase(criarCliente(url, chave))
    : criarMemoria(casosFicticios()))
}
