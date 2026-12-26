import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

// Procura dados do desafio e chaves em tudo o que vai para o GitHub.
const PADROES = [/\bG[BC]7\d{6}\b/, /\bCL3\d{5}\b/, /gsk_[A-Za-z0-9]{20,}/, /sb_secret_[A-Za-z0-9_-]{20,}/]
export const vazou = (nome: string, texto: string) =>
  /\.(csv|pdf)$/i.test(nome) || PADROES.some(p => p.test(texto))

test('o detector reconhece dados do desafio e chaves', () => {
  expect(vazou('a.csv', '')).toBe(true)
  expect(vazou('a.ts', 'GB7' + '000001')).toBe(true)
  expect(vazou('a.ts', 'CL3' + '00001')).toBe(true)
  expect(vazou('a.ts', 'gsk_' + 'a'.repeat(30))).toBe(true)
  expect(vazou('a.ts', 'sb_secret_' + 'a'.repeat(30))).toBe(true)
  expect(vazou('a.ts', 'PED-0001 CLI-0001')).toBe(false)
})

test('nenhum arquivo do Git contém dados do desafio ou chaves', () => {
  const git = ['ls-files', '--cached', '--others', '--exclude-standard']
  const arquivos = execFileSync('git', git, { encoding: 'utf8' }).split('\n').filter(f => f && existsSync(f))
  expect(arquivos.length).toBeGreaterThan(0)
  expect(arquivos.filter(f => vazou(f, readFileSync(f, 'latin1')))).toEqual([])
})

test('nada do que já passou pelo histórico contém dados do desafio ou chaves', () => {
  const git = (...args: string[]) => execFileSync('git', args, { encoding: 'latin1', maxBuffer: 1e8 })
  const nomes = git('log', 'HEAD', '--name-only', '--format=').split('\n').filter(Boolean)
  expect(nomes.length).toBeGreaterThan(0)
  expect(nomes.filter(f => vazou(f, ''))).toEqual([])
  expect(vazou('historico', git('log', 'HEAD', '-p', '--format=%B'))).toBe(false)
})
