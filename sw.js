// Service worker do app (V4).
// É um script que o navegador deixa rodando "por trás" do site. Ele vê
// cada pedido de arquivo que as páginas fazem e decide de onde ele vem.
//
// Estratégia "primeiro a internet":
//   1. Tenta buscar o arquivo na internet (assim, todo push no GitHub
//      chega na hora, sem ficar preso numa versão velha).
//   2. Deu certo? Guarda uma cópia no cache.
//   3. Sem internet? Entrega a cópia guardada, e o app ainda abre.
//
// Só arquivos do próprio site passam por aqui. Os pedidos ao Supabase
// (banco, login, tempo real) seguem direto, sem cache.

const NOME_DO_CACHE = "rpg-manager-v1";

// install: o service worker acabou de ser baixado.
// skipWaiting = já começa a valer, sem esperar fechar as abas abertas.
self.addEventListener("install", function() {
    self.skipWaiting();
});

// activate: apaga caches de versões antigas e assume as páginas abertas
self.addEventListener("activate", function(event) {
    event.waitUntil(
        caches.keys()
            .then(function(nomes) {
                return Promise.all(
                    nomes
                        .filter(function(nome) { return nome !== NOME_DO_CACHE; })
                        .map(function(nome) { return caches.delete(nome); })
                );
            })
            .then(function() { return self.clients.claim(); })
    );
});

// fetch: uma página pediu um arquivo
self.addEventListener("fetch", function(event) {
    const pedido = event.request;
    const doProprioSite = new URL(pedido.url).origin === self.location.origin;

    // Só "GET" (buscar) do próprio site; o resto o navegador faz sozinho
    if (pedido.method !== "GET" || !doProprioSite) {
        return;
    }

    event.respondWith(
        fetch(pedido)
            .then(function(resposta) {
                if (resposta.ok) {
                    const copia = resposta.clone();   // a resposta só pode ser lida uma vez
                    caches.open(NOME_DO_CACHE).then(function(cache) {
                        cache.put(pedido, copia);
                    });
                }

                return resposta;
            })
            .catch(function() {
                // Sem internet: usa a cópia guardada (ignorando "?campanha=..." etc.)
                return caches.match(pedido, { ignoreSearch: true });
            })
    );
});
