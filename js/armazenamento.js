// Camada de dados: o ÚNICO arquivo do projeto que mexe no localStorage.
// Os outros arquivos pedem tudo para o objeto "Armazenamento":
//
//   Armazenamento.ler("personagens", {})       → lê os dados
//   Armazenamento.salvar("personagens", obj)   → grava os dados
//   Armazenamento.quandoMudar("personagens", function(valor) { ... })
//                                              → avisa quando OUTRA janela mudou
//
// Na V3, os dados vão para um servidor. Aí só ESTE arquivo muda por
// dentro: o resto do projeto continua chamando as mesmas funções.
//
// Este arquivo vem antes de todos os outros em todas as páginas.


// Campanha escolhida na roda. Cada campanha guarda os próprios dados:
// "personagens" vira "campanha:kotto:personagens", e assim por diante.
// O jogador que entra pelo código abre "jogador.html?campanha=ID":
// nesse caso, a campanha vem do endereço.
const idCampanhaAtual =
    new URLSearchParams(location.search).get("campanha") ||
    localStorage.getItem("campanhaAtual") ||
    "padrao";

function chave(nome, idCampanha = idCampanhaAtual) {
    return `campanha:${idCampanha}:${nome}`;
}


// Tudo o que o projeto guarda.
//   nome:       o nome no localStorage
//   daCampanha: true = cada campanha tem o seu (usa chave())
//   texto:      true = guardado como texto puro, sem JSON (imagens em base64)
//   semBackup:  true = não entra no arquivo de backup
const TIPOS_DE_DADO = {
    personagens:     { nome: "personagens",       daCampanha: true },
    batalha:         { nome: "estadoBatalha",     daCampanha: true },
    mapa:            { nome: "mapaPersonalizado", daCampanha: true, texto: true },
    imagens:         { nome: "imagensMestre",     daCampanha: true },

    // Névoa do mapa: se está ligada e o que o mestre já revelou (nevoa.js)
    nevoa:           { nome: "nevoa",             daCampanha: true },

    // Áreas de poder no mapa (areas.js). "soPorFuncao": quem grava são as
    // funções do banco (08-areas.sql), nunca o salvar() daqui. Assim o
    // jogador também pode, e só nas áreas dele.
    areas:           { nome: "areas",             daCampanha: true, semBackup: true, soPorFuncao: true },

    // Anúncio na tela dos jogadores ("Nero está morrendo"). É da campanha
    // para chegar, pelo banco, aos jogadores de outros aparelhos.
    anuncio:         { nome: "anuncio",           daCampanha: true, semBackup: true },

    // Cópia local da lista que vem do banco (V3). Serve para o mapa saber
    // o nome, a capa e o código da campanha sem esperar o servidor.
    campanhas:       { nome: "campanhas" },
    campanhaAtual:   { nome: "campanhaAtual", texto: true },

    // Último código digitado pelo jogador (para não precisar digitar de novo)
    ultimoCodigo:    { nome: "ultimoCodigo", texto: true },

    // Personagem que o jogador escolheu em CADA campanha, neste aparelho:
    // { idDaCampanha: idDoPersonagem }. Nunca vai para o banco: cada
    // celular lembra só o seu (e dois jogadores podem escolher o mesmo).
    meusPersonagens: { nome: "meusPersonagens" },

    // Chat: até onde li cada conversa, em CADA campanha, neste aparelho
    // { idDaCampanha: { conversa: horário } }. Nunca vai para o banco.
    chatLido:        { nome: "chatLido" },

    // Aviso rápido entre a janela do Painel do Mestre e o mapa
    inimigoParaMapa: { nome: "inimigoParaMapa" }
};

// Nome real no localStorage de um tipo (ex.: "batalha" → "campanha:kotto:estadoBatalha")
function nomeNoStorage(tipo, idCampanha) {
    const info = TIPOS_DE_DADO[tipo];

    if (!info) {
        throw new Error(`Tipo de dado desconhecido: ${tipo}`);
    }

    return info.daCampanha ? chave(info.nome, idCampanha) : info.nome;
}

