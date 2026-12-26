-- Tudo é acessado só pelo servidor do site. RLS ligada, sem nenhuma política pública.

create table public.casos (
  order_id text primary key,
  dados jsonb not null
);

create table public.execucoes (
  id uuid primary key default gen_random_uuid(),
  sessao uuid not null,
  order_id text not null references public.casos (order_id),
  estado text not null default 'investigando' check (estado in
    ('investigando', 'executada', 'aguardando', 'aprovada', 'recusada', 'encaminhada', 'falhou')),
  passos jsonb not null default '[]',
  proposta jsonb,
  custo numeric(10, 2) not null default 0,
  modelo text,
  gravada boolean not null default false,
  criada_em timestamptz not null default now()
);
-- Impede duas execuções ativas do mesmo pedido, mesmo com cliques simultâneos.
create unique index execucoes_uma_ativa on public.execucoes (sessao, order_id)
  where not gravada and estado not in ('recusada', 'falhou');
create index execucoes_sessao on public.execucoes (sessao, criada_em desc);
create index execucoes_pedido on public.execucoes (order_id, criada_em desc);

create table public.falsos_encerrados (
  sessao uuid primary key,
  quantidade int not null,
  criado_em timestamptz not null default now()
);

create table public.planos (
  foco text primary key,
  conteudo jsonb not null,
  modelo text,
  criado_em timestamptz not null default now()
);

create table public.usos (
  sessao uuid not null,
  dia date not null,
  tipo text not null check (tipo in ('caso', 'pergunta')),
  usado int not null,
  primary key (sessao, dia, tipo)
);

create function public.registrar_passo(p_id uuid, p_passo jsonb) returns void
language sql set search_path = '' as $$
  update public.execucoes set passos = passos || jsonb_build_array(p_passo)
  where id = p_id and estado = 'investigando';
$$;

create function public.decidir_execucao(p_sessao uuid, p_id uuid, p_decisao text, p_mensagem text) returns boolean
language sql set search_path = '' as $$
  with feita as (
    update public.execucoes
    set estado = p_decisao,
        proposta = case when p_mensagem is null then proposta
                        else jsonb_set(proposta, '{mensagem}', to_jsonb(p_mensagem)) end
    where id = p_id and sessao = p_sessao and not gravada and estado = 'aguardando'
      and p_decisao in ('aprovada', 'recusada')
    returning 1
  )
  select exists (select 1 from feita);
$$;

-- Devolve quanto resta depois deste uso, ou -1 se a cota do dia acabou.
create function public.consumir_uso(p_sessao uuid, p_tipo text, p_limite int) returns int
language sql set search_path = '' as $$
  with novo as (
    insert into public.usos as u (sessao, dia, tipo, usado)
    values (p_sessao, (now() at time zone 'America/Sao_Paulo')::date, p_tipo, 1)
    on conflict (sessao, dia, tipo) do update set usado = u.usado + 1 where u.usado < p_limite
    returning u.usado
  )
  select coalesce((select p_limite - usado from novo), -1);
$$;

alter table public.casos enable row level security;
alter table public.execucoes enable row level security;
alter table public.falsos_encerrados enable row level security;
alter table public.planos enable row level security;
alter table public.usos enable row level security;

revoke all on public.casos, public.execucoes, public.falsos_encerrados, public.planos, public.usos
  from anon, authenticated;
grant select, insert, update, delete
  on public.casos, public.execucoes, public.falsos_encerrados, public.planos, public.usos to service_role;

revoke execute on function public.registrar_passo(uuid, jsonb),
  public.decidir_execucao(uuid, uuid, text, text),
  public.consumir_uso(uuid, text, int) from public, anon, authenticated;
grant execute on function public.registrar_passo(uuid, jsonb),
  public.decidir_execucao(uuid, uuid, text, text),
  public.consumir_uso(uuid, text, int) to service_role;
