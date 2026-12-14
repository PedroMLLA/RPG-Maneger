// Painel do Mestre (V4): jogadores com conta e pedidos para entrar.
// O jogador pede pelo código; aqui o mestre aprova (escolhendo o
// personagem dele), troca o personagem, recusa ou tira da campanha.
// Os pedidos chegam ao vivo (tempo real na tabela "jogadores").

const listaJogadoresMestre = document.getElementById("lista-jogadores-mestre");
const contadorPedidos = document.getElementById("contador-pedidos");

// Os heróis da campanha (tudo que não é inimigo), para o mestre
// escolher qual é de cada jogador.
function heroisDaCampanha() {
    const personagens = Armazenamento.ler("personagens", {});

    return Object.keys(personagens)
        .filter(function(id) {
            return personagens[id].tipo !== "inimigo";
        })
        .map(function(id) {
            return { id, nome: personagens[id].nome || id };
        });
}

// Cria um elemento com classe e texto. Usamos textContent (e não
// innerHTML) porque o nome vem do jogador: assim, se alguém escrever
// "<script>" no nome, aparece como texto e não vira código.
function criar(tag, classe, texto) {
    const elemento = document.createElement(tag);

    if (classe) elemento.className = classe;
    if (texto !== undefined) elemento.textContent = texto;

    return elemento;
}

// A caixinha de escolher o personagem de um jogador
function escolhaDePersonagem(membro) {
    const select = criar("select", "escolha-personagem");
    select.setAttribute("aria-label", "Personagem de " + membro.nome);

    select.appendChild(new Option("— ele escolhe na hora —", ""));

    for (const heroi of heroisDaCampanha()) {
        select.appendChild(new Option(heroi.nome, heroi.id));
    }

    // Personagem que foi apagado do mapa? Mostra mesmo assim
    if (membro.personagem && !select.querySelector(`option[value="${CSS.escape(membro.personagem)}"]`)) {
        select.appendChild(new Option(membro.personagem + " (apagado)", membro.personagem));
    }

    select.value = membro.personagem || "";

    return select;
}

async function aprovar(membro, personagem) {
    const { error } = await clienteSupabase.rpc("aprovar_jogador", {
        p_campanha: idCampanhaAtual,
        p_usuario: membro.usuario,
        p_personagem: personagem
    });

    if (error) {
        alert("Não deu para salvar: " + error.message);
    }

    carregarJogadores();
}

async function tirar(membro) {
    const { error } = await clienteSupabase
        .from("jogadores")
        .delete()
        .eq("campanha_id", idCampanhaAtual)
        .eq("usuario", membro.usuario);

    if (error) {
        alert("Não deu para tirar: " + error.message);
    }

    carregarJogadores();
}

function linhaDoMembro(membro) {
    const pendente = membro.status === "pendente";

    const linha = criar("div", "linha-jogador");
    linha.dataset.status = membro.status;

    const nome = criar("span", "nome-jogador", membro.nome);
    const situacao = criar("span", "situacao-jogador", pendente ? "Quer entrar" : "Na campanha");

    const select = escolhaDePersonagem(membro);
    const botoes = criar("div", "botoes-jogador");

    if (pendente) {
        const botaoAprovar = criar("button", "botao-aprovar", "Aprovar");
        botaoAprovar.addEventListener("click", function() {
            botaoAprovar.disabled = true;
            aprovar(membro, select.value);
        });

        const botaoRecusar = criar("button", "botao-recusar", "Recusar");
        botaoRecusar.addEventListener("click", function() {
            botaoRecusar.disabled = true;
            tirar(membro);
        });

        botoes.append(botaoAprovar, botaoRecusar);
    } else {
        // Já aprovado: trocar o personagem salva na hora
        select.addEventListener("change", function() {
            aprovar(membro, select.value);
        });

        const botaoTirar = criar("button", "botao-recusar", "Tirar");
        botaoTirar.addEventListener("click", function() {
            if (confirm("Tirar " + membro.nome + " da campanha?")) {
                botaoTirar.disabled = true;
                tirar(membro);
            }
        });

        botoes.append(botaoTirar);
    }

    const topo = criar("div", "topo-jogador");
    topo.append(nome, situacao);

    linha.append(topo, select, botoes);

    return linha;
}

let ultimosMembros = [];

function mostrarJogadores(membros) {
    ultimosMembros = membros;
    listaJogadoresMestre.innerHTML = "";

    const pendentes = membros.filter(function(membro) {
        return membro.status === "pendente";
    }).length;

    contadorPedidos.textContent = pendentes ? pendentes + (pendentes === 1 ? " pedido" : " pedidos") : "";
    contadorPedidos.hidden = !pendentes;

    if (membros.length === 0) {
        listaJogadoresMestre.appendChild(criar("p", "vazio-jogadores",
            "Ninguém com conta de jogador pediu para entrar ainda. " +
            "Quem entrar só com o código continua aparecendo no mapa como antes."));
        return;
    }

    for (const membro of membros) {
        listaJogadoresMestre.appendChild(linhaDoMembro(membro));
    }
}

async function carregarJogadores() {
    const { data, error } = await clienteSupabase.rpc("membros_da_campanha", {
        p_campanha: idCampanhaAtual
    });

    if (error) {
        listaJogadoresMestre.innerHTML = "";
        listaJogadoresMestre.appendChild(criar("p", "vazio-jogadores",
            "Não deu para carregar os jogadores agora."));
        console.warn("membros_da_campanha:", error.message);
        return;
    }

    mostrarJogadores(data || []);
}

// Sem banco (campanha "padrao", só no navegador) não há jogadores com conta
if (typeof clienteSupabase === "undefined" || idCampanhaAtual === "padrao") {
    document.getElementById("titulo-jogadores").hidden = true;
    listaJogadoresMestre.hidden = true;
} else {
    carregarJogadores();

    // Pedido novo, aprovação ou saída: recarrega a lista na hora
    clienteSupabase
        .channel("jogadores-" + idCampanhaAtual)
        .on("postgres_changes", {
            event: "*",
            schema: "public",
            table: "jogadores",
            filter: "campanha_id=eq." + idCampanhaAtual
        }, carregarJogadores)
        .subscribe();

    // Voltou para a aba (celular dormiu)? Confere de novo
    document.addEventListener("visibilitychange", function() {
        if (!document.hidden) carregarJogadores();
    });

    // Criou ou apagou um herói: atualiza as caixinhas de personagem
    Armazenamento.quandoMudar("personagens", function() {
        mostrarJogadores(ultimosMembros);
    });
}
