// Área de poder: a parte do MESTRE. O desenho e o arraste ficam em
// areas.js, que a visão dos jogadores também usa.

ligarAreas({
    // O mestre mexe em todas, inclusive nas dos jogadores
    podeMexer() { return true; },
    meuDono() { return ""; },
    escala() { return escala; },

    // A área nova aparece no meio do que está na tela
    lugarInicial() {
        return {
            x: (mapa.clientWidth / 2 - posicaoX) / escala,
            y: (mapa.clientHeight / 2 - posicaoY) / escala
        };
    }
});

// Os painéis da névoa e das áreas abrem no mesmo lugar: um fecha o outro
botaoArea.addEventListener("click", function() {
    if (!painelAreas.hidden && !painelNevoa.hidden) {
        fecharPainelNevoa();
    }
});

botaoNevoa.addEventListener("click", function() {
    mostrarPainelAreas(false);
});

document.getElementById("apagar-areas").addEventListener("click", function() {
    apagarTodasAsAreas();
    mostrarPainelAreas(false);
});
