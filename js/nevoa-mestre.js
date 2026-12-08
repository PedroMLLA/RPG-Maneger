// Névoa: a parte do MESTRE (botão 🌫️, painel e o pincel).
// O desenho fica em nevoa.js, que a visão dos jogadores também usa.
// Os eventos do mouse no mapa ficam em mapa.js, que chama as funções
// daqui (igual à régua).

const botaoNevoa = document.getElementById("botao-nevoa");
const painelNevoa = document.getElementById("painel-nevoa");
const botaoLigarNevoa = document.getElementById("nevoa-ligar");
const pincelNevoa = document.getElementById("pincel-nevoa");
const camadaNevoa = criarCamadaNevoa();

// A névoa como está salva (ou desligada, se nunca foi usada)
let nevoa = Armazenamento.ler("nevoa", { ligada: false, mapa: null, base: "coberto", tracos: [] });

// O pincel: revelar ou cobrir, e o tamanho (em pixels da TELA)
let modoPincel = "revelar";
let tamanhoPincel = 50;

// A pincelada que está sendo feita agora (null = não está pintando)
let tracoAtual = null;

function redesenharNevoa() {
    desenharNevoa(camadaNevoa, imagemMapa, nevoa);
}

// O pincel só pinta com o painel aberto e a névoa ligada
function pincelLigado() {
    return !painelNevoa.hidden && nevoa.ligada;
}

// Deixa os botões do painel com a cara do estado atual
function atualizarPainelNevoa() {
    botaoLigarNevoa.textContent = nevoa.ligada ? "🌫️ Névoa ligada" : "Névoa desligada";
    botaoLigarNevoa.classList.toggle("ativo", nevoa.ligada);

    // Desligada: o resto do painel fica apagado
    painelNevoa.classList.toggle("desligada", !nevoa.ligada);

    for (const botao of painelNevoa.querySelectorAll(".nevoa-modo")) {
        botao.classList.toggle("ativo", botao.dataset.modo === modoPincel);
    }

    for (const botao of painelNevoa.querySelectorAll(".nevoa-tamanho")) {
        botao.classList.toggle("ativo", Number(botao.dataset.tamanho) === tamanhoPincel);
    }

    mapa.style.cursor = pincelLigado() ? "none" : (modoRegua ? "crosshair" : "default");

    if (!pincelLigado()) {
        pincelNevoa.hidden = true;
    }
}

// Salva (as outras telas e os jogadores recebem) e redesenha aqui
function salvarNevoa() {
    try {
        Armazenamento.salvar("nevoa", nevoa);
    } catch (erro) {
        console.error(erro);
    }

    redesenharNevoa();
}

// Antes de mexer: se a névoa era de outro mapa, começa do zero neste
acertarMapaDaNevoa();

function acertarMapaDaNevoa() {
    if (nevoa.mapa !== mapaAtualDaNevoa()) {
        nevoa.mapa = mapaAtualDaNevoa();
        nevoa.base = "coberto";
        nevoa.tracos = [];
    }
}


// ----- Botões -----
function fecharPainelNevoa() {
    painelNevoa.hidden = true;
    botaoNevoa.classList.remove("ativo");
    atualizarPainelNevoa();
}

botaoNevoa.addEventListener("click", function() {
    if (!painelNevoa.hidden) {
        fecharPainelNevoa();
        return;
    }

    // Régua e pincel ao mesmo tempo atrapalham: desliga a régua
    if (modoRegua) {
        botaoRegua.click();
    }

    painelNevoa.hidden = false;
    botaoNevoa.classList.add("ativo");
    atualizarPainelNevoa();
});

// Ligou a régua com o pincel aberto: fecha o pincel
botaoRegua.addEventListener("click", function() {
    if (modoRegua && !painelNevoa.hidden) {
        fecharPainelNevoa();
    }
});

botaoLigarNevoa.addEventListener("click", function() {
    acertarMapaDaNevoa();
    nevoa.ligada = !nevoa.ligada;
    salvarNevoa();
    atualizarPainelNevoa();
});

