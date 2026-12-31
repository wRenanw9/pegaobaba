-- Cobranças avulsas (multas/penalidades) por jogador. Com cobrança em aberto e não liberada
-- pelo ADM, o jogador fica bloqueado: não confirma presença pelo app.

alter table public.jogadores add column if not exists cobrancas_json jsonb not null default '[]'::jsonb;

create or replace function public.confirmar_presenca(codigo text, vai boolean, convidados jsonb default '[]'::jsonb)
returns json language plpgsql volatile security definer set search_path = public as $$
declare jg record; pb date; lista jsonb; ant jsonb;
begin
  select j.id, j.user_id, j.tipo into jg from public.jogadores j
   where j.codigo_jogador is not null and j.codigo_jogador = upper(trim(confirmar_presenca.codigo));
  if jg.id is null then raise exception 'Código inválido'; end if;
  if jg.tipo is distinct from 'Mensalista' then raise exception 'Só mensalistas confirmam presença pelo app'; end if;
  if coalesce((select (to_jsonb(j2)->>'afastado')::boolean from public.jogadores j2 where j2.id = jg.id), false) then
    raise exception 'Você está afastado do baba. Fale com o organizador.'; end if;
  -- cobrança avulsa em aberto (não liberada pelo ADM) bloqueia a confirmação
  if (select exists (select 1 from jsonb_array_elements(case when jsonb_typeof(to_jsonb(j3)->'cobrancas_json') = 'array' then to_jsonb(j3)->'cobrancas_json' else '[]'::jsonb end) cb where coalesce((cb->>'pago')::boolean, false) = false and coalesce((cb->>'liberado')::boolean, false) = false) from public.jogadores j3 where j3.id = jg.id) and confirmar_presenca.vai then
    raise exception 'Você tem uma cobrança pendente. Veja na aba Financeiro e fale com o organizador.'; end if;
  pb := public._proximo_baba(jg.user_id);
  if pb is null then raise exception 'O organizador ainda não definiu o dia do baba'; end if;
  -- convidados já aprovados pelo ADM continuam aprovados (com nome, posição, nota e valor definidos por ele)
  select coalesce((select cc.convidados from public.confirmacoes cc where cc.jogador_id = jg.id and cc.data_baba = pb), '[]'::jsonb) into ant;
  -- até 5 convidados, nome com no máximo 40 letras, posição da lista, nota de 1 a 6 sugerida pelo sócio
  select coalesce(jsonb_agg(coalesce(
           (select e from jsonb_array_elements(case when jsonb_typeof(ant) = 'array' then ant else '[]'::jsonb end) e
             where e->>'aprovado' = 'true' and lower(trim(e->>'nome')) = lower(left(trim(s.g->>'nome'), 40)) limit 1),
           jsonb_build_object(
           'nome', left(trim(s.g->>'nome'), 40),
           'posicao', case when s.g->>'posicao' in ('Goleiro','Zagueiro','Lateral','Meia','Atacante') then s.g->>'posicao' else '' end,
           'nivel', case when s.g->>'nivel' in ('1','2','3','4','5','6') then s.g->>'nivel' else '' end))), '[]'::jsonb)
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

create or replace function public.perfil_jogador(codigo text)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'jogador', json_build_object('id', j.id, 'nome', j.nome, 'posicao', j.posicao, 'tipo', j.tipo, 'afastado', coalesce((to_jsonb(j)->>'afastado')::boolean, false),
                                 'bloqueado', exists (select 1 from jsonb_array_elements(case when jsonb_typeof(to_jsonb(j)->'cobrancas_json') = 'array' then to_jsonb(j)->'cobrancas_json' else '[]'::jsonb end) cb where coalesce((cb->>'pago')::boolean, false) = false and coalesce((cb->>'liberado')::boolean, false) = false)),
    'baba', json_build_object('nome', pr.nome_baba, 'escudo', pr.escudo_url),
    -- financeiro: só do próprio dono do código (ninguém mais recebe isso)
    'pagamento', json_build_object(
        'mensalidades', to_jsonb(j)->'pagamentos_json',
        'desde', to_jsonb(j)->>'created_at',
        'pix', to_jsonb(pr)->>'chave_pix',
        'valor_mensalidade', to_jsonb(pr)->'valor_padrao_mensalista',
        'valor_diaria', to_jsonb(pr)->'valor_padrao_convidado',
        'valor_combinado', to_jsonb(j)->'valor_combinado',
        'afastado_em', to_jsonb(j)->>'afastado_em',
        'cobrancas', coalesce(to_jsonb(j)->'cobrancas_json', '[]'::jsonb),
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
