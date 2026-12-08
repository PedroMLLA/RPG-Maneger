// Névoa do mapa: a parte usada pelas DUAS telas (mestre e jogadores).
// O mestre revela o mapa aos poucos com um pincel (nevoa-mestre.js);
// os jogadores só veem o que já foi revelado.
//
// Como fica guardado (Armazenamento "nevoa"):
//   {
//     ligada: true,            // névoa ligada ou não
//     mapa:   "endereço",      // de qual mapa ela é (trocou o mapa = começa coberto)
//     base:   "coberto",       // como estava antes das pinceladas: "coberto" ou "revelado"
//     tracos: [                // as pinceladas, na ordem em que foram feitas
//       { modo: "revelar", raio: 60, pontos: [[x, y], [x, y], ...] }
//     ]
//   }
// Os pontos são em pixels do MAPA (não da tela), então valem em qualquer zoom.

const COR_NEVOA = "#0a0a0c";

// O mapa que está aberto agora (o mesmo jeito de descobrir nas duas telas)
function mapaAtualDaNevoa() {
    return Armazenamento.ler("mapa") || mapaPadraoDaCampanha();
}

// A névoa como deve ser desenhada AGORA. Se ela foi feita para outro mapa,
// as pinceladas não valem mais: começa tudo coberto.
function nevoaValendo(nevoa) {
    if (!nevoa || !nevoa.ligada) {
        return null;
    }

    if (nevoa.mapa !== mapaAtualDaNevoa()) {
        return { ligada: true, mapa: mapaAtualDaNevoa(), base: "coberto", tracos: [] };
    }

    return nevoa;
}

// Cria o <canvas> da névoa dentro do mapa: por cima da imagem do mapa
// e das imagens soltas, por baixo dos tokens.
function criarCamadaNevoa() {
    const camada = document.createElement("canvas");
    camada.id = "camada-nevoa";
    camada.hidden = true;     // até a primeira vez que for desenhada

    const tokens = document.getElementById("personagens-mapa");
    tokens.parentElement.insertBefore(camada, tokens);

    return camada;
}

// Desenha a névoa inteira de novo (ao abrir, ao mudar de mapa ou quando
// a névoa muda em outra tela)
function desenharNevoa(camada, imagem, nevoa) {
    const valendo = nevoaValendo(nevoa);

    camada.hidden = !valendo;

    if (!valendo) {
        return;
    }

    // Mapa ainda carregando (não sabemos o tamanho): largura 0 avisa o
    // pontoNaNevoa que a névoa ainda não foi desenhada
    if (!imagem.naturalWidth) {
        camada.width = 0;
        return;
    }

    // O canvas tem o tamanho do mapa: 1 pixel do canvas = 1 pixel do mapa
    camada.width = imagem.naturalWidth;
    camada.height = imagem.naturalHeight;

    const pincel = camada.getContext("2d", { willReadFrequently: true });

    pincel.globalCompositeOperation = "source-over";
    pincel.clearRect(0, 0, camada.width, camada.height);

    if (valendo.base === "coberto") {
        pincel.fillStyle = COR_NEVOA;
        pincel.fillRect(0, 0, camada.width, camada.height);
    }

    for (const traco of valendo.tracos) {
        desenharTraco(pincel, traco, 0);
    }
}

// Desenha uma pincelada, a partir do ponto "desde" (o mestre, enquanto
// pinta, desenha só o pedacinho novo em vez de tudo de novo).
function desenharTraco(pincel, traco, desde) {
    // "destination-out" APAGA o que já está desenhado: é o que revela.
    // "source-over" é o normal: pinta a névoa de volta.
    pincel.globalCompositeOperation =
        traco.modo === "revelar" ? "destination-out" : "source-over";

    pincel.fillStyle = COR_NEVOA;
    pincel.strokeStyle = COR_NEVOA;
    pincel.lineWidth = traco.raio * 2;
    pincel.lineCap = "round";     // pontas redondas
    pincel.lineJoin = "round";    // curvas redondas

    const pontos = traco.pontos;

    // O primeiro ponto vira uma bolinha (um clique sem arrastar também conta)
    if (desde === 0) {
        pincel.beginPath();
        pincel.arc(pontos[0][0], pontos[0][1], traco.raio, 0, Math.PI * 2);
        pincel.fill();
    }

    if (pontos.length < 2) {
        return;
    }

    // Uma linha ligando os pontos, com a grossura do pincel
    const inicio = Math.max(0, desde - 1);

    pincel.beginPath();
    pincel.moveTo(pontos[inicio][0], pontos[inicio][1]);

    for (let i = inicio + 1; i < pontos.length; i++) {
        pincel.lineTo(pontos[i][0], pontos[i][1]);
    }

    pincel.stroke();
}

// O ponto (x, y) do mapa está coberto pela névoa?
// Olha a cor do pixel no canvas: se não é transparente, tem névoa ali.
function pontoNaNevoa(camada, x, y) {
    if (camada.hidden) {
        return false;
    }

    // Névoa ligada, mas ainda não desenhada (mapa carregando): na dúvida,
    // esconde. Melhor do que mostrar um inimigo antes da hora.
    if (!camada.width) {
        return true;
    }

    const px = Math.round(x);
    const py = Math.round(y);

    // Fora do mapa: conta como coberto
    if (px < 0 || py < 0 || px >= camada.width || py >= camada.height) {
        return true;
    }

    // getImageData devolve [vermelho, verde, azul, transparência] do pixel
    const transparencia = camada.getContext("2d").getImageData(px, py, 1, 1).data[3];

    return transparencia > 128;
}
