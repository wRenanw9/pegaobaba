-- Foto do jogador: guardada pequena (200x200, JPEG) na própria tabela de jogadores.
-- O ADM troca pela página do jogador; o jogador troca pelo perfil pessoal (código).
alter table public.jogadores add column if not exists foto text;

-- histórico (ranking e cartas) passa a levar a foto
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
    'jogadores', coalesce((select json_agg(json_build_object('id', j.id, 'nome', j.nome, 'posicao', j.posicao, 'tipo', j.tipo, 'foto', to_jsonb(j)->>'foto'))
                  from public.jogadores j where j.user_id = dono), '[]'::json)
  )
$$;
revoke all on function public._dados_estatisticas(uuid) from public, anon, authenticated;

-- jogador troca (ou remove) a própria foto pelo código pessoal
create or replace function public.definir_foto(codigo text, foto text)
returns boolean language plpgsql volatile security definer set search_path = public as $$
begin
  if foto is not null and (foto !~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$' or length(foto) > 200000) then
    raise exception 'Imagem inválida';
  end if;
  update public.jogadores set foto = definir_foto.foto
   where codigo_jogador is not null and codigo_jogador = upper(trim(definir_foto.codigo));
  if not found then raise exception 'Código inválido'; end if;
  return true;
end $$;
revoke all on function public.definir_foto(text, text) from public;
grant execute on function public.definir_foto(text, text) to anon, authenticated;
