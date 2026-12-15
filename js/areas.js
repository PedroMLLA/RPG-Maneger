// Área de poder (V4): círculo, cone e linha marcados no mapa.
// Usado pelas DUAS telas (mestre e jogadores). É só uma marcação: não
// causa dano nem muda nada na batalha.
//
// Como fica guardado (Armazenamento "areas"):
//   { idDaArea: { forma, x, y, tamanho, angulo, dono } }
//   - x, y:    centro do círculo, ou a ponta de onde sai o cone/linha
//   - tamanho: raio do círculo, ou comprimento do cone/linha
//   - angulo:  para onde aponta, em graus
//   - dono:    id do personagem de quem criou ("" = o mestre)
// Tudo em pixels do MAPA, como os tokens: 50 px = 1 quadrado = 1,5 m.
//
// Quem grava são duas funções do banco (supabase/08-areas.sql), uma área
// por vez. Elas também conferem de quem é a área.

const QUADRADO = 50;
const TAMANHO_MAXIMO_AREA = 3000;
const ABERTURA_CONE = 60;         // em graus

const NOMES_DAS_FORMAS = { circulo: "Círculo", cone: "Cone", linha: "Linha" };

// Cada personagem tem sempre a mesma cor (o mestre é o vermelho)
const CORES_DAS_AREAS = ["#4d9dff", "#b06bff", "#2fd08a", "#ffb02e", "#ff6fb5", "#35d6e0"];

// O que cada tela tem de diferente chega pelo ligarAreas():
//   podeMexer(area): mostra o ×, e deixa arrastar e redimensionar?
//   meuDono():       o "dono" das áreas criadas aqui
//   escala():        o zoom do mapa agora
//   lugarInicial():  { x, y } onde a área nova aparece
let telaDasAreas = null;

// Posições que ainda não estão salvas: alguém está arrastando agora
// (chegou ao vivo) ou eu acabei de soltar. id -> área
const areasAoVivo = {};

// Áreas em que EU estou mexendo. O número muda a cada mexida: se eu pegar
// a área de novo antes de o banco responder, a resposta velha não vale.
const areasEmUso = {};
let ultimaMexida = 0;

// O que está desenhado: id -> { forma, chip, alca }
const areasNaTela = {};

// Arraste acontecendo agora: { id, tipo: "mover" ou "tamanho", dedo, ... }
let arrasteArea = null;


// ----- Camadas -----
// As áreas dos OUTROS ficam por baixo da névoa (não mostram o que está
// escondido). As que eu posso mexer ficam por cima dela, e os controles,
// por cima até dos tokens, para dar para pegar.
function criarCamadaAreas(nome, antesDe) {
    const camada = document.createElement("div");
    camada.id = nome;
    camada.classList.add("camada-areas");

    const tokens = document.getElementById("personagens-mapa");
    tokens.parentElement.insertBefore(camada, antesDe);

    return camada;
}

let camadaAreasOutros = null;
let camadaAreasMinhas = null;
let camadaAreasControles = null;


// ----- Contas -----
// A mensagem ao vivo vem direto de outro aparelho: confere antes de usar
function areaValida(area) {
    return Boolean(area) &&
        area.forma in NOMES_DAS_FORMAS &&
        [area.x, area.y, area.tamanho, area.angulo].every(Number.isFinite) &&
        area.tamanho > 0 && area.tamanho <= TAMANHO_MAXIMO_AREA;
}

// Ponto a uma certa distância e ângulo da origem da área
function pontoDaArea(distancia, graus) {
    const radianos = graus * Math.PI / 180;
    return { x: Math.cos(radianos) * distancia, y: Math.sin(radianos) * distancia };
}

// Pontos do contorno (a origem da área é o 0,0)
function contornoDaArea(area) {
    const { tamanho, angulo } = area;

    if (area.forma === "linha") {
        // Retângulo com 1 quadrado de largura
        const ponta = pontoDaArea(tamanho, angulo);
        const lado = pontoDaArea(QUADRADO / 2, angulo + 90);

        return [
            { x: lado.x, y: lado.y },
            { x: ponta.x + lado.x, y: ponta.y + lado.y },
            { x: ponta.x - lado.x, y: ponta.y - lado.y },
            { x: -lado.x, y: -lado.y }
        ];
    }

    // Círculo = volta inteira; cone = um pedaço dela, saindo da origem
    const cone = area.forma === "cone";
    const abertura = cone ? ABERTURA_CONE : 360;
    const inicio = cone ? angulo - abertura / 2 : 0;
    const pontos = cone ? [{ x: 0, y: 0 }] : [];

    for (let graus = 0; graus <= abertura; graus += 4) {
        pontos.push(pontoDaArea(tamanho, inicio + graus));
    }

    return pontos;
}

