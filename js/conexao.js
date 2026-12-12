// Selo de conexão (V4): mostra se esta tela está recebendo as
// mudanças ao vivo.
//   🟢 "Ao vivo"      = tudo certo (bolinha discreta no canto)
//   🔴 "Sem conexão"  = a internet ou o Supabase caiu (aviso grande)
//   ✅ "Conectado de novo" por alguns segundos quando volta
// Quem decide o estado é o Armazenamento (js/armazenamento.js).

const seloConexao = document.createElement("div");
seloConexao.id = "selo-conexao";
seloConexao.setAttribute("role", "status");       // leitores de tela anunciam a mudança
seloConexao.hidden = true;

const bolinhaConexao = document.createElement("span");
bolinhaConexao.classList.add("bolinha");

const textoConexao = document.createElement("span");
textoConexao.classList.add("texto");

seloConexao.append(bolinhaConexao, textoConexao);
document.body.appendChild(seloConexao);

let estadoAnteriorDoSelo = null;
let temporizadorDoSelo = null;

function mostrarSelo(estado, texto) {
    seloConexao.hidden = false;
    seloConexao.dataset.estado = estado;
    textoConexao.textContent = texto;
    seloConexao.title = texto;
}

Armazenamento.quandoMudarConexao(function(estado) {
    if (estado === estadoAnteriorDoSelo) {
        return;
    }

    const voltou = estadoAnteriorDoSelo === "desconectado" && estado === "conectado";
    estadoAnteriorDoSelo = estado;
    clearTimeout(temporizadorDoSelo);

    if (estado === "desconectado") {
        mostrarSelo("desconectado", "Sem conexão. Tentando reconectar…");

    } else if (estado === "conectando") {
        mostrarSelo("conectando", "Conectando…");

    } else if (voltou) {
        mostrarSelo("voltou", "Conectado de novo!");

        // Depois de uns segundos, vira só a bolinha verde
        temporizadorDoSelo = setTimeout(function() {
            mostrarSelo("conectado", "Ao vivo");
        }, 3000);

    } else {
        mostrarSelo("conectado", "Ao vivo");
    }
});
