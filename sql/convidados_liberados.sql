-- Presença do jogador: mostra a todos os convidados LIBERADOS pelo ADM (nome e quem convidou).
-- A contagem de convidados na lista de confirmados passa a contar só os liberados.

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
        'valor_combinado', to_jsonb(j)->'valor_combinado',
        'diarias', (select coalesce(json_agg(json_build_object('data', e->>'data', 'valor', e->'valor') order by e->>'data'), '[]'::json)
                      from jsonb_array_elements(case when jsonb_typeof(to_jsonb(pr)->'despesas_mensais_json') = 'array' then to_jsonb(pr)->'despesas_mensais_json' else '[]'::jsonb end) e
                     where e->>'categoria' = 'diaria' and e->>'jogador_id' = j.id::text),
        -- convidados que ele levou neste ano (babas que já aconteceram) e as diárias pagas deles
        -- só convidados aprovados pelo ADM, com o valor de diária definido na aprovação
        'convidados_levados', (select coalesce(json_agg(json_build_object('data', c.data_baba, 'nome', g->>'nome', 'valor', g->'valor') order by c.data_baba), '[]'::json)
                                 from public.confirmacoes c, jsonb_array_elements(c.convidados) g
                                where c.jogador_id = j.id and c.vai and g->>'aprovado' = 'true'
                                  and c.data_baba <= (now() at time zone 'America/Bahia')::date
                                  and c.data_baba >= date_trunc('year', (now() at time zone 'America/Bahia'))::date),
        'diarias_convidados', (select coalesce(json_agg(json_build_object('data', e->>'data', 'nome', e->>'jogador_nome', 'valor', e->'valor') order by e->>'data'), '[]'::json)
                                 from jsonb_array_elements(case when jsonb_typeof(to_jsonb(pr)->'despesas_mensais_json') = 'array' then to_jsonb(pr)->'despesas_mensais_json' else '[]'::jsonb end) e
                                where e->>'categoria' = 'diaria' and e->>'responsavel_id' = j.id::text)),
    -- presença no próximo baba
    'presenca', (select json_build_object(
                    'data', x.pb, 'horario', to_jsonb(pr)->>'horario_baba',
                    'vai', c.vai, 'convidados', coalesce(c.convidados, '[]'::jsonb),
                    'confirmados', (select coalesce(json_agg(json_build_object('nome', jj.nome,
                                        'convidados', (select count(*) from jsonb_array_elements(cc.convidados) g where g->>'aprovado' = 'true')) order by cc.atualizado_em), '[]'::json)
                                      from public.confirmacoes cc join public.jogadores jj on jj.id = cc.jogador_id
                                     where cc.user_id = j.user_id and cc.data_baba = x.pb and cc.vai),
                    -- convidados já liberados pelo ADM (só nome e quem convidou; nada de nota ou valor)
                    'convidados_confirmados', (select coalesce(json_agg(json_build_object('nome', g->>'nome', 'de', jj.nome) order by cc.atualizado_em), '[]'::json)
                                      from public.confirmacoes cc join public.jogadores jj on jj.id = cc.jogador_id,
                                           jsonb_array_elements(cc.convidados) g
                                     where cc.user_id = j.user_id and cc.data_baba = x.pb and cc.vai and g->>'aprovado' = 'true'))
                   from (select public._proximo_baba(j.user_id) as pb) x
                   left join public.confirmacoes c on c.jogador_id = j.id and c.data_baba = x.pb),
    'dados', public._dados_estatisticas(j.user_id))
  from public.jogadores j left join public.profiles pr on pr.id = j.user_id
  where j.codigo_jogador is not null and j.codigo_jogador = upper(trim(codigo))
  limit 1;
$$;
revoke all on function public.perfil_jogador(text) from public;
grant execute on function public.perfil_jogador(text) to anon, authenticated;
