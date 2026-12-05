/* CriaStudio IA — v1.0.1 (auditoria: correções de reprodução, exportação e durabilidade)
   3 ferramentas: Criar App/Site (Pollinations), Cortar Vídeo (quso.ai + análise local),
   Ferramentas de Animação (lista estática, funciona offline).
   Regras de arquivos (lição de bug anterior): para ASSISTIR, leia com Filesystem.readFile
   e toque por blob URL — NUNCA Capacitor.convertFileSrc. Para COMPARTILHAR/BAIXAR use
   Share.share com files:[caminho] — nunca url:. Nunca guarde blob URL no localStorage.
*/
'use strict';

/* ---------- util ---------- */
const $ = id => document.getElementById(id);
const Cap = () => (window.Capacitor && window.Capacitor.Plugins) || null;
const FS = () => { const p = Cap(); return p && p.Filesystem; };
const SH = () => { const p = Cap(); return p && p.Share; };
function b64encode(str){ return btoa(unescape(encodeURIComponent(str))); }
function b64decode(b64){ return decodeURIComponent(escape(atob(b64))); }
function today(){ const d = new Date(); return d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}); }
function slugify(s){ return (s||'projeto').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,40) || 'projeto'; }
function setStatus(el, msg, kind){ el.textContent = msg || ''; el.className = 'status' + (kind ? ' ' + kind : ''); }
function loadJSON(key, fallback){ try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch(e){ return fallback; } }
function saveJSON(key, val){ try { localStorage.setItem(key, JSON.stringify(val)); } catch(e){} }

/* Extrai o HTML de dentro de cercas ```html ... ``` se vier assim; senão devolve o texto. */
function extractHtml(text){
  if(!text) return '';
  const m = text.match(/```(?:html)?\s*([\s\S]*?)```/i);
  if(m) return m[1].trim();
  return text.trim();
}
/* Escolhe os N melhores trechos de ~30s sem sobreposição a partir da energia por segundo. */
function pickBestMoments(energyPerSec, clipLen, count, minGap){
  clipLen = clipLen || 30; count = count || 5; minGap = (minGap == null ? 5 : minGap);
  const n = energyPerSec.length;
  if(n < clipLen) return [];
  const scored = [];
  for(let s = 0; s + clipLen <= n; s++){
    let sum = 0;
    for(let i = s; i < s + clipLen; i++) sum += energyPerSec[i];
    scored.push({start: s, score: sum / clipLen});
  }
  scored.sort((a,b) => b.score - a.score);
  const chosen = [];
  for(const c of scored){
    if(chosen.length >= count) break;
    if(chosen.every(o => Math.abs(o.start - c.start) >= clipLen + minGap)) chosen.push(c);
  }
  chosen.sort((a,b) => a.start - b.start);
  return chosen.map(c => ({start: c.start, end: Math.min(c.start + clipLen, n)}));
}
/* Espera o vídeo chegar ao tempo pedido, com timeout — se o vídeo já estiver
   nesse tempo, o evento 'seeked' nunca dispara e a espera travaria. */
function waitSeek(v, time){
  return new Promise(res => {
    if(Math.abs(v.currentTime - time) < 0.15){ res(); return; }
    let done = false;
    const finish = () => { if(!done){ done = true; res(); } };
    v.onseeked = finish;
    setTimeout(finish, 2000);
    v.currentTime = time;
  });
}
function fmtTime(s){ const m = Math.floor(s/60), r = Math.floor(s%60); return m + ':' + String(r).padStart(2,'0'); }

/* Salva texto como arquivo no aparelho (Filesystem) ou baixa via blob no navegador. */
async function saveTextFile(fileName, text, mime){
  const fs = FS();
  if(fs){
    try{
      const r = await fs.writeFile({path: fileName, data: b64encode(text), directory: 'DATA'});
      return {ok: true, path: fileName, uri: r.uri};
    }catch(e){
      return {ok: false, error: 'Não consegui salvar o arquivo no aparelho: ' + (e && e.message ? e.message : 'erro desconhecido')};
    }
  }
  try{
    const blob = new Blob([text], {type: mime || 'text/html'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = fileName;
    document.body.appendChild(a); a.click(); a.remove();
    return {ok: true, path: fileName, uri: null};
  }catch(e){ return {ok: false, error: 'Não consegui baixar o arquivo: ' + (e && e.message ? e.message : 'erro desconhecido')}; }
}
/* Compartilha um arquivo já salvo: SEMPRE files:[caminho], nunca url:. */
async function shareSavedFile(filePath, uri, title, text){
  const sh = SH();
  if(sh && uri){
    try{ await sh.share({title: title, text: text || title, files: [uri], dialogTitle: title}); return {ok:true}; }
    catch(e){ return {ok:false, error:'Compartilhamento cancelado ou indisponível.'}; }
  }
  if(navigator.share){
    try{ await navigator.share({title: title, text: text || title}); return {ok:true}; }
    catch(e){ return {ok:false, error:'Compartilhamento cancelado.'}; }
  }
  return {ok:false, error:'Compartilhar não está disponível neste aparelho.'};
}

/* ---------- splash + abas ---------- */
setTimeout(() => { const s = $('splash'); if(s) s.classList.add('hidden'); }, 2000);
document.querySelectorAll('nav button').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('nav button').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    $(btn.dataset.tab).classList.add('active');
    window.scrollTo(0, 0);
  });
});

