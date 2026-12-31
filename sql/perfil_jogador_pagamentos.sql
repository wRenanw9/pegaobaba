-- Atualiza perfil_jogador para incluir os pagamentos do próprio jogador e a chave PIX do baba.
-- Chave PIX de cada organizador (editada na aba Conta)
alter table public.profiles add column if not exists chave_pix text;

-- Perfil do jogador pelo código pessoal (só leitura)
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
