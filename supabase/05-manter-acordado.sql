-- V4, passo 1: função "manter_acordado".
--
-- O plano grátis do Supabase PAUSA o projeto depois de uns 7 dias sem uso.
-- Um "despertador" no GitHub (.github/workflows/manter-supabase-acordado.yml)
-- chama esta função uma vez por dia, e isso já conta como uso do banco.
--
-- A função não lê nenhuma tabela: só devolve a hora do banco.
-- Por isso é seguro deixar qualquer um (até sem login) chamá-la.
--
-- Rode este arquivo UMA vez no SQL Editor do Supabase.

create or replace function public.manter_acordado()
returns timestamptz
language sql
stable
as $$
    select now();
$$;

grant execute on function public.manter_acordado() to anon, authenticated;
