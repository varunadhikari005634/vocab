(() => {
'use strict';
const WORDS = window.VOCAB;
const $ = s => document.querySelector(s);
const PALETTE = ['#FF6B6B','#F7A32B','#2EC4B6','#5B8DEF','#9B5DE5','#F15BB5','#00A878','#FF8C42','#3A86FF','#E63946','#06AED5','#8338EC','#FB5607'];
const colorOf = L => PALETTE[(L.charCodeAt(0) - 65) % PALETTE.length];
const LETTERS = [...new Set(WORDS.map(w => w.l))];
const byLetter = {}; WORDS.forEach(w => (byLetter[w.l] ||= []).push(w));

const GAMES = [
  {id:'mix',  e:'🎲', name:'Mix it up',     desc:'All types, surprise!', color:'#7c4dff'},
  {id:'meaning', e:'📖', name:'Meaning',    desc:'Word → English meaning', color:'#5b8def'},
  {id:'hinglish',e:'🇮🇳', name:'Hinglish',   desc:'Word → Hinglish meaning', color:'#00a878'},
  {id:'reverse', e:'🔍', name:'Guess the word', desc:'Meaning → word', color:'#ff8c42'},
  {id:'fill',  e:'✏️', name:'Fill in the blank', desc:'Complete the sentence', color:'#f7a32b'},
  {id:'syn',   e:'🤝', name:'Synonyms',     desc:'Same meaning', color:'#9b5de5'},
  {id:'ant',   e:'⚡', name:'Antonyms',     desc:'Opposite meaning', color:'#e63946'},
];
const TYPE_LABEL = {meaning:'📖 Meaning', hinglish:'🇮🇳 Hinglish meaning', reverse:'🔍 Guess the word', fill:'✏️ Fill in the blank', syn:'🤝 Synonym', ant:'⚡ Antonym'};

// ---------- storage ----------
const store = {
  get(k, d){ try { return JSON.parse(localStorage.getItem('vq_'+k)) ?? d; } catch { return d; } },
  set(k, v){ try { localStorage.setItem('vq_'+k, JSON.stringify(v)); } catch {} }
};
let xpTotal = store.get('xp', 0);
let best = store.get('best', {});       // key -> stars
let mistakes = new Set(store.get('mistakes', []));
let soundOn = store.get('sound', true);

// ---------- helpers ----------
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = a => a[Math.random() * a.length | 0];
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const blankForm = w => (w.s.match(/\*(.+?)\*/) || [,''])[1];
const sentenceHTML = (w, cls='') => esc(w.s).replace(/\*(.+?)\*/, (_, m) => `<mark class="${cls}">${m}</mark>`);
const lc = s => s.toLowerCase().trim();
const pyqHTML = w => (w.q || []).map(p => `<span class="pyq-tag ${p.e.startsWith('AFCAT') ? 'afcat' : ''}">📝 ${esc(p.e)} · ${esc(p.t)}</span>`).join(' ');
const PYQ_WORDS = WORDS.filter(w => w.q);

function show(id){
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === id));
  window.scrollTo({top:0, behavior:'smooth'});
}
document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => { if (b.dataset.go === 'home') renderHome(); show(b.dataset.go); }));

// ---------- sound ----------
let actx;
function beep(freqs, dur = .12, type = 'sine', vol = .15){
  if (!soundOn) return;
  try {
    actx ||= new (window.AudioContext || window.webkitAudioContext)();
    let t = actx.currentTime;
    freqs.forEach(f => {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = type; o.frequency.value = f; o.connect(g); g.connect(actx.destination);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
      o.start(t); o.stop(t + dur); t += dur * .8;
    });
  } catch {}
}
const sfx = {
  ok: () => beep([660, 880, 1320], .1, 'triangle'),
  bad: () => beep([220, 160], .18, 'sawtooth', .08),
  win: () => beep([523, 659, 784, 1047, 1319], .13, 'triangle'),
  tap: () => beep([520], .04, 'sine', .06),
};
const soundBtn = $('#soundBtn');
const paintSound = () => soundBtn.textContent = soundOn ? '🔊' : '🔇';
soundBtn.onclick = () => { soundOn = !soundOn; store.set('sound', soundOn); paintSound(); sfx.tap(); };
paintSound();

