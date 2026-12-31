-- Confirmação de presença pelo perfil do jogador + convidados do sócio + financeiro.
-- Rode este arquivo inteiro uma vez no SQL Editor do Supabase (pode rodar de novo sem problema).

-- 1) Dia e horário do baba (aba Conta) e "quem trouxe" o convidado
alter table public.profiles  add column if not exists dia_baba smallint;      -- 0 = domingo ... 6 = sábado
alter table public.profiles  add column if not exists horario_baba text;      -- ex.: 20:00
alter table public.profiles  add column if not exists chave_pix text;
alter table public.jogadores add column if not exists responsavel_id uuid references public.jogadores(id) on delete set null;

-- 2) Confirmações (uma por jogador por baba)
create table if not exists public.confirmacoes (
  id bigserial primary key,
  user_id uuid not null,                                   -- organizador
  jogador_id uuid not null references public.jogadores(id) on delete cascade,
  data_baba date not null,
  vai boolean not null,
  convidados jsonb not null default '[]'::jsonb,           -- [{nome, posicao}]
  atualizado_em timestamptz not null default now(),
  unique (jogador_id, data_baba)
);
alter table public.confirmacoes enable row level security;
drop policy if exists "Organizador lê as confirmações" on public.confirmacoes;
create policy "Organizador lê as confirmações" on public.confirmacoes for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Organizador ajusta as confirmações" on public.confirmacoes;
create policy "Organizador ajusta as confirmações" on public.confirmacoes for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Organizador apaga as confirmações" on public.confirmacoes;
create policy "Organizador apaga as confirmações" on public.confirmacoes for delete to authenticated using (auth.uid() = user_id);
-- (jogadores só gravam pela função confirmar_presenca, abaixo)

-- 3) Data do próximo baba (hoje conta, se hoje for o dia)
create or replace function public._proximo_baba(dono uuid)
returns date language sql stable security definer set search_path = public as $$
  select case when pr.dia_baba is null then null
              else d + ((pr.dia_baba - extract(dow from d)::int + 7) % 7) end
    from public.profiles pr, (select (now() at time zone 'America/Bahia')::date as d) h
   where pr.id = dono;
$$;
revoke all on function public._proximo_baba(uuid) from public, anon, authenticated;

-- 4) Jogador confirma (ou desmarca) e informa os convidados dele
create or replace function public.confirmar_presenca(codigo text, vai boolean, convidados jsonb default '[]'::jsonb)
returns json language plpgsql volatile security definer set search_path = public as $$
declare jg record; pb date; lista jsonb;
begin
  select j.id, j.user_id, j.tipo into jg from public.jogadores j
   where j.codigo_jogador is not null and j.codigo_jogador = upper(trim(confirmar_presenca.codigo));
  if jg.id is null then raise exception 'Código inválido'; end if;
  if jg.tipo is distinct from 'Mensalista' then raise exception 'Só mensalistas confirmam presença pelo app'; end if;
  pb := public._proximo_baba(jg.user_id);
  if pb is null then raise exception 'O organizador ainda não definiu o dia do baba'; end if;
  -- até 5 convidados, nome com no máximo 40 letras, posição da lista, nota de 1 a 6 sugerida pelo sócio
  select coalesce(jsonb_agg(jsonb_build_object(
           'nome', left(trim(s.g->>'nome'), 40),
           'posicao', case when s.g->>'posicao' in ('Goleiro','Zagueiro','Lateral','Meia','Atacante') then s.g->>'posicao' else '' end,
           'nivel', case when s.g->>'nivel' in ('1','2','3','4','5','6') then s.g->>'nivel' else '' end)), '[]'::jsonb)
    into lista
    from (select x.g from jsonb_array_elements(case when confirmar_presenca.vai and jsonb_typeof(confirmar_presenca.convidados) = 'array'
                                                    then confirmar_presenca.convidados else '[]'::jsonb end) as x(g)
           where length(trim(coalesce(x.g->>'nome', ''))) > 0 limit 5) s;
  insert into public.confirmacoes as c (user_id, jogador_id, data_baba, vai, convidados, atualizado_em)
  values (jg.user_id, jg.id, pb, confirmar_presenca.vai, lista, now())
  on conflict (jogador_id, data_baba) do update set vai = excluded.vai, convidados = excluded.convidados, atualizado_em = now();
  return json_build_object('data', pb, 'vai', confirmar_presenca.vai, 'convidados', lista);
