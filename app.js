const $ = s => document.querySelector(s);
const T = {
  en: { title:'👑 My Chess Kingdom', cpu:'🤖 Play the computer', two:'👫 Two players', easy:'🐣 Easy', mid:'🦊 Medium', hard:'🦁 Hard',
    play:'▶ Play!', resume:'⏯ Continue game', home:'Menu', undo:'Undo', hint:'Hint', sound:'Sound', labels:'Symbols',
    wins:'{n} wins! 🎉', draw:'It\'s a draw! 🤝', stale:'No moves left, and no check.', rep:'Same position three times.',
    fifty:'50 moves without a capture or pawn move.', bare:'Not enough pieces to checkmate.', mate:'Checkmate!', again:'Play again',
    check:'Check! 😮', promo:'Choose your new hero!', think:'Hmm… 🤔', stars:'⭐ Games won against the computer: ',
    yay:['Got one! 😄','Yes! 💪','Mine! ⭐','Boom! 💥'], oops:['Oh no! 🙈','Hey! 😅','Good move! 👏','Ouch! 🙃'],
    p1:'Player 1', p2:'Player 2' },
  ar: { title:'👑 مملكة الشطرنج', cpu:'🤖 ضد الكمبيوتر', two:'👫 لاعبان', easy:'🐣 سهل', mid:'🦊 متوسط', hard:'🦁 صعب',
    play:'▶ العب!', resume:'⏯ أكمل اللعبة', home:'القائمة', undo:'تراجع', hint:'تلميح', sound:'الصوت', labels:'الرموز',
    wins:'فاز {n}! 🎉', draw:'تعادل! 🤝', stale:'لا توجد نقلة ممكنة ولا يوجد كش.', rep:'تكرّر الوضع ثلاث مرات.',
    fifty:'خمسون نقلة دون أكل أو تحريك بيدق.', bare:'القطع لا تكفي للإماتة.', mate:'كش مات!', again:'العب مرة أخرى',
    check:'كش! 😮', promo:'اختر بطلك الجديد!', think:'أفكّر… 🤔', stars:'⭐ انتصاراتك على الكمبيوتر: ',
    yay:['أمسكتها! 😄','رائع! 💪','صارت لي! ⭐','بوم! 💥'], oops:['أوه لا! 🙈','مهلاً! 😅','نقلة جيدة! 👏','آخ! 🙃'],
    p1:'اللاعب ١', p2:'اللاعب ٢' }
};
const SYM = { k:'♚', q:'♛', r:'♜', b:'♝', n:'♞', p:'♟' };
const store = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem('ck-' + k)); return v ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('ck-' + k, JSON.stringify(v)); } catch {} }
};

let lang = store.get('lang', 'en'), mode = store.get('mode', 'cpu'), level = store.get('level', 1);
let sound = store.get('sound', true), labels = store.get('labels', true), stars = store.get('stars', 0);
let history = [], moves = [], sel = -1, hint = null, thinking = false, over = false, job = 0, hinted = false;
const state = () => history[history.length - 1].s;
const t = k => T[lang][k];
const name = team => $(team === 'a' ? '#nameA' : '#nameZ').value.trim() || t(team === 'a' ? 'p1' : 'p2');

// ---------- computer (in a worker so the screen never freezes) ----------
let worker, waiting = {};
function startWorker() {
  try {
    worker = new Worker('worker.js');
    worker.onmessage = e => { const f = waiting[e.data.id]; delete waiting[e.data.id]; f && f(e.data.move); };
    worker.onerror = () => { worker = null; const w = Object.values(waiting); waiting = {}; w.forEach(f => f(null)); };
  } catch { worker = null; }
}
startWorker();
function think(lv, done) {
  const id = ++job, s = state(), seen = {};
  history.forEach(h => seen[h.key] = 1);
  const finish = m => { if (id === job) done(m || Chess.best(s, lv, seen)); };
  if (worker) { waiting[id] = finish; worker.postMessage({ id, state: s, level: lv, seen }); }
  else setTimeout(() => finish(null), 30);
}