/* ============================================================
   ABA 1 — CRIAR APP/SITE
   ============================================================ */
let currentHtml = '', currentPrompt = '', currentFileName = '';

document.querySelectorAll('.example').forEach(b => {
  b.addEventListener('click', () => { $('prompt').value = b.dataset.ex; $('prompt').focus(); });
});

/* Microfone: Web Speech API pt-BR */
(function setupMic(){
  const btn = $('btn-mic');
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if(!SR){ btn.disabled = true; btn.textContent = '🎤 Microfone indisponível'; $('status-criar').textContent = 'Neste aparelho o microfone não funciona — digite o tema.'; return; }
  btn.addEventListener('click', () => {
    const rec = new SR();
    rec.lang = 'pt-BR'; rec.interimResults = false; rec.maxAlternatives = 1;
    btn.disabled = true; btn.textContent = '🎤 Ouvindo...';
    rec.onresult = e => { const t = e.results[0][0].transcript; const ta = $('prompt'); ta.value = (ta.value ? ta.value + ' ' : '') + t; };
    rec.onerror = () => { setStatus($('status-criar'), 'Não consegui ouvir. Tente de novo ou digite o tema.', 'error'); };
    rec.onend = () => { btn.disabled = false; btn.textContent = '🎤 Falar'; };
    try{ rec.start(); }catch(e){ btn.disabled = false; btn.textContent = '🎤 Falar'; }
  });
})();

$('btn-gerar').addEventListener('click', async () => {
  const prompt = $('prompt').value.trim();
  if(!prompt){ setStatus($('status-criar'), 'Digite o que você quer criar antes de gerar.', 'error'); return; }
  if(!navigator.onLine){ setStatus($('status-criar'), 'Sem internet. Conecte-se e tente de novo.', 'error'); return; }
  const btn = $('btn-gerar');
  btn.disabled = true;
  $('progress-wrap').classList.remove('hidden');
  const bar = $('progress-bar');
  bar.style.width = '15%';
  setStatus($('status-criar'), 'Pedindo para a IA criar seu app/site...');

  const sysPrompt = 'Você é um programador. Responda APENAS com UM arquivo HTML único e completo ' +
    '(HTML+CSS+JS embutidos, sem dependências externas, em português brasileiro) que realize o pedido abaixo. ' +
    'O arquivo deve funcionar sozinho ao abrir no navegador. Não escreva nenhuma explicação fora do código. Pedido: ' + prompt;

  let html = '';
  try{
    const res = await fetch('https://text.pollinations.ai/' + encodeURIComponent(sysPrompt), {method: 'GET'});
    bar.style.width = '70%';
    if(res.status === 402){
      setStatus($('status-criar'), 'O serviço gratuito atingiu o limite de hoje (100 pedidos por dia). Tente mais tarde ou amanhã — não foi gerado nenhum app.', 'error');
      bar.style.width = '0%'; btn.disabled = false; return;
    }
    if(!res.ok){ setStatus($('status-criar'), 'O serviço de IA respondeu com erro (' + res.status + '). Tente de novo em alguns minutos.', 'error'); bar.style.width = '0%'; btn.disabled = false; return; }
    const text = await res.text();
    html = extractHtml(text);
    if(!html || html.length < 100 || !/<html|<!doctype html/i.test(html)){
      setStatus($('status-criar'), 'A IA não devolveu um arquivo válido. Tente de novo com um pedido mais simples.', 'error');
      bar.style.width = '0%'; btn.disabled = false; return;
    }
  }catch(e){
    setStatus($('status-criar'), 'Sem conexão com o serviço de IA. Verifique a internet e tente de novo.', 'error');
    bar.style.width = '0%'; btn.disabled = false; return;
  }

  currentHtml = html; currentPrompt = prompt;
  currentFileName = slugify(prompt) + '-' + Date.now() + '.html';
  $('preview-frame').srcdoc = html;
  $('preview-card').classList.remove('hidden');
  $('publish-card').classList.remove('hidden');
  bar.style.width = '100%';
  setStatus($('status-criar'), 'Pronto! Veja a prévia abaixo.', 'ok');

  /* Salva em "Meus projetos" (título, data, html, nomeArquivo, caminho — sem blob URL) */
  const projetos = loadJSON('criastudio_projetos', []);
  projetos.unshift({titulo: prompt.slice(0, 40), data: today(), html: html, nomeArquivo: currentFileName, caminho: currentFileName});
  saveJSON('criastudio_projetos', projetos.slice(0, 30));
  renderProjetos();
  btn.disabled = false;
});

