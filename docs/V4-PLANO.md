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
- [ ] **App instalável (PWA):** manifest + service worker. Aparece "Instalar app" no celular e
      no PC, com ícone próprio e tela cheia. Continua sendo o mesmo site.

## Etapa 2 — Contas de jogador

- [ ] O jogador cria uma conta (e-mail e senha), igual ao mestre.
- [ ] O jogador pede para entrar na campanha usando o código, e o mestre **aprova** e diz qual
      personagem é dele.
- [ ] Tela **"Minhas campanhas"** para o jogador entrar direto, sem precisar de código.
- [ ] O personagem do jogador fica salvo na conta, valendo em qualquer aparelho
      (substitui o "Quem é você?" que hoje fica só no aparelho).
- [ ] Banco: tabela de **membros da campanha** + regras de segurança (RLS). O jogador lê a
      campanha e só escreve no que é dele.
- [ ] A entrada antiga só com o código continua funcionando para quem só quer assistir.

## Etapa 3 — Poder para o jogador

- [ ] **Rolagem de dados compartilhada:** d4 a d100 com modificador (ex.: 2d6+3). O histórico
      aparece ao vivo para todos, e o mestre pode rolar escondido.
- [ ] **Área de poder:** círculo, cone e linha que o jogador coloca, arrasta e redimensiona
      no mapa. Todos veem. É só uma marcação, sem efeito no jogo. O mestre apaga qualquer uma.
- [ ] **Jogador move o próprio token**, com um botão do mestre para travar os movimentos.
- [ ] **Jogador cuida da própria ficha:** vida, sanidade e itens do próprio personagem.
- [ ] **Ping no mapa:** um círculo piscando onde o jogador tocou, para todos verem ("vou pra cá!").

## Ideias para depois (V5)

- Grade no mapa com encaixe dos tokens e régua contando em quadrados.
- Cenas prontas: mapas com tokens e névoa já montados, trocados com um clique.
- Diário da campanha: notas privadas do mestre e resumo das sessões.
- Som ambiente controlado pelo mestre.
- Backup completo, com as imagens dentro do arquivo.
- App nas lojas (Play Store / App Store), se o PWA não bastar.
