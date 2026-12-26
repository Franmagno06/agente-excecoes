-- A decisão de cada visitante sobre cada plano de ação. Mesmas regras de acesso da 0001.
create table public.decisoes_plano (
  sessao uuid not null,
  foco text not null references public.planos (foco),
  decisao text not null check (decisao in ('aprovada', 'recusada')),
  criada_em timestamptz not null default now(),
  primary key (sessao, foco)
);
alter table public.decisoes_plano enable row level security;
revoke all on public.decisoes_plano from anon, authenticated;
grant select, insert, delete on public.decisoes_plano to service_role;