// ---------- confetti ----------
const cv = $('#confetti'), cx = cv.getContext('2d');
let parts = [], raf;
function resize(){ cv.width = innerWidth; cv.height = innerHeight; }
addEventListener('resize', resize); resize();
function confetti(n = 120, burst = false){
  for (let i = 0; i < n; i++) parts.push({
    x: burst ? innerWidth / 2 : Math.random() * innerWidth, y: burst ? innerHeight / 2 : -20,
    vx: (Math.random() - .5) * (burst ? 16 : 4), vy: burst ? Math.random() * -14 - 4 : Math.random() * 3 + 2,
    s: Math.random() * 8 + 5, c: pick(PALETTE), r: Math.random() * 6, vr: (Math.random() - .5) * .3, life: 220
  });
  if (!raf) loop();
}
function loop(){
  cx.clearRect(0, 0, cv.width, cv.height);
  parts.forEach(p => { p.x += p.vx; p.y += p.vy; p.vy += .25; p.vx *= .99; p.r += p.vr; p.life--;
    cx.save(); cx.translate(p.x, p.y); cx.rotate(p.r); cx.fillStyle = p.c; cx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); cx.restore(); });
  parts = parts.filter(p => p.life > 0 && p.y < innerHeight + 40);
  raf = parts.length ? requestAnimationFrame(loop) : (cx.clearRect(0, 0, cv.width, cv.height), null);
}

// ---------- home ----------
function starsStr(n){ return '★'.repeat(n) + '☆'.repeat(3 - n); }
function renderHome(){
  $('#xpTotal').textContent = xpTotal;
  $('#mistakeCount').textContent = mistakes.size;
  $('#pyqCount').textContent = PYQ_WORDS.length;
  const box = $('#letters'); box.innerHTML = '';
  LETTERS.forEach(L => {
    const b = document.createElement('button');
    b.className = 'letter'; b.style.background = colorOf(L);
    const st = best['L_' + L];
    const pq = byLetter[L].filter(w => w.q).length;
    b.innerHTML = `${L}<small>${byLetter[L].length} words</small>${pq ? `<span class="pq">📝${pq}</span>` : ''}${st ? `<span class="best">${starsStr(st)}</span>` : ''}`;
    b.onclick = () => { sfx.tap(); openSetup({key:'L_' + L, letter:L, title:`Words with ${L}`, pool:byLetter[L]}); };
    box.appendChild(b);
  });
}
$('#pyqBtn').onclick = () => { sfx.tap(); openSetup({key:'PYQ', letter:'📝', title:'CDS / AFCAT PYQ words', pool:PYQ_WORDS, color:'linear-gradient(135deg,#00a878,#2ec4b6)'}); };
$('#mixedBtn').onclick = () => { sfx.tap(); openSetup({key:'MIX', letter:'🌈', title:'Mixed A–Z', pool:WORDS, color:'linear-gradient(135deg,#7c4dff,#ff4fa3)'}); };
$('#reviewBtn').onclick = () => {
  sfx.tap();
  const pool = WORDS.filter(w => mistakes.has(w.w));
  if (!pool.length) { alertBubble('No mistakes yet. Play a round first! 🎯'); return; }
  openSetup({key:'REV', letter:'🔁', title:'My Mistakes', pool, color:'linear-gradient(135deg,#ff9f1c,#ff4f6d)'});
};
function alertBubble(msg){
  const d = document.createElement('div');
  d.textContent = msg;
  Object.assign(d.style, {position:'fixed', left:'50%', bottom:'30px', transform:'translateX(-50%)', background:'#1f1d3a', color:'#fff',
    padding:'12px 20px', borderRadius:'999px', zIndex:60, fontSize:'16px', boxShadow:'0 8px 20px rgba(0,0,0,.3)'});
  document.body.appendChild(d); setTimeout(() => d.remove(), 2200);
}