/* Copiar código HTML — adicionado na auditoria: faltava um jeito rápido de
   levar o código gerado para outro lugar sem salvar/compartilhar o arquivo. */
$('btn-copiar-html').addEventListener('click', async () => {
  if(!currentHtml) return;
  try{
    if(navigator.clipboard && navigator.clipboard.writeText){ await navigator.clipboard.writeText(currentHtml); }
    else{
      const ta = document.createElement('textarea');
      ta.value = currentHtml; document.body.appendChild(ta); ta.select();
      document.execCommand('copy'); ta.remove();
    }
    setStatus($('status-criar'), 'Código HTML copiado!', 'ok');
  }catch(e){ setStatus($('status-criar'), 'Não consegui copiar neste aparelho.', 'error'); }
});
$('btn-fullscreen').addEventListener('click', () => {
  $('full-frame').srcdoc = currentHtml;
  $('modal-full').classList.add('open');
});
$('btn-fechar-full').addEventListener('click', () => {
  $('modal-full').classList.remove('open');
  $('full-frame').srcdoc = '';
});
$('btn-salvar-html').addEventListener('click', async () => {
  if(!currentHtml) return;
  const r = await saveTextFile(currentFileName, currentHtml, 'text/html');
  setStatus($('status-criar'), r.ok ? 'Arquivo salvo: ' + r.path : r.error, r.ok ? 'ok' : 'error');
});
$('btn-share-html').addEventListener('click', async () => {
  if(!currentHtml) return;
  const r = await saveTextFile(currentFileName, currentHtml, 'text/html');
  if(!r.ok){ setStatus($('status-criar'), r.error, 'error'); return; }
  const s = await shareSavedFile(r.path, r.uri, 'Meu site — CriaStudio IA', 'Site criado com o CriaStudio IA');
  setStatus($('status-criar'), s.ok ? 'Compartilhado!' : s.error, s.ok ? 'ok' : 'error');
});

/* --- Publicar site: salva o HTML e abre o host no navegador.
   Nenhum host gratuito publica por API sem conta/token, então o fluxo é
   salvar o arquivo + abrir o host, com o passo a passo dentro do app. --- */
$('btn-publicar').addEventListener('click', async () => {
  if(!currentHtml){ setStatus($('status-publicar'), 'Gere o site primeiro.', 'error'); return; }
  const r = await saveTextFile(currentFileName, currentHtml, 'text/html');
  if(!r.ok){ setStatus($('status-publicar'), r.error, 'error'); return; }
  setStatus($('status-publicar'), 'Arquivo salvo (' + r.path + '). Abrindo o Netlify Drop — escolha o arquivo HTML salvo para publicar. O site fica no ar de graça.', 'ok');
  window.open('https://app.netlify.com/drop', '_blank');
});
document.querySelectorAll('[data-host]').forEach(b => {
  b.addEventListener('click', () => window.open(b.dataset.host, '_blank'));
});

function renderProjetos(){
  const lista = $('lista-projetos');
  const projetos = loadJSON('criastudio_projetos', []);
  if(!projetos.length){ lista.innerHTML = '<p>Nenhum projeto salvo ainda.</p>'; return; }
  lista.innerHTML = '';
  projetos.forEach((p, i) => {
    const div = document.createElement('div');
    div.className = 'list-item';
    div.innerHTML = '<div class="t"></div><div class="d"></div>';
    div.querySelector('.t').textContent = p.titulo;
    div.querySelector('.d').textContent = p.data + ' • ' + (p.nomeArquivo || '');
    const acts = document.createElement('div');
    acts.className = 'actions';
    const bAbrir = document.createElement('button'); bAbrir.className = 'btn secondary small'; bAbrir.type = 'button'; bAbrir.textContent = 'Abrir';
    bAbrir.onclick = () => { currentHtml = p.html; currentPrompt = p.titulo; currentFileName = p.nomeArquivo; $('preview-frame').srcdoc = p.html; $('preview-card').classList.remove('hidden'); $('publish-card').classList.remove('hidden'); document.querySelector('[data-tab="tab-criar"]').click(); window.scrollTo(0,0); };
    const bShare = document.createElement('button'); bShare.className = 'btn secondary small'; bShare.type = 'button'; bShare.textContent = 'Compartilhar';
    bShare.onclick = async () => {
      const r = await saveTextFile(p.nomeArquivo, p.html, 'text/html');
      if(!r.ok){ alert(r.error); return; }
      await shareSavedFile(r.path, r.uri, p.titulo + ' — CriaStudio IA', 'Site criado com o CriaStudio IA');
    };
    const bPub = document.createElement('button'); bPub.className = 'btn secondary small'; bPub.type = 'button'; bPub.textContent = '🌐 Publicar';
    bPub.onclick = async () => {
      currentHtml = p.html; currentPrompt = p.titulo; currentFileName = p.nomeArquivo;
      const r = await saveTextFile(p.nomeArquivo, p.html, 'text/html');
      if(!r.ok){ alert(r.error); return; }
      window.open('https://app.netlify.com/drop', '_blank');
      document.querySelector('[data-tab="tab-criar"]').click();
      setStatus($('status-publicar'), 'Arquivo salvo (' + r.path + '). Abrindo o Netlify Drop — escolha o arquivo HTML salvo para publicar.', 'ok');
    };
    const bDel = document.createElement('button'); bDel.className = 'btn danger small'; bDel.type = 'button'; bDel.textContent = 'Excluir';
    bDel.onclick = () => { const all = loadJSON('criastudio_projetos', []); all.splice(i, 1); saveJSON('criastudio_projetos', all); renderProjetos(); };
    acts.append(bAbrir, bShare, bPub, bDel);
    div.appendChild(acts);
    lista.appendChild(div);
  });
}