// 200 px → "6 m"
function metrosDaArea(tamanho) {
    const metros = tamanho / QUADRADO * 1.5;
    return `${metros.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} m`;
}

function corDaArea(dono) {
    if (!dono) {
        return "#ff3b40";
    }

    // Soma os códigos das letras do id: dá sempre a mesma cor para ele
    let soma = 0;
    for (const letra of String(dono)) {
        soma += letra.codePointAt(0);
    }

    return CORES_DAS_AREAS[soma % CORES_DAS_AREAS.length];
}

function nomeDoDonoDaArea(dono) {
    const personagem = dono && Armazenamento.ler("personagens", {})[dono];
    return personagem ? personagem.nome : "Mestre";
}


// ----- Desenhar -----
// As áreas que valem agora: as salvas + o que está acontecendo ao vivo
// (null ao vivo = acabou de ser apagada)
function areasValendo() {
    const todas = { ...Armazenamento.ler("areas", {}), ...areasAoVivo };

    for (const id in todas) {
        if (!areaValida(todas[id])) {
            delete todas[id];
        }
    }

    return todas;
}

function desenharAreas() {
    const areas = areasValendo();

    for (const id in areasNaTela) {
        if (!areas[id]) {
            areasNaTela[id].forma.remove();
            areasNaTela[id].chip.remove();
            areasNaTela[id].alca.remove();
            delete areasNaTela[id];
        }
    }

    for (const id in areas) {
        desenharArea(id, areas[id]);
    }
}

function criarElementosDaArea(id) {
    const svg = "http://www.w3.org/2000/svg";
    const forma = document.createElementNS(svg, "svg");
    forma.classList.add("area-forma");
    forma.append(document.createElementNS(svg, "path"));

    // Etiqueta: "Nero · 6 m". Quem pode mexer arrasta a área por ela.
    const chip = document.createElement("div");
    chip.classList.add("area-chip");

    const caixa = document.createElement("div");
    caixa.classList.add("area-chip-caixa");

    const texto = document.createElement("span");

    const apagar = document.createElement("button");
    apagar.type = "button";
    apagar.textContent = "×";
    apagar.title = "Apagar esta área";
    apagar.setAttribute("aria-label", "Apagar esta área");

    // Apertar o × não pode começar a arrastar
    apagar.addEventListener("pointerdown", function(evento) {
        evento.stopPropagation();
    });
    apagar.addEventListener("click", function() {
        apagarArea(id);
    });

    caixa.append(texto, apagar);
    chip.append(caixa);

    // Bolinha na borda: muda o tamanho e a direção
    const alca = document.createElement("div");
    alca.classList.add("area-alca");
    alca.title = "Arraste para mudar o tamanho e a direção";

    caixa.addEventListener("pointerdown", function(evento) {
        pegarArea(evento, id, "mover");
    });
    alca.addEventListener("pointerdown", function(evento) {
        pegarArea(evento, id, "tamanho");
    });

    return { forma, chip, alca };
}

function desenharArea(id, area) {
    const elementos = areasNaTela[id] || (areasNaTela[id] = criarElementosDaArea(id));
    const { forma, chip, alca } = elementos;
    const posso = telaDasAreas.podeMexer(area);

    // Cada parte na sua camada (só muda de lugar se precisar: tirar um
    // elemento da página no meio do arraste cancelaria o toque do dedo)
    const camadaForma = posso ? camadaAreasMinhas : camadaAreasOutros;
    const camadaChip = posso ? camadaAreasControles : camadaAreasOutros;

    if (forma.parentElement !== camadaForma) camadaForma.append(forma);
    if (chip.parentElement !== camadaChip) camadaChip.append(chip);
    if (posso && !alca.parentElement) camadaAreasControles.append(alca);
    if (!posso) alca.remove();

    const contorno = contornoDaArea(area);

    for (const elemento of [forma, chip, alca]) {
        elemento.style.setProperty("--cor-area", corDaArea(area.dono));
    }

    forma.style.left = `${area.x}px`;
    forma.style.top = `${area.y}px`;
    forma.firstChild.setAttribute("d", "M" + contorno.map(function(ponto) {
        return `${ponto.x.toFixed(1)} ${ponto.y.toFixed(1)}`;
    }).join("L") + "Z");

    // A etiqueta fica logo acima da forma (ou embaixo, se a forma
    // encosta no topo do mapa e a etiqueta sairia da tela)
    const xs = contorno.map(function(ponto) { return ponto.x; });
    const ys = contorno.map(function(ponto) { return ponto.y; });
    const topo = area.y + Math.min(...ys);
    const embaixo = topo < 40 / telaDasAreas.escala();

    chip.classList.toggle("posso-mexer", posso);
    chip.classList.toggle("embaixo", embaixo);
    chip.style.left = `${area.x + (Math.min(...xs) + Math.max(...xs)) / 2}px`;
    chip.style.top = `${embaixo ? area.y + Math.max(...ys) : topo}px`;
    chip.querySelector("span").textContent =
        `${nomeDoDonoDaArea(area.dono)} · ${metrosDaArea(area.tamanho)}`;

    const ponta = pontoDaArea(area.tamanho, area.angulo);
    alca.style.left = `${area.x + ponta.x}px`;
    alca.style.top = `${area.y + ponta.y}px`;
}