// ---------- setup ----------
let cfg = null, selGame = 'mix', selCount = 10;
function openSetup(c){
  cfg = c;
  const sl = $('#setupLetter');
  sl.textContent = c.letter; sl.style.background = c.color || colorOf(c.letter);
  $('#setupTitle').textContent = c.title;
  $('#setupSub').textContent = `${c.pool.length} words` + (best[c.key] ? `  ·  best ${starsStr(best[c.key])}` : '');
  const g = $('#games'); g.innerHTML = '';
  const antCount = c.pool.filter(w => w.ant).length;
  GAMES.forEach(gm => {
    const b = document.createElement('button');
    b.className = 'game' + (gm.id === selGame ? ' sel' : '');
    b.innerHTML = `<span class="ge">${gm.e}</span><b>${gm.name}</b><small>${gm.desc}</small>`;
    if (gm.id === 'ant' && antCount === 0) b.disabled = true;
    b.onclick = () => { sfx.tap(); selGame = gm.id; g.querySelectorAll('.game').forEach(x => x.classList.remove('sel')); b.classList.add('sel'); renderCounts(); };
    g.appendChild(b);
  });
  if (selGame === 'ant' && antCount === 0) selGame = 'mix';
  g.querySelectorAll('.game').forEach((x, i) => x.classList.toggle('sel', GAMES[i].id === selGame));
  renderCounts();
  show('setup');
}
function maxFor(game){ return game === 'ant' ? cfg.pool.filter(w => w.ant).length : cfg.pool.length; }
function renderCounts(){
  const max = maxFor(selGame);
  const box = $('#counts'); box.innerHTML = '';
  const opts = [5, 10, 20, 30, 50].filter(n => n < max);
  opts.push('all');
  if (selCount !== 'all' && selCount > max) selCount = opts.includes(10) ? 10 : opts[0];
  opts.forEach(n => {
    const b = document.createElement('button');
    b.className = 'count' + (n === selCount ? ' sel' : '');
    b.textContent = n === 'all' ? `All (${max})` : n;
    b.onclick = () => { sfx.tap(); selCount = n; renderCounts(); };
    box.appendChild(b);
  });
  const c = document.createElement('label');
  c.className = 'custom';
  c.innerHTML = `Custom <input type="number" min="1" max="${max}" placeholder="#">`;
  const inp = c.querySelector('input');
  if (typeof selCount === 'number' && ![5,10,20,30,50].includes(selCount)) inp.value = selCount;
  inp.oninput = () => { const v = Math.max(1, Math.min(max, parseInt(inp.value) || 0)); if (v) { selCount = v; box.querySelectorAll('.count').forEach(x => x.classList.remove('sel')); } };
  box.appendChild(c);
}

// ---------- question builders ----------
function distractors(correctText, candidates, n = 3){
  const seen = new Set([lc(correctText)]), out = [];
  for (const c of shuffle(candidates)) { if (!c) continue; const k = lc(c); if (seen.has(k)) continue; seen.add(k); out.push(c); if (out.length === n) break; }
  return out;
}
const related = (a, b) => (a.x && a.x.includes(lc(b.w))) || (b.x && b.x.includes(lc(a.w)));
function otherWords(w, prefSameLetter = true){
  const same = (byLetter[w.l] || []).filter(x => x !== w && !related(w, x));
  const rest = WORDS.filter(x => x !== w && x.l !== w.l && !related(w, x));
  return prefSameLetter && same.length >= 6 ? shuffle(same).concat(shuffle(rest).slice(0, 30)) : shuffle(rest).slice(0, 60).concat(same);
}
const builders = {
  meaning(w){ const o = otherWords(w); return {prompt:w.w, sub:'What does this word mean?', answer:w.en, wrong:distractors(w.en, o.map(x => x.en))}; },
  hinglish(w){ const o = otherWords(w); return {prompt:w.w, sub:'Iska matlab kya hai?', answer:w.hi, wrong:distractors(w.hi, o.map(x => x.hi))}; },
  reverse(w){ const o = otherWords(w); return {prompt:w.en, sub:'Which word has this meaning?', small:true, answer:w.w, wrong:distractors(w.w, o.map(x => x.w))}; },
  fill(w){
    const form = blankForm(w);
    const o = otherWords(w);
    const html = esc(w.s).replace(/\*(.+?)\*/, '<span class="blank">&nbsp;?&nbsp;</span>');
    return {promptHTML:html, sentence:true, sub:'Choose the word that fits best', answer:form, wrong:distractors(form, o.map(blankForm))};
  },
  syn(w){
    if (!w.syn.length) return null;
    const ans = pick(w.syn), own = new Set(w.syn.map(lc).concat([lc(w.w), lc(w.ant || '')], w.x || []));
    const pool = otherWords(w, false).flatMap(x => x.syn).filter(s => !own.has(lc(s)));
    return {prompt:w.w, sub:'Pick the SYNONYM (same meaning)', answer:ans, wrong:distractors(ans, pool)};
  },
  ant(w){
    if (!w.ant) return null;
    const own = new Set([lc(w.ant), lc(w.w)]);
    const trap = w.syn.length ? [pick(w.syn)] : [];      // a synonym as a sneaky trap
    const pool = otherWords(w, false).map(x => x.ant).filter(a => a && !own.has(lc(a)) && !w.syn.map(lc).includes(lc(a)));
    const rest = distractors(w.ant, pool, 4).filter(x => !trap.map(lc).includes(lc(x)));
    const wrong = trap.concat(rest).slice(0, 3);
    return {prompt:w.w, sub:'Pick the ANTONYM (opposite meaning)', answer:w.ant, wrong};
  },
};
function buildQuestion(w, game){
  let types = game === 'mix' ? shuffle(['meaning','hinglish','reverse','fill','syn','ant']) : [game];
  for (const t of types) {
    const q = builders[t](w);
    if (q && q.wrong.length >= 3) { q.type = t; q.word = w; q.options = shuffle([q.answer, ...q.wrong]); return q; }
  }
  const q = builders.meaning(w); q.type = 'meaning'; q.word = w; q.options = shuffle([q.answer, ...q.wrong]); return q;
}

