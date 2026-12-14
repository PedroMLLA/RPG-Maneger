// Login com e-mail e senha (Supabase Auth): entrar ou criar conta.
//   login.html              → mestre, depois vai para a roda de campanhas
//   login.html?para=jogador → jogador (V4), depois vai para "Minhas campanhas"
// É a mesma conta nos dois casos: quem é mestre de uma campanha pode ser
// jogador de outra.

const formularioLogin = document.getElementById("formulario-login");
const tituloLogin = document.getElementById("titulo-login");
const campoEmail = document.getElementById("email-login");
const campoSenha = document.getElementById("senha-login");
const campoNome = document.getElementById("nome-login");
const grupoNome = document.getElementById("grupo-nome");
const mensagemLogin = document.getElementById("mensagem-login");
const botaoEntrar = document.getElementById("botao-entrar");
const textoTrocarModo = document.getElementById("texto-trocar-modo");
const botaoTrocarModo = document.getElementById("botao-trocar-modo");

// URLSearchParams lê o que vem depois do "?" no endereço
const ehJogador = new URLSearchParams(window.location.search).get("para") === "jogador";

const PAGINA_DEPOIS_DO_LOGIN = ehJogador ? "minhas-campanhas.html" : "campanhas.html";

if (ehJogador) {
    document.getElementById("selo-login").textContent = "Conta de jogador";
    document.title = "Conta de jogador - RPG Manager";
    document.getElementById("sem-conta").hidden = false;
}

// "entrar" ou "criar"
let modo = "entrar";


// Já está logado (com conta de verdade)? Nem mostra o formulário.
// A "conta anônima" de quem entrou só com o código não conta.
clienteSupabase.auth.getSession().then(function(resposta) {
    const sessao = resposta.data.session;

    if (sessao && !sessao.user.is_anonymous) {
        window.location.href = PAGINA_DEPOIS_DO_LOGIN;
    }
});


function mostrarMensagem(texto, tipo) {
    mensagemLogin.textContent = texto;
    mensagemLogin.dataset.tipo = tipo; // "erro" ou "aviso" (cores no CSS)
    mensagemLogin.hidden = false;
}

// As mensagens do Supabase vêm em inglês: traduz as mais comuns
function traduzirErro(erro) {
    const texto = erro.message || "";

    if (texto.includes("Invalid login credentials")) {
        return "E-mail ou senha errados.";
    }
    if (texto.includes("Email not confirmed")) {
        return "Confirme o seu e-mail antes de entrar (veja a caixa de entrada).";
    }
    if (texto.includes("User already registered")) {
        return "Já existe uma conta com esse e-mail. Tente entrar.";
    }
    if (texto.includes("Password should be")) {
        return "A senha precisa ter pelo menos 6 caracteres.";
    }
    // O e-mail grátis do Supabase manda poucos e-mails por hora
    if (texto.includes("rate limit")) {
        return "Muita gente criou conta agora há pouco. Espere alguns minutos e tente de novo.";
    }
    if (texto.includes("Failed to fetch")) {
        return "Sem conexão com o servidor. Confira a internet.";
    }

    return `Não deu certo: ${texto}`;
}


botaoTrocarModo.addEventListener("click", function() {
    modo = modo === "entrar" ? "criar" : "entrar";

    const criando = modo === "criar";

    tituloLogin.textContent = criando ? "Criar conta" : "Entrar";
    botaoEntrar.textContent = criando ? "Criar conta" : "Entrar";
    textoTrocarModo.textContent = criando ? "Já tem conta?" : "Primeira vez aqui?";
    botaoTrocarModo.textContent = criando ? "Entrar" : "Criar conta";
    campoSenha.autocomplete = criando ? "new-password" : "current-password";

    // Jogador criando conta: pede o nome (é o que o mestre vai ver)
    grupoNome.hidden = !(criando && ehJogador);
    campoNome.required = criando && ehJogador;

    mensagemLogin.hidden = true;
});


// "async" deixa usar "await": o código espera a resposta do servidor
// antes de seguir para a próxima linha, sem travar a página.
formularioLogin.addEventListener("submit", async function(event) {
    // Sem isso, o formulário recarregaria a página
    event.preventDefault();

    const email = campoEmail.value.trim();
    const senha = campoSenha.value;

    botaoEntrar.disabled = true;
    mensagemLogin.hidden = true;

    try {
        if (modo === "entrar") {
            const { error } = await clienteSupabase.auth.signInWithPassword({
                email: email,
                password: senha
            });

            if (error) {
                mostrarMensagem(traduzirErro(error), "erro");
                return;
            }

            window.location.href = PAGINA_DEPOIS_DO_LOGIN;

        } else {
            const { data, error } = await clienteSupabase.auth.signUp({
                email: email,
                password: senha,
                options: {
                    // Fica guardado na conta (o mestre vê este nome, nunca o e-mail)
                    data: ehJogador ? { nome: campoNome.value.trim() } : {},
                    // Para onde o link de confirmação do e-mail leva
                    emailRedirectTo: new URL(PAGINA_DEPOIS_DO_LOGIN, window.location.href).href
                }
            });

            if (error) {
                mostrarMensagem(traduzirErro(error), "erro");
                return;
            }

            // Se o Supabase pedir confirmação por e-mail, ainda não há sessão
            if (!data.session) {
                mostrarMensagem("Conta criada! Abra o e-mail que o Supabase mandou e clique no link para confirmar. Depois é só entrar.", "aviso");
                return;
            }

            window.location.href = PAGINA_DEPOIS_DO_LOGIN;
        }

    } catch (erro) {
        mostrarMensagem(traduzirErro(erro), "erro");

    } finally {
        // "finally" roda sempre, deu certo ou não
        botaoEntrar.disabled = false;
    }
});
