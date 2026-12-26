import { NextResponse, type NextRequest } from 'next/server'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
export const COOKIE_SESSAO = 'sessao'

/** Dá a cada visitante uma sessão anônima, para que as ações de um não apareçam para o outro. */
export function proxy(req: NextRequest) {
  if (UUID.test(req.cookies.get(COOKIE_SESSAO)?.value ?? '')) return NextResponse.next()
  const sessao = crypto.randomUUID()
  req.cookies.set(COOKIE_SESSAO, sessao)
  const res = NextResponse.next({ request: { headers: new Headers(req.headers) } })
  res.cookies.set(COOKIE_SESSAO, sessao, {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 * 30,
  })
  return res
}

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'] }