// ---------- sound ----------
let ac;
function tone(freqs, type = 'triangle', step = 0.09) {
  if (!sound) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    ac.resume();
    freqs.forEach((f, i) => {
      const o = ac.createOscillator(), g = ac.createGain(), at = ac.currentTime + i * step;
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(0.18, at); g.gain.exponentialRampToValueAtTime(0.001, at + step * 1.8);
      o.connect(g).connect(ac.destination); o.start(at); o.stop(at + step * 2);
    });
  } catch {}
}

// ---------- confetti ----------
const fx = $('#fx'), ctx = fx.getContext('2d');
let bits = [], running = false;
function burst(x, y, n, spread) {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  fx.width = innerWidth; fx.height = innerHeight;
  for (let i = 0; i < n; i++)
    bits.push({ x, y, vx: (Math.random() - .5) * spread, vy: -Math.random() * spread, life: 60 + Math.random() * 50,
      c: `hsl(${Math.random() * 360},90%,60%)`, s: 5 + Math.random() * 7 });
  if (!running) { running = true; requestAnimationFrame(tick); }
}
function tick() {
  ctx.clearRect(0, 0, fx.width, fx.height);
  bits = bits.filter(b => b.life-- > 0);
  for (const b of bits) { b.x += b.vx; b.y += b.vy; b.vy += .35; ctx.fillStyle = b.c; ctx.fillRect(b.x, b.y, b.s, b.s * .6); }
  if (bits.length) requestAnimationFrame(tick); else running = false;
}

const timers = {};
function say(team, text, ms = 1800) {
  const b = $('#p' + team + ' .bubble');
  b.textContent = text; b.classList.add('show');
  clearTimeout(timers[team]); timers[team] = setTimeout(() => b.classList.remove('show'), ms);
}
const rand = a => a[Math.floor(Math.random() * a.length)];

// ---------- drawing ----------
const board = $('#board');
const cells = [...Array(64)].map((_, i) => {
  const c = document.createElement('button');
  c.onclick = () => tap(i); board.appendChild(c); return c;
});
// with two players the board flips so whoever's turn it is sits at the bottom
function draw(anim) {
  const s = state(), last = history[history.length - 1].move, flip = mode === 'two' && s.turn === 'z';
  const check = Chess.inCheck(s);
  cells.forEach((c, pos) => c.onclick = () => tap(flip ? 63 - pos : pos));
  cells.forEach((c, pos) => {
    const i = flip ? 63 - pos : pos, p = s.b[i];
    let cls = 'sq' + (((pos >> 3) + pos) % 2 ? '' : ' light');
    if (last && (i === last.from || i === last.to)) cls += ' last';
    if (i === sel) cls += ' sel';
    if (hint && (i === hint.from || i === hint.to)) cls += ' hint';
    if (check && p === s.turn + 'k') cls += ' check';
    if (sel >= 0 && moves.some(m => m.from === sel && m.to === i)) cls += p ? ' capture' : ' move';
    c.className = cls;
    c.setAttribute('aria-label', 'abcdefgh'[i & 7] + (8 - (i >> 3)) + (p ? ' ' + name(p[0]) + ' ' + SYM[p[1]] : ''));
    c.innerHTML = p ? `<img class="piece" src="img/${p}.webp" alt="" style="z-index:${(pos >> 3) + 1}"><span class="sym">${SYM[p[1]]}\uFE0E</span>` : '';
  });
  if (anim && last) {
    const at = i => cells[flip ? 63 - i : i], img = at(last.to).querySelector('img');
    if (img && img.animate) {
      const a = at(last.from).getBoundingClientRect(), b = at(last.to).getBoundingClientRect();
      img.style.zIndex = 50;
      img.animate([{ transform: `translate(${a.left - b.left}px,${a.top - b.top}px)` },
        { transform: `translate(${(a.left - b.left) / 2}px,${(a.top - b.top) / 2 - b.height * .5}px) scale(1.2)` },
        { transform: 'none' }], { duration: 380, easing: 'ease-in-out' });
    }
  }
  for (const team of ['a', 'z']) {
    const el = $('#p' + team);
    el.querySelector('strong').textContent = (team === 'z' && mode === 'cpu' ? '🤖 ' : '') + name(team);
    el.classList.toggle('turn', s.turn === team && !over);
    el.querySelector('.taken').innerHTML = history.map(h => h.s.captured).filter(p => p && p[0] !== team)
      .map(p => `<img src="img/${p}.webp" alt="">`).join('');
  }
  $('#undo').classList.toggle('off', history.length < 2);
}