// Texto guardado → valor de verdade (objeto, lista...)
function converterDoStorage(tipo, texto, padrao) {
    if (texto === null || texto === undefined) {
        return padrao;
    }

    if (TIPOS_DE_DADO[tipo].texto) {
        return texto;
    }

    return JSON.parse(texto) || padrao;
}


// ----- Banco de dados (V3) -----
// Os dados da campanha também ficam na tabela "dados_campanha" do
// Supabase, uma linha por tipo. O localStorage vira uma CÓPIA LOCAL:
// ler continua rápido (sem esperar a internet), e cada gravação
// também é enviada ao banco, sem travar a tela.

// Só as páginas do mestre carregam o Supabase. Na Visão dos Jogadores
// (neste mesmo PC) "clienteSupabase" não existe, e nada é enviado.
function temBanco() {
    return typeof clienteSupabase !== "undefined" && idCampanhaAtual !== "padrao";
}

// Horários (em milissegundos) dos envios feitos por ESTA página.
// O tempo real avisa todo mundo de cada mudança, inclusive quem mudou;
// pelo horário, a página reconhece o próprio "eco" e ignora.
const enviadosPorMim = new Set();

// Grava (ou apaga, se não houver valor) a linha de um tipo no banco
async function gravarNoBanco(tipo, idCampanha) {
    const texto = localStorage.getItem(nomeNoStorage(tipo, idCampanha));
    const valor = converterDoStorage(tipo, texto, null);
    const agora = new Date();

    if (valor !== null) {
        enviadosPorMim.add(agora.getTime());
    }

    const resposta = valor === null
        ? await clienteSupabase
            .from("dados_campanha")
            .delete()
            .eq("campanha_id", idCampanha)
            .eq("tipo", tipo)
        : await clienteSupabase
            .from("dados_campanha")
            .upsert({
                campanha_id: idCampanha,
                tipo: tipo,
                valor: valor,
                atualizado_em: agora.toISOString()
            });

    if (resposta.error) {
        throw resposta.error;
    }
}

// Fila de envio: se o mestre der 5 cliques de dano seguidos, não saem
// 5 pedidos atropelados. Enquanto um envio está a caminho, os próximos
// só marcam "manda de novo", e no fim sai a versão MAIS NOVA.
const filaDeEnvio = {};

// Tipos que não conseguiram chegar ao banco (ex.: o mestre mexeu sem
// internet). A cópia local deles é a mais nova: não pode ser trocada
// pela do banco quando a conexão voltar.
const tiposComFalha = new Set();

async function enviarParaOBanco(tipo) {
    if (!temBanco()) {
        return;
    }

    const fila = filaDeEnvio[tipo] || (filaDeEnvio[tipo] = { enviando: false, deNovo: false });

    if (fila.enviando) {
        fila.deNovo = true;
        return;
    }

    fila.enviando = true;

    try {
        do {
            fila.deNovo = false;
            await gravarNoBanco(tipo, idCampanhaAtual);
        } while (fila.deNovo);

        tiposComFalha.delete(tipo);

    } catch (erro) {
        // Fica na cópia local; a próxima gravação tenta de novo, e
        // quando a internet voltar o colocarEmDia() também reenvia
        tiposComFalha.add(tipo);
        console.error(`Não foi possível enviar "${tipo}" ao banco:`, erro);

    } finally {
        fila.enviando = false;
    }
}


// ----- Tempo real (V3) -----
// O Supabase avisa pela internet, na hora, quando uma linha de
// "dados_campanha" desta campanha muda, venha de onde vier (outro
// computador, celular...). Funciona como o evento "storage", só que
// entre aparelhos diferentes.

// Quem pediu para ser avisado de cada tipo (pelo quandoMudar)
const ouvintes = {};

function avisarOuvintes(tipo, valor) {
    for (const funcao of ouvintes[tipo] || []) {
        funcao(valor);
    }
}