// ---------- quiz ----------
let S = null;
$('#startBtn').onclick = () => startQuiz();
$('#againBtn').onclick = () => startQuiz();
function startQuiz(){
  sfx.tap();
  let pool = selGame === 'ant' ? cfg.pool.filter(w => w.ant) : cfg.pool;
  const n = selCount === 'all' ? pool.length : Math.min(selCount, pool.length);
  const chosen = shuffle(pool).slice(0, n);
  S = {qs: chosen.map(w => buildQuestion(w, selGame)), i:0, score:0, streak:0, bestStreak:0, xp:0, wrongs:[], t0:Date.now(), answered:false};
  show('quiz'); renderQ();
}
function renderQ(){
  const q = S.qs[S.i];
  S.answered = false;
  $('#qCounter').textContent = `${S.i + 1}/${S.qs.length}`;
  $('#progressBar').style.width = `${S.i / S.qs.length * 100}%`;
  $('#scoreNow').textContent = S.score; $('#streakNow').textContent = S.streak; $('#xpNow').textContent = S.xp;
  const qt = $('#qType'); qt.textContent = TYPE_LABEL[q.type]; qt.style.background = GAMES.find(g => g.id === q.type).color;
  const p = $('#qPrompt');
  p.className = 'qprompt' + (q.sentence || q.small ? ' sentence' : '');
  if (q.promptHTML) p.innerHTML = q.promptHTML; else p.textContent = q.prompt;
  $('#qSub').textContent = q.sub;
  const qp = $('#qPyq'); qp.innerHTML = q.word.q ? pyqHTML(q.word).replace(/pyq-tag/g,'') : ''; qp.classList.toggle('hidden', !q.word.q);
  const box = $('#options'); box.innerHTML = '';
  q.options.forEach((o, i) => {
    const b = document.createElement('button');
    b.className = 'opt'; b.innerHTML = `<span class="k">${i + 1}</span>${esc(o)}`;
    b.onclick = () => answer(i);
    box.appendChild(b);
  });
  $('#explain').classList.add('hidden'); $('#nextBtn').classList.add('hidden');
  const card = $('#qcard'); card.style.animation = 'none'; card.offsetHeight; card.style.animation = 'pop .35s ease';
}
function answer(i){
  if (S.answered) return;
  S.answered = true;
  const q = S.qs[S.i], chosen = q.options[i], ok = chosen === q.answer;
  const btns = [...document.querySelectorAll('.opt')];
  btns.forEach((b, j) => { b.disabled = true; if (q.options[j] === q.answer) b.classList.add('correct'); });
  if (!ok) btns[i].classList.add('wrong');
  const w = q.word;
  if (ok) {
    S.score++; S.streak++; S.bestStreak = Math.max(S.bestStreak, S.streak);
    const gain = 10 + Math.min(S.streak - 1, 5) * 2; S.xp += gain;
    sfx.ok(); if (S.streak && S.streak % 5 === 0) { confetti(80, true); }
    mistakes.delete(w.w);
    const sb = $('#streakBox'); sb.classList.toggle('hot', S.streak >= 3); sb.style.animation = 'none'; sb.offsetHeight; sb.style.animation = '';
  } else {
    S.streak = 0; $('#streakBox').classList.remove('hot');
    sfx.bad(); mistakes.add(w.w);
    S.wrongs.push({q, chosen});
  }
  store.set('mistakes', [...mistakes]);
  $('#scoreNow').textContent = S.score; $('#streakNow').textContent = S.streak; $('#xpNow').textContent = S.xp;
  const cheers = ['Shabaash! 🎉','Correct! 💯','Ekdum sahi! 🔥','Nailed it! ⭐','Superb! 🚀','Kya baat hai! 👏'];
  const oops = ['Oops! Not quite 😅','Galat ho gaya, koi baat nahi 💪','Almost! Read this 👇'];
  const extra = q.type === 'syn' ? `<p><span class="lbl l-syn">Why</span>"${esc(q.answer)}" means almost the same as <b>${esc(w.w)}</b>.</p>`
              : q.type === 'ant' ? `<p><span class="lbl l-ant">Why</span>"${esc(q.answer)}" is the opposite of <b>${esc(w.w)}</b>${w.syn.length ? `, while words like ${esc(w.syn.slice(0,2).join(', '))} mean the same` : ''}.</p>`
              : q.type === 'fill' ? `<p><span class="lbl l-ex">Why</span>"${esc(q.answer)}" is a form of <b>${esc(w.w)}</b>, which fits the meaning of the sentence.</p>` : '';
  const ex = $('#explain');
  ex.innerHTML = `
    <div class="verdict ${ok ? 'ok' : 'bad'}">${ok ? pick(cheers) : pick(oops)}</div>
    ${!ok ? `<p>Correct answer: <b>${esc(q.answer)}</b></p>` : ''}
    <div class="w">${esc(w.w)}</div>
    ${w.q ? `<p>${pyqHTML(w)}</p>` : ''}
    ${extra}
    <p><span class="lbl l-en">English</span>${esc(w.en)}</p>
    <p><span class="lbl l-hi">Hinglish</span>${esc(w.hi)}</p>
    <p><span class="lbl l-ex">Example</span><i>${sentenceHTML(w)}</i></p>
    <p><span class="lbl l-syn">Syn</span>${esc(w.syn.join(', '))}${w.ant ? `  <span class="lbl l-ant">Ant</span>${esc(w.ant)}` : ''}</p>`;
  ex.style.borderLeftColor = ok ? 'var(--ok)' : 'var(--bad)';
  ex.classList.remove('hidden');
  const nb = $('#nextBtn'); nb.classList.remove('hidden');
  nb.textContent = S.i + 1 === S.qs.length ? 'See my score 🏁' : 'Next ➜';
  nb.focus({preventScroll:true});
  setTimeout(() => ex.scrollIntoView({behavior:'smooth', block:'nearest'}), 120);
}
$('#nextBtn').onclick = () => { S.i++; if (S.i < S.qs.length) renderQ(); else finish(); };
$('#quitBtn').onclick = () => { if (S && (S.i > 0 || S.answered)) finish(); else { renderHome(); show('home'); } };

