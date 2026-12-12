-- =====================================================================
-- RPG Manager · V4 · Etapa 2: contas de jogador
--
-- Como usar: SQL Editor → cole tudo → Run. Pode rodar de novo sem problema.
--
-- Como fica:
--   - O jogador que entra SEM conta (anônimo, "só assistir") continua
--     entrando direto pelo código, como na V3.
--   - O jogador COM conta (e-mail e senha) que digita o código vira um
--     PEDIDO ("pendente"). Só depois de o mestre aprovar ele vê a mesa.
--   - Ao aprovar, o mestre diz qual personagem é desse jogador.
--
-- O nome do jogador fica na própria conta (dados da conta, campo "nome"),
-- preenchido quando ele cria a conta. O e-mail nunca aparece para o mestre.
-- =====================================================================


-- ---------- 1) Situação e personagem de cada jogador ----------
-- As entradas que já existem ficam "aprovado" (era assim na V3).
alter table public.jogadores
    add column if not exists status text not null default 'aprovado';

alter table public.jogadores
    add column if not exists personagem text;      -- id do personagem dele (ex.: "nero")

do $$
begin
    alter table public.jogadores
        add constraint jogadores_status_check check (status in ('pendente', 'aprovado'));
exception
    when duplicate_object then null;               -- a regra já existia
end $$;


-- ---------- 2) Só quem foi aprovado vê a campanha ----------
create or replace function public.pode_ver(p_campanha uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
    select public.eh_dono(p_campanha)
        or exists (
            select 1 from jogadores
            where campanha_id = p_campanha
              and usuario = auth.uid()
              and status = 'aprovado'
        );
$$;


-- ---------- 3) Entrar com o código ----------
-- Sem conta (anônimo): entra direto, como antes.
-- Com conta: vira um pedido que o mestre aprova.
-- O próprio mestre digitando o código da campanha dele: não muda nada.
create or replace function public.entrar_com_codigo(p_codigo text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
    v_campanha uuid;
    v_anonimo  boolean := coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false);
begin
    if auth.uid() is null then
        raise exception 'Precisa estar conectado para entrar';
    end if;

    select id into v_campanha
    from campanhas
    where codigo = upper(trim(p_codigo));

    if v_campanha is null then
        raise exception 'Código não encontrado';
    end if;

    if not public.eh_dono(v_campanha) then
        insert into jogadores (campanha_id, usuario, status)
        values (v_campanha, auth.uid(), case when v_anonimo then 'aprovado' else 'pendente' end)
        on conflict do nothing;                    -- já tinha entrado/pedido: fica como está
    end if;

    return v_campanha;
end;
$$;


-- ---------- 4) "Minhas campanhas" do jogador ----------
-- Inclui as pendentes (o jogador ainda não pode ler a campanha, mas
-- precisa ver o nome dela com "aguardando o mestre").
create or replace function public.minhas_campanhas()
returns table (id uuid, nome text, imagem text, status text, personagem text)
language sql
stable
security definer
set search_path = public
as $$
    select c.id, c.nome, c.imagem, j.status, j.personagem
    from jogadores j
    join campanhas c on c.id = j.campanha_id
    where j.usuario = auth.uid()
    order by j.entrou_em desc;
$$;


-- ---------- 5) Lista de jogadores para o mestre ----------
-- Só o dono da campanha recebe a lista. Os anônimos ("só assistir")
-- não aparecem. Pedidos pendentes vêm primeiro.
create or replace function public.membros_da_campanha(p_campanha uuid)
returns table (usuario uuid, nome text, status text, personagem text, entrou_em timestamptz)
language sql
stable
security definer
set search_path = public
as $$
    select j.usuario,
           coalesce(nullif(trim(u.raw_user_meta_data ->> 'nome'), ''), 'Jogador sem nome'),
           j.status,
           j.personagem,
           j.entrou_em
    from jogadores j
    join auth.users u on u.id = j.usuario
    where j.campanha_id = p_campanha
      and public.eh_dono(p_campanha)
      and coalesce(u.is_anonymous, false) = false
    order by (j.status = 'pendente') desc, j.entrou_em;
$$;


-- ---------- 6) Mestre aprova (ou troca o personagem) ----------
create or replace function public.aprovar_jogador(p_campanha uuid, p_usuario uuid, p_personagem text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
    if not public.eh_dono(p_campanha) then
        raise exception 'Só o mestre da campanha pode aprovar';
    end if;

    update jogadores
    set status = 'aprovado',
        personagem = nullif(trim(p_personagem), '')
    where campanha_id = p_campanha and usuario = p_usuario;
end;
$$;

-- Recusar um pedido ou tirar um jogador = apagar a linha dele em
-- "jogadores" (a regra "sair ou tirar jogador" do 01 já permite).


-- ---------- 7) Permissões das funções ----------
revoke all on function public.minhas_campanhas()                        from public, anon;
revoke all on function public.membros_da_campanha(uuid)                 from public, anon;
revoke all on function public.aprovar_jogador(uuid, uuid, text)          from public, anon;

grant execute on function public.minhas_campanhas()                     to authenticated;
grant execute on function public.membros_da_campanha(uuid)              to authenticated;
grant execute on function public.aprovar_jogador(uuid, uuid, text)       to authenticated;


-- ---------- 8) Tempo real ----------
-- O mestre vê um pedido novo chegar na hora; o jogador vê na hora
-- quando foi aprovado. As regras de leitura de "jogadores" continuam
-- valendo: cada um só é avisado do que pode ver.
do $$
begin
    alter publication supabase_realtime add table public.jogadores;
exception
    when duplicate_object then null;               -- já estava ligado
end $$;