// Chegou uma mudança do banco
async function receberDoBanco(linha) {
    const tipo = linha.tipo;
    const info = TIPOS_DE_DADO[tipo];

    if (!info || !info.daCampanha) {
        return;
    }

    // É o eco de uma gravação desta própria página: ignora
    const horario = Date.parse(linha.atualizado_em);

    if (enviadosPorMim.has(horario)) {
        enviadosPorMim.delete(horario);
        return;
    }

    let valor = linha.valor;

    // Mudanças muito grandes (ex.: mapa em alta resolução) podem chegar
    // sem o valor. Aí buscamos a linha inteira no banco.
    if (valor === undefined) {
        const { data, error } = await clienteSupabase
            .from("dados_campanha")
            .select("valor")
            .eq("campanha_id", idCampanhaAtual)
            .eq("tipo", tipo)
            .single();

        if (error) {
            console.error(`Não foi possível buscar "${tipo}" do banco:`, error);
            return;
        }

        valor = data.valor;
    }

    // Atualiza a cópia local. Isso também avisa as OUTRAS janelas deste
    // navegador (ex.: a Visão dos Jogadores) pelo evento "storage".
    try {
        const texto = info.texto ? valor : JSON.stringify(valor);
        localStorage.setItem(nomeNoStorage(tipo), texto);
    } catch (erro) {
        console.error(erro);
    }

    // E avisa esta página
    avisarOuvintes(tipo, valor);
}


// ----- Ao vivo (Broadcast) -----
// Para coisas que mudam MUITAS vezes por segundo, como um token sendo
// arrastado. Em vez de gravar no banco e esperar ele avisar, a mensagem
// vai direto para quem está olhando, e nada é guardado. O valor final
// continua sendo salvo no banco do jeito de sempre (Armazenamento.salvar).
//
// Dois caminhos ao mesmo tempo:
//   - Supabase Broadcast: outros aparelhos (o celular do jogador)
//   - BroadcastChannel do navegador: outras janelas DESTE computador
//     (a Visão dos Jogadores aberta na TV pelo botão do mapa)

let canalTempoReal = null;
let canalConectado = false;

const canalLocal = "BroadcastChannel" in window
    ? new BroadcastChannel(`ao-vivo-${idCampanhaAtual}`)
    : null;

const ouvintesAoVivo = {};

function receberAoVivo(mensagem) {
    for (const funcao of ouvintesAoVivo[mensagem.evento] || []) {
        funcao(mensagem.dados);
    }
}

if (canalLocal) {
    canalLocal.addEventListener("message", function(event) {
        receberAoVivo(event.data);
    });
}


// ----- Estado da conexão (V4) -----
// "conectando", "conectado" ou "desconectado". O selo da tela
// (js/conexao.js) pede para ser avisado com quandoMudarConexao.
let estadoConexao = "conectando";
let conexaoCaiu = false;          // caiu depois de ter conectado?
const ouvintesConexao = [];

function mudarConexao(novo) {
    if (novo === estadoConexao) {
        return;
    }

    estadoConexao = novo;

    for (const funcao of ouvintesConexao) {
        funcao(novo);
    }
}

// Olha a internet do aparelho e o canal do Supabase e decide o estado.
// Roda quando o canal avisa algo, quando a internet cai/volta e, por
// garantia, a cada poucos segundos.
function verificarConexao() {
    if (!canalTempoReal) {
        return;
    }

    // "joined" = o canal está ligado no Supabase
    if (canalTempoReal.state) {
        canalConectado = canalTempoReal.state === "joined";
    }

    if (navigator.onLine && canalConectado) {
        const voltou = conexaoCaiu;
        conexaoCaiu = false;
        mudarConexao("conectado");

        if (voltou) {
            colocarEmDia();
        }

    } else if (estadoConexao === "conectado" || !navigator.onLine) {
        conexaoCaiu = true;
        mudarConexao("desconectado");
    }
}

// Duas listas são iguais mesmo com as chaves em outra ordem?
// (o banco guarda o JSON com as chaves reorganizadas)
function comChavesEmOrdem(valor) {
    if (Array.isArray(valor)) {
        return valor.map(comChavesEmOrdem);
    }

    if (valor && typeof valor === "object") {
        const ordenado = {};

        for (const chave of Object.keys(valor).sort()) {
            ordenado[chave] = comChavesEmOrdem(valor[chave]);
        }

        return ordenado;
    }

    return valor;
}

function mesmoValor(a, b) {
    return JSON.stringify(comChavesEmOrdem(a)) === JSON.stringify(comChavesEmOrdem(b));
}