addEventListener('keydown', e => {
  if (!$('#quiz').classList.contains('active')) return;
  if (!S.answered && /^[1-4]$/.test(e.key)) answer(+e.key - 1);
  else if (S.answered && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); $('#nextBtn').click(); }
});

function finish(){
  const n = Math.max(1, Math.min(S.qs.length, S.i + (S.answered && S.i < S.qs.length ? 1 : 0)));
  const pct = Math.round(S.score / n * 100);
  const stars = pct >= 90 ? 3 : pct >= 70 ? 2 : pct >= 40 ? 1 : 0;
  xpTotal += S.xp; store.set('xp', xpTotal);
  if (stars > (best[cfg.key] || 0)) { best[cfg.key] = stars; store.set('best', best); }
  $('#progressBar').style.width = '100%';
  const msgs = [['💪','Keep practising!','Har expert kabhi beginner tha.'],['🙂','Good start!','Thoda aur practice, phir dekho!'],['🎉','Great job!','You are getting really good!'],['🏆','Vocab Champion!','Outstanding! Ekdum fantastic!']];
  const [emo, title] = msgs[stars];
  $('#trophy').textContent = emo; $('#resTitle').textContent = title;
  $('#stars').innerHTML = [0,1,2].map(i => `<span class="${i < stars ? '' : 'off'}">⭐</span>`).join('');
  $('#resPct').textContent = pct + '%'; $('#resScore').textContent = `${S.score}/${n} correct`;
  $('#resXp').textContent = '+' + S.xp; $('#resStreak').textContent = S.bestStreak;
  const sec = Math.round((Date.now() - S.t0) / 1000);
  $('#resTime').textContent = sec >= 60 ? `${Math.floor(sec / 60)}m ${sec % 60}s` : sec + 's';
  const rv = $('#review');
  rv.innerHTML = S.wrongs.length ? `<h3>📝 Revise these (${S.wrongs.length})</h3>` + S.wrongs.map(({q, chosen}) => `
    <div class="rv"><b>${esc(q.word.w)}</b> <small>· ${TYPE_LABEL[q.type]}</small>
      <p>You chose: <s>${esc(chosen)}</s> → Correct: <b style="color:var(--ok)">${esc(q.answer)}</b></p>
      <p>${esc(q.word.en)} · <i>${esc(q.word.hi)}</i></p>${q.word.q ? `<p>${pyqHTML(q.word)}</p>` : ''}</div>`).join('') : '<h3>🌟 Perfect round, no mistakes!</h3>';
  show('result');
  const fg = $('#ringFg'); fg.style.strokeDashoffset = 327;
  fg.style.stroke = stars >= 2 ? '#14c38e' : stars === 1 ? '#ffb703' : '#ff5a5f';
  setTimeout(() => fg.style.strokeDashoffset = 327 * (1 - pct / 100), 100);
  if (stars >= 2) { sfx.win(); confetti(stars === 3 ? 220 : 120); }
  $('#xpTotal').textContent = xpTotal;
}

