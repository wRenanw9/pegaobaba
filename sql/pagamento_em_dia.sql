-- Pagador em Dia: data de cada pagamento de mensalidade e dia de vencimento do baba.
-- As estatísticas passam a trazer, por jogador, só a CONTAGEM de meses pagos em dia no ano.

alter table public.profiles add column if not exists dia_vencimento int;
alter table public.jogadores add column if not exists pagamentos_datas_json jsonb not null default '{}'::jsonb;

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
    'jogadores', coalesce((select json_agg(json_build_object('id', j.id, 'nome', j.nome, 'posicao', j.posicao, 'tipo', j.tipo, 'foto', to_jsonb(j)->>'foto',
                    -- meses do ano pagos até o vencimento (só a contagem; nada de valores)
                    'em_dia', (select count(*) from jsonb_each_text(case when jsonb_typeof(to_jsonb(j)->'pagamentos_datas_json') = 'object' then to_jsonb(j)->'pagamentos_datas_json' else '{}'::jsonb end) d
                                where d.key ~ '^\d{4}-\d{2}$' and left(d.key, 4) = to_char(now() at time zone 'America/Bahia', 'YYYY')
                                  and d.value ~ '^\d{4}-\d{2}-\d{2}$'
                                  and coalesce(to_jsonb(j)->'pagamentos_json'->>d.key, 'false') not in ('false', 'null', '0')
                                  and d.value::date <= (d.key || '-01')::date + (least(greatest(coalesce((to_jsonb(pf)->>'dia_vencimento')::int, 10), 1), 28) - 1))))
                  from public.jogadores j left join public.profiles pf on pf.id = j.user_id where j.user_id = dono), '[]'::json),
    -- campeão da semana (só enquanto tiver até 7 dias)
    'campeao', (select case when (to_jsonb(pr)->'campeao_json'->>'data') ~ '^\d{4}-\d{2}-\d{2}$'
                             and (to_jsonb(pr)->'campeao_json'->>'data')::date >= (now() at time zone 'America/Bahia')::date - 7
                            then to_jsonb(pr)->'campeao_json' end
                  from public.profiles pr where pr.id = dono)
  )
$$;
revoke all on function public._dados_estatisticas(uuid) from public, anon, authenticated;
