-- Ranking e página do jogador para quem entra pelo código do baba.
-- Entrega só nomes, posições, súmulas (gols, assistências, cartões), escalações e presenças
-- do organizador dono do código ativo. Nunca notas, pagamentos ou caixa.
create or replace function public.estatisticas_baba(codigo text)
returns json language sql stable security definer set search_path = public as $$
  with dono as (
    select user_id from public.partidas
     where codigo_acesso is not null and codigo_acesso = upper(trim(codigo))
     limit 1
  )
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
                  from public.partidas p where p.user_id = (select user_id from dono)), '[]'::json),
    'presencas', coalesce((select json_agg(json_build_object('p', pr.partida_id, 'j', pr.jogador_id))
                  from public.presencas pr join public.partidas p on p.id = pr.partida_id
                 where p.user_id = (select user_id from dono)), '[]'::json),
    'jogadores', coalesce((select json_agg(json_build_object('id', j.id, 'nome', j.nome, 'posicao', j.posicao, 'tipo', j.tipo))
                  from public.jogadores j where j.user_id = (select user_id from dono)), '[]'::json)
  )
  where exists (select 1 from dono);
$$;

revoke all on function public.estatisticas_baba(text) from public;
grant execute on function public.estatisticas_baba(text) to anon, authenticated;