// A conexão voltou: enquanto estávamos fora, o tempo real não avisou
// nada. Então reenviamos o que falhou e buscamos o resto no banco.
async function colocarEmDia() {
    // Foto da lista ANTES de reenviar (o reenvio tira os tipos dela)
    const pendentes = new Set(tiposComFalha);

    for (const tipo of pendentes) {
        enviarParaOBanco(tipo);
    }

    const { data, error } = await clienteSupabase
        .from("dados_campanha")
        .select("tipo, valor")
        .eq("campanha_id", idCampanhaAtual);

    if (error) {
        console.error("Não foi possível colocar os dados em dia:", error);
        return;
    }

    for (const linha of data) {
        const info = TIPOS_DE_DADO[linha.tipo];

        if (!info || !info.daCampanha || pendentes.has(linha.tipo)) {
            continue;
        }

        const local = converterDoStorage(linha.tipo, localStorage.getItem(nomeNoStorage(linha.tipo)), null);

        if (mesmoValor(local, linha.valor)) {
            continue;
        }

        try {
            const texto = info.texto ? linha.valor : JSON.stringify(linha.valor);
            localStorage.setItem(nomeNoStorage(linha.tipo), texto);
        } catch (erro) {
            console.error(erro);
        }

        avisarOuvintes(linha.tipo, linha.valor);
    }
}


