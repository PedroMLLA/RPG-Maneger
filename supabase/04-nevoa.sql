-- =====================================================================
-- RPG Manager · Passo 4: névoa no mapa
--
-- A tabela "dados_campanha" só aceita alguns tipos de dado (personagens,
-- batalha, mapa...). Este arquivo acrescenta o tipo "nevoa": o que o
-- mestre já revelou do mapa.
--
-- Como usar: SQL Editor → cole tudo → Run. Pode rodar de novo.
-- As regras de quem lê e quem grava continuam as mesmas: o mestre grava,
-- os jogadores da campanha só leem.
-- =====================================================================

alter table public.dados_campanha
    drop constraint if exists dados_campanha_tipo_check;

alter table public.dados_campanha
    add constraint dados_campanha_tipo_check
    check (tipo in ('personagens', 'batalha', 'mapa', 'imagens', 'anuncio', 'nevoa'));
