// Chat da campanha (V4). Usado pelas DUAS telas (mestre e jogadores).
//
// Conversas:
//   "grupo"    → todo mundo da campanha lê (o mestre também)
//   id de alguém → particular: só eu e essa pessoa
//
// As mensagens ficam na tabela "mensagens" do banco (09-chat.sql). Quem
// decide quem lê o quê são as regras do banco, não este arquivo.
// Cada tela coloca um botão com id "botao-chat" e chama ligarChat().

const LIMITE_MENSAGENS = 300;

const chat = {
    eu: null,             // meu id no banco
    mensagens: [],        // da mais velha para a mais nova
    contatos: [],         // [{ usuario, nome }] com quem posso falar
    conversa: "grupo",    // a que está aberta
    ligado: false
};


// ----- O painel (o HTML é fixo, sem nada que venha dos dados) -----
const painelChat = document.createElement("aside");
painelChat.id = "painel-chat";
painelChat.hidden = true;
painelChat.innerHTML = `
    <div class="topo-chat">
        <h2>💬 Chat</h2>
        <button type="button" id="fechar-chat" aria-label="Fechar o chat">×</button>
    </div>
    <div id="conversas-chat" role="tablist" aria-label="Conversas"></div>
    <div id="mensagens-chat" aria-live="polite"></div>
    <p id="aviso-chat" hidden></p>
    <form id="form-chat">
        <input type="text" id="texto-chat" maxlength="500" autocomplete="off" enterkeyhint="send">
        <button type="submit" id="enviar-chat">Enviar</button>
    </form>
`;
document.body.appendChild(painelChat);

const botaoChat = document.getElementById("botao-chat");
const conversasChat = document.getElementById("conversas-chat");
const mensagensChat = document.getElementById("mensagens-chat");
const avisoChat = document.getElementById("aviso-chat");
const formChat = document.getElementById("form-chat");
const textoChat = document.getElementById("texto-chat");
const enviarChat = document.getElementById("enviar-chat");

// Contador de não lidas no botão
const contadorChat = document.createElement("span");
contadorChat.classList.add("contador-chat");
contadorChat.hidden = true;
botaoChat.appendChild(contadorChat);


// ----- Lidas e não lidas -----
// Horário da última mensagem lida em cada conversa, guardado neste
// aparelho: { idDaCampanha: { conversa: milissegundos } }
function lidasDaCampanha() {
    return Armazenamento.ler("chatLido", {})[idCampanhaAtual] || null;
}

function marcarLida(conversa) {
    const ultima = mensagensDaConversa(conversa).at(-1);

    if (!ultima) {
        return;
    }

    const todas = Armazenamento.ler("chatLido", {});
    const daCampanha = todas[idCampanhaAtual] || (todas[idCampanhaAtual] = {});

    if ((daCampanha[conversa] || 0) >= Date.parse(ultima.criado_em)) {
        return;
    }

    daCampanha[conversa] = Date.parse(ultima.criado_em);
    Armazenamento.salvar("chatLido", todas);
}

// Primeira vez no chat desta campanha: o que já existia conta como lido
function marcarTudoComoLido() {
    for (const conversa of new Set(chat.mensagens.map(conversaDaMensagem))) {
        marcarLida(conversa);
    }

    const todas = Armazenamento.ler("chatLido", {});
    todas[idCampanhaAtual] = todas[idCampanhaAtual] || {};
    Armazenamento.salvar("chatLido", todas);
}

function naoLidas(conversa) {
    const lida = (lidasDaCampanha() || {})[conversa] || 0;

    return mensagensDaConversa(conversa).filter(function(mensagem) {
        return mensagem.autor !== chat.eu && Date.parse(mensagem.criado_em) > lida;
    }).length;
}


// ----- Conversas -----
// A conversa de uma mensagem: "grupo" ou o id da OUTRA pessoa
function conversaDaMensagem(mensagem) {
    if (!mensagem.para) {
        return "grupo";
    }

    return mensagem.autor === chat.eu ? mensagem.para : mensagem.autor;
}

function mensagensDaConversa(conversa) {
    return chat.mensagens.filter(function(mensagem) {
        return conversaDaMensagem(mensagem) === conversa;
    });
}

// Grupo, depois quem está na campanha, depois quem saiu mas deixou
// mensagem (com o nome que tinha quando escreveu)
function listaDeConversas() {
    const lista = [{ id: "grupo", nome: "👥 Grupo" }];

    for (const contato of chat.contatos) {
        lista.push({ id: contato.usuario, nome: contato.nome });
    }

    for (const mensagem of chat.mensagens) {
        const id = conversaDaMensagem(mensagem);

        if (lista.some(function(item) { return item.id === id; })) {
            continue;
        }

        // O nome vem de alguma mensagem que ESSA pessoa escreveu
        const dela = chat.mensagens.find(function(outra) {
            return outra.autor === id;
        });

        lista.push({ id, nome: dela ? dela.autor_nome : "Alguém que saiu" });
    }

    return lista;
}