/* ============================================================
   ABA 2 — CORTAR VÍDEO
   ============================================================ */
let videoFile = null, videoDuration = 0, moments = [], selectedMoment = null, lastClipPath = null, lastClipUri = null;

$('btn-quso-open').addEventListener('click', () => window.open('https://quso.ai', '_blank'));

$('input-video').addEventListener('change', e => {
  const f = e.target.files && e.target.files[0];
  if(!f) return;
  videoFile = f;
  const url = URL.createObjectURL(f);
  const v = $('video-src');
  v.src = url; v.classList.remove('hidden');
  v.onloadedmetadata = () => { videoDuration = v.duration; $('btn-analisar').disabled = false; setStatus($('status-corte'), 'Vídeo carregado (' + fmtTime(videoDuration) + '). Toque em "Ver momentos".', 'ok'); };
});

$('btn-analisar').addEventListener('click', async () => {
  if(!videoFile){ setStatus($('status-corte'), 'Escolha um vídeo primeiro.', 'error'); return; }
  setStatus($('status-corte'), 'Analisando o áudio do vídeo... isso pode levar alguns segundos.');
  $('btn-analisar').disabled = true;
  try{
    const buf = await videoFile.arrayBuffer();
    const AC = window.AudioContext || window.webkitAudioContext;
    if(!AC){ setStatus($('status-corte'), 'Este aparelho não consegue analisar áudio.', 'error'); $('btn-analisar').disabled = false; return; }
    const ctx = new AC();
    const audioBuf = await ctx.decodeAudioData(buf);
    const ch = audioBuf.getChannelData(0);
    const sr = audioBuf.sampleRate;
    const perSec = Math.floor(audioBuf.duration);
    const energy = [];
    for(let s = 0; s < perSec; s++){
      const start = s * sr, end = Math.min((s + 1) * sr, ch.length);
      let sum = 0, n = 0;
      for(let i = start; i < end; i += 10){ sum += ch[i] * ch[i]; n++; }
      energy.push(n ? Math.sqrt(sum / n) : 0);
    }
    const maxE = Math.max.apply(null, energy.concat([0]));
    if(maxE < 0.001){ setStatus($('status-corte'), 'Não detectei áudio neste vídeo. Escolha um vídeo com som.', 'error'); $('btn-analisar').disabled = false; return; }
    moments = pickBestMoments(energy, 30, 5, 5);
    if(!moments.length){ setStatus($('status-corte'), 'O vídeo é curto demais para sugerir momentos de 30 s.', 'error'); $('btn-analisar').disabled = false; return; }
    renderMoments();
    setStatus($('status-corte'), 'Encontrei ' + moments.length + ' melhores momentos. Toque em um para ver a prévia.', 'ok');
  }catch(e){
    setStatus($('status-corte'), 'Falha na análise: ' + (e && e.message ? e.message : 'não consegui ler o áudio deste vídeo.') + ' Tente outro vídeo.', 'error');
  }
  $('btn-analisar').disabled = false;
});

function renderMoments(){
  const tl = $('timeline');
  tl.classList.remove('hidden'); tl.innerHTML = '';
  const bar = document.createElement('div'); bar.className = 'bar'; bar.style.left = '0%'; bar.style.width = '100%'; tl.appendChild(bar);
  moments.forEach((m, i) => {
    const mark = document.createElement('button');
    mark.className = 'mark'; mark.type = 'button';
    mark.style.left = (m.start / videoDuration * 100) + '%';
    mark.title = fmtTime(m.start) + ' – ' + fmtTime(m.end);
    mark.onclick = () => selectMoment(i);
    tl.appendChild(mark);
  });
  const box = $('momentos'); box.innerHTML = '';
  moments.forEach((m, i) => {
    const b = document.createElement('button');
    b.className = 'moment-chip'; b.type = 'button';
    b.textContent = '⭐ ' + fmtTime(m.start) + ' – ' + fmtTime(m.end);
    b.onclick = () => selectMoment(i);
    box.appendChild(b);
  });
}

