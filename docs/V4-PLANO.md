# RPG Manager — Plano da V4

A V3 está finalizada e já foi usada numa sessão de verdade.
A V4 tem duas ideias centrais:
- o site também vira **aplicativo**;
- o **jogador ganha poder** para fazer coisas sozinho, tirando trabalho do mestre.

Cada etapa é feita em passos pequenos, testada, com commit e só depois enviada ao GitHub.

## Etapa 1 — Base (rápido, evita dor de cabeça)

- [x] **Supabase sempre acordado:** um "despertador" no GitHub Actions acessa o banco
      uma vez por dia, para o projeto grátis não pausar depois de 7 dias parado.
- [x] **Aviso de conexão:** um selo 🟢 Conectado / 🔴 Sem conexão na tela do mestre e dos jogadores.
- [x] **App instalável (PWA):** manifest + service worker. Aparece "Instalar app" no celular e
      no PC, com ícone próprio e tela cheia. Continua sendo o mesmo site.

## Etapa 2 — Contas de jogador

Passos:

- [x] **2.1 Banco** (`supabase/06-contas-jogador.sql`): a tabela `jogadores` ganha
      situação (pendente/aprovado) e personagem. Funções novas: minhas_campanhas,
      membros_da_campanha, aprovar_jogador. Quem entra sem conta continua entrando direto.
      Quem tem conta vira pedido.
- [x] **2.2 Conta e "Minhas campanhas" do jogador:** criar conta com nome, e-mail e senha.
      Na tela "Minhas campanhas", o jogador vê as campanhas dele (aprovadas e aguardando) e
      entra com um toque. "Entrar com código" faz o pedido.
- [x] **2.3 Pedidos no lado do mestre:** no Painel do Mestre, uma lista de jogadores e
      pedidos (chegam ao vivo), com os botões Aprovar (escolhendo o personagem), Trocar
      personagem, Recusar e Tirar da campanha.
- [x] **2.4 Personagem vindo da conta:** o jogador aprovado já abre a mesa como o
      personagem dele, em qualquer aparelho. O "Quem é você?" fica só para quem entra sem conta.

A entrada antiga, só com o código ("só assistir"), continua funcionando.

## Etapa 3 — Poder para o jogador

- [x] **Chat da campanha** (`supabase/09-chat.sql`): conversa em grupo (todos, com o mestre) e
      particulares com qualquer um. Particular só quem participa lê. (No lugar da rolagem de dados,
      que o Pedro não quis.)
- [x] **Área de poder** (`supabase/08-areas.sql`): círculo, cone e linha que o jogador coloca, arrasta e redimensiona
      no mapa. Todos veem. É só uma marcação, sem efeito no jogo. O mestre apaga qualquer uma.
- [x] **Jogador move o próprio token** (`supabase/07-meu-personagem.sql`). O personagem escolhido
  fica travado: só o mestre troca no Painel. Falta: botão do mestre para travar os movimentos.
- [ ] **Jogador cuida da própria ficha:** vida, sanidade e itens do próprio personagem.
- [ ] **Ping no mapa:** um círculo piscando onde o jogador tocou, para todos verem ("vou pra cá!").

## Ideias para depois (V5)

- Grade no mapa com encaixe dos tokens e régua contando em quadrados.
- Cenas prontas: mapas com tokens e névoa já montados, trocados com um clique.
- Diário da campanha: notas privadas do mestre e resumo das sessões.
- Som ambiente controlado pelo mestre.
- Backup completo, com as imagens dentro do arquivo.
- App nas lojas (Play Store / App Store), se o PWA não bastar.