// ---------- playing ----------
function tap(i) {
  const s = state();
  if (over || thinking || (mode === 'cpu' && s.turn === 'z')) return;
  const opts = moves.filter(m => m.from === sel && m.to === i);
  if (opts.length > 1) return choosePromotion(opts);
  if (opts.length) return play(opts[0]);
  sel = s.b[i] && s.b[i][0] === s.turn && sel !== i ? i : -1;
  if (sel >= 0) tone([520], 'sine', .05);
  draw();
}

function play(m) {
  const before = state(), next = Chess.apply(before, m);
  history.push({ s: next, move: m, key: Chess.key(next) });
  sel = -1; hint = null; job++;
  moves = Chess.legal(next);
  const result = outcome();
  over = !!result;
  draw(true);
  if (next.captured) {
    tone([300, 450, 700]);
    say(before.turn, rand(t('yay'))); say(next.turn, rand(t('oops')));
    const r = cells[mode === 'two' && next.turn === 'z' ? 63 - m.to : m.to].getBoundingClientRect();
    burst(r.x + r.width / 2, r.y + r.height / 2, 28, 9);
  } else tone(m.castle ? [330, 392, 494] : [392, 523]);
  if (result) { store.set('game', null); setTimeout(() => finish(result), 650); return; }
  if (Chess.inCheck(next)) { say(before.turn, t('check')); setTimeout(() => tone([880, 660, 880], 'square'), 200); }
  save();
  computerTurn();
}

function computerTurn() {
  if (mode !== 'cpu' || over || state().turn !== 'z') return;
  thinking = true;
  const me = history.length;
  setTimeout(() => {
    if (history.length !== me || !thinking) return;
    say('z', t('think'), 900);
    think(level, m => { thinking = false; play(m); });
  }, 600);
}

function outcome() {
  const s = state();
  if (!moves.length) return Chess.inCheck(s) ? { winner: Chess.other(s.turn), why: 'mate' } : { why: 'stale' };
  if (Chess.insufficient(s.b)) return { why: 'bare' };
  if (s.half >= 100) return { why: 'fifty' };
  const k = history[history.length - 1].key;
  if (history.filter(h => h.key === k).length >= 3) return { why: 'rep' };
}

function modal(html) { $('#mbody').innerHTML = html; $('#modal').hidden = false; }

function finish(r) {
  if (!over || $('#game').hidden) return;
  if (r.winner) {
    if (r.winner === 'a' && mode === 'cpu' && !hinted) store.set('stars', ++stars);
    tone([523, 659, 784, 1047, 784, 1047], 'triangle', .14);
    for (let i = 0; i < 6; i++) setTimeout(() => burst(Math.random() * innerWidth, innerHeight * .5, 70, 16), i * 300);
  }
  modal(`<h2></h2><p></p>${r.winner ? `<img class="win" src="img/${r.winner}k.webp" alt="">` : '<img class="win" src="img/ap.webp" alt=""><img class="win" src="img/zp.webp" alt="">'}
    <br><button class="big" id="again">${t('again')}</button>`);
  $('#mbody h2').textContent = r.winner ? t('wins').replace('{n}', name(r.winner)) : t('draw');
  $('#mbody p').textContent = t(r.why);
  $('#again').onclick = () => { $('#modal').hidden = true; newGame(); };
}

