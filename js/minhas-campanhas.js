// "Minhas campanhas" (V4): a tela inicial do jogador que tem conta.
//   - lista as campanhas dele: aprovadas (abre a mesa) e aguardando o mestre;
//   - "Pedir para entrar" com o código de uma campanha nova;
//   - quando o mestre aprova, a lista muda sozinha (tempo real).

const caixaMinhas = document.getElementById("caixa-minhas");
const olaJogador = document.getElementById("ola-jogador");
const listaMinhas = document.getElementById("lista-minhas");
const semCampanhas = document.getElementById("sem-campanhas");
const formularioPedido = document.getElementById("formulario-pedido");
const campoCodigo = document.getElementById("campo-codigo");
const botaoPedir = document.getElementById("botao-pedir");
const mensagemMinhas = document.getElementById("mensagem-minhas");

function mostrarMensagem(texto, tipo) {
    mensagemMinhas.textContent = texto;
    mensagemMinhas.dataset.tipo = tipo;      // "erro" ou "aviso"
    mensagemMinhas.hidden = false;
}

function traduzirErro(erro) {
    const texto = (erro && erro.message) || String(erro);

    if (texto.includes("Código não encontrado")) {
        return "Esse código não existe. Confira com o mestre.";
    }
    if (texto.includes("Failed to fetch")) {
        return "Sem conexão com o servidor. Confira a internet.";
    }

    return `Não deu certo: ${texto}`;
}


// ----- Lista de campanhas -----

function criarLinhaCampanha(campanha) {
    const aprovado = campanha.status === "aprovado";

    // Aprovada: a linha inteira é um link para a mesa.
    // Aguardando: só mostra, sem link.
    const linha = document.createElement(aprovado ? "a" : "div");
    linha.classList.add("linha-campanha");
    linha.dataset.status = campanha.status;

    if (aprovado) {
        linha.href = `jogador.html?campanha=${encodeURIComponent(campanha.id)}`;
    }

    const capa = document.createElement("span");
    capa.classList.add("capa-campanha");

    if (campanha.imagem) {
        const imagem = document.createElement("img");
        imagem.src = campanha.imagem;
        imagem.alt = "";
        capa.appendChild(imagem);
    } else {
        capa.textContent = "🎲";
    }

    const nome = document.createElement("span");
    nome.classList.add("nome-campanha");
    nome.textContent = campanha.nome;

    const situacao = document.createElement("span");
    situacao.classList.add("situacao-campanha");
    situacao.textContent = aprovado ? "Entrar →" : "⏳ Aguardando";
    situacao.title = aprovado ? "" : "Aguardando o mestre aprovar o seu pedido";

    linha.append(capa, nome, situacao);

    const item = document.createElement("li");
    item.appendChild(linha);
    return item;
}

async function carregarMinhasCampanhas() {
    const { data, error } = await clienteSupabase.rpc("minhas_campanhas");

    if (error) {
        console.error(error);
        mostrarMensagem(traduzirErro(error), "erro");
        return;
    }

    listaMinhas.innerHTML = "";

    for (const campanha of data) {
        listaMinhas.appendChild(criarLinhaCampanha(campanha));
    }

    semCampanhas.hidden = data.length > 0;
}


// ----- Pedir para entrar -----

// Letras sempre maiúsculas e sem espaços, enquanto digita
campoCodigo.addEventListener("input", function() {
    campoCodigo.value = campoCodigo.value.toUpperCase().replace(/\s/g, "");
});

formularioPedido.addEventListener("submit", async function(event) {
    event.preventDefault();

    botaoPedir.disabled = true;
    mensagemMinhas.hidden = true;

    try {
        const { error } = await clienteSupabase.rpc("entrar_com_codigo", {
            p_codigo: campoCodigo.value.trim().toUpperCase()
        });

        if (error) {
            throw error;
        }

        campoCodigo.value = "";
        await carregarMinhasCampanhas();
        mostrarMensagem("Pedido enviado! Assim que o mestre aprovar, a campanha libera aqui.", "aviso");

    } catch (erro) {
        console.error(erro);
        mostrarMensagem(traduzirErro(erro), "erro");

    } finally {
        botaoPedir.disabled = false;
    }
});


// ----- Sair -----

document.getElementById("botao-sair").addEventListener("click", async function() {
    await clienteSupabase.auth.signOut();
    window.location.replace("index.html");
});


// ----- Começo -----
// Precisa de conta de verdade. Sem login (ou só com a conta anônima de
// quem entrou pelo código), vai para o login de jogador.
async function iniciarMinhasCampanhas() {
    const { data } = await clienteSupabase.auth.getSession();
    const sessao = data.session;

    // Conta de mestre também não: o login de jogador avisa e oferece sair
    if (!sessao || sessao.user.is_anonymous || !ehContaDeJogador(sessao.user)) {
        window.location.replace("login.html?para=jogador");
        return;
    }

    const nome = (sessao.user.user_metadata && sessao.user.user_metadata.nome) || "";
    olaJogador.textContent = nome ? `Olá, ${nome}!` : "Olá!";
    caixaMinhas.hidden = false;

    await carregarMinhasCampanhas();

    // Tempo real: o mestre aprovou, trocou o personagem ou tirou da
    // campanha → a lista se atualiza sozinha.
    clienteSupabase
        .channel(`minhas-campanhas-${sessao.user.id}`)
        .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "jogadores", filter: `usuario=eq.${sessao.user.id}` },
            carregarMinhasCampanhas
        )
        .subscribe();

    // Voltou para esta aba (ex.: o celular ficou bloqueado): confere de novo
    document.addEventListener("visibilitychange", function() {
        if (document.visibilityState === "visible") {
            carregarMinhasCampanhas();
        }
    });
}

iniciarMinhasCampanhas();