// ---------- flashcards ----------
let F = null;
$('#flashBtn').onclick = () => {
  sfx.tap();
  const n = selCount === 'all' ? cfg.pool.length : Math.min(selCount, cfg.pool.length);
  F = {list: shuffle(cfg.pool).slice(0, n), i:0};
  show('flash'); renderFlash();
};
function renderFlash(){
  const w = F.list[F.i];
  $('#flipCard').classList.remove('on');
  $('#fcWord').innerHTML = esc(w.w) + (w.q ? '<div style="font-size:14px;margin-top:8px">📝 Asked in PYQ</div>' : '');
  $('#fcBack').innerHTML = `
    <p style="font-size:22px;font-weight:700;color:var(--pri);margin-top:0">${esc(w.w)}</p>
    ${w.q ? `<p>${pyqHTML(w)}</p>` : ''}
    <p><span class="lbl l-en" style="color:#fff;padding:1px 8px;border-radius:8px;font-size:13px">English</span> ${esc(w.en)}</p>
    <p><span class="lbl l-hi" style="color:#fff;padding:1px 8px;border-radius:8px;font-size:13px">Hinglish</span> ${esc(w.hi)}</p>
    <p><span class="lbl l-ex" style="color:#fff;padding:1px 8px;border-radius:8px;font-size:13px">Example</span> <i>${sentenceHTML(w)}</i></p>
    <p><span class="lbl l-syn" style="color:#fff;padding:1px 8px;border-radius:8px;font-size:13px">Syn</span> ${esc(w.syn.join(', '))}</p>
    ${w.ant ? `<p><span class="lbl l-ant" style="color:#fff;padding:1px 8px;border-radius:8px;font-size:13px">Ant</span> ${esc(w.ant)}</p>` : ''}`;
  $('#flashCounter').textContent = `${F.i + 1}/${F.list.length}`;
  $('#flashBar').style.width = `${(F.i + 1) / F.list.length * 100}%`;
}
$('#flipCard').onclick = () => { sfx.tap(); $('#flipCard').classList.toggle('on'); };
$('#fcNext').onclick = () => { if (F.i < F.list.length - 1) { F.i++; renderFlash(); } else alertBubble('All cards done! Ab quiz khelo 🎮'); };
$('#fcPrev').onclick = () => { if (F.i > 0) { F.i--; renderFlash(); } };
$('#fcPlay').onclick = () => startQuiz();

document.getElementById('totalWords').textContent = WORDS.length;
document.getElementById('totalWords2').textContent = WORDS.length;
renderHome();
})();
