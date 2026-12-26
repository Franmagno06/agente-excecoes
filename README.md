# Destrava: central de exceções

Um agente de IA que prioriza, investiga e trata pedidos com problema: atraso, extravio, avaria, ruptura e outros sete tipos.

> Em construção. Os dados do desafio não estão neste repositório.

## O que ele faz

1. **Prioriza.** Ordena os pedidos pelo dinheiro em risco, não pela ordem de chegada, e separa os 150 que o time consegue tratar no dia.
2. **Investiga.** O agente escolhe o que consultar: o cliente, problemas que se repetem ou os custos.
3. **Age.** Executa sozinho o que não custa nada e reenvios de até R$ 60 de pedidos que não aguardam o cliente nem a transportadora. O resto espera a aprovação de uma pessoa.

O código faz as contas, o agente investiga e decide, e uma política fixa autoriza ou recusa. O modelo não consegue contornar a política. As mensagens são simuladas: nada é enviado.

## Como o risco é calculado

Risco = chance de cancelar × valor do pedido + metade da chance de recompra × ticket médio do cliente.

A chance de cancelar vale para todo pedido atrasado e ainda não entregue.

As porcentagens são da empresa. São escolhas do projeto: contar como 1 dia de atraso a entrega no fim de semana logo depois do prazo, não contar cancelamento em pagamento pendente, contar uma única compra futura, o limite de R$ 60 e só repor um pedido parado depois de 10 dias úteis de atraso.

## Rodar no computador

Precisa do Node 24.

```bash
npm install
cp .env.example .env.local   # preencha GROQ_API_KEY
npm run dev
```

Sem os valores do Supabase, o site usa casos fictícios em memória.

```bash
npm test
```

## Feito com

Next.js, TypeScript, Supabase e modelos abertos no Groq. Construído com Claude Code.