function nomeDaConversa(conversa) {
    const item = listaDeConversas().find(function(item) { return item.id === conversa; });
    return item ? item.nome : "";
}


// ----- Desenhar -----
function desenharChat() {
    desenharConversas();
    desenharMensagens();
    atualizarContadorChat();
}

function desenharConversas() {
    conversasChat.innerHTML = "";

    for (const item of listaDeConversas()) {
        const aba = document.createElement("button");
        aba.type = "button";
        aba.setAttribute("role", "tab");
        aba.setAttribute("aria-selected", String(item.id === chat.conversa));
        aba.classList.toggle("ativa", item.id === chat.conversa);

        const nome = document.createElement("span");
        nome.textContent = item.nome;
        aba.appendChild(nome);

        const quantas = item.id === chat.conversa ? 0 : naoLidas(item.id);

        if (quantas > 0) {
            const bolinha = document.createElement("span");
            bolinha.classList.add("contador-chat");
            bolinha.textContent = quantas;
            aba.appendChild(bolinha);
        }

        aba.addEventListener("click", function() {
            abrirConversa(item.id);
        });

        conversasChat.appendChild(aba);
    }

    // A conversa aberta pode estar fora da vista (muitas pessoas): rola até ela
    const ativa = conversasChat.querySelector(".ativa");

    if (ativa) {
        ativa.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
}

function horaDaMensagem(mensagem) {
    return new Date(mensagem.criado_em).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

function desenharMensagens() {
    // Estava lendo lá no fim? Então continua no fim depois de redesenhar
    const estavaNoFim =
        mensagensChat.scrollHeight - mensagensChat.scrollTop - mensagensChat.clientHeight < 40;

    mensagensChat.innerHTML = "";

    const lista = mensagensDaConversa(chat.conversa);

    if (lista.length === 0) {
        const vazio = document.createElement("p");
        vazio.classList.add("chat-vazio");
        vazio.textContent = chat.conversa === "grupo"
            ? "Nenhuma mensagem no grupo ainda. Todo mundo da campanha lê o que aparece aqui."
            : `Conversa particular: só você e ${nomeDaConversa(chat.conversa)} leem.`;
        mensagensChat.appendChild(vazio);
    }

    for (const mensagem of lista) {
        const minha = mensagem.autor === chat.eu;

        const bolha = document.createElement("div");
        bolha.classList.add("mensagem-chat");
        bolha.classList.toggle("minha", minha);
        bolha.classList.toggle("do-mestre", mensagem.autor_nome === "Mestre" && !minha);

        // No grupo, mostra quem falou (menos nas minhas)
        if (chat.conversa === "grupo" && !minha) {
            const autor = document.createElement("strong");
            autor.textContent = mensagem.autor_nome;
            bolha.appendChild(autor);
        }

        const texto = document.createElement("p");
        texto.textContent = mensagem.texto;
        bolha.appendChild(texto);

        const hora = document.createElement("time");
        hora.textContent = horaDaMensagem(mensagem);
        bolha.appendChild(hora);

        mensagensChat.appendChild(bolha);
    }

    if (estavaNoFim || mensagensChat.dataset.conversa !== chat.conversa) {
        mensagensChat.scrollTop = mensagensChat.scrollHeight;
    }

    mensagensChat.dataset.conversa = chat.conversa;

    textoChat.placeholder = chat.conversa === "grupo"
        ? "Mensagem para o grupo"
        : `Particular para ${nomeDaConversa(chat.conversa)}`;
}

function atualizarContadorChat() {
    let total = 0;

    for (const item of listaDeConversas()) {
        // A conversa aberta na tela já está sendo lida
        if (!(chatAberto() && item.id === chat.conversa)) {
            total += naoLidas(item.id);
        }
    }

    contadorChat.textContent = total > 9 ? "9+" : total;
    contadorChat.hidden = total === 0;
}


// ----- Abrir e fechar -----
function chatAberto() {
    return !painelChat.hidden;
}

function abrirConversa(conversa) {
    chat.conversa = conversa;
    marcarLida(conversa);
    avisoChat.hidden = true;
    desenharChat();
    textoChat.focus({ preventScroll: true });
}

function mostrarChat(abrir) {
    painelChat.hidden = !abrir;
    botaoChat.classList.toggle("ativo", abrir);
    document.body.classList.toggle("chat-aberto", abrir);

    if (abrir) {
        // Pode ter entrado alguém novo na campanha
        carregarContatos();
        abrirConversa(chat.conversa);
    } else {
        atualizarContadorChat();
    }
}

botaoChat.addEventListener("click", function() {
    mostrarChat(!chatAberto());
});

document.getElementById("fechar-chat").addEventListener("click", function() {
    mostrarChat(false);
});

// Digitar no chat não pode acionar os atalhos da página (ex.: Esc fecha
// menus do mestre). Esc aqui fecha o chat.
painelChat.addEventListener("keydown", function(evento) {
    evento.stopPropagation();

    if (evento.key === "Escape") {
        mostrarChat(false);
    }
});


// ----- Enviar -----
formChat.addEventListener("submit", async function(evento) {
    evento.preventDefault();

    const texto = textoChat.value.trim();

    if (!texto || enviarChat.disabled) {
        return;
    }

    enviarChat.disabled = true;
    avisoChat.hidden = true;

    const { data, error } = await clienteSupabase.rpc("enviar_mensagem", {
        p_campanha: idCampanhaAtual,
        p_para: chat.conversa === "grupo" ? null : chat.conversa,
        p_texto: texto
    });

    enviarChat.disabled = false;

    if (error) {
        console.error("enviar_mensagem:", error.message);
        avisoChat.textContent = traduzirErroDoChat(error.message);
        avisoChat.hidden = false;
        return;
    }

    textoChat.value = "";
    receberMensagem(data);
    textoChat.focus({ preventScroll: true });
});

function traduzirErroDoChat(mensagem) {
    if (mensagem.includes("personagem")) {
        return "Escolha um personagem para poder falar no chat.";
    }
    if (mensagem.includes("não está na campanha")) {
        return "Essa pessoa não está mais na campanha.";
    }
    return "A mensagem não foi enviada. Confira a internet e tente de novo.";
}


// ----- Receber -----
// Chegou uma mensagem (do tempo real, ou a que eu mesmo mandei)
function receberMensagem(mensagem) {
    if (!mensagem || chat.mensagens.some(function(outra) { return outra.id === mensagem.id; })) {
        return;
    }

    chat.mensagens.push(mensagem);
    chat.mensagens.sort(function(a, b) { return a.id - b.id; });

    // Alguém que eu ainda não conhecia (acabou de entrar)
    const conversa = conversaDaMensagem(mensagem);

    if (conversa !== "grupo" && !chat.contatos.some(function(c) { return c.usuario === conversa; })) {
        carregarContatos();
    }

    if (chatAberto() && conversa === chat.conversa) {
        marcarLida(conversa);
    }

    desenharChat();

    // Mensagem nova de outra pessoa com o chat fechado: o botão pula
    if (mensagem.autor !== chat.eu && !(chatAberto() && conversa === chat.conversa)) {
        botaoChat.classList.remove("chegou");
        void botaoChat.offsetWidth;   // faz a animação recomeçar
        botaoChat.classList.add("chegou");
    }
}

async function carregarMensagens() {
    const { data, error } = await clienteSupabase
        .from("mensagens")
        .select("id, autor, autor_nome, para, texto, criado_em")
        .eq("campanha_id", idCampanhaAtual)
        .order("id", { ascending: false })
        .limit(LIMITE_MENSAGENS);

    if (error) {
        console.error("Chat:", error.message);
        return false;
    }

    chat.mensagens = data.reverse();
    return true;
}

async function carregarContatos() {
    const { data, error } = await clienteSupabase.rpc("contatos_do_chat", {
        p_campanha: idCampanhaAtual
    });

    if (error) {
        console.error("contatos_do_chat:", error.message);
        return;
    }

    chat.contatos = data || [];
    desenharChat();
}


// ----- Ligar -----
// Cada tela chama uma vez, quando já está conectada ao banco
async function ligarChat() {
    if (chat.ligado) {
        return;
    }

    const { data } = await clienteSupabase.auth.getSession();

    if (!data.session) {
        return;
    }

    chat.eu = data.session.user.id;

    // Sem a tabela no banco (09-chat.sql ainda não rodou): fica escondido
    if (!(await carregarMensagens())) {
        return;
    }

    chat.ligado = true;

    if (!lidasDaCampanha()) {
        marcarTudoComoLido();
    }

    botaoChat.hidden = false;
    await carregarContatos();
    desenharChat();

    clienteSupabase
        .channel(`chat-${idCampanhaAtual}`)
        .on(
            "postgres_changes",
            {
                event: "INSERT",
                schema: "public",
                table: "mensagens",
                filter: `campanha_id=eq.${idCampanhaAtual}`
            },
            function(mudanca) {
                receberMensagem(mudanca.new);
            }
        )
        .subscribe();

    // Voltou para a aba (o celular pode ter dormido): busca o que perdeu
    document.addEventListener("visibilitychange", async function() {
        if (!document.hidden && await carregarMensagens()) {
            desenharChat();
        }
    });
}