function selectMoment(i){
  selectedMoment = moments[i];
  document.querySelectorAll('.moment-chip').forEach((c, j) => c.classList.toggle('sel', j === i));
  document.querySelectorAll('#timeline .mark').forEach((mk, j) => mk.classList.toggle('sel', j === i));
  $('corte-area').classList.remove('hidden');
  const v = $('video-src');
  v.currentTime = selectedMoment.start;
  drawCortePreview();
  setStatus($('status-corte'), 'Momento ' + fmtTime(selectedMoment.start) + ' – ' + fmtTime(selectedMoment.end) + ' selecionado.', 'ok');
}

function drawCortePreview(){
  const canvas = $('canvas-corte');
  const ctx = canvas.getContext('2d');
  const v = $('video-src');
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  if(v && v.readyState >= 2 && v.videoWidth){
    const vw = v.videoWidth, vh = v.videoHeight;
    const targetRatio = 9 / 16, srcRatio = vw / vh;
    let sw, sh, sx, sy;
    if(srcRatio > targetRatio){ sh = vh; sw = vh * targetRatio; sx = (vw - sw) / 2; sy = 0; }
    else { sw = vw; sh = vw / targetRatio; sx = 0; sy = (vh - sh) / 2; }
    ctx.drawImage(v, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  }
  drawLegenda(ctx, canvas);
  return ctx;
}
function drawLegenda(ctx, canvas){
  const legenda = $('legenda').value.trim();
  if(!legenda) return;
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const words = legenda.split(' ');
  const lines = []; let line = '';
  words.forEach(w => { const t = line ? line + ' ' + w : w; if(ctx.measureText(t).width > canvas.width - 60){ lines.push(line); line = w; } else line = t; });
  if(line) lines.push(line);
  const y0 = canvas.height - 60 - (lines.length - 1) * 56;
  lines.forEach((l, i) => {
    const y = y0 + i * 56;
    ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.strokeText(l, canvas.width / 2, y);
    ctx.fillStyle = '#fff'; ctx.fillText(l, canvas.width / 2, y);
  });
}
$('video-src').addEventListener('timeupdate', () => { if(selectedMoment && $('corte-area') && !$('corte-area').classList.contains('hidden')) drawCortePreview(); });
$('legenda').addEventListener('input', () => { if(selectedMoment) drawCortePreview(); });

$('btn-exportar').addEventListener('click', async () => {
  if(!selectedMoment || !videoFile){ setStatus($('status-export'), 'Escolha um vídeo e um momento primeiro.', 'error'); return; }
  const v = $('video-src');
  const canvas = $('canvas-corte');
  setStatus($('status-export'), 'Gravando o clip (30 s)... aguarde sem fechar o app.');
  $('btn-exportar').disabled = true;
  try{
    const stream = canvas.captureStream(30);
    let audioStream = null;
    try{
      audioStream = v.captureStream ? v.captureStream() : (v.mozCaptureStream ? v.mozCaptureStream() : null);
    }catch(e){}
    const tracks = stream.getVideoTracks().slice();
    if(audioStream){ audioStream.getAudioTracks().forEach(t => tracks.push(t)); }
    let mime = '';
    ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].forEach(m => {
      if(!mime && window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) mime = m;
    });
    const rec = new MediaRecorder(new MediaStream(tracks), mime ? {mimeType: mime} : undefined);
    const chunks = [];
    rec.ondataavailable = e => { if(e.data && e.data.size) chunks.push(e.data); };
    const done = new Promise(res => { rec.onstop = res; });
    await waitSeek(v, selectedMoment.start);
    rec.start(250);
    v.play();
    const timer = setInterval(() => { drawCortePreview(); }, 100);
    await new Promise(res => setTimeout(res, (selectedMoment.end - selectedMoment.start) * 1000));
    clearInterval(timer);
    v.pause();
    rec.stop();
    await done;
    const blob = new Blob(chunks, {type: 'video/webm'});
    if(!blob.size){ setStatus($('status-export'), 'Não consegui gravar o clip. Tente de novo.', 'error'); $('btn-exportar').disabled = false; return; }
    const fileName = 'corte-' + Date.now() + '.webm';
    const fs = FS();
    if(!fs){ setStatus($('status-export'), 'Salvar arquivos não está disponível neste aparelho.', 'error'); $('btn-exportar').disabled = false; return; }
    const b64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });
    let saved;
    try{ saved = await fs.writeFile({path: fileName, data: b64, directory: 'DATA'}); }
    catch(e){ setStatus($('status-export'), 'Não consegui salvar o clip no aparelho: ' + (e && e.message ? e.message : 'erro desconhecido'), 'error'); $('btn-exportar').disabled = false; return; }
    lastClipPath = fileName; lastClipUri = saved.uri;
    /* miniatura: quadro central do clip */
    let thumb = '';
    try{
      await waitSeek(v, (selectedMoment.start + selectedMoment.end) / 2);
      drawCortePreview();
      thumb = canvas.toDataURL('image/jpeg', 0.6);
    }catch(e){}
    const cortes = loadJSON('criastudio_cortes', []);
    cortes.unshift({titulo: 'Corte ' + fmtTime(selectedMoment.start) + ' – ' + fmtTime(selectedMoment.end), data: today(), nomeArquivo: fileName, caminho: fileName, miniatura: thumb});
    saveJSON('criastudio_cortes', cortes.slice(0, 30));
    renderCortes();
    $('btn-share-corte').disabled = false;
    setStatus($('status-export'), 'Clip exportado e salvo: ' + fileName, 'ok');
  }catch(e){
    setStatus($('status-export'), 'Falha ao exportar: ' + (e && e.message ? e.message : 'erro desconhecido'), 'error');
  }
  $('btn-exportar').disabled = false;
});

