-- ADM confirma presença de sócios pela lista do próximo baba (o jogador continua podendo mudar pelo app).
drop policy if exists "Organizador marca presença" on public.confirmacoes;
create policy "Organizador marca presença" on public.confirmacoes for insert to authenticated
  with check (auth.uid() = user_id
              and exists (select 1 from public.jogadores j where j.id = jogador_id and j.user_id = auth.uid()));
