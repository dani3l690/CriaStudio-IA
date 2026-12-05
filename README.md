# CriaStudio IA — v1.0.1

Um único aplicativo Android (Capacitor 6, pt-BR, tema escuro) que reúne 3 ferramentas:

1. **Criar App/Site** — descreva por texto ou voz e a IA gera um site/app em um único arquivo HTML, com prévia, salvar, compartilhar e **publicar** (Netlify Drop, GitHub Pages ou tiiny.host).
2. **Cortar Vídeo** — corte online com o quso.ai ou encontre os melhores momentos de um vídeo do celular (análise de áudio) e exporte em 9:16 com legenda.
3. **Ferramentas de Animação** — 18 ferramentas gratuitas e open source para criar animações, citadas no reel do @nikolassfaria, com busca, filtros e favoritos. Funciona offline.

- **appId:** `com.criastudioia.app`
- **Ícone:** `resources/icon.png` (512×512), aplicado aos mipmaps pelo script `scripts/apply_icon.py` no workflow, depois do `npx cap sync android`.

## APIs e serviços usados

| Serviço | Para quê | Custo / limite |
|---|---|---|
| Pollinations Text API (`https://text.pollinations.ai/`) | Gerar o HTML do app/site a partir do prompt | Grátis, 100 pedidos/dia por IP. **Em 05/12/2026, às ~19:53, o teste retornou HTTP 402 — "Free limit reached"** (reseta à 00:00 UTC). O app avisa isso em pt-BR e não inventa um app falso. |
| quso.ai (iframe) | Cortar vídeos longos em clips verticais online | Plano grátis aceita importar até 150 min |
| GitHub API (só na verificação abaixo) | Confirmar os repositórios das 18 ferramentas | Sem autenticação: 10 req/min |

## Verificação das 18 ferramentas no GitHub (05/12/2026)

Verificado um a um com a API do GitHub (`/search/repositories` + `/repos/<owner>/<repo>`). Estrelas = `stargazers_count` na data.

| Ferramenta | Repositório | Estrelas | Confirmado |
|---|---|---|---|
| reanimate | — (ver busca) | — | **Não** — dois projetos com o mesmo nome: `NiazMorshed2007/reanimate` (★ 3.322, skill de animação) e `reanimate/reanimate` (★ 1.476, biblioteca Haskell). O botão abre a busca no GitHub. |
| motion-design-skill | LottieFiles/motion-design-skill | 4.169 | Sim (busca, nome exato) |
| mg-styles-15 | Vincentwei1021/mg-styles-15 | 4.552 | Sim (busca, nome exato) |
| huashu-art-motion | alchaincyf/huashu-art-motion | 8.301 | Sim (busca, nome exato) |
| anidoodle | alexgreensh/anidoodle | 2.758 | Sim (busca, nome exato) |
| Manim | ManimCommunity/manim | 43.540 | Sim (`/repos`, confirmado) |
| blender-skills | — (ver busca) | — | **Não** — vários repos com o mesmo nome (`arjun988/blender-skills` ★ 6.030, `EL4CTEO/blender-skills` ★ 4.908, `kevinbadi/blender-skills` ★ 447). O botão abre a busca no GitHub. |
| three.quarks | Alchemist0823/three.quarks | 1.419 | Sim (busca, nome exato — o caminho `albedoinc/three.quarks` não existe) |
| react-postprocessing | pmndrs/react-postprocessing | 1.910 | Sim (`/repos`, confirmado) |
| Tweakpane | cocopon/tweakpane | 4.843 | Sim (`/repos`, confirmado) |
| EffectCraft | storytold/effectcraft | 9.582 | Sim (busca, nome exato) |
| cinetic | Leonxlnx/cinetic | 1.704 | Sim (busca, nome exato) |
| motionmaxxing | Tejashmakwana/motionmaxxing | 2.006 | Sim (busca, nome exato) |
| Openverse | WordPress/openverse | 964 | Sim (`/repos`, confirmado) |
| librosa | librosa/librosa | 9.633 | Sim (`/repos`, confirmado) |
| WhisperX | m-bain/whisperX | 26.528 | Sim (`/repos`, confirmado) |
| Remotion Skills | — (ver busca) | — | **Não** — nenhum repositório com esse nome exato; há `haidrrrry/claude-remotion-skill` (★ 1.581) e `wshuyi/remotion-video-skill` (★ 492). O botão abre a busca no GitHub. |
| FFmpeg | FFmpeg/FFmpeg | 68.958 | Sim (`/repos`, confirmado) |

**Resumo: 15 de 18 confirmadas; 3 não confirmadas** (reanimate, blender-skills, Remotion Skills) — no app, essas três mostram "link não confirmado" e abrem a busca no GitHub.

## Publicar o site criado

Nenhum host gratuito publica por API sem conta/token, então o fluxo é honesto e manual:

1. Toque em **🌐 Publicar site** — o HTML é salvo no aparelho e o Netlify Drop abre no navegador.
2. No Netlify Drop, escolha o arquivo HTML salvo — o site fica no ar de graça.
3. Alternativas dentro do app: **GitHub Pages** e **tiiny.host**.

## Publicar na Google Play Store

Publicar um app na Google Play Store não dá para fazer direto do celular: precisa de uma conta de desenvolvedor Google Play (US$ 25, pago uma vez) e de uma versão assinada do app (AAB), que é um passo separado. (Aviso também dentro do app, na aba Sobre.)

## Limitações reais

- **Pollinations tem limite diário (100/dia por IP).** Quando acaba, o app avisa "o serviço gratuito atingiu o limite de hoje, tente mais tarde" e não gera nada falso. Na verificação de 05/12/2026 o limite já estava esgotado (HTTP 402).
- **O app gera sites/apps em HTML** que rodam no navegador. Virar um APK de verdade, instalável na Play Store, é outro passo (empacotar o HTML com Capacitor, assinar, conta de desenvolvedor).
- **Cortar vídeo:** o celular não roda o AutoClip completo (programa de PC). O modo local analisa só o áudio (energia RMS por segundo) e exporta clips de ~30 s em WebM via canvas + MediaRecorder; a qualidade depende do aparelho. O modo online usa o quso.ai, que envia `X-Frame-Options: SAMEORIGIN` e **bloqueia o enquadramento em iframe** (verificado por curl em 05/12/2026) — a área do iframe fica em branco dentro do app e o botão "Abrir o quso.ai no navegador" é o caminho que funciona.
- **Microfone** (Web Speech API) pode não funcionar em alguns aparelhos/WebView — o app avisa e pede para digitar.
- **Dados no aparelho:** projetos, cortes e favoritos ficam em `localStorage` e na pasta de dados do app. Desinstalar o app apaga tudo — não há backup na nuvem.
- **Ferramentas de animação:** a lista é estática (array no `app.js`) e funciona offline; 3 links não foram confirmados (ver tabela acima).

## Auditoria pré-entrega (v1.0.1, 05/12/2026)

Antes de subir para o GitHub, o projeto passou por análise e teste com DOM simulado em node (**35 testes, todos passando**: extração de HTML, escolha de momentos, busca/filtros/favoritos, fluxo de gerar com sucesso/402/resposta inválida, publicar, salvar/excluir projetos). Erros encontrados e corrigidos nesta versão:

1. **"Assistir" corte abria aba em branco** — o player usava `window.open` com URL blob, que não existe fora do WebView. Agora o vídeo toca num player dentro do próprio app, lendo o arquivo com `Filesystem.readFile` e tocando por blob URL.
2. **Exportar clip podia travar** — o código esperava o evento `seeked` depois de mudar `currentTime`, mas se o vídeo já estava naquele tempo o evento nunca dispara. Agora usa `waitSeek()` com timeout de 2 s.
3. **Validação do HTML gerado rígida demais** — rejeitava respostas válidas que começam só com `<!DOCTYPE html>`. Teste relaxado.
4. **Arquivos salvos na pasta de cache** — o Android pode limpar o cache e apagar projetos/cortes. Agora tudo vai para a pasta de dados do app (`DATA`).
5. **MediaRecorder sem fallback de codec** — agora tenta vp9, vp8 e webm genérico conforme o suporte do aparelho.

Funções adicionadas na auditoria: botão **📋 Copiar código** na prévia do site gerado; botão **🌐 Publicar** em cada projeto salvo (publica direto sem precisar abrir o projeto antes); contador **"Mostrando X de 18 ferramentas"** na aba Ferramentas.

## Build do APK (GitHub Actions)

O workflow `.github/workflows/build-apk.yml` roda em `ubuntu-latest` com Java 17 (Temurin) e Node 20, usa o Android SDK pré-instalado do runner (`ANDROID_HOME=/usr/local/lib/android/sdk`), faz `npm ci`, `npx cap add android` (se faltar), `npx cap sync android`, aplica o ícone personalizado (`scripts/apply_icon.py`, com `pillow` instalado via pip se precisar), compila com Gradle (`assembleDebug`) e publica o artefato **`criastudio-ia-apk`**.

> Não há build local: a VM não tem Android SDK. Para gerar o APK: criar o repositório no GitHub, enviar os arquivos e rodar o workflow.

## Estrutura

```
estudio-ia/
├── package.json / package-lock.json   (Capacitor 6: core, cli, android, filesystem, share)
├── capacitor.config.json              (appId com.criastudioia.app, appName "CriaStudio IA")
├── www/
│   ├── index.html                     (4 abas + splash + modal de tela cheia)
│   ├── app.js                         (lógica das 3 ferramentas)
│   ├── style.css                      (tema escuro)
│   └── icon.png                       (ícone, 512×512)
├── resources/icon.png                 (ícone base)
├── scripts/apply_icon.py              (gera os mipmaps do launcher)
├── .github/workflows/build-apk.yml
└── README.md
```
