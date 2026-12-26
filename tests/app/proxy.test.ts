import { NextRequest } from 'next/server'
import { expect, test } from 'vitest'
import { proxy } from '@/proxy'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const visitar = (cookie?: string) =>
  proxy(new NextRequest('http://localhost/', cookie ? { headers: { cookie } } : {}))

test('visitante novo ganha uma sessão anônima que o navegador não lê por script', () => {
  const c = visitar().cookies.get('sessao')
  expect(c?.value).toMatch(UUID)
  expect(c).toMatchObject({ httpOnly: true, sameSite: 'lax' })
})
test('a primeira página já enxerga a sessão criada', () => {
  const r = visitar()
  expect(r.headers.get('x-middleware-request-cookie')).toContain(`sessao=${r.cookies.get('sessao')!.value}`)
})
test('quem já tem sessão continua com a mesma', () =>
  expect(visitar('sessao=0b1f5a52-7c1e-4c1b-9a51-3f0a4b1f2c3d').cookies.get('sessao')).toBeUndefined())
test('valor inválido é trocado', () => expect(visitar('sessao=abc').cookies.get('sessao')?.value).toMatch(UUID))
