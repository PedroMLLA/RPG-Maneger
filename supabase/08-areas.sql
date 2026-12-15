-- =====================================================================
-- RPG Manager · V4 · Área de poder (círculo, cone e linha no mapa)
--
-- Como usar: SQL Editor → cole tudo → Run. Pode rodar de novo sem problema.
-- (Precisa do 06-contas-jogador.sql antes.)
--
-- Como fica:
--   - O tipo "areas" guarda todas as áreas da campanha num objeto só:
--       { idDaArea: { forma, x, y, tamanho, angulo, dono } }
--     "dono" é o id do personagem de quem criou ("" = o mestre).
--   - O jogador aprovado e com personagem cria, muda e apaga as DELE
--     (no máximo 5). O mestre muda e apaga qualquer uma.
--   - Cada função mexe em UMA área por vez. Assim, se duas pessoas
--     mexerem ao mesmo tempo, uma não apaga o que a outra fez.
-- =====================================================================


-- ---------- 1) A tabela aceita o tipo "areas" ----------
alter table public.dados_campanha
    drop constraint if exists dados_campanha_tipo_check;

alter table public.dados_campanha
    add constraint dados_campanha_tipo_check
    check (tipo in ('personagens', 'batalha', 'mapa', 'imagens', 'anuncio', 'nevoa', 'areas'));


-- ---------- 2) Quem está pedindo? ----------
-- "" = o mestre; o id do personagem = um jogador; null = ninguém que possa
create or replace function public.dono_das_minhas_areas(p_campanha uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
    select case
        when public.eh_dono(p_campanha) then ''
        else (
            select personagem from jogadores
            where campanha_id = p_campanha
              and usuario = auth.uid()
              and status = 'aprovado'
        )
    end;
$$;


-- ---------- 3) Criar ou mudar uma área ----------
create or replace function public.salvar_area(
    p_campanha uuid,
    p_id       text,
    p_forma    text,
    p_x        numeric,
    p_y        numeric,
    p_tamanho  numeric,
    p_angulo   numeric
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
    v_dono   text := public.dono_das_minhas_areas(p_campanha);
    v_areas  jsonb;
    v_antiga jsonb;
begin
    if v_dono is null then
        raise exception 'Você ainda não tem personagem nesta campanha';
    end if;

    if p_forma not in ('circulo', 'cone', 'linha') or p_id !~ '^[a-z0-9-]{1,40}$' then
        raise exception 'Área inválida';
    end if;

    -- Garante que a linha existe e a TRAVA até o fim da função ("for
    -- update"): outro pedido ao mesmo tempo espera a vez dele.
    insert into dados_campanha (campanha_id, tipo, valor)
    values (p_campanha, 'areas', '{}'::jsonb)
    on conflict (campanha_id, tipo) do nothing;

    select coalesce(valor, '{}'::jsonb) into v_areas
    from dados_campanha
    where campanha_id = p_campanha and tipo = 'areas'
    for update;

    v_antiga := v_areas -> p_id;

    if v_antiga is not null then
        if v_dono <> '' and v_antiga ->> 'dono' <> v_dono then
            raise exception 'Essa área é de outra pessoa';
        end if;

        -- O mestre mexeu na área de um jogador: ela continua do jogador
        v_dono := v_antiga ->> 'dono';

    elsif v_dono <> '' and (
        select count(*) from jsonb_each(v_areas) as a
        where a.value ->> 'dono' = v_dono
    ) >= 5 then
        raise exception 'Você já tem 5 áreas no mapa';
    end if;

    update dados_campanha
    set valor = v_areas || jsonb_build_object(p_id, jsonb_build_object(
            'forma',   p_forma,
            'x',       round(p_x, 1),
            'y',       round(p_y, 1),
            'tamanho', least(greatest(round(p_tamanho), 50), 3000),
            'angulo',  round(p_angulo, 1),
            'dono',    v_dono
        )),
        atualizado_em = now()
    where campanha_id = p_campanha and tipo = 'areas';
end;
$$;


-- ---------- 4) Apagar uma área (ou todas, se p_id for null: só o mestre) ----------
create or replace function public.apagar_area(p_campanha uuid, p_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
    v_dono text := public.dono_das_minhas_areas(p_campanha);
begin
    if v_dono is null or (p_id is null and v_dono <> '') then
        raise exception 'Você não pode apagar isso';
    end if;

    update dados_campanha
    set valor = case when p_id is null then '{}'::jsonb else valor - p_id end,
        atualizado_em = now()
    where campanha_id = p_campanha
      and tipo = 'areas'
      and (v_dono = '' or valor -> p_id ->> 'dono' = v_dono);
end;
$$;


-- ---------- 5) Permissões ----------
revoke all on function public.dono_das_minhas_areas(uuid) from public, anon, authenticated;
revoke all on function public.salvar_area(uuid, text, text, numeric, numeric, numeric, numeric) from public, anon;
revoke all on function public.apagar_area(uuid, text) from public, anon;

grant execute on function public.salvar_area(uuid, text, text, numeric, numeric, numeric, numeric) to authenticated;
grant execute on function public.apagar_area(uuid, text) to authenticated;