const Armazenamento = {

    // Manda uma mensagem ao vivo (ex.: "token", { id, x, y }).
    // Quem mandou não recebe de volta.
    avisarAoVivo(evento, dados) {
        const mensagem = { evento, dados };

        if (canalLocal) {
            canalLocal.postMessage(mensagem);
        }

        // Só depois de conectado: antes disso, as mensagens ficariam
        // presas numa fila e chegariam todas atrasadas de uma vez
        if (canalTempoReal && canalConectado) {
            canalTempoReal.send({
                type: "broadcast",
                event: "ao-vivo",
                payload: mensagem
            });
        }
    },

    // Chama "funcao(dados)" quando chegar uma mensagem ao vivo desse evento
    quandoChegarAoVivo(evento, funcao) {
        (ouvintesAoVivo[evento] || (ouvintesAoVivo[evento] = [])).push(funcao);
    },

    // Liga a escuta do banco para a campanha atual. As páginas que
    // acompanham a batalha (mapa, Painel do Mestre) chamam uma vez.
    ligarTempoReal() {
        if (!temBanco()) {
            return;
        }

        canalTempoReal = clienteSupabase
            .channel(`campanha-${idCampanhaAtual}`)
            .on("broadcast", { event: "ao-vivo" }, function(mensagem) {
                receberAoVivo(mensagem.payload);
            })
            .on(
                "postgres_changes",
                {
                    event: "*",                 // INSERT ou UPDATE
                    schema: "public",
                    table: "dados_campanha",
                    filter: `campanha_id=eq.${idCampanhaAtual}`
                },
                function(mudanca) {
                    if (mudanca.new && mudanca.new.tipo) {
                        receberDoBanco(mudanca.new);
                    }
                }
            )
            .subscribe(function(estado) {
                canalConectado = estado === "SUBSCRIBED";

                if (estado === "CHANNEL_ERROR" || estado === "TIMED_OUT") {
                    console.error("Tempo real: não foi possível conectar.", estado);
                    conexaoCaiu = true;
                    mudarConexao("desconectado");
                }

                verificarConexao();
            });

        // A internet do aparelho caiu ou voltou
        window.addEventListener("offline", verificarConexao);
        window.addEventListener("online", verificarConexao);
        setInterval(verificarConexao, 3000);
        verificarConexao();

        // Quem já pediu para ser avisado recebe o estado inicial
        for (const funcao of ouvintesConexao) {
            funcao(estadoConexao);
        }
    },

    // Chama "funcao(estado)" agora e sempre que a conexão mudar.
    // Só funciona nas páginas que ligaram o tempo real.
    quandoMudarConexao(funcao) {
        ouvintesConexao.push(funcao);

        if (canalTempoReal) {
            funcao(estadoConexao);
        }
    },

    // Lê um dado. Se ele não existir, devolve o "padrao".
    ler(tipo, padrao = null) {
        const texto = localStorage.getItem(nomeNoStorage(tipo));
        return converterDoStorage(tipo, texto, padrao);
    },

    // Grava um dado. Se não couber no navegador, dá erro (quem chama
    // decide o que fazer com o try/catch). Dados da campanha também
    // vão para o banco.
    salvar(tipo, valor) {
        const texto = TIPOS_DE_DADO[tipo].texto ? valor : JSON.stringify(valor);
        localStorage.setItem(nomeNoStorage(tipo), texto);

        if (TIPOS_DE_DADO[tipo].daCampanha) {
            enviarParaOBanco(tipo);
        }
    },

    // Muda só a cópia local (e avisa as outras janelas deste navegador).
    // Para o que já foi gravado no banco por uma função dele.
    guardarCopia(tipo, valor) {
        localStorage.setItem(nomeNoStorage(tipo), JSON.stringify(valor));
    },

    // Grava um dado numa campanha que NÃO é a aberta agora e espera o
    // banco confirmar (ex.: os fixos, logo depois de criar a campanha).
    async salvarEmCampanha(tipo, idCampanha, valor) {
        const texto = TIPOS_DE_DADO[tipo].texto ? valor : JSON.stringify(valor);
        localStorage.setItem(nomeNoStorage(tipo, idCampanha), texto);

        await gravarNoBanco(tipo, idCampanha);
    },

    // Sem idCampanha: apaga da campanha atual (e do banco).
    // Com idCampanha: só a cópia local (usado ao excluir a campanha;
    // no banco, os dados somem junto com ela).
    apagar(tipo, idCampanha) {
        localStorage.removeItem(nomeNoStorage(tipo, idCampanha));

        if (idCampanha === undefined && TIPOS_DE_DADO[tipo].daCampanha) {
            enviarParaOBanco(tipo);
        }
    },

    // Ao abrir uma campanha: traz os dados do banco para a cópia local.
    // O que só existe aqui (dados de antes da V3) sobe para o banco,
    // menos quando "somenteLer" é true (o jogador não pode gravar).
    async baixarCampanha(idCampanha, somenteLer = false) {
        const { data, error } = await clienteSupabase
            .from("dados_campanha")
            .select("tipo, valor")
            .eq("campanha_id", idCampanha);

        if (error) {
            throw error;
        }

        for (const tipo in TIPOS_DE_DADO) {
            const info = TIPOS_DE_DADO[tipo];

            if (!info.daCampanha) {
                continue;
            }

            const linha = data.find(function(l) { return l.tipo === tipo; });
            const nomeLocal = nomeNoStorage(tipo, idCampanha);

            if (linha) {
                // O banco manda: atualiza a cópia local
                const texto = info.texto ? linha.valor : JSON.stringify(linha.valor);
                localStorage.setItem(nomeLocal, texto);

            } else if (info.soPorFuncao) {
                // Não está no banco: a cópia local é velha
                localStorage.removeItem(nomeLocal);

            } else if (!somenteLer && localStorage.getItem(nomeLocal) !== null) {
                // Só existe aqui: sobe para o banco
                await gravarNoBanco(tipo, idCampanha);
            }
        }
    },

    // Chama "funcao(valorNovo)" quando OUTRA janela ou OUTRO aparelho
    // muda esse dado. Outras janelas deste navegador: evento "storage"
    // (que só dispara nas outras janelas). Outros aparelhos: tempo real.
    quandoMudar(tipo, funcao) {
        (ouvintes[tipo] || (ouvintes[tipo] = [])).push(funcao);

        window.addEventListener("storage", function(event) {
            if (event.key === nomeNoStorage(tipo)) {
                funcao(converterDoStorage(tipo, event.newValue, null));
            }
        });
    },

    // Apaga tudo o que uma campanha guardou (ao excluir a campanha)
    apagarCampanha(idCampanha) {
        for (const tipo in TIPOS_DE_DADO) {
            if (TIPOS_DE_DADO[tipo].daCampanha) {
                this.apagar(tipo, idCampanha);
            }
        }
    },

    // Muda o id de uma campanha nos dados guardados (ex.: "kotto" vira
    // o id que o banco deu). Personagens, batalha etc. vão junto.
    moverCampanha(idAntigo, idNovo) {
        for (const tipo in TIPOS_DE_DADO) {
            if (!TIPOS_DE_DADO[tipo].daCampanha) {
                continue;
            }

            const nomeAntigo = nomeNoStorage(tipo, idAntigo);
            const valor = localStorage.getItem(nomeAntigo);

            if (valor === null) {
                continue;
            }

            // Tira antes de gravar: o mapa pode ser grande
            localStorage.removeItem(nomeAntigo);
            localStorage.setItem(nomeNoStorage(tipo, idNovo), valor);
        }

        if (localStorage.getItem("campanhaAtual") === idAntigo) {
            localStorage.setItem("campanhaAtual", idNovo);
        }
    },

    // ----- Backup da campanha atual -----

    // Os dados da campanha num objeto só. Os nomes são os antigos
    // ("estadoBatalha"...) para os backups já baixados continuarem valendo.
    exportarCampanha() {
        const dados = {};

        for (const tipo in TIPOS_DE_DADO) {
            if (TIPOS_DE_DADO[tipo].daCampanha && !TIPOS_DE_DADO[tipo].semBackup) {
                dados[TIPOS_DE_DADO[tipo].nome] = this.ler(tipo);
            }
        }

        return dados;
    },

    // Grava os dados de um backup na campanha atual.
    // Se não couber, desfaz tudo e devolve false.
    importarCampanha(dados) {
        const tipos = Object.keys(TIPOS_DE_DADO).filter(function(tipo) {
            return TIPOS_DE_DADO[tipo].daCampanha && !TIPOS_DE_DADO[tipo].semBackup;
        });

        // Guarda como está agora, para poder voltar atrás se der erro
        const antes = {};
        for (const tipo of tipos) {
            antes[tipo] = this.ler(tipo);
        }

        // Grava um valor, ou apaga se ele for vazio
        const gravar = (tipo, valor) => {
            if (valor === null || valor === undefined) {
                this.apagar(tipo);
            } else {
                this.salvar(tipo, valor);
            }
        };

        try {
            for (const tipo of tipos) {
                gravar(tipo, dados[TIPOS_DE_DADO[tipo].nome]);
            }
            return true;

        } catch (erro) {
            console.error(erro);

            for (const tipo of tipos) {
                gravar(tipo, antes[tipo]);
            }
            return false;
        }
    }
};