$('btn-share-corte').addEventListener('click', async () => {
  if(!lastClipPath) return;
  const s = await shareSavedFile(lastClipPath, lastClipUri, 'Meu corte — CriaStudio IA', 'Corte feito com o CriaStudio IA');
  setStatus($('status-export'), s.ok ? 'Compartilhado!' : s.error, s.ok ? 'ok' : 'error');
});

async function watchCorte(c){
  const fs = FS();
  if(!fs){ alert('Assistir não está disponível neste aparelho.'); return; }
  try{
    const r = await fs.readFile({path: c.caminho, directory: 'DATA'});
    const blob = await (await fetch('data:video/webm;base64,' + r.data)).blob();
    const url = URL.createObjectURL(blob);
    // Player dentro do próprio app: abrir a URL blob em outra aba ou no
    // navegador do sistema não funciona, porque ela só existe neste WebView.
    const overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.92);z-index:99;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:12px';
    const v = document.createElement('video');
    v.src = url; v.controls = true; v.autoplay = true; v.playsInline = true;
    v.style.cssText = 'width:100%;max-width:420px;aspect-ratio:9/16;background:#000;border-radius:12px';
    const fechar = document.createElement('button');
    fechar.className = 'btn secondary'; fechar.type = 'button'; fechar.textContent = '✕ Fechar';
    fechar.style.marginTop = '12px';
    const sair = () => { try{ v.pause(); URL.revokeObjectURL(url); }catch(e){} overlay.remove(); };
    fechar.onclick = sair;
    overlay.onclick = (ev) => { if(ev.target === overlay) sair(); };
    overlay.appendChild(v); overlay.appendChild(fechar);
    document.body.appendChild(overlay);
    try{ await v.play(); }catch(e){}
  }catch(e){ alert('Não consegui abrir este corte: ' + (e && e.message ? e.message : 'arquivo não encontrado.')); }
}
function renderCortes(){
  const lista = $('lista-cortes');
  const cortes = loadJSON('criastudio_cortes', []);
  if(!cortes.length){ lista.innerHTML = '<p>Nenhum corte salvo ainda.</p>'; return; }
  lista.innerHTML = '';
  cortes.forEach((c, i) => {
    const div = document.createElement('div');
    div.className = 'list-item';
    const row = document.createElement('div'); row.className = 'row'; row.style.alignItems = 'flex-start';
    if(c.miniatura){ const im = document.createElement('img'); im.className = 'thumb'; im.src = c.miniatura; im.alt = ''; row.appendChild(im); }
    const info = document.createElement('div'); info.style.flex = '1';
    const t = document.createElement('div'); t.className = 't'; t.textContent = c.titulo;
    const d = document.createElement('div'); d.className = 'd'; d.textContent = c.data + ' • ' + (c.nomeArquivo || '');
    info.append(t, d);
    row.appendChild(info);
    div.appendChild(row);
    const acts = document.createElement('div'); acts.className = 'actions';
    const bVer = document.createElement('button'); bVer.className = 'btn secondary small'; bVer.type = 'button'; bVer.textContent = '▶ Assistir';
    bVer.onclick = () => watchCorte(c);
    const bShare = document.createElement('button'); bShare.className = 'btn secondary small'; bShare.type = 'button'; bShare.textContent = 'Compartilhar';
    bShare.onclick = async () => {
      const fs = FS();
      if(!fs){ alert('Compartilhar não está disponível neste aparelho.'); return; }
      try{ const r = await fs.getUri({path: c.caminho, directory: 'DATA'}); await shareSavedFile(c.caminho, r.uri, c.titulo + ' — CriaStudio IA', 'Corte feito com o CriaStudio IA'); }
      catch(e){ alert('Não consegui compartilhar este corte: ' + (e && e.message ? e.message : 'arquivo não encontrado.')); }
    };
    const bDown = document.createElement('button'); bDown.className = 'btn secondary small'; bDown.type = 'button'; bDown.textContent = '⬇ Baixar';
    bDown.onclick = async () => {
      const fs = FS();
      if(!fs){ alert('Baixar não está disponível neste aparelho.'); return; }
      try{ const r = await fs.getUri({path: c.caminho, directory: 'DATA'}); await shareSavedFile(c.caminho, r.uri, c.titulo + ' — CriaStudio IA', 'Corte feito com o CriaStudio IA'); }
      catch(e){ alert('Não consegui baixar este corte: ' + (e && e.message ? e.message : 'arquivo não encontrado.')); }
    };
    const bDel = document.createElement('button'); bDel.className = 'btn danger small'; bDel.type = 'button'; bDel.textContent = 'Excluir';
    bDel.onclick = async () => {
      const all = loadJSON('criastudio_cortes', []); all.splice(i, 1); saveJSON('criastudio_cortes', all);
      const fs = FS(); if(fs){ try{ await fs.deleteFile({path: c.caminho, directory: 'DATA'}); }catch(e){} }
      renderCortes();
    };
    acts.append(bVer, bShare, bDown, bDel);
    div.appendChild(acts);
    lista.appendChild(div);
  });
}

