# Destrava: central de exceções

Site em que um agente de IA prioriza, investiga e trata pedidos com exceção. Entrega de um desafio individual: um site público sem login e este repositório.

@AGENTS.md
@docs/ESTADO.md

`docs/ESTADO.md` diz em que etapa o projeto está. Ele e o resto de `docs/` só existem no computador do autor. Se faltarem, você está em um clone: use o README.

## Antes de mexer

| Situação | Leia |
|---|---|
| Começar ou retomar uma etapa (se o `ESTADO.md` e o plano discordarem, vale o `ESTADO.md`) | A `### Tarefa N` correspondente em `docs/superpowers/plans/2026-12-25-agente-excecoes.md` |
| Dúvida sobre por que algo é assim | `docs/desenho-agente-operacoes.md` e as linhas `Ruling:` de `.superpowers/sdd/2026-12-25-agente-excecoes/progress.md` |
| Usar ou explicar um número de negócio | `docs/desafio/parametros.md` |
| Preparar uma rodada de teste do autor | `docs/meu-roteiro-de-teste.md` |

## Princípio

O código calcula, o agente investiga e decide, a política autoriza. `src/politica/avaliar.ts` tem a última palavra e não depende do modelo.

## Regras fixas

- **Sigilo.** Dados, enunciado e `docs/` ficam fora do Git e de qualquer serviço externo. Exemplos em código, testes e README usam casos fictícios (`PED-0001`, `CLI-0001`). `tests/vazamento.test.ts` confere os arquivos e o histórico.
- **Cliente anônimo.** O ID do cliente fica no servidor: nem o navegador nem o Groq o recebem. Todo caso sai por `paraPublico`.
- **Chaves.** Ficam em `.env.local` e na Vercel, colocadas pelo autor. Trabalhe pelos nomes das variáveis, sem abrir o arquivo.
- **Números.** Porcentagens de negócio vêm de `parametros.md` e aparecem na forma original ("metade de 70%", não "35%"). O que é escolha do projeto aparece como escolha: uma compra futura, teto de R$ 60, 10 dias úteis para repor, taxa de casos resolvidos.
- **Texto da tela.** Português simples; toda conta mostra de onde vem.

## Conferir

Dados reais só entram nos testes com a variável: `DADOS_DIR=C:/Users/franm/agente-excecoes-dados npx vitest run`. Uma etapa está pronta quando esse comando, `npx tsc --noEmit`, `npx eslint` e `npm run build` passam, a tela foi vista em 1440 e 375 px e o `docs/ESTADO.md` foi atualizado.

- Pare o servidor local antes de `npm run build`: os dois usam `.next`.
- Cada investigação ao vivo gasta a cota gratuita do Groq, dividida entre todos os visitantes. `npm run terminal` roda 4 casos fictícios, `npm run avaliar` compara o agente e o chat com um gabarito, e `npm run gravar` guarda investigações para quando a cota acabar. São 100 pedidos por modelo a cada 24 horas: não rode os três no mesmo dia, nem antes de um teste do autor.
- Ler sessão ou banco exige `<Suspense>`: `cacheComponents` está ligado.

## Git e publicação

Trabalhe em `construcao`. Para publicar, com tudo commitado e o sim do autor, no Git Bash: `git branch -f main construcao && git push origin main`. A Vercel atualiza o site sozinha. Só `main` vai para o GitHub.
