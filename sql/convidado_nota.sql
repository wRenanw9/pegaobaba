-- Sócio pode sugerir a nota do convidado (o ADM confere ao aprovar).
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
