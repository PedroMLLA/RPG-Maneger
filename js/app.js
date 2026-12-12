// App instalável (V4), em todas as páginas.
//   1. Registra o service worker (sw.js), que deixa o app abrir mais
//      rápido e mesmo sem internet.
//   2. Na página inicial, mostra o botão "📲 Instalar app".

if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(function(erro) {
        console.error("Não foi possível ligar o modo app:", erro);
    });
}

const botaoInstalar = document.getElementById("botao-instalar");
const dicaInstalar = document.getElementById("dica-instalar");

// Já está aberto como app (instalado)? Então não precisa do botão.
const abertoComoApp =
    window.matchMedia("(display-mode: standalone)").matches ||
    navigator.standalone === true;          // iPhone

if (botaoInstalar && !abertoComoApp) {
    // Android e PC (Chrome, Edge): o navegador avisa quando dá para
    // instalar. Guardamos o aviso para usar quando o botão for clicado.
    let pedidoDeInstalacao = null;

    window.addEventListener("beforeinstallprompt", function(event) {
        event.preventDefault();             // não mostra a faixa padrão do navegador
        pedidoDeInstalacao = event;
        botaoInstalar.hidden = false;
    });

    // iPhone/iPad: o Safari não tem esse aviso. O botão mostra o passo a passo.
    const ehIphone = /iphone|ipad|ipod/i.test(navigator.userAgent);

    if (ehIphone) {
        botaoInstalar.hidden = false;
    }

    botaoInstalar.addEventListener("click", async function() {
        if (pedidoDeInstalacao) {
            pedidoDeInstalacao.prompt();    // abre a janela "Instalar RPG Manager?"
            await pedidoDeInstalacao.userChoice;
            pedidoDeInstalacao = null;
            botaoInstalar.hidden = true;
        } else {
            dicaInstalar.hidden = !dicaInstalar.hidden;
        }
    });

    // Instalou: some com o botão
    window.addEventListener("appinstalled", function() {
        botaoInstalar.hidden = true;
        dicaInstalar.hidden = true;
    });
}