/* ============================================================
   ABA 3 — FERRAMENTAS DE ANIMAÇÃO (lista estática, offline)
   Verificação no GitHub em 05/12/2026 — ver README.md.
   ============================================================ */
const TOOLS = [
  {nome:'reanimate', desc:'Skill que analisa uma animação quadro a quadro e recria o movimento em código.', categoria:'Animação 2D/3D', repo:null, estrelas:null, confirmado:false},
  {nome:'motion-design-skill', desc:'Princípios de motion design para agentes de IA: timing, easing e coreografia.', categoria:'Animação 2D/3D', repo:'LottieFiles/motion-design-skill', estrelas:4169, confirmado:true},
  {nome:'mg-styles-15', desc:'15 estilos de motion design prontos, cada um gerado por IA a partir de um único prompt.', categoria:'Animação 2D/3D', repo:'Vincentwei1021/mg-styles-15', estrelas:4552, confirmado:true},
  {nome:'huashu-art-motion', desc:'Animações artísticas em código: 35 estilos de arte e narração para dar vida a desenhos.', categoria:'Animação 2D/3D', repo:'alchaincyf/huashu-art-motion', estrelas:8301, confirmado:true},
  {nome:'anidoodle', desc:'Arte e animação escritas como código: ilustrações, loops e arte interativa para a web.', categoria:'Animação 2D/3D', repo:'alexgreensh/anidoodle', estrelas:2758, confirmado:true},
  {nome:'Manim', desc:'Framework em Python para criar animações matemáticas explicativas, como as do 3Blue1Brown.', categoria:'Animação 2D/3D', repo:'ManimCommunity/manim', estrelas:43540, confirmado:true},
  {nome:'blender-skills', desc:'Skills de Blender para agentes de IA criarem cenas, produtos e animações 3D.', categoria:'Animação 2D/3D', repo:null, estrelas:null, confirmado:false},
  {nome:'three.quarks', desc:'Sistema de partículas e efeitos visuais (VFX) para three.js.', categoria:'Animação 2D/3D', repo:'Alchemist0823/three.quarks', estrelas:1419, confirmado:true},
  {nome:'react-postprocessing', desc:'Efeitos de pós-processamento para cenas 3D em React Three Fiber.', categoria:'Código', repo:'pmndrs/react-postprocessing', estrelas:1910, confirmado:true},
  {nome:'Tweakpane', desc:'Painel compacto para ajustar parâmetros e testar valores em tempo real.', categoria:'Código', repo:'cocopon/tweakpane', estrelas:4843, confirmado:true},
  {nome:'EffectCraft', desc:'Ferramenta open source de motion graphics e composição, feita do zero.', categoria:'Vídeo', repo:'storytold/effectcraft', estrelas:9582, confirmado:true},
  {nome:'cinetic', desc:'Filmes de lançamento cinematográficos e motion design gerados por código.', categoria:'Vídeo', repo:'Leonxlnx/cinetic', estrelas:1704, confirmado:true},
  {nome:'motionmaxxing', desc:'Skill que transforma vídeos comuns em filmes com cara de cinema.', categoria:'Vídeo', repo:'Tejashmakwana/motionmaxxing', estrelas:2006, confirmado:true},
  {nome:'Openverse', desc:'Buscador de imagens, áudios e vídeos com licença aberta para usar nos projetos.', categoria:'Vídeo', repo:'WordPress/openverse', estrelas:964, confirmado:true},
  {nome:'librosa', desc:'Biblioteca Python para analisar áudio e música.', categoria:'Áudio', repo:'librosa/librosa', estrelas:9633, confirmado:true},
  {nome:'WhisperX', desc:'Transcrição automática de áudio com timestamps por palavra e identificação de falantes.', categoria:'Áudio', repo:'m-bain/whisperX', estrelas:26528, confirmado:true},
  {nome:'Remotion Skills', desc:'Skills para criar vídeos programáticos com o framework Remotion.', categoria:'Vídeo', repo:null, estrelas:null, confirmado:false},
  {nome:'FFmpeg', desc:'Ferramenta clássica para converter, cortar e processar vídeo e áudio pelo terminal.', categoria:'Vídeo', repo:'FFmpeg/FFmpeg', estrelas:68958, confirmado:true},
];
let filtroCat = 'Todas';
let favoritos = loadJSON('criastudio_favoritos', []);