// ----- Criar, salvar e apagar -----
function criarArea(forma) {
    const id = crypto.randomUUID();
    const lugar = telaDasAreas.lugarInicial();

    salvarArea(id, {
        forma,
        x: lugar.x,
        y: lugar.y,
        tamanho: (forma === "circulo" ? 2 : 4) * QUADRADO,   // 3 m ou 6 m
        // Aponta para o lado do mapa que tem mais espaço
        angulo: lugar.x > imagemMapa.naturalWidth / 2 ? 180 : 0,
        dono: telaDasAreas.meuDono()
    }, "Não deu para criar a área.");
}

function apagarArea(id) {
    salvarArea(id, null, "Não deu para apagar a área.");
}

// Só o mestre (o banco também confere)
async function apagarTodasAsAreas() {
    if (Object.keys(areasValendo()).length === 0) {
        return;
    }

    const { error } = await clienteSupabase.rpc("apagar_area", {
        p_campanha: idCampanhaAtual,
        p_id: null
    });

    if (error) {
        console.error("apagar_area:", error.message);
        alert("Não deu para apagar as áreas.");
        return;
    }

    for (const id in areasAoVivo) {
        delete areasAoVivo[id];
    }

    Armazenamento.guardarCopia("areas", {});
    desenharAreas();
}

// Grava uma área (null = apagar). Aparece na hora para todos; se o banco
// recusar, volta como estava.
async function salvarArea(id, area, mensagemDeErro) {
    const mexida = ++ultimaMexida;
    areasEmUso[id] = mexida;
    areasAoVivo[id] = area;

    desenharAreas();
    Armazenamento.avisarAoVivo("area", { id, area });

    const { error } = area
        ? await clienteSupabase.rpc("salvar_area", {
            p_campanha: idCampanhaAtual,
            p_id: id,
            p_forma: area.forma,
            p_x: area.x,
            p_y: area.y,
            p_tamanho: area.tamanho,
            p_angulo: area.angulo
        })
        : await clienteSupabase.rpc("apagar_area", {
            p_campanha: idCampanhaAtual,
            p_id: id
        });

    // Peguei a área de novo enquanto salvava: quem manda é a mexida nova
    const aindaVale = areasEmUso[id] === mexida;

    if (!error) {
        const salvas = Armazenamento.ler("areas", {});

        if (area) {
            salvas[id] = area;
        } else {
            delete salvas[id];
        }

        Armazenamento.guardarCopia("areas", salvas);
    }

    if (!aindaVale) {
        return;
    }

    delete areasEmUso[id];
    delete areasAoVivo[id];
    desenharAreas();

    if (error) {
        console.error("Área:", error.message);

        // Quem já tinha visto a mudança volta para a versão salva
        Armazenamento.avisarAoVivo("area", {
            id,
            area: Armazenamento.ler("areas", {})[id] || null
        });

        alert(error.message.includes("5 áreas")
            ? "Você já tem 5 áreas no mapa. Apague uma no × antes de criar outra."
            : mensagemDeErro);
    }
}


// ----- Arrastar -----
function pegarArea(evento, id, tipo) {
    const area = areasValendo()[id];

    // Só o botão esquerdo (ou o dedo), e um arraste por vez
    if (evento.button !== 0 || arrasteArea || !area || !telaDasAreas.podeMexer(area)) {
        return;
    }

    // Não deixa o mapa ser arrastado junto
    evento.stopPropagation();
    evento.preventDefault();

    areasEmUso[id] = ++ultimaMexida;
    areasAoVivo[id] = area;

    const ponta = pontoDaArea(area.tamanho, area.angulo);

    arrasteArea = {
        id,
        tipo,
        dedo: evento.pointerId,
        mouseX: evento.clientX,
        mouseY: evento.clientY,
        // O ponto que segue o dedo: a origem (mover) ou a bolinha (tamanho)
        x: tipo === "mover" ? area.x : ponta.x,
        y: tipo === "mover" ? area.y : ponta.y,
        mudou: false,
        ultimoAviso: 0
    };
}