// ----- Dados de antes das campanhas -----
// Antes tudo ficava em "personagens", "estadoBatalha"... sem campanha.
// A primeira campanha aberta que ainda não tem dados herda esses dados,
// para nada do que já foi feito se perder.
function migrarDadosAntigos() {
    if (idCampanhaAtual === "padrao") {
        return;
    }

    const tiposDaCampanha = Object.keys(TIPOS_DE_DADO).filter(function(tipo) {
        return TIPOS_DE_DADO[tipo].daCampanha && !TIPOS_DE_DADO[tipo].semBackup;
    });

    const temDadosAntigos = tiposDaCampanha.some(function(tipo) {
        return localStorage.getItem(TIPOS_DE_DADO[tipo].nome) !== null;
    });

    const campanhaJaTemDados = localStorage.getItem(nomeNoStorage("personagens")) !== null;

    if (!temDadosAntigos || campanhaJaTemDados) {
        return;
    }

    for (const tipo of tiposDaCampanha) {
        const nomeAntigo = TIPOS_DE_DADO[tipo].nome;
        const valor = localStorage.getItem(nomeAntigo);

        if (valor === null) {
            continue;
        }

        // Tira o antigo ANTES de gravar o novo: assim o mesmo dado
        // não ocupa espaço duas vezes (o mapa pode ser grande)
        localStorage.removeItem(nomeAntigo);

        try {
            localStorage.setItem(nomeNoStorage(tipo), valor);
        } catch (erro) {
            // Não coube: devolve para o lugar antigo
            localStorage.setItem(nomeAntigo, valor);
            console.error(erro);
        }
    }
}

migrarDadosAntigos();