end $$;
revoke all on function public.confirmar_presenca(text, boolean, jsonb) from public;
grant execute on function public.confirmar_presenca(text, boolean, jsonb) to anon, authenticated;

-- 5) Perfil do jogador pelo código pessoal (só leitura): números, financeiro e presença
create or replace function public.perfil_jogador(codigo text)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'jogador', json_build_object('id', j.id, 'nome', j.nome, 'posicao', j.posicao, 'tipo', j.tipo),
    'baba', json_build_object('nome', pr.nome_baba, 'escudo', pr.escudo_url),
    -- financeiro: só do próprio dono do código (ninguém mais recebe isso)
    'pagamento', json_build_object(
        'mensalidades', to_jsonb(j)->'pagamentos_json',
        'desde', to_jsonb(j)->>'created_at',
        'pix', to_jsonb(pr)->>'chave_pix',
        'valor_mensalidade', to_jsonb(pr)->'valor_padrao_mensalista',
        'valor_diaria', to_jsonb(pr)->'valor_padrao_convidado',
        'diarias', (select coalesce(json_agg(json_build_object('data', e->>'data', 'valor', e->'valor') order by e->>'data'), '[]'::json)
                      from jsonb_array_elements(case when jsonb_typeof(to_jsonb(pr)->'despesas_mensais_json') = 'array' then to_jsonb(pr)->'despesas_mensais_json' else '[]'::jsonb end) e
                     where e->>'categoria' = 'diaria' and e->>'jogador_id' = j.id::text),
        -- convidados que ele levou neste ano (babas que já aconteceram) e as diárias pagas deles
        'convidados_levados', (select coalesce(json_agg(json_build_object('data', c.data_baba, 'nome', g->>'nome') order by c.data_baba), '[]'::json)
                                 from public.confirmacoes c, jsonb_array_elements(c.convidados) g
                                where c.jogador_id = j.id and c.vai
                                  and c.data_baba <= (now() at time zone 'America/Bahia')::date
                                  and c.data_baba >= date_trunc('year', (now() at time zone 'America/Bahia'))::date),
        'diarias_convidados', (select coalesce(json_agg(json_build_object('data', e->>'data', 'nome', e->>'jogador_nome', 'valor', e->'valor') order by e->>'data'), '[]'::json)
                                 from jsonb_array_elements(case when jsonb_typeof(to_jsonb(pr)->'despesas_mensais_json') = 'array' then to_jsonb(pr)->'despesas_mensais_json' else '[]'::jsonb end) e
                                where e->>'categoria' = 'diaria' and e->>'responsavel_id' = j.id::text)),
    -- presença no próximo baba
    'presenca', (select json_build_object(
                    'data', x.pb, 'horario', to_jsonb(pr)->>'horario_baba',
                    'vai', c.vai, 'convidados', coalesce(c.convidados, '[]'::jsonb),
                    'confirmados', (select coalesce(json_agg(json_build_object('nome', jj.nome, 'convidados', jsonb_array_length(cc.convidados)) order by cc.atualizado_em), '[]'::json)
                                      from public.confirmacoes cc join public.jogadores jj on jj.id = cc.jogador_id
                                     where cc.user_id = j.user_id and cc.data_baba = x.pb and cc.vai))
                   from (select public._proximo_baba(j.user_id) as pb) x
                   left join public.confirmacoes c on c.jogador_id = j.id and c.data_baba = x.pb),
    'dados', public._dados_estatisticas(j.user_id))
  from public.jogadores j left join public.profiles pr on pr.id = j.user_id
  where j.codigo_jogador is not null and j.codigo_jogador = upper(trim(codigo))
  limit 1;
$$;
revoke all on function public.perfil_jogador(text) from public;
grant execute on function public.perfil_jogador(text) to anon, authenticated;