function toolUrl(t){
  if(t.repo) return 'https://github.com/' + t.repo;
  return 'https://github.com/search?q=' + encodeURIComponent(t.nome) + '&type=repositories';
}
function renderFerramentas(){
  const q = ($('busca-ferramenta').value || '').toLowerCase().trim();
  const box = $('lista-ferramentas');
  box.innerHTML = '';
  const lista = TOOLS.filter(t => {
    if(filtroCat === 'Favoritas' && !favoritos.includes(t.nome)) return false;
    if(filtroCat !== 'Todas' && filtroCat !== 'Favoritas' && t.categoria !== filtroCat) return false;
    if(q && !(t.nome.toLowerCase().includes(q) || t.desc.toLowerCase().includes(q))) return false;
    return true;
  });
  if(!lista.length){ box.innerHTML = '<p>Nenhuma ferramenta encontrada.</p>'; }
  const cont = $('contagem-ferramentas');
  if(cont) cont.textContent = 'Mostrando ' + lista.length + ' de ' + TOOLS.length + ' ferramentas' + (filtroCat !== 'Todas' ? ' • filtro: ' + filtroCat : '') + (q ? ' • busca: "' + q + '"' : '');
  if(!lista.length){ return; }
  lista.forEach(t => {
    const card = document.createElement('div');
    card.className = 'tool-card';
    const head = document.createElement('div'); head.className = 'head';
    const name = document.createElement('div'); name.className = 'name'; name.textContent = t.nome;
    const stars = document.createElement('div'); stars.className = 'stars';
    stars.textContent = t.estrelas != null ? '★ ' + t.estrelas.toLocaleString('pt-BR') : '★ —';
    const fav = document.createElement('button'); fav.className = 'fav' + (favoritos.includes(t.nome) ? ' on' : ''); fav.type = 'button';
    fav.textContent = favoritos.includes(t.nome) ? '★' : '☆'; fav.title = 'Favoritar';
    fav.onclick = () => {
      favoritos = favoritos.includes(t.nome) ? favoritos.filter(f => f !== t.nome) : favoritos.concat([t.nome]);
      saveJSON('criastudio_favoritos', favoritos);
      renderFerramentas();
    };
    head.append(name, stars, fav);
    const desc = document.createElement('p'); desc.className = 'desc'; desc.textContent = t.desc;
    const meta = document.createElement('div'); meta.className = 'meta';
    meta.textContent = t.categoria + ' • ';
    const linkNote = document.createElement('span');
    if(t.repo){ linkNote.textContent = t.repo + (t.confirmado ? '' : ''); }
    else { linkNote.className = 'unconf'; linkNote.textContent = 'link não confirmado — abre a busca no GitHub'; }
    meta.appendChild(linkNote);
    const acts = document.createElement('div'); acts.className = 'actions';
    const b = document.createElement('button'); b.className = 'btn secondary small'; b.type = 'button'; b.textContent = 'Abrir no GitHub';
    b.onclick = () => window.open(toolUrl(t), '_blank');
    acts.appendChild(b);
    card.append(head, desc, meta, acts);
    box.appendChild(card);
  });
}
$('busca-ferramenta').addEventListener('input', renderFerramentas);
document.querySelectorAll('#filtros .chip').forEach(ch => {
  ch.addEventListener('click', () => {
    document.querySelectorAll('#filtros .chip').forEach(c => c.classList.remove('active'));
    ch.classList.add('active');
    filtroCat = ch.dataset.cat;
    renderFerramentas();
  });
});

/* ---------- init ---------- */
renderProjetos();
renderCortes();
renderFerramentas();

/* expõe funções puras para testes em node */
if(typeof module !== 'undefined' && module.exports){
  module.exports = {extractHtml, pickBestMoments, fmtTime, slugify, waitSeek, TOOLS};
}
