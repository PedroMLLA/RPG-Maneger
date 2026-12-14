-- =====================================================================
-- RPG Manager · V4 · Meu personagem
--
-- Como usar: SQL Editor → cole tudo → Run. Pode rodar de novo sem problema.
-- (Precisa do 06-contas-jogador.sql antes.)
--
-- Como fica:
--   - O jogador escolhe o personagem UMA vez. Depois disso, só o mestre
--     troca (no Painel do Mestre). Vale para quem tem conta e para quem
--     entrou só com o código.
--   - O jogador pode arrastar o PRÓPRIO token no mapa. Só a posição dele
--     muda; o resto da batalha continua só do mestre.
-- =====================================================================


-- ---------- 1) Escolher o meu personagem (só uma vez) ----------
-- Devolve o personagem que vale. Se o jogador já tinha um, devolve o
-- que já estava (não troca).
create or replace function public.escolher_meu_personagem(p_campanha uuid, p_personagem text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
    v_personagem text;
begin
    -- Só aliados que existem na campanha (inimigo não vale)
    if not exists (
        select 1 from dados_campanha
        where campanha_id = p_campanha
          and tipo = 'personagens'
          and valor ? p_personagem
          and coalesce(valor -> p_personagem ->> 'tipo', 'player') <> 'inimigo'
    ) then
        raise exception 'Esse personagem não existe nesta campanha';
    end if;

    update jogadores
    set personagem = p_personagem
    where campanha_id = p_campanha
      and usuario = auth.uid()
      and status = 'aprovado'
      and personagem is null                   -- já escolheu? não troca
    returning personagem into v_personagem;

    if v_personagem is null then
        select personagem into v_personagem
        from jogadores
        where campanha_id = p_campanha and usuario = auth.uid();
    end if;

    return v_personagem;
end;
$$;


-- ---------- 2) Mover o meu token ----------
-- Muda só o x/y do token do personagem deste jogador, dentro da batalha.
-- Se o token não está no mapa, não faz nada.
create or replace function public.mover_meu_token(p_campanha uuid, p_x numeric, p_y numeric)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
    v_personagem text;
begin
    select personagem into v_personagem
    from jogadores
    where campanha_id = p_campanha
      and usuario = auth.uid()
      and status = 'aprovado';

    if v_personagem is null then
        raise exception 'Você ainda não tem personagem nesta campanha';
    end if;

    update dados_campanha
    set valor = jsonb_set(
                    jsonb_set(valor, array['tokens', v_personagem, 'x'], to_jsonb(round(p_x, 1))),
                    array['tokens', v_personagem, 'y'], to_jsonb(round(p_y, 1))
                ),
        atualizado_em = now()
    where campanha_id = p_campanha
      and tipo = 'batalha'
      and valor -> 'tokens' ? v_personagem;
end;
$$;


-- ---------- 3) Lista do mestre: agora com quem entrou sem conta ----------
-- Quem entrou só com o código aparece se já escolheu um personagem
-- (assim o mestre pode trocar). Quem só assiste continua de fora.
create or replace function public.membros_da_campanha(p_campanha uuid)
returns table (usuario uuid, nome text, status text, personagem text, entrou_em timestamptz)
language sql
stable
security definer
set search_path = public
as $$
    select j.usuario,
           case
               when coalesce(u.is_anonymous, false) then 'Jogador sem conta'
               else coalesce(nullif(trim(u.raw_user_meta_data ->> 'nome'), ''), 'Jogador sem nome')
           end,
           j.status,
           j.personagem,
           j.entrou_em
    from jogadores j
    join auth.users u on u.id = j.usuario
    where j.campanha_id = p_campanha
      and public.eh_dono(p_campanha)
      and (coalesce(u.is_anonymous, false) = false or j.personagem is not null)
    order by (j.status = 'pendente') desc, j.entrou_em;
$$;


-- ---------- 4) Permissões ----------
revoke all on function public.escolher_meu_personagem(uuid, text)   from public, anon;
revoke all on function public.mover_meu_token(uuid, numeric, numeric) from public, anon;

grant execute on function public.escolher_meu_personagem(uuid, text)   to authenticated;
grant execute on function public.mover_meu_token(uuid, numeric, numeric) to authenticated;
