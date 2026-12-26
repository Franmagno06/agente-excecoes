import { cookies } from 'next/headers'
import { COOKIE_SESSAO } from '@/proxy'

/** Sessão do visitante. O proxy garante que o cookie existe em toda página. */
export const sessaoDoVisitante = async () => (await cookies()).get(COOKIE_SESSAO)!.value
