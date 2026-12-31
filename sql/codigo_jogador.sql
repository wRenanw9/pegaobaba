-- Código pessoal de cada jogador + perfil só para leitura.
-- Rode este arquivo inteiro uma vez no SQL Editor do Supabase.
-- Ele também reescreve estatisticas_baba (mesmo resultado de antes).

-- 1) Coluna com o código pessoal (6 caracteres), gerado sozinho
alter table public.jogadores add column if not exists codigo_jogador text;
alter table public.profiles add column if not exists chave_pix text;
create unique index if not exists jogadores_codigo_jogador_key on public.jogadores (codigo_jogador);

create or replace function public.gerar_codigo_jogador()
returns text language plpgsql volatile set search_path = public as $$
declare c text;
begin
  loop
    c := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    exit when not exists (select 1 from public.jogadores where codigo_jogador = c);
  end loop;
  return c;
end $$;

create or replace function public.trg_codigo_jogador()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.codigo_jogador is null then new.codigo_jogador := public.gerar_codigo_jogador(); end if;
  return new;
end $$;

drop trigger if exists codigo_jogador_auto on public.jogadores;
create trigger codigo_jogador_auto before insert on public.jogadores
  for each row execute function public.trg_codigo_jogador();

-- jogadores que já existem ganham o código agora (um por vez, sem repetir)
do $$ declare r record;
begin
  for r in select id from public.jogadores where codigo_jogador is null loop
    update public.jogadores set codigo_jogador = public.gerar_codigo_jogador() where id = r.id;
  end loop;
end $$;

-- 2) Dados do histórico de um organizador (uso interno; só nomes, posições, súmulas,
--    escalações e presenças — nunca notas, pagamentos ou caixa)
create or replace function public._dados_estatisticas(dono uuid)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'partidas', coalesce((select json_agg(json_build_object(
                    'id', p.id, 'data', p.data_sorteio, 'jogos', p.jogos_json,
                    -- escalação do dia: só nome, tipo e posição (nada de notas, mesmo em partidas antigas)
                    'escalacao', (select coalesce(json_agg(json_build_object('nome', j->>'nome', 'tipo', j->>'tipo', 'posicao', j->>'posicao')), '[]'::json)
                                    from (select jsonb_array_elements(case when jsonb_typeof(t.v->'jogadores') = 'array' then t.v->'jogadores' else '[]'::jsonb end) as j
                                            from jsonb_array_elements(case when jsonb_typeof(p.times_json::jsonb) = 'array' then p.times_json::jsonb else '[]'::jsonb end) as t(v)
                                          union all
                                          select r.v from jsonb_array_elements(case when jsonb_typeof(p.reservas_json::jsonb) = 'array' then p.reservas_json::jsonb else '[]'::jsonb end) as r(v)) x)
                  ) order by p.id)
                  from public.partidas p where p.user_id = dono), '[]'::json),
    'presencas', coalesce((select json_agg(json_build_object('p', pr.partida_id, 'j', pr.jogador_id))
                  from public.presencas pr join public.partidas p on p.id = pr.partida_id
                 where p.user_id = dono), '[]'::json),
    'jogadores', coalesce((select json_agg(json_build_object('id', j.id, 'nome', j.nome, 'posicao', j.posicao, 'tipo', j.tipo))
                  from public.jogadores j where j.user_id = dono), '[]'::json)
  )
$$;
revoke all on function public._dados_estatisticas(uuid) from public, anon, authenticated;

-- 3) Ranking para quem entra com o código do baba
create or replace function public.estatisticas_baba(codigo text)
returns json language sql stable security definer set search_path = public as $$
  select public._dados_estatisticas(p.user_id) from public.partidas p
   where p.codigo_acesso is not null and p.codigo_acesso = upper(trim(codigo))
   limit 1;
$$;
revoke all on function public.estatisticas_baba(text) from public;
grant execute on function public.estatisticas_baba(text) to anon, authenticated;

-- 4) Perfil do jogador pelo código pessoal (só leitura)
create or replace function public.perfil_jogador(codigo text)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'jogador', json_build_object('id', j.id, 'nome', j.nome, 'posicao', j.posicao, 'tipo', j.tipo),
    'baba', json_build_object('nome', pr.nome_baba, 'escudo', pr.escudo_url),
    -- pagamentos: só do próprio dono do código (ninguém mais recebe isso)
    'pagamento', json_build_object(
        'mensalidades', to_jsonb(j)->'pagamentos_json',
        'desde', to_jsonb(j)->>'created_at',
        'pix', to_jsonb(pr)->>'chave_pix',
        'valor_mensalidade', to_jsonb(pr)->'valor_padrao_mensalista',
        'valor_diaria', to_jsonb(pr)->'valor_padrao_convidado',
        'diarias', (select coalesce(json_agg(json_build_object('data', e->>'data', 'valor', e->'valor') order by e->>'data'), '[]'::json)
                      from jsonb_array_elements(case when jsonb_typeof(to_jsonb(pr)->'despesas_mensais_json') = 'array' then to_jsonb(pr)->'despesas_mensais_json' else '[]'::jsonb end) e
                     where e->>'categoria' = 'diaria' and e->>'jogador_id' = j.id::text)),
    'dados', public._dados_estatisticas(j.user_id))
  from public.jogadores j left join public.profiles pr on pr.id = j.user_id
  where j.codigo_jogador is not null and j.codigo_jogador = upper(trim(codigo))
  limit 1;
$$;
revoke all on function public.perfil_jogador(text) from public;
grant execute on function public.perfil_jogador(text) to anon, authenticated;