function choosePromotion(opts) {
  const team = state().turn;
  modal(`<h2>${t('promo')}</h2><div class="promo">${opts.map((m, i) => `<button data-i="${i}" aria-label="${SYM[m.promo]}"><img src="img/${team}${m.promo}.webp" alt=""></button>`).join('')}</div>`);
  $('#mbody').querySelectorAll('button').forEach(b => b.onclick = () => { $('#modal').hidden = true; play(opts[b.dataset.i]); });
}

function save() { store.set('game', { history, mode, level, hinted }); }
function show(inGame) {
  $('#menu').hidden = inGame; $('#game').hidden = !inGame; $('#modal').hidden = true;
  if (!inGame) refreshMenu();
}
function newGame() {
  const s = Chess.start();
  history = [{ s, move: null, key: Chess.key(s) }];
  sel = -1; hint = null; thinking = false; over = false; hinted = false; job++;
  moves = Chess.legal(s);
  show(true); draw(); save();
}

$('#play').onclick = () => { tone([523, 659, 784]); newGame(); };
$('#resume').onclick = () => {
  const g = store.get('game');
  if (!g) return;
  ({ history, mode, level, hinted } = g);
  sel = -1; hint = null; thinking = false; over = false; job++;
  moves = Chess.legal(state());
  show(true); draw(); computerTurn();
};
$('#home').onclick = () => { job++; thinking = false; if (over) store.set('game', null); show(false); };
$('#undo').onclick = () => {
  if (history.length < 2) return;
  job++; thinking = false; over = false; sel = -1; hint = null;
  history.pop();
  while (mode === 'cpu' && history.length > 1 && state().turn === 'z') history.pop();
  moves = Chess.legal(state());
  draw(); save();
};
$('#hint').onclick = () => {
  if (over || thinking || (mode === 'cpu' && state().turn === 'z')) return;
  hinted = true; sel = -1;
  const me = history.length;
  think(2, m => { if (history.length === me) { hint = m; draw(); } });
};
$('#sound').onclick = () => { sound = !sound; store.set('sound', sound); toggles(); tone([660]); };
$('#labels').onclick = () => { labels = !labels; store.set('labels', labels); toggles(); };
function toggles() {
  $('#sound').classList.toggle('off', !sound);
  $('#labels').classList.toggle('off', !labels);
  board.classList.toggle('labels', labels);
}

function pick(group, value) {
  document.querySelectorAll('#' + group + ' button').forEach(b => b.classList.toggle('sel', b.dataset.v == value));
}
function refreshMenu() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-t]').forEach(e => e.textContent = t(e.dataset.t));
  $('#lang').textContent = lang === 'ar' ? 'English' : 'العربية';
  $('#nameA').placeholder = t('p1'); $('#nameZ').placeholder = t('p2');
  pick('mode', mode); pick('level', level);
  $('#level').hidden = mode !== 'cpu';
  $('#resume').hidden = !store.get('game');
  $('#stars').textContent = t('stars') + stars;
}
$('#lang').onclick = () => { lang = lang === 'en' ? 'ar' : 'en'; store.set('lang', lang); refreshMenu(); };
for (const id of ['nameA', 'nameZ']) {
  $('#' + id).value = store.get(id, '');
  $('#' + id).oninput = e => store.set(id, e.target.value);
}
document.querySelectorAll('#mode button').forEach(b => b.onclick = () => { mode = b.dataset.v; store.set('mode', mode); pick('mode', mode); $('#level').hidden = mode !== 'cpu'; });
document.querySelectorAll('#level button').forEach(b => b.onclick = () => { level = +b.dataset.v; store.set('level', level); pick('level', level); });

toggles(); refreshMenu();
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