for (const botao of painelNevoa.querySelectorAll(".nevoa-modo")) {
    botao.addEventListener("click", function() {
        modoPincel = botao.dataset.modo;
        atualizarPainelNevoa();
    });
}

for (const botao of painelNevoa.querySelectorAll(".nevoa-tamanho")) {
    botao.addEventListener("click", function() {
        tamanhoPincel = Number(botao.dataset.tamanho);
        atualizarPainelNevoa();
    });
}

// "Tudo" apaga as pinceladas: não precisa mais delas
document.getElementById("nevoa-revelar-tudo").addEventListener("click", function() {
    acertarMapaDaNevoa();
    nevoa.base = "revelado";
    nevoa.tracos = [];
    salvarNevoa();
});

document.getElementById("nevoa-cobrir-tudo").addEventListener("click", function() {
    acertarMapaDaNevoa();
    nevoa.base = "coberto";
    nevoa.tracos = [];
    salvarNevoa();
});


// ----- Pincel (mapa.js chama estas funções) -----

// Ponto da tela → ponto do MAPA. O conteúdo do mapa está deslocado e
// ampliado (transform), então desfazemos: tira o canto e divide pelo zoom.
function pontoNoMapa(event) {
    const caixa = conteudoMapa.getBoundingClientRect();

    return [
        Math.round((event.clientX - caixa.left) / escala),
        Math.round((event.clientY - caixa.top) / escala)
    ];
}

function comecarPincel(event) {
    acertarMapaDaNevoa();

    // O raio é dividido pelo zoom: o círculo tem sempre o mesmo tamanho NA TELA
    tracoAtual = {
        modo: modoPincel,
        raio: Math.round(tamanhoPincel / escala),
        pontos: [pontoNoMapa(event)]
    };

    nevoa.tracos.push(tracoAtual);

    // Garante que o canvas está desenhado antes de pintar por cima
    redesenharNevoa();
}

function continuarPincel(event) {
    const ponto = pontoNoMapa(event);
    const ultimo = tracoAtual.pontos[tracoAtual.pontos.length - 1];

    // Só guarda o ponto se andou um pouco (menos pontos = menos dados)
    if (Math.hypot(ponto[0] - ultimo[0], ponto[1] - ultimo[1]) < tracoAtual.raio / 4) {
        return;
    }

    tracoAtual.pontos.push(ponto);

    // Desenha só o pedacinho novo (mais rápido que redesenhar tudo)
    desenharTraco(camadaNevoa.getContext("2d"), tracoAtual, tracoAtual.pontos.length - 1);
}

function terminarPincel() {
    tracoAtual = null;
    salvarNevoa();
}

// O círculo do pincel segue o mouse
document.addEventListener("pointermove", function(event) {
    if (!pincelLigado()) {
        return;
    }

    const dentroDoMapa = mapa.contains(event.target);
    pincelNevoa.hidden = !dentroDoMapa && !tracoAtual;

    pincelNevoa.style.left = `${event.clientX}px`;
    pincelNevoa.style.top = `${event.clientY}px`;
    pincelNevoa.style.width = `${tamanhoPincel * 2}px`;
    pincelNevoa.style.height = `${tamanhoPincel * 2}px`;
    pincelNevoa.classList.toggle("cobrir", modoPincel === "cobrir");
});


// ----- Mudanças de fora -----
// Outra tela do mestre mexeu na névoa
Armazenamento.quandoMudar("nevoa", function(nova) {
    if (!nova) {
        return;
    }

    nevoa = nova;
    tracoAtual = null;
    redesenharNevoa();
    atualizarPainelNevoa();
});

// Mapa trocado (aqui ou em outra tela): quando a imagem nova carregar,
// a névoa é redesenhada do tamanho dela
imagemMapa.addEventListener("load", redesenharNevoa);

redesenharNevoa();
atualizarPainelNevoa();
