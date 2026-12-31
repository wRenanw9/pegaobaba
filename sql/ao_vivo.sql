-- Baba de hoje (ao vivo) no perfil do jogador, sem precisar do código do baba.
-- Devolve a rodada ativa do organizador do jogador (sorteada nas últimas 14 horas, pela data_sorteio),
-- só com nomes, posições, times e súmula (nada de notas ou dinheiro).
create or replace function public.baba_do_dia(codigo text)
returns json language sql stable security definer set search_path = public as $$
  with dono as (
    select j.user_id from public.jogadores j
     where j.codigo_jogador is not null and j.codigo_jogador = upper(trim(codigo)) limit 1
  ), p as (
    select pa.* from public.partidas pa, dono
     where pa.user_id = dono.user_id and pa.codigo_acesso is not null
       and pa.data_sorteio >= now() - interval '14 hours'
     order by pa.data_sorteio desc limit 1
  )
  select json_build_object(
    'id', p.id, 'data', p.data_sorteio, 'jogos', p.jogos_json,
    'times', (select coalesce(jsonb_agg(jsonb_build_object(
                 'id', t->'id', 'nome', t->>'nome', 'corBase', t->>'corBase',
                 'jogadores', (select coalesce(jsonb_agg(jsonb_build_object('id', x->'id', 'nome', x->>'nome', 'posicao', x->>'posicao', 'tipo', x->>'tipo', 'emCampo', x->'emCampo')), '[]'::jsonb)
                                 from jsonb_array_elements(case when jsonb_typeof(t->'jogadores') = 'array' then t->'jogadores' else '[]'::jsonb end) x),
                 'coringas', (select coalesce(jsonb_agg(jsonb_build_object('timeOriginalNome', c->>'timeOriginalNome',
                                 'jogador', jsonb_build_object('id', c->'jogador'->'id', 'nome', c->'jogador'->>'nome', 'posicao', c->'jogador'->>'posicao'))), '[]'::jsonb)
                                 from jsonb_array_elements(case when jsonb_typeof(t->'coringas') = 'array' then t->'coringas' else '[]'::jsonb end) c))), '[]'::jsonb)
                from jsonb_array_elements(case when jsonb_typeof(p.times_json::jsonb) = 'array' then p.times_json::jsonb else '[]'::jsonb end) t)
  ) from p;
$$;
revoke all on function public.baba_do_dia(text) from public;
grant execute on function public.baba_do_dia(text) to anon, authenticated;
