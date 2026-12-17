-- =====================================================================
-- RPG Manager · V4 · Chat da campanha
--
-- Como usar: SQL Editor → cole tudo → Run. Pode rodar de novo sem problema.
-- (Precisa do 06-contas-jogador.sql antes.)
--
-- Como fica:
--   - Mensagem para o GRUPO (para = null): todo mundo da campanha lê,
--     inclusive o mestre.
--   - Mensagem PARTICULAR (para = alguém): só quem mandou e quem recebeu
--     leem. Nem o mestre vê a conversa particular de dois jogadores.
--   - Quem fala: o mestre ("Mestre") e os jogadores aprovados, com o nome
--     do personagem (ou o nome da conta, se ainda não escolheu um).
--     Quem entrou sem conta e só assiste lê o grupo, mas não fala.
--   - O nome de quem manda é o banco que preenche: ninguém finge ser outro.
-- =====================================================================


-- ---------- 1) A tabela ----------
create table if not exists public.mensagens (
    id           bigint generated always as identity primary key,
    campanha_id  uuid not null references public.campanhas(id) on delete cascade,
    autor        uuid not null references auth.users(id) on delete cascade,
    autor_nome   text not null,
    para         uuid references auth.users(id) on delete cascade,   -- null = grupo
    texto        text not null check (char_length(texto) between 1 and 500),
    criado_em    timestamptz not null default now()
);

create index if not exists mensagens_campanha_criado
    on public.mensagens (campanha_id, criado_em desc);

alter table public.mensagens enable row level security;

-- Ler: quem é da campanha lê o grupo e as particulares DELE.
-- Gravar: só pela função enviar_mensagem (não há regra de insert).
drop policy if exists "ler mensagens" on public.mensagens;
create policy "ler mensagens" on public.mensagens
    for select to authenticated
    using (
        public.pode_ver(campanha_id)
        and (para is null or autor = auth.uid() or para = auth.uid())
    );


-- ---------- 2) O nome de alguém no chat (null = não fala no chat) ----------
create or replace function public.nome_no_chat(p_campanha uuid, p_usuario uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
    select case
        when exists (select 1 from campanhas where id = p_campanha and dono = p_usuario)
            then 'Mestre'
        else (
            select coalesce(
                nullif(trim(d.valor -> j.personagem ->> 'nome'), ''),
                case when coalesce(u.is_anonymous, false) then null
                     else nullif(trim(u.raw_user_meta_data ->> 'nome'), '') end
            )
            from jogadores j
            join auth.users u on u.id = j.usuario
            left join dados_campanha d
                   on d.campanha_id = j.campanha_id and d.tipo = 'personagens'
            where j.campanha_id = p_campanha
              and j.usuario = p_usuario
              and j.status = 'aprovado'
        )
    end;
$$;


-- ---------- 3) Com quem posso falar ----------
create or replace function public.contatos_do_chat(p_campanha uuid)
returns table (usuario uuid, nome text)
language sql
stable
security definer
set search_path = public
as $$
    select pessoas.usuario, public.nome_no_chat(p_campanha, pessoas.usuario)
    from (
        select dono as usuario from campanhas where id = p_campanha
        union
        select j.usuario from jogadores j
        where j.campanha_id = p_campanha and j.status = 'aprovado'
    ) as pessoas
    where public.pode_ver(p_campanha)
      and pessoas.usuario <> auth.uid()
      and public.nome_no_chat(p_campanha, pessoas.usuario) is not null
    order by 2;
$$;


-- ---------- 4) Mandar uma mensagem ----------
create or replace function public.enviar_mensagem(p_campanha uuid, p_para uuid, p_texto text)
returns public.mensagens
language plpgsql
security definer
set search_path = public
as $$
declare
    v_nome  text := public.nome_no_chat(p_campanha, auth.uid());
    v_texto text := trim(coalesce(p_texto, ''));
    v_linha public.mensagens;
begin
    if v_nome is null then
        raise exception 'Escolha um personagem para usar o chat';
    end if;

    if v_texto = '' or char_length(v_texto) > 500 then
        raise exception 'A mensagem precisa ter de 1 a 500 letras';
    end if;

    if p_para is not null and (p_para = auth.uid() or public.nome_no_chat(p_campanha, p_para) is null) then
        raise exception 'Essa pessoa não está na campanha';
    end if;

    insert into mensagens (campanha_id, autor, autor_nome, para, texto)
    values (p_campanha, auth.uid(), v_nome, p_para, v_texto)
    returning * into v_linha;

    return v_linha;
end;
$$;


-- ---------- 5) Permissões ----------
revoke all on table public.mensagens from anon;
grant select on table public.mensagens to authenticated;

revoke all on function public.nome_no_chat(uuid, uuid) from public, anon, authenticated;
revoke all on function public.contatos_do_chat(uuid) from public, anon;
revoke all on function public.enviar_mensagem(uuid, uuid, text) from public, anon;

grant execute on function public.contatos_do_chat(uuid) to authenticated;
grant execute on function public.enviar_mensagem(uuid, uuid, text) to authenticated;


-- ---------- 6) Tempo real: mensagem nova chega na hora ----------
-- (O Supabase confere a regra "ler mensagens" para cada pessoa: a
-- particular só chega para quem pode ler.)
do $$
begin
    alter publication supabase_realtime add table public.mensagens;
exception
    when duplicate_object then null;   -- já estava ligado
end $$;