document.addEventListener("pointermove", function(evento) {
    if (!arrasteArea || evento.pointerId !== arrasteArea.dedo) {
        return;
    }

    // O dedo anda em pixels da tela; a área, em pixels do mapa
    const escalaAgora = telaDasAreas.escala();

    arrasteArea.x += (evento.clientX - arrasteArea.mouseX) / escalaAgora;
    arrasteArea.y += (evento.clientY - arrasteArea.mouseY) / escalaAgora;
    arrasteArea.mouseX = evento.clientX;
    arrasteArea.mouseY = evento.clientY;
    arrasteArea.mudou = true;

    const { id, tipo, x, y } = arrasteArea;

    if (tipo === "mover") {
        areasAoVivo[id] = { ...areasAoVivo[id], x, y };
    } else {
        // O tamanho pula de quadrado em quadrado (1,5 m)
        const quadrados = Math.max(1, Math.round(Math.hypot(x, y) / QUADRADO));

        areasAoVivo[id] = {
            ...areasAoVivo[id],
            tamanho: Math.min(TAMANHO_MAXIMO_AREA, quadrados * QUADRADO),
            angulo: Math.round(Math.atan2(y, x) * 180 / Math.PI)
        };
    }

    desenharArea(id, areasAoVivo[id]);

    // Os outros veem andando, no máximo 20 vezes por segundo
    const agora = Date.now();

    if (agora - arrasteArea.ultimoAviso >= 50) {
        arrasteArea.ultimoAviso = agora;
        Armazenamento.avisarAoVivo("area", { id, area: areasAoVivo[id] });
    }
});

function soltarArea(evento) {
    if (!arrasteArea || evento.pointerId !== arrasteArea.dedo) {
        return;
    }

    const { id, mudou } = arrasteArea;
    arrasteArea = null;

    // Só encostou, sem arrastar: não tem o que salvar
    if (!mudou) {
        delete areasEmUso[id];
        delete areasAoVivo[id];
        desenharAreas();
        return;
    }

    salvarArea(id, areasAoVivo[id], "Não deu para salvar a área. Ela voltou para onde estava.");
}

document.addEventListener("pointerup", soltarArea);
document.addEventListener("pointercancel", soltarArea);


// ----- O painel com as três formas (botão "✨ Área") -----
const botaoArea = document.getElementById("botao-area");
const painelAreas = document.getElementById("painel-areas");

function mostrarPainelAreas(abrir) {
    painelAreas.hidden = !abrir;
    botaoArea.classList.toggle("ativo", abrir);
}

botaoArea.addEventListener("click", function() {
    mostrarPainelAreas(painelAreas.hidden);
});

for (const botao of painelAreas.querySelectorAll("[data-forma]")) {
    botao.addEventListener("click", function() {
        criarArea(botao.dataset.forma);
        mostrarPainelAreas(false);
    });
}


// ----- Ligar -----
// Cada tela chama uma vez, dizendo o que ela tem de diferente.
// (Depois de criar a névoa, porque uma das camadas fica embaixo dela.)
function ligarAreas(opcoes) {
    telaDasAreas = opcoes;

    const tokens = document.getElementById("personagens-mapa");
    camadaAreasOutros = criarCamadaAreas("areas-outros", document.getElementById("camada-nevoa"));
    camadaAreasMinhas = criarCamadaAreas("areas-minhas", tokens);
    camadaAreasControles = criarCamadaAreas("areas-controles", tokens.nextSibling);

    Armazenamento.quandoMudar("areas", function() {
        // O banco mandou a versão salva: as posições ao vivo não valem
        // mais, menos as das áreas em que eu estou mexendo
        for (const id in areasAoVivo) {
            if (!(id in areasEmUso)) {
                delete areasAoVivo[id];
            }
        }

        desenharAreas();
    });

    // Nome do personagem mudou: a etiqueta muda junto
    Armazenamento.quandoMudar("personagens", desenharAreas);

    // Alguém está arrastando uma área agora
    Armazenamento.quandoChegarAoVivo("area", function(dados) {
        if (dados.id in areasEmUso) {
            return;
        }

        areasAoVivo[dados.id] = dados.area;
        desenharAreas();
    });

    desenharAreas();
}
