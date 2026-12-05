'use strict';
// Meritkollen: the content. core.js (stations, stars, sound, result) stays as it is.
// Rules (Skolverket / gymnasieantagningen): A 20, B 17.5, C 15, D 12.5, E 10, F 0; meritvärde = the 16 best
// grades (max 320) + modern language as the 17th (max 340). Every pupil, school and admission score here is invented.

const GR = ['F', 'E', 'D', 'C', 'B', 'A'];
const GV = [0, 10, 12.5, 15, 17.5, 20];
const SUBJ = [['BL', 'Bild'], ['BI', 'Biologi'], ['EN', 'Engelska'], ['FY', 'Fysik'], ['GE', 'Geografi'], ['HKK', 'Hem- och konsumentkunskap'],
  ['HI', 'Historia'], ['IDH', 'Idrott och hälsa'], ['KE', 'Kemi'], ['MA', 'Matematik'], ['MU', 'Musik'], ['RE', 'Religionskunskap'],
  ['SH', 'Samhällskunskap'], ['SL', 'Slöjd'], ['SV', 'Svenska', 'eller svenska som andraspråk'], ['TK', 'Teknik']];
const IDX = Object.fromEntries(SUBJ.map((s, i) => [s[0], i]));
const LANGS = ['Spanska', 'Franska', 'Tyska'];
const NAMES = ['Ali', 'Ella', 'Noah', 'Maja', 'Leo', 'Saga', 'Omar', 'Alva', 'Hugo', 'Nora', 'Elias', 'Lina', 'Sami', 'Wilma'];
const rnd = (n) => Math.floor(Math.random() * n);
const pick = (a) => a[rnd(a.length)];
const nf = (x) => (Math.abs(x - Math.round(x)) < 1e-9 ? fmt(Math.round(x)) : fmt(x, Math.abs(x * 10 - Math.round(x * 10)) < 1e-9 ? 1 : 2));
const sum = (a) => a.reduce((s, x) => s + x, 0);
const meritOf = (card, lang = -1) => sum(card.map((g) => GV[g])) + (lang >= 0 ? GV[lang] : 0);
const nearest = (v) => { let b = 0; GV.forEach((x, i) => { if (Math.abs(x - v) < Math.abs(GV[b] - v)) b = i; }); return GR[b]; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const TABLE = 'A 20 · B 17,5 · C 15 · D 12,5 · E 10 · F 0';
const parseNum = (s) => { const t = String(s).trim().replace(/\s/g, '').replace(',', '.').replace('−', '-'); return t === '' || isNaN(+t) ? null : +t; };

// a random card around a level (0..5), as grade indices
function genCard(level = 3, spread = 1.6, noF = true) {
  return SUBJ.map(() => { let g = Math.round(level + (Math.random() * 2 - 1) * spread); g = Math.max(noF ? 1 : 0, Math.min(5, g)); return g; });
}
const counts = (card) => GR.map((_, g) => card.filter((x) => x === g).length);

const G = game({ id: 'meritkollen', stations: [
  { id: 'rakna', max: 6, start: () => station('rakna') },
  { id: 'omom', max: 5, start: () => station('omom') },
  { id: 'beh', max: 6, start: () => station('beh') },
  { id: 'prog', max: 6, start: () => station('prog') },
  { id: 'ant', max: 6, start: () => station('ant') },
  { id: 'quiz', max: 8, start: () => station('quiz') },
] });
const { feedback, finish, store } = G;

// ---------- the challenge engine: tasks, a hint, a worked explanation after a miss, misses come back once ----------
function runChallenge(sid, host, gens, learned, discuss) {
  const items = gens.map((gen, k) => ({ gen, k, rep: false }));
  const N = gens.length; const marks = Array(N).fill(''); let pos = 0; let got = 0; let streak = 0;
  const dots = () => items.map((it, j) => {
    const m = it.rep ? (j < pos ? 'late' : '') : marks[it.k];
    const sym = { first: '✓', late: '↺', shown: '✗' }[m] || (it.rep ? '↺' : it.k + 1);
    return `<span class="dot ${m} ${j === pos ? 'cur' : ''} ${it.rep ? 'rep' : ''}" aria-hidden="true">${sym}</span>`;
  }).join('') + (streak >= 2 ? `<span class="streak">🔥 ${streak} i rad</span>` : '');
  function show() {
    if (pos >= items.length) return end();
    const item = items[pos]; const t = item.gen(); window.__mk = { t };
    host.innerHTML = `<div class="prog" role="img" aria-label="Uppgift ${Math.min(pos + 1, items.length)} av ${items.length}">${dots()}</div>
      <p class="kicker">${item.rep ? 'Igen – en sorts uppgift du missade' : `Uppgift ${item.k + 1} av ${N}`}${t.level ? ` · <span class="klu">${t.level}</span>` : ''}</p>
      <div class="prompt">${t.prompt}</div><div class="work"></div><div class="hints"></div>
      <p class="feedback" aria-live="polite"></p>
      <div class="row actions"><button class="ghost hintbtn" type="button">Ledtråd</button><button class="primary next" type="button" hidden>Nästa</button></div>`;
    const fb = host.querySelector('.feedback'); const next = host.querySelector('.next'); const hb = host.querySelector('.hintbtn');
    let tries = 0; let settled = false; let queued = false;
    if (!t.hint) hb.hidden = true;
    hb.onclick = () => { hb.disabled = true; sk('hint'); const p = document.createElement('p'); p.className = 'hint'; p.innerHTML = '💡 ' + t.hint; host.querySelector('.hints').append(p); };
    const requeue = () => { if (!item.rep && !queued) { queued = true; items.push({ gen: item.gen, k: item.k, rep: true }); } };
    const settle = () => { settled = true; next.hidden = false; next.textContent = pos < items.length - 1 ? 'Nästa' : 'Se resultatet'; hb.hidden = true; t.lock?.(); next.focus({ preventScroll: true }); };
    t.mount(host.querySelector('.work'), (ok, msg) => {
      if (settled) return;
      if (ok) {
        if (!item.rep) { marks[item.k] = tries ? 'late' : 'first'; if (!tries) got++; }
        streak = tries ? 0 : streak + 1;
        feedback(fb, true, `✓ <b>Rätt!</b> ${t.right}`); host.querySelector('.prog').innerHTML = dots(); settle(); return;
      }
      tries++; streak = 0; sk('hint'); requeue();
      if (tries >= (t.tries || 2)) {
        if (!item.rep) marks[item.k] = 'shown';
        feedback(fb, false, `✗ ${msg}<br><b>Så här blir det:</b> ${t.right}`); host.querySelector('.prog').innerHTML = dots(); settle();
      } else feedback(fb, false, `✗ ${msg} <b>Prova igen.</b>`);
    });
    next.onclick = () => { pos++; show(); window.scrollTo(0, host.offsetTop - 90); };
  }
  function end() {
    window.__mk = { done: true };
    host.innerHTML = '<div class="donebox"></div>';
    const praise = got === N ? 'rätt på första försöket – full pott!' : got >= N * 0.7 ? 'rätt på första försöket. Snyggt!' : 'rätt på första försöket. Kör igen – uppgifterna blir nya varje gång.';
    finish(sid, got, N, host.querySelector('.donebox'), `${praise}<p class="learned"><b>Det här kan du nu:</b> ${learned}</p>${discuss ? `<p class="discuss"><b>Diskutera:</b> ${discuss}</p>` : ''}`);
  }
  show();
}

// task builders: a typed number, choices (first right), or a custom board that calls submit(ok, msg)
function numTask(o) {
  return { ...o, kind: 'num', mount(w, submit) {
    w.innerHTML = `<div class="ansrow"><input type="text" inputmode="decimal" autocomplete="off" aria-label="Ditt svar" placeholder="svar">${o.unit ? `<span>${o.unit}</span>` : ''}<button class="primary ok" type="button">Svara</button></div>`;
    const inp = w.querySelector('input'); const go = () => {
      const v = parseNum(inp.value); if (v === null) { inp.focus(); return; }
      if (Math.abs(v - o.answer) <= (o.tol ?? 1e-6)) submit(true); else submit(false, o.wrong ? o.wrong(v) : 'Inte riktigt.');
    };
    w.querySelector('.ok').onclick = go; inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    this.lock = () => { inp.disabled = true; w.querySelector('.ok').disabled = true; };
  } };
}
function choiceTask(o) { // o.options: [[html, why-if-picked], ...], the first is right
  return { ...o, kind: 'choice', mount(w, submit) {
    w.innerHTML = '<div class="choices"></div>'; const box = w.firstChild;
    for (const [i, [html, why]] of shuffle(o.options.map((x, i) => [i, x])).map(([i, x]) => [i, x])) {
      const b = document.createElement('button'); b.type = 'button'; b.innerHTML = html; if (i === 0) b.dataset.ok = '1';
      b.onclick = () => { if (b.classList.contains('wrong') || box.dataset.locked) return;
        if (i === 0) { b.classList.add('right'); submit(true); } else { b.classList.add('wrong'); submit(false, why || 'Inte det.'); } };
      box.append(b);
    }
    this.lock = () => { box.dataset.locked = '1'; box.querySelector('[data-ok]')?.classList.add('right'); };
  } };
}

// ---------- a grade stepper row ----------
function stepRow({ name, note, value, min = 0, max = 5, none = false, onChange, gain = false }) {
  const row = document.createElement('div'); row.className = 'srow';
  row.innerHTML = `<span class="sname">${name}${note ? `<small>${note}</small>` : ''}</span><button type="button" class="dn" aria-label="Sänk ${name}">−</button><output class="gr" aria-live="off"></output><button type="button" class="upb" aria-label="Höj ${name}">+</button>${gain ? '<span class="gain"></span>' : ''}`;
  let v = value; const lo = none ? -1 : min;
  const paint = () => {
    const o = row.querySelector('.gr'); o.textContent = v < 0 ? '–' : GR[v]; o.classList.toggle('f', v === 0);
    o.setAttribute('aria-label', `${name}: ${v < 0 ? 'inget betyg' : GR[v]}`);
    row.querySelector('.dn').disabled = v <= lo; row.querySelector('.upb').disabled = v >= max;
    if (gain) row.querySelector('.gain').textContent = v >= max ? 'max' : v < 0 ? '' : `+${nf(GV[v + 1] - GV[v])}`;
  };
  row.querySelector('.dn').onclick = () => { if (v > lo) { v--; paint(); onChange(v); } };
  row.querySelector('.upb').onclick = () => { if (v < max) { v++; paint(); onChange(v); } };
  row.set = (x) => { v = x; paint(); }; row.get = () => v;
  paint(); return row;
}
function cardHTML(card, lang, langName) {
  return `<div class="gcard">${SUBJ.map((s, i) => `<div><span>${s[1]}</span><b class="${card[i] === 0 ? 'f' : ''}">${GR[card[i]]}</b></div>`).join('')}${lang !== undefined && lang >= 0 ? `<div><span>${langName} (språkval)</span><b class="${lang === 0 ? 'f' : ''}">${GR[lang]}</b></div>` : ''}</div>`;
}
const tallyHTML = (card, lang, langName) => `<div class="tally">${GR.map((g, i) => [g, counts(card)[i]]).reverse().filter(([, n]) => n).map(([g, n]) => `<span>${n} × ${g}</span>`).join('')}</div>${lang !== undefined && lang >= 0 ? `<p>+ ${langName} (moderna språk): <b>${GR[lang]}</b></p>` : ''}`;
const workedSum = (card, lang) => {
  const c = counts(card); const parts = GR.map((g, i) => [i, c[i]]).reverse().filter(([, n]) => n).map(([i, n]) => `${n} × ${nf(GV[i])} = ${nf(n * GV[i])}`);
  return `${parts.join(', ')}${lang >= 0 ? `, språket ${nf(GV[lang])}` : ''}. Summa: <b>${nf(meritOf(card, lang))}</b>.`;
};

// ---------- station shell: intro, model to explore, then the challenge ----------
const STATIONS = {};
function station(sid) {
  const s = STATIONS[sid]; const el = $(sid);
  el.innerHTML = `<h2>${s.title}</h2><p class="intro">${s.intro}</p><div class="explore"></div>
    <button class="primary go" type="button">${s.goText || 'Starta utmaningen'}</button><div class="card taskbox" hidden></div>`;
  const ex = el.querySelector('.explore'); const tb = el.querySelector('.taskbox'); const go = el.querySelector('.go');
  if (s.explore) s.explore(ex); else ex.hidden = true;
  const start = () => { ex.hidden = true; go.hidden = true; tb.hidden = false; el.querySelector('.intro').hidden = !!s.explore; runChallenge(sid, tb, s.tasks(), s.learned, s.discuss); window.scrollTo(0, 0); };
  go.onclick = start;
  if (!s.explore) start();
}

// ===== Station 1: Räknaren =====
STATIONS.rakna = {
  title: 'Räknaren',
  intro: 'Varje betyg har ett värde. Meritvärdet är summan av dina <b>16 bästa</b> betyg (högst 320). Har du läst ett <b>modernt språk</b> som språkval räknas det som ett 17:e betyg (högst 340).',
  goText: 'Starta utmaningen (6 uppgifter)',
  learned: 'räkna ut ett meritvärde med betygsvärdena och ett medelvärde per ämne, och avgöra om ett meritvärde är rimligt (MA.7-9.1.5, MA.7-9.4.4).',
  explore(ex) {
    const saved = store.get('own', null);
    const st = saved && Array.isArray(saved.g) && saved.g.length === 16 ? saved : { g: Array(16).fill(3), lang: -1 };
    ex.innerHTML = `<div class="card out"><h3 class="sub">Ditt meritvärde – testa med dina egna eller påhittade betyg</h3>
      <div class="bignum" aria-live="polite"></div><div class="meter" aria-hidden="true"><i></i><b></b></div><p class="formula"></p>
      <ul class="legend" aria-label="Betygsvärden">${GR.map((g, i) => `<li>${g} = ${nf(GV[i])}</li>`).reverse().join('')}</ul></div>
      <div class="card"><div class="sgrid"></div>
      <p class="privacy">🔒 Det du ställer in sparas bara på den här enheten, så att det finns kvar nästa gång. Ingenting skickas någonstans. <button type="button" class="ghost clear">Rensa</button></p></div>`;
    const grid = ex.querySelector('.sgrid'); const rows = [];
    const paint = () => {
      const m16 = meritOf(st.g); const lv = st.lang >= 0 ? GV[st.lang] : 0;
      ex.querySelector('.bignum').innerHTML = `${nf(m16 + lv)} <small>av ${st.lang >= 0 ? 340 : 320} möjliga</small>`;
      ex.querySelector('.meter i').style.width = `${(m16 / 340) * 100}%`;
      const b = ex.querySelector('.meter b'); b.style.left = `${(m16 / 340) * 100}%`; b.style.width = `${(lv / 340) * 100}%`;
      ex.querySelector('.formula').innerHTML = `16 ämnen: ${workedSum(st.g, -1).replace('Summa', 'Summa för de 16')}${st.lang >= 0 ? ` Plus språket: ${nf(lv)} → <b>${nf(m16 + lv)}</b>.` : ' Inget modernt språk valt.'}<br>Medel per ämne: ${nf(m16)} ÷ 16 ≈ <b>${nf(Math.round(m16 / 16 * 10) / 10)}</b> – närmast ${nearest(m16 / 16)}.`;
      store.set('own', st);
    };
    SUBJ.forEach((s, i) => { const r = stepRow({ name: s[1], note: s[2], value: st.g[i], onChange: (v) => { st.g[i] = v; paint(); } }); rows.push(r); grid.append(r); });
    const lr = stepRow({ name: 'Moderna språk', note: 'språkval, – = läser inget', value: st.lang, none: true, onChange: (v) => { st.lang = v; paint(); } });
    grid.append(lr);
    ex.querySelector('.clear').onclick = () => { st.g = Array(16).fill(3); st.lang = -1; rows.forEach((r) => r.set(3)); lr.set(-1); paint(); try { localStorage.removeItem('meritkollen:own'); } catch { /* private mode */ } };
    paint();
  },
  tasks: () => [t1Value, t1Card16, t1Card17, t1Mean, t1Impossible, t1Kluring],
};
function t1Value() {
  const a = 1 + rnd(5); let b = 1 + rnd(5); if (b === a) b = a === 5 ? 2 : a + 1;
  const ans = GV[a] + GV[b];
  return numTask({ prompt: `Hur många meritpoäng ger <b>${GR[a]}</b> och <b>${GR[b]}</b> tillsammans?`, answer: ans,
    hint: `Betygsvärdena: ${TABLE}.`, right: `${GR[a]} = ${nf(GV[a])} och ${GR[b]} = ${nf(GV[b])}. ${nf(GV[a])} + ${nf(GV[b])} = ${nf(ans)}.`,
    wrong: (v) => (v === a + b || v === (a + 1) + (b + 1) ? 'Du räknade betygssteg, men varje betyg har ett eget värde.' : 'Kolla värdena – stegen mellan E och A är 2,5.') });
}
function t1Card16() {
  const card = genCard(1 + rnd(4)); const n = pick(NAMES); const ans = meritOf(card);
  return numTask({ prompt: `<p>${n} (påhittad elev) har de här 16 betygen. Vilket blir meritvärdet?</p>${tallyHTML(card)}`, answer: ans,
    hint: 'Multiplicera antalet med värdet för varje betyg och lägg ihop. 4 × 17,5 = 70 är bra att kunna.', right: workedSum(card, -1),
    wrong: (v) => (v > 320 ? 'Mer än 320 går inte med 16 ämnen.' : 'Räkna betyg för betyg: antal × värde.') });
}
function t1Card17() {
  const card = genCard(1 + rnd(4)); const lang = 1 + rnd(5); const ln = pick(LANGS); const n = pick(NAMES); const ans = meritOf(card, lang);
  return numTask({ prompt: `<p>${n} (påhittad elev) har läst ${ln.toLowerCase()} som språkval. Vilket blir meritvärdet med språket som 17:e betyg?</p>${tallyHTML(card, lang, ln)}`, answer: ans,
    hint: 'Räkna först de 16 ämnena. Lägg sedan till språkets värde.', right: workedSum(card, lang),
    wrong: (v) => (Math.abs(v - meritOf(card)) < 1e-6 ? 'Du glömde språket – det läggs till som ett 17:e betyg.' : 'Räkna de 16 först, lägg sedan till språket.') });
}
function t1Mean() {
  const card = genCard(1 + rnd(4)); const m = meritOf(card); const ans = Math.round(m / 16 * 10) / 10;
  return numTask({ prompt: `Meritvärdet för 16 ämnen är <b>${nf(m)}</b>. Vad är medelvärdet per ämne? Avrunda till en decimal.`, answer: ans, tol: 0.051,
    hint: 'Medelvärde = summan ÷ antalet.', right: `${nf(m)} ÷ 16 ≈ ${nf(ans)}. Det ligger närmast ${nearest(m / 16)} (${nf(GV[GR.indexOf(nearest(m / 16))])}).`,
    wrong: (v) => (Math.abs(v - m / 17) < 0.06 ? 'Du delade med 17 – här är det 16 ämnen.' : 'Dela summan med antalet ämnen, 16.') });
}
function t1Impossible() {
  const bad = pick([[342.5, 'Det är mer än 340, det högsta som går.'], [251, '251 går inte – alla betygsvärden är steg om 2,5, så summan blir alltid ett tal som 250 eller 252,5.'],
    [321, 'Med språket kan man komma över 320, men summan måste ändå vara ett tal i steg om 2,5. 321 går inte.'], [167.5 + 0.5, '168 går inte – summan blir alltid ett tal i steg om 2,5.']]);
  const ok = shuffle([212.5, 237.5, 260, 282.5, 305, 330, 195, 247.5]).slice(0, 3);
  return choiceTask({ prompt: 'Vilket av de här kan <b>inte</b> vara ett meritvärde?', hint: 'Alla betygsvärden är 0, 10, 12,5, 15, 17,5 eller 20. Vilka summor kan bli? Och vad är max?',
    options: [[nf(bad[0])], ...ok.map((v) => [nf(v), `${nf(v)} går – det är ett tal i steg om 2,5 mellan 0 och 340.`])], right: bad[1] });
}
function t1Kluring() {
  if (Math.random() < 0.5) {
    const a = 3 + rnd(10); const ans = a * 20 + (16 - a) * 10;
    return numTask({ level: 'Kluring', prompt: `En påhittad elev har A i <b>${a}</b> ämnen och E i resten av de 16. Inget språk. Vilket blir meritvärdet?`, answer: ans,
      hint: `Hur många E blir det? 16 − ${a}.`, right: `${a} × 20 = ${a * 20} och ${16 - a} × 10 = ${(16 - a) * 10}. Summa ${ans}.` });
  }
  const goal = pick([290, 295, 300, 305, 310]); const ans = (goal - 280) / 2.5;
  return numTask({ level: 'Kluring', prompt: `En påhittad elev har B i alla 16 ämnen (inget språk). Hur många av B:na måste bli A för att meritvärdet ska bli <b>${goal}</b>?`, answer: ans,
    hint: '16 × 17,5 = 280. Varje B som blir A ger 2,5 till.', right: `16 × 17,5 = 280. ${goal} − 280 = ${goal - 280}. ${goal - 280} ÷ 2,5 = ${ans} ämnen.` });
}

// ===== Station 2: Vad händer om …? =====
function minSteps(card, lang, need) {
  let tens = card.filter((g) => g === 0).length + (lang === 0 ? 1 : 0); let got = 0; let steps = 0;
  while (got < need - 1e-9) { if (tens > 0) { got += 10; tens--; } else got += 2.5; steps++; }
  return steps;
}
function gradeBoard(w, card, lang, langName, { onChange, gainLabels = true, lockBelow = false }) {
  const cur = [...card]; let cl = lang; const rows = [];
  w.insertAdjacentHTML('beforeend', '<div class="sgrid"></div>'); const grid = w.lastChild;
  SUBJ.forEach((s, i) => { const r = stepRow({ name: s[1], value: cur[i], min: lockBelow ? card[i] : 0, gain: gainLabels, onChange: (v) => { cur[i] = v; r.classList.toggle('up', v > card[i]); onChange(cur, cl); } }); rows.push(r); grid.append(r); });
  let lr = null;
  if (lang >= 0) { lr = stepRow({ name: `${langName}`, note: 'moderna språk', value: cl, min: lockBelow ? lang : 0, gain: gainLabels, onChange: (v) => { cl = v; lr.classList.toggle('up', v > lang); onChange(cur, cl); } }); grid.append(lr); }
  return { reset() { card.forEach((g, i) => { cur[i] = g; rows[i].set(g); rows[i].classList.remove('up'); }); if (lr) { cl = lang; lr.set(lang); lr.classList.remove('up'); } onChange(cur, cl); },
    get: () => [cur, cl], rows, lr };
}
STATIONS.omom = {
  title: 'Vad händer om …?',
  intro: 'Alla höjningar är inte lika mycket värda. Gissa först – testa sedan i modellen.',
  goText: 'Starta utmaningen (5 uppgifter)',
  learned: 'se att F → E ger 10 poäng medan alla andra steg ger 2,5, och välja den snabbaste vägen till ett mål (MA.7-9.6.1).',
  discuss: 'Är det smart att bara jaga meritpoäng – eller finns det andra skäl att satsa på ett ämne?',
  explore(ex) {
    const card = genCard(3, 1.4); const fi = pick([IDX.BL, IDX.HI, IDX.TK, IDX.MU, IDX.FY]); card[fi] = 0;
    const ci = pick([IDX.MA, IDX.EN, IDX.SV].filter((i) => i !== fi)); card[ci] = 3; const lang = 2; const ln = pick(LANGS);
    const start = meritOf(card, lang);
    ex.innerHTML = `<div class="card predict"><p><b>Gissa först:</b> Exempeleleven har F i ${SUBJ[fi][1].toLowerCase()} och C i ${SUBJ[ci][1].toLowerCase()}. Vad ger mest meritpoäng?</p>
      <div class="chips"><button class="chip pr" type="button" data-p="f">${SUBJ[fi][1]} F → E</button><button class="chip pr" type="button" data-p="c">${SUBJ[ci][1]} C → A</button><button class="chip pr" type="button" data-p="s">Lika mycket</button></div>
      <p class="reveal" hidden></p></div>
      <div class="card"><h3 class="sub">Exempelelevens betyg <span class="ex-tag">påhittad elev</span></h3><div class="board"></div>
      <div class="sticky"><span class="now" aria-live="polite"></span><button type="button" class="ghost reset">Börja om</button></div></div>`;
    ex.querySelectorAll('.pr').forEach((b) => b.onclick = () => {
      ex.querySelectorAll('.pr').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      const r = ex.querySelector('.reveal'); r.hidden = false;
      r.innerHTML = `${b.dataset.p === 'f' ? '✓ Rätt gissat.' : '✗ Inte så.'} F → E ger <b>+10</b>, men C → A är två steg à 2,5 = <b>+5</b>. Testa med + och − nedan – siffran bredvid visar vad nästa steg ger.`;
    });
    const now = ex.querySelector('.now');
    const bd = gradeBoard(ex.querySelector('.board'), card, lang, ln, { onChange: (c, l) => { const m = meritOf(c, l); now.textContent = `Meritvärde ${nf(m)} (${m >= start ? '+' : '−'}${nf(Math.abs(m - start))})`; } });
    ex.querySelector('.reset').onclick = () => bd.reset(); bd.reset();
  },
  tasks: () => [t2Raise, t2Which, t2Board, t2Steps, t2Board],
};
function t2Raise() {
  const s = pick(SUBJ); const g1 = rnd(4); const g2 = g1 + 1 + rnd(5 - g1); const ans = GV[g2] - GV[g1];
  return numTask({ prompt: `Hur mycket ökar meritvärdet om betyget i ${s[1].toLowerCase()} går från <b>${GR[g1]}</b> till <b>${GR[g2]}</b>?`, answer: ans,
    hint: `Värdena: ${TABLE}. Ta skillnaden.`, right: `${nf(GV[g2])} − ${nf(GV[g1])} = ${nf(ans)}.${g1 === 0 ? ' Steget F → E ensamt är värt 10.' : ''}`,
    wrong: (v) => (v === g2 - g1 ? 'Det är antalet steg, inte poängen.' : g1 === 0 && Math.abs(v - (g2 - g1) * 2.5) < 1e-6 ? 'F → E är inte 2,5 – det är 10.' : 'Ta det nya värdet minus det gamla.') });
}
function t2Which() {
  const pool = shuffle(SUBJ.map((s) => s[1]));
  const opts = [];
  const mk = (subs, from, to) => ({ text: `${subs.join(' och ')}: ${GR[from]} → ${GR[to]}`, v: subs.length * (GV[to] - GV[from]) });
  const variants = [() => mk([pool[0]], 0, 1), () => mk([pool[1]], 3, 5), () => mk([pool[2], pool[3]], 2, 3), () => mk([pool[4]], 1, 4), () => mk([pool[5], pool[6]], 4, 5), () => mk([pool[7]], 0, 2), () => mk([pool[8], pool[9], pool[10]], 3, 4)];
  for (const f of shuffle(variants)) { const o = f(); if (!opts.some((x) => x.v === o.v)) opts.push(o); if (opts.length === 3) break; }
  opts.sort((a, b) => b.v - a.v);
  return choiceTask({ prompt: 'Vilken höjning ger <b>mest</b> meritpoäng?', hint: 'F → E ger 10. Alla andra steg ger 2,5 var. Räkna steg × 2,5 för varje alternativ.',
    options: opts.map((o, i) => [o.text, i ? `${o.text} ger +${nf(o.v)} – men det finns ett som ger mer.` : '']),
    right: opts.map((o) => `${o.text} ger +${nf(o.v)}`).join('. ') + '.' });
}
function t2Board() {
  const card = genCard(2 + rnd(2), 1.3); const nF = 1 + rnd(2);
  shuffle(SUBJ.map((_, i) => i)).slice(0, nF).forEach((i) => { card[i] = 0; });
  const lang = Math.random() < 0.5 ? 1 + rnd(4) : -1; const ln = pick(LANGS);
  const start = meritOf(card, lang); const need = pick([15, 17.5, 20, 22.5, 25]); const target = start + need; const best = minSteps(card, lang, need);
  const t = { kind: 'board', level: '', target, best, card, lang,
    prompt: `<p>En påhittad elev har <b>${nf(start)}</b> och vill nå minst <b>${nf(target)}</b>. Höj betyg med + tills målet nås – med <b>så få höjningar som möjligt</b>. Tryck sedan Kolla.</p>`,
    hint: 'Leta efter F. Ett F som blir E ger 10 poäng på ett enda steg.',
    right: `Minst <b>${best}</b> höjningar: ${Math.min(nF + (lang === 0 ? 1 : 0), best)} F → E (10 var) först${best > nF ? `, sedan ${best - Math.min(nF, best)} steg à 2,5` : ''}.`,
    mount(w, submit) {
      w.innerHTML = '';
      const status = () => { const [c, l] = bd.get(); const m = meritOf(c, l); const steps = sum(c.map((g, i) => g - card[i])) + (lang >= 0 ? l - lang : 0); return { m, steps }; };
      const bd = gradeBoard(w, card, lang, ln, { gainLabels: true, lockBelow: true, onChange: () => { const s = status(); w.querySelector('.now').textContent = `${nf(s.m)} av ${nf(target)} · ${s.steps} höjningar`; } });
      w.insertAdjacentHTML('beforeend', '<div class="sticky"><span class="now" aria-live="polite"></span><button type="button" class="primary check">Kolla</button><button type="button" class="ghost reset">Börja om</button></div>');
      t.rows = bd.rows; t.lr = bd.lr;
      w.querySelector('.reset').onclick = () => bd.reset(); bd.reset();
      w.querySelector('.check').onclick = () => {
        const s = status();
        if (s.m < target - 1e-9) submit(false, `Du är på ${nf(s.m)} – ${nf(target - s.m)} kvar till målet.`);
        else if (s.steps > best) { submit(false, `Du nådde målet med ${s.steps} höjningar. Det går med färre – titta efter F, och höj inte mer än du behöver.`); bd.reset(); }
        else submit(true);
      };
      t.lock = () => { w.querySelectorAll('button').forEach((b) => { b.disabled = true; }); };
    } };
  return t;
}
function t2Steps() {
  const m = 200 + 2.5 * rnd(40); const gap = pick([6, 8, 11, 13, 16, 18.5, 21]); const target = Math.round((m + gap) / 1) ; const ans = Math.ceil((target - m) / 2.5 - 1e-9);
  return numTask({ level: 'Kluring', prompt: `En påhittad elev har inga F och meritvärdet <b>${nf(m)}</b>. Målet är <b>${nf(target)}</b>. Hur många betygssteg måste eleven höja <b>minst</b>?`, answer: ans,
    hint: 'Utan F ger varje steg 2,5. Dela skillnaden med 2,5 – och tänk på att man inte kan höja ett halvt steg.',
    right: `${nf(target)} − ${nf(m)} = ${nf(target - m)}. ${nf(target - m)} ÷ 2,5 = ${nf(Math.round((target - m) / 2.5 * 100) / 100)}${Number.isInteger((target - m) / 2.5) ? '' : ' – avrunda uppåt'}: <b>${ans}</b> steg.`,
    wrong: (v) => (v === Math.floor((target - m) / 2.5) ? 'Nästan – med så många steg når du inte ända fram. Avrunda uppåt.' : 'Ta skillnaden och dela med 2,5.') });
}

// ===== Station 3: Behörig? =====
const GROUPS = [
  ['yrk', 'Yrkesprogram'], ['es', 'Estetiska'], ['sam', 'Ekonomi, Humanistiska, Samhällsvetenskap'], ['nat', 'Naturvetenskap, Teknik'], ['intro', 'Inget nationellt program'],
];
const CORE = ['SV', 'EN', 'MA']; const SO = ['GE', 'HI', 'RE', 'SH']; const NO = ['BI', 'FY', 'KE'];
function eligibility(pass) { // pass: array of 16 booleans
  const core = CORE.every((c) => pass[IDX[c]]);
  const others = SUBJ.filter((s) => !CORE.includes(s[0])).filter((s) => pass[IDX[s[0]]]).length;
  const so = SO.every((c) => pass[IDX[c]]); const no = NO.every((c) => pass[IDX[c]]);
  const r = { core, others, so, no, yrk: core && others >= 5, es: core && others >= 9 };
  r.sam = r.es && so; r.nat = r.es && no; r.intro = !r.yrk; return r;
}
function eligExplain(pass) {
  const e = eligibility(pass); const failed = (list) => list.filter((c) => !pass[IDX[c]]).map((c) => SUBJ[IDX[c]][1].toLowerCase());
  const lines = [`Svenska, engelska, matematik: ${e.core ? '✓ godkända' : `✗ F i ${failed(CORE).join(', ')} – då är man inte behörig till något nationellt program, men kan gå ett introduktionsprogram`}.`];
  if (e.core) {
    lines.push(`Andra godkända ämnen: <b>${e.others}</b> (yrkesprogram kräver minst 5, högskoleförberedande minst 9): ${e.yrk ? '✓' : '✗'} yrkes, ${e.es ? '✓' : '✗'} högskoleförberedande.`);
    if (e.es) {
      lines.push(`Geografi, historia, religionskunskap, samhällskunskap: ${e.so ? '✓ alla godkända' : `✗ F i ${failed(SO).join(', ')}`} → Ekonomi/Humanistiska/Samhäll ${e.sam ? '✓' : '✗'}.`);
      lines.push(`Biologi, fysik, kemi: ${e.no ? '✓ alla godkända' : `✗ F i ${failed(NO).join(', ')}`} → Natur/Teknik ${e.nat ? '✓' : '✗'}.`);
    }
  }
  return `<ul class="steps">${lines.map((l) => `<li>${l}</li>`).join('')}</ul>`;
}
STATIONS.beh = {
  title: 'Behörig?',
  intro: 'Behörighet handlar om <b>godkända</b> betyg (A–E), inte om meritvärdet. Svenska (eller svenska som andraspråk), engelska och matematik krävs alltid. Sedan minst <b>5</b> andra ämnen för yrkesprogram och minst <b>9</b> för högskoleförberedande – och några program kräver vissa ämnen bland dem.',
  goText: 'Starta utmaningen (6 uppgifter)',
  learned: 'avgöra vilka gymnasieprogram ett betygskort ger behörighet till, steg för steg (SH.7-9.2.4).',
  explore(ex) {
    const pass = Array(16).fill(true);
    ex.innerHTML = `<div class="card"><h3 class="sub">Tryck på ett ämne för att växla mellan godkänt (A–E) och F</h3><div class="tgrid"></div></div>
      <div class="card out"><h3 class="sub">Behörig till</h3><div class="res" aria-live="polite"></div><p class="fine">Källa: Skolverket. Här räknas de 16 ämnena; kolla alltid din regions gymnasieantagning.</p></div>`;
    const grid = ex.querySelector('.tgrid');
    const paint = () => {
      const e = eligibility(pass);
      ex.querySelector('.res').innerHTML = `<div class="chips">${GROUPS.slice(0, 4).map(([k, n]) => `<span class="chip" aria-pressed="${e[k]}">${e[k] ? '' : '✗ '}${n}</span>`).join('')}${e.intro ? '<span class="chip" aria-pressed="true">Introduktionsprogram</span>' : ''}</div>${eligExplain(pass)}`;
    };
    SUBJ.forEach((s, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'tog';
      const show = () => { b.innerHTML = `<span>${s[1]}</span><b>${pass[i] ? '✓ E–A' : '✗ F'}</b>`; b.setAttribute('aria-pressed', String(pass[i])); b.setAttribute('aria-label', `${s[1]}: ${pass[i] ? 'godkänt' : 'F'}`); };
      b.onclick = () => { pass[i] = !pass[i]; show(); paint(); }; show(); grid.append(b);
    });
    paint();
  },
  tasks: () => shuffle([t3Beh('all'), t3Beh('core'), t3Beh('so'), t3Beh('no'), t3Beh('few'), t3Beh('many'), t3Beh('nine')]).slice(0, 6),
};
function t3Beh(kind) {
  return () => {
    const card = genCard(2 + rnd(3), 1.2); const others = SUBJ.map((s) => s[0]).filter((c) => !CORE.includes(c)); let F = [];
    if (kind === 'core') F = [pick(CORE), ...shuffle(others).slice(0, rnd(2))];
    if (kind === 'so') F = [pick(SO), ...shuffle(others.filter((c) => !NO.includes(c) && !SO.includes(c))).slice(0, rnd(3))];
    if (kind === 'no') F = [pick(NO), ...shuffle(others.filter((c) => !SO.includes(c) && !NO.includes(c))).slice(0, rnd(3))];
    if (kind === 'few') F = shuffle(others).slice(0, 4);
    if (kind === 'many') F = shuffle(others).slice(0, 5 + rnd(4));
    if (kind === 'nine') F = shuffle(others).slice(0, 9);
    F.forEach((c) => { card[IDX[c]] = 0; });
    const pass = card.map((g) => g > 0); const e = eligibility(pass); const n = pick(NAMES);
    const want = GROUPS.map(([k]) => k).filter((k) => e[k]);
    const t = { kind: 'multi', want, prompt: `<p>${n} (påhittad elev) har de här slutbetygen. Vilka program är ${n} behörig till? Välj <b>alla</b> som stämmer.</p>${cardHTML(card)}`,
      hint: 'Börja med svenska, engelska och matte. Räkna sedan de andra godkända ämnena: minst 5 för yrkes, minst 9 för högskoleförberedande.',
      right: eligExplain(pass),
      mount(w, submit) {
        w.innerHTML = `<div class="chips">${GROUPS.map(([k, nm]) => `<button type="button" class="chip" data-k="${k}" aria-pressed="false">${k === 'intro' ? 'Inget nationellt program (introduktionsprogram)' : nm}</button>`).join('')}</div><button type="button" class="primary check" style="align-self:flex-start;margin-top:.6em">Kolla</button>`;
        const chips = [...w.querySelectorAll('.chip')];
        chips.forEach((c) => c.onclick = () => {
          const on = c.getAttribute('aria-pressed') !== 'true'; c.setAttribute('aria-pressed', String(on));
          if (on && c.dataset.k === 'intro') chips.forEach((x) => { if (x !== c) x.setAttribute('aria-pressed', 'false'); });
          if (on && c.dataset.k !== 'intro') w.querySelector('[data-k="intro"]').setAttribute('aria-pressed', 'false');
        });
        w.querySelector('.check').onclick = () => {
          const got = chips.filter((c) => c.getAttribute('aria-pressed') === 'true').map((c) => c.dataset.k);
          if (!got.length) return;
          const miss = want.filter((k) => !got.includes(k)); const extra = got.filter((k) => !want.includes(k));
          if (!miss.length && !extra.length) submit(true);
          else submit(false, `${extra.length ? `Inte behörig till: ${extra.map((k) => GROUPS.find((g) => g[0] === k)[1]).join('; ')}. ` : ''}${miss.length ? `Du missade: ${miss.map((k) => GROUPS.find((g) => g[0] === k)[1]).join('; ')}.` : ''}`);
        };
        t.lock = () => { w.querySelectorAll('button').forEach((b) => { b.disabled = true; }); };
      } };
    return t;
  };
}

// ===== Station 4: Programmen =====
const PROGS = [
  ['Barn- och fritidsprogrammet', 'y', 'Arbete med barn, fritid och hälsa – till exempel barnskötare, elevassistent eller fritidsledare.'],
  ['Bygg- och anläggningsprogrammet', 'y', 'Bygga och renovera hus, vägar och anläggningar – till exempel snickare, målare eller anläggare.'],
  ['El- och energiprogrammet', 'y', 'El, energi, automation och datorteknik – till exempel elektriker.'],
  ['Fordons- och transportprogrammet', 'y', 'Reparera fordon och köra transporter – till exempel fordonsmekaniker eller lastbilsförare.'],
  ['Frisör- och stylistprogrammet', 'y', 'Hår, makeup och styling – till exempel frisör eller stylist.'],
  ['Försäljnings- och serviceprogrammet', 'y', 'Handel, försäljning och service – till exempel säljare i butik.'],
  ['Hotell- och turismprogrammet', 'y', 'Hotell, konferens och resor – till exempel receptionist.'],
  ['Industritekniska programmet', 'y', 'Tillverkning i industrin – till exempel CNC-operatör eller svetsare.'],
  ['Naturbruksprogrammet', 'y', 'Djur, skog, lantbruk och trädgård.'],
  ['Restaurang- och livsmedelsprogrammet', 'y', 'Mat och dryck – till exempel kock, servitör eller bagare.'],
  ['VVS- och fastighetsprogrammet', 'y', 'Värme, vatten, ventilation och fastigheter – till exempel VVS-montör eller fastighetsskötare.'],
  ['Vård- och omsorgsprogrammet', 'y', 'Vård och omsorg om människor – till exempel undersköterska.'],
  ['Ekonomiprogrammet', 'h', 'Ekonomi, juridik och företagande – vidare till exempel till ekonomi- eller juristutbildning.'],
  ['Estetiska programmet', 'h', 'Bild, dans, musik, teater eller media – vidare inom konst, kultur och media.'],
  ['Humanistiska programmet', 'h', 'Språk, kultur och filosofi – vidare till exempel inom språk och humaniora.'],
  ['Naturvetenskapsprogrammet', 'h', 'Biologi, fysik, kemi och matematik – vidare till exempel till medicin, naturvetenskap eller teknik.'],
  ['Samhällsvetenskapsprogrammet', 'h', 'Samhälle, beteendevetenskap och medier – vidare inom samhällsvetenskap, psykologi eller journalistik.'],
  ['Teknikprogrammet', 'h', 'Teknik, design, IT och produktion – vidare till exempel till ingenjörsutbildning.'],
];
const JOBS = [['elektriker', 'El- och energiprogrammet'], ['undersköterska', 'Vård- och omsorgsprogrammet'], ['kock', 'Restaurang- och livsmedelsprogrammet'],
  ['snickare', 'Bygg- och anläggningsprogrammet'], ['fritidsledare', 'Barn- och fritidsprogrammet'], ['fordonsmekaniker', 'Fordons- och transportprogrammet'],
  ['frisör', 'Frisör- och stylistprogrammet'], ['säljare i butik', 'Försäljnings- och serviceprogrammet'], ['receptionist på ett hotell', 'Hotell- och turismprogrammet'],
  ['svetsare i industrin', 'Industritekniska programmet'], ['djurskötare på en gård', 'Naturbruksprogrammet'], ['VVS-montör', 'VVS- och fastighetsprogrammet'], ['lastbilsförare', 'Fordons- och transportprogrammet'],
  ['bagare', 'Restaurang- och livsmedelsprogrammet'], ['barnskötare', 'Barn- och fritidsprogrammet']];
const UNI = [['läkare eller veterinär', 'Naturvetenskapsprogrammet', ['Estetiska programmet', 'Humanistiska programmet', 'Ekonomiprogrammet']],
  ['ingenjör inom data och IT', 'Teknikprogrammet', ['Estetiska programmet', 'Humanistiska programmet', 'Hotell- och turismprogrammet']],
  ['skådespelare eller musiker', 'Estetiska programmet', ['Teknikprogrammet', 'Ekonomiprogrammet', 'Industritekniska programmet']],
  ['tolk eller språklärare', 'Humanistiska programmet', ['Teknikprogrammet', 'Fordons- och transportprogrammet', 'El- och energiprogrammet']],
  ['ekonom eller starta eget företag', 'Ekonomiprogrammet', ['Estetiska programmet', 'Humanistiska programmet', 'Naturbruksprogrammet']],
  ['journalist eller psykolog', 'Samhällsvetenskapsprogrammet', ['Teknikprogrammet', 'Industritekniska programmet', 'Frisör- och stylistprogrammet']]];
const FACTS = [
  { q: 'Hur många nationella program finns det i gymnasieskolan?', o: [['18'], ['12', '12 är bara yrkesprogrammen.'], ['6', '6 är de högskoleförberedande.'], ['24', 'Så många är det inte – räkna 6 + 12.']], r: '6 högskoleförberedande + 12 yrkesprogram = 18 nationella program.' },
  { q: 'Kan man bli behörig till högskolan från ett yrkesprogram?', o: [['Ja – kurserna för grundläggande behörighet finns på yrkesprogrammen'], ['Nej, aldrig', 'Jo – yrkesprogrammen har kurserna som krävs.'], ['Bara om man byter program', 'Man behöver inte byta program.'], ['Bara på El- och energiprogrammet', 'Det gäller alla yrkesprogram.']], r: 'Yrkesprogrammen innehåller de kurser som ger grundläggande behörighet till högskolan.' },
  { q: 'Hur många år är ett nationellt program?', o: [['Tre år'], ['Två år', 'De nationella programmen är längre än så.'], ['Fyra år', 'Så långa är de inte.'], ['Ett år', 'Ett år är för kort för ett nationellt program.']], r: 'De nationella programmen är treåriga.' },
  { q: 'Vad finns för den som inte är behörig till ett nationellt program?', o: [['Introduktionsprogram'], ['Ingenting – man får vänta ett år', 'Det finns introduktionsprogram som leder vidare.'], ['Bara Estetiska programmet', 'Estetiska kräver samma behörighet som andra högskoleförberedande.'], ['Man börjar om i åk 9', 'Nej – introduktionsprogram finns i gymnasieskolan.']], r: 'Introduktionsprogrammen hjälper dig vidare till ett nationellt program eller till arbete.' },
];
STATIONS.prog = {
  title: 'Programmen',
  intro: 'Det finns <b>18 nationella program</b>: 6 högskoleförberedande (förbereder för studier på universitet och högskola) och 12 yrkesprogram (leder till ett yrke – och kan också ge behörighet till högskolan). Tryck på ett program för att läsa mer.',
  goText: 'Starta utmaningen (6 uppgifter)',
  learned: 'skilja högskoleförberedande program från yrkesprogram och koppla program till yrken och vidare studier (SH.7-9.2.4).',
  discuss: 'Vad är viktigast när du väljer – intresse, framtida jobb, kompisar eller hur långt det är till skolan?',
  explore(ex) {
    const list = (k) => PROGS.filter((p) => p[1] === k).map((p) => `<details><summary>${p[0]}</summary><p>${p[2]}</p></details>`).join('');
    ex.innerHTML = `<div class="pcols"><div class="card"><h3 class="sub">Högskoleförberedande (6)</h3>${list('h')}</div><div class="card"><h3 class="sub">Yrkesprogram (12)</h3>${list('y')}</div></div>
      <p class="links">Vilka program som finns nära dig, och hur många platser de har: <a href="https://www.utbildningsinfo.se" target="_blank" rel="noopener">utbildningsinfo.se</a> och din regions gymnasieantagning.</p>`;
  },
  tasks: () => { const j = shuffle(JOBS); const u = shuffle(UNI); const f = shuffle(FACTS); return [t4Sort, t4Job(j[0]), t4Uni(u[0]), t4Job(j[1]), t4Fact(f[0]), t4Sort]; },
};
function t4Sort() {
  const ys = shuffle(PROGS.filter((p) => p[1] === 'y')).slice(0, 2 + rnd(2)); const hs = shuffle(PROGS.filter((p) => p[1] === 'h')).slice(0, 4 - ys.length);
  const set = shuffle([...ys, ...hs]);
  const t = { kind: 'sort', set, prompt: '<p>Sortera programmen: högskoleförberedande eller yrkesprogram?</p>', hint: 'Yrkesprogrammen har ofta ett yrkesområde i namnet: el, bygg, vård, restaurang …',
    right: set.map((p) => `${p[0]}: ${p[1] === 'h' ? 'högskoleförberedande' : 'yrkesprogram'}`).join('. ') + '.',
    mount(w, submit) {
      w.innerHTML = set.map((p, i) => `<div class="sortrow" data-i="${i}"><span class="pn">${p[0]}</span><button type="button" class="chip" data-v="h" aria-pressed="false">Högskoleförb.</button><button type="button" class="chip" data-v="y" aria-pressed="false">Yrkes</button></div>`).join('') + '<button type="button" class="primary check" style="align-self:flex-start;margin-top:.6em">Kolla</button>';
      w.querySelectorAll('.sortrow').forEach((r) => r.querySelectorAll('.chip').forEach((c) => c.onclick = () => { r.querySelectorAll('.chip').forEach((x) => x.setAttribute('aria-pressed', String(x === c))); r.classList.remove('bad', 'good'); }));
      w.querySelector('.check').onclick = () => {
        const rows = [...w.querySelectorAll('.sortrow')]; const vals = rows.map((r) => r.querySelector('[aria-pressed="true"]')?.dataset.v);
        if (vals.some((v) => !v)) { submit(false, 'Välj för alla fyra.'); return; }
        const bad = rows.filter((r, i) => vals[i] !== set[i][1]); rows.forEach((r, i) => r.classList.toggle('bad', vals[i] !== set[i][1]));
        if (!bad.length) { rows.forEach((r) => r.classList.add('good')); submit(true); } else submit(false, `${bad.length} fel (markerade ✗).`);
      };
      t.lock = () => { w.querySelectorAll('button').forEach((b) => { b.disabled = true; }); };
    } };
  return t;
}
function t4Job([job, prog]) {
  return () => {
    const wrong = shuffle(PROGS.filter((p) => p[1] === 'y' && p[0] !== prog)).slice(0, 3);
    return choiceTask({ prompt: `Du vill jobba som <b>${job}</b> direkt efter gymnasiet. Vilket program passar?`, hint: 'Det är ett yrkesprogram. Vilket yrkesområde hör det till?',
      options: [[prog], ...wrong.map((p) => [p[0], `${p[0]}: ${p[2]}`])], right: `${prog}: ${PROGS.find((p) => p[0] === prog)[2]}` });
  };
}
function t4Uni([goal, prog, wrong]) {
  return () => choiceTask({ prompt: `Du vill läsa vidare på universitet eller högskola och bli <b>${goal}</b>. Vilket program passar bäst?`, hint: 'Vissa utbildningar kräver särskilda ämnen, till exempel mycket naturvetenskap.',
    options: [[prog], ...wrong.map((p) => [p, `${p}: ${PROGS.find((x) => x[0] === p)[2]}`])], right: `${prog}: ${PROGS.find((p) => p[0] === prog)[2]} Alla högskoleförberedande program ger grundläggande behörighet, men vissa utbildningar kräver mer i vissa ämnen.` });
}
function t4Fact(f) { return () => choiceTask({ prompt: f.q, options: f.o.map(([a, why]) => [a, why]), right: f.r }); }

// ===== Station 5: Antagningen (invented numbers only) =====
function poolOf(n, seed) {
  let s = seed; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  return Array.from({ length: n }, () => { const g = (r() + r() + r() + r() - 2) * 55; return Math.max(160, Math.min(335, Math.round((240 + g) / 2.5) * 2.5)); });
}
STATIONS.ant = {
  title: 'Antagningen',
  intro: 'Platserna går till dem med högst meritvärde bland de behöriga som söker. <b>Antagningspoängen</b> är meritvärdet för den sista som kom in – den beror på hur många som söker och hur många platser det finns, och den ändras varje år.',
  goText: 'Starta utmaningen (6 uppgifter)',
  learned: 'förklara vad antagningspoäng är och räkna median och medelvärde för en grupp sökande (MA.7-9.4.4).',
  discuss: 'Om antagningspoängen ändras varje år – hur kan man ändå använda förra årets siffror när man väljer?',
  explore(ex) {
    let seed = 7 + rnd(1000); let pool = poolOf(40, seed); const m = { places: 12, apps: 24, me: 245 };
    ex.innerHTML = `<div class="card predict"><p><b>Gissa först:</b> Om fler söker till samma antal platser – vad händer oftast med antagningspoängen?</p>
      <div class="chips"><button class="chip pr" type="button" data-p="up">Den stiger</button><button class="chip pr" type="button" data-p="down">Den sjunker</button><button class="chip pr" type="button" data-p="same">Den är alltid samma</button></div><p class="reveal" hidden></p></div>
      <div class="card out"><h3 class="sub">Exempelgymnasiet <span class="ex-tag">Exempel – påhittade siffror</span></h3>
      <svg class="plot" viewBox="0 0 640 230" role="img" aria-label="Sökande och deras meritvärden"></svg>
      <p class="status" aria-live="polite"></p>
      <div class="ctls">
        <div class="ctl"><label for="ant-p">Platser <b class="vp"></b></label><input id="ant-p" type="range" min="4" max="24" step="1"></div>
        <div class="ctl"><label for="ant-a">Sökande <b class="va"></b></label><input id="ant-a" type="range" min="8" max="40" step="1"></div>
        <div class="ctl"><label for="ant-m">Ditt meritvärde <b class="vm"></b></label><input id="ant-m" type="range" min="160" max="340" step="2.5"></div>
      </div>
      <button type="button" class="ghost newyear" style="align-self:flex-start">Nytt år – nya sökande</button>
      <p class="privacy">Ditt meritvärde här är bara ett reglage – det sparas inte. Riktiga antagningspoäng är lokala: titta hos <b>gymnasieantagningen i din region</b> och på <a href="https://www.utbildningsinfo.se" target="_blank" rel="noopener">utbildningsinfo.se</a>.</p>
      <p class="privacy">Rangordna dina val efter vad du <b>helst</b> vill gå. Kommer du inte in på ditt första val prövas du för nästa – du förlorar ingenting på att sätta drömvalet först.</p></div>`;
    const svg = ex.querySelector('svg'); const P = ex.querySelector('#ant-p'); const A = ex.querySelector('#ant-a'); const M = ex.querySelector('#ant-m');
    P.value = m.places; A.value = m.apps; M.value = m.me;
    ex.querySelectorAll('.pr').forEach((b) => b.onclick = () => { ex.querySelectorAll('.pr').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); const r = ex.querySelector('.reveal'); r.hidden = false;
      r.innerHTML = `${b.dataset.p === 'up' ? '✓ Ja, oftast.' : '✗ Inte så.'} Fler sökande till samma platser gör att den sista som kommer in oftast har ett högre meritvärde. Testa med reglaget Sökande.`; });
    let X = (v) => v;
    const draw = () => {
      m.places = +P.value; m.apps = +A.value; m.me = +M.value;
      ex.querySelector('.vp').textContent = m.places; ex.querySelector('.va').textContent = m.apps; ex.querySelector('.vm').textContent = nf(m.me);
      const apps = pool.slice(0, m.apps).map((v) => ({ v })); const all = [...apps, { v: m.me, me: true }].sort((a, b) => b.v - a.v || (a.me ? 1 : 0) - (b.me ? 1 : 0));
      const inn = all.slice(0, m.places); const cut = inn.length ? inn[inn.length - 1].v : 0; const full = all.length > m.places;
      const meIn = inn.some((x) => x.me); const tie = !meIn && cut === m.me;
      const Wv = Math.round(Math.max(340, Math.min(640, svg.getBoundingClientRect().width || 640))); svg.setAttribute('viewBox', `0 0 ${Wv} 230`);
      X = (v) => 30 + (v - 150) / 190 * (Wv - 50); const col = (v) => Math.round(X(v) / 12);
      const stack = {}; let h = '';
      for (let t = 160; t <= 340; t += Wv < 500 ? 40 : 20) h += `<line x1="${X(t)}" x2="${X(t)}" y1="40" y2="186" stroke="#e3e8f3"/><text x="${X(t)}" y="204" font-size="13" text-anchor="middle" fill="#55607a">${t}</text>`;
      h += `<line x1="30" x2="${Wv - 20}" y1="186" y2="186" stroke="#8b96ad"/><text x="${Wv - 20}" y="224" font-size="13" text-anchor="end" fill="#55607a">meritvärde →</text>`;
      if (full) h += `<line x1="${col(cut) * 12 - 7}" x2="${col(cut) * 12 - 7}" y1="22" y2="186" stroke="#b4471f" stroke-width="2.5" stroke-dasharray="6 4"/><text x="${Math.min(Wv - 80, Math.max(80, X(cut)))}" y="16" font-size="14" font-weight="700" text-anchor="middle" fill="#b4471f">antagningspoäng ${nf(cut)}</text>`;
      let meTag = '';
      for (const a of [...all].reverse()) {
        const k = col(a.v); stack[k] = (stack[k] || 0) + 1; const y = 186 - 12 * stack[k]; const x = k * 12; const isIn = inn.includes(a);
        if (a.me) meTag = { k, x, y };
        else h += `<circle cx="${x}" cy="${y}" r="5.5" fill="${isIn ? '#2f4a7a' : '#fff'}" stroke="#2f4a7a" stroke-width="2"/>`;
      }
      if (meTag) { const { k, x } = meTag; const top = 186 - 12 * stack[k]; const y = Math.min(meTag.y, top);
        h += `<path d="M${x} ${meTag.y - 8} L${x + 8} ${meTag.y + 6} L${x - 8} ${meTag.y + 6} Z" fill="#b4471f" stroke="#fff" stroke-width="1.5"/><text x="${x}" y="${y - 14}" font-size="14" font-weight="800" text-anchor="middle" fill="#b4471f" stroke="#fff" stroke-width="3" paint-order="stroke">Du</text>`; }
      h += '<circle cx="40" cy="222" r="5" fill="#2f4a7a"/><text x="50" y="226" font-size="12" fill="#55607a">antagen</text><circle cx="120" cy="222" r="5" fill="#fff" stroke="#2f4a7a" stroke-width="2"/><text x="130" y="226" font-size="12" fill="#55607a">inte antagen</text>';
      svg.innerHTML = h;
      ex.querySelector('.status').textContent = !full ? `Alla ${all.length} får plats – ingen konkurrens i år. Du: ✓ inne.` : tie ? `Du har samma meritvärde som den sista som kom in (${nf(cut)}) – vid lika avgör lottning.` : meIn ? `${m.places} platser, ${all.length} sökande med dig. Antagningspoäng ${nf(cut)}. Du: ✓ inne.` : `${m.places} platser, ${all.length} sökande med dig. Antagningspoäng ${nf(cut)}. Du: ✗ inte inne i år – ${nf(cut - m.me)} poäng under.`;
    };
    [P, A, M].forEach((i) => i.addEventListener('input', draw)); G.cleanups.push(() => removeEventListener('resize', draw)); addEventListener('resize', draw);
    ex.querySelector('.newyear').onclick = () => { seed += 101; pool = poolOf(40, seed); draw(); };
    draw();
  },
  tasks: () => [t5Cut, t5In, t5Median, t5Mean, t5Year, t5Rank],
};
function applicants(n) { const s = new Set(); while (s.size < n) s.add(180 + 2.5 * rnd(57)); return shuffle([...s]); }
const listHTML = (a) => `<div class="plist">${a.map((v) => `<span>${nf(v)}</span>`).join('')}</div>`;
function t5Cut() {
  const n = 8 + rnd(4); const P = 3 + rnd(4); const a = applicants(n); const s = [...a].sort((x, y) => y - x); const ans = s[P - 1];
  return numTask({ prompt: `<p><span class="ex-tag">Exempel</span> ${n} behöriga söker till ${P} platser. Deras meritvärden:</p>${listHTML(a)}<p>Vilken blir antagningspoängen?</p>`, answer: ans,
    hint: 'Sortera från högst till lägst. Antagningspoängen är meritvärdet för den sista som får plats.', right: `Sorterat: ${s.map(nf).join(', ')}. Plats ${P} har <b>${nf(ans)}</b>.`,
    wrong: (v) => (Math.abs(v - s[P]) < 1e-6 ? `${nf(v)} är den första som <i>inte</i> får plats.` : Math.abs(v - s[n - 1]) < 1e-6 ? 'Det är det lägsta av alla – men bara de bästa får plats.' : 'Räkna från toppen: vem har den sista platsen?') });
}
function t5In() {
  const n = 9; const P = 4 + rnd(2); let a; let s;
  do { a = applicants(n); s = [...a].sort((x, y) => y - x); } while (s[P - 2] - s[P - 1] < 5 || s[P - 1] - s[P] < 5);
  const inside = Math.random() < 0.5; const x = inside ? s[P - 1] + 2.5 : s[P - 1] - 2.5;
  return choiceTask({ prompt: `<p><span class="ex-tag">Exempel</span> ${P} platser. De andra sökande har:</p>${listHTML(a)}<p>Du söker också, med <b>${nf(x)}</b>. Kommer du in?</p>`,
    hint: 'Hur många av de andra har högre än du? Är det färre än antalet platser kommer du in.',
    options: inside ? [['Ja'], ['Nej', `Bara ${P - 1} har mer än du, och det finns ${P} platser.`]] : [['Nej'], ['Ja', `${P} sökande har mer än du – alla ${P} platser går till dem.`]],
    right: `${s.filter((v) => v > x).length} har mer än ${nf(x)} och det finns ${P} platser. ${inside ? 'Du får en av dem.' : 'Platserna tar slut före dig.'}` });
}
function t5Median() {
  const n = pick([5, 6, 7, 8]); const a = applicants(n); const s = [...a].sort((x, y) => x - y); const ans = n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
  return numTask({ prompt: `<p><span class="ex-tag">Exempel</span> Meritvärdena för ${n} sökande:</p>${listHTML(a)}<p>Vad är <b>medianen</b>?</p>`, answer: ans,
    hint: 'Sortera först. Medianen är talet i mitten – med ett jämnt antal tar du medelvärdet av de två i mitten.',
    right: `Sorterat: ${s.map(nf).join(', ')}. ${n % 2 ? `Mitten: <b>${nf(ans)}</b>.` : `Mitten: ${nf(s[n / 2 - 1])} och ${nf(s[n / 2])} → (${nf(s[n / 2 - 1])} + ${nf(s[n / 2])}) ÷ 2 = <b>${nf(ans)}</b>.`}`,
    wrong: (v) => (Math.abs(v - sum(a) / n) < 0.1 ? 'Det är medelvärdet. Medianen är det mittersta värdet.' : Math.abs(v - a[Math.floor(n / 2)]) < 1e-6 ? 'Du tog mitten utan att sortera först.' : 'Sortera och ta mitten.') });
}
function t5Mean() {
  const a = applicants(4); const ans = Math.round(sum(a) / 4 * 10) / 10;
  return numTask({ prompt: `<p><span class="ex-tag">Exempel</span> De fyra som kom in på en utbildning hade:</p>${listHTML(a)}<p>Vad är <b>medelvärdet</b> av deras meritvärden? Avrunda till en decimal om det behövs.</p>`, answer: ans, tol: 0.051,
    hint: 'Lägg ihop alla fyra och dela med 4.', right: `${a.map(nf).join(' + ')} = ${nf(sum(a))}. ${nf(sum(a))} ÷ 4 = <b>${nf(ans)}</b>.`,
    wrong: (v) => (Math.abs(v - sum(a)) < 1e-6 ? 'Det är summan – dela med 4.' : 'Summan ÷ antalet.') });
}
function t5Year() {
  const last = 245 + 2.5 * rnd(8); const me = last - 2.5 * (1 + rnd(3));
  return choiceTask({ prompt: `<span class="ex-tag">Exempel</span> Förra året var antagningspoängen <b>${nf(last)}</b> på ett program. Du räknar med att få <b>${nf(me)}</b>. Vad stämmer?`,
    options: [['Du kan ändå komma in – antagningspoängen beror på vilka som söker i år'], ['Du kan inte komma in', 'Förra årets poäng är inget krav. I år kan andra söka.'], ['Du kommer säkert in om du söker tidigt', 'Det är meritvärdet som avgör, inte när du söker inom tiden.'], ['Poängen är ett krav som skolan bestämt i förväg', 'Nej – poängen blir vad den sista antagna hade.']],
    right: 'Antagningspoängen är bara meritvärdet för den sista som kom in förra året. I år kan det bli högre eller lägre. Sök det du vill gå – och ha gärna ett säkrare val längre ner på listan.' });
}
function t5Rank() {
  return choiceTask({ prompt: 'Du får rangordna flera val. Ditt drömprogram är svårt att komma in på. Hur gör du smartast?',
    options: [['Sätt drömprogrammet först – kommer du inte in prövas du för nästa val'], ['Sätt det säkraste först, så du inte förlorar platsen', 'Då kan du hamna på det säkra fast du hade kommit in på drömvalet.'], ['Välj bara ett program', 'Fler val ger fler chanser – och kostar dig ingenting.'], ['Sätt dem i bokstavsordning', 'Ordningen ska visa vad du helst vill gå.']],
    right: 'Du prövas för varje val med ditt meritvärde. Du förlorar ingenting på att sätta det du helst vill gå först.' });
}

// ===== The final quiz: from every station, a reason for every wrong answer =====
const BANK = [
  { q: 'Hur många meritpoäng är ett C värt?', o: [['15'], ['3', 'C är tre steg från F, men poängen är 15.'], ['12,5', '12,5 är D.'], ['17,5', '17,5 är B.']], r: `C = 15. Hela tabellen: ${TABLE}.` },
  { q: 'Vad är det högsta meritvärdet med 16 ämnen?', o: [['320'], ['340', '340 är med ett modernt språk som 17:e betyg.'], ['300', '300 går att nå, men med A i alla 16 blir det mer: 16 × 20.'], ['160', '160 vore 16 × 10, alltså E i allt.']], r: '16 × 20 = 320.' },
  { q: 'Vad är det högsta meritvärdet om ett modernt språk räknas med?', o: [['340'], ['320', '320 är utan språket.'], ['360', 'Det vore 18 betyg à 20 – men bara 17 räknas.'], ['400', 'Det vore 20 betyg à 20 – men bara 17 räknas.']], r: '320 + 20 för språket = 340.' },
  { q: 'Vilket betyg kan räknas som ett 17:e betyg?', o: [['Moderna språk som språkval'], ['Idrott och hälsa', 'Idrott är ett av de 16 vanliga ämnena.'], ['Ditt bästa betyg en gång till', 'Inget betyg räknas två gånger.'], ['Valfritt ämne', 'Det är bara moderna språk som språkval.']], r: 'Moderna språk som språkval räknas som 17:e betyg.' },
  { q: 'Vilken höjning ger flest meritpoäng?', o: [['F → E'], ['C → B', 'C → B ger 2,5.'], ['B → A', 'B → A ger 2,5.'], ['D → C', 'D → C ger 2,5.']], r: 'F → E ger 10. Alla andra steg ger 2,5.' },
  { q: 'Tre ämnen går från D till C. Hur mycket ökar meritvärdet?', o: [['7,5'], ['3', '3 är antalet steg – varje steg ger 2,5.'], ['2,5', 'Det är för ett ämne.'], ['15', '15 är värdet för ett C.']], r: '3 × 2,5 = 7,5.' },
  { q: 'Vad krävs för behörighet till ett yrkesprogram?', o: [['Godkänt i svenska/sva, engelska, matematik och minst 5 andra ämnen'], ['Godkänt i svenska/sva, engelska, matematik och minst 9 andra ämnen', 'Det är kravet för högskoleförberedande program.'], ['Godkänt i alla ämnen', 'Det räcker med fem andra utöver de tre.'], ['Ett meritvärde på minst 200', 'Behörighet handlar om godkända ämnen, inte om meritvärdet.']], r: 'Svenska eller svenska som andraspråk, engelska, matematik + minst 5 andra godkända ämnen.' },
  { q: 'Vad krävs för behörighet till ett högskoleförberedande program?', o: [['Godkänt i svenska/sva, engelska, matematik och minst 9 andra ämnen'], ['Godkänt i svenska/sva, engelska, matematik och minst 5 andra ämnen', 'Det är kravet för yrkesprogram.'], ['Meritvärde över 250', 'Behörighet handlar om godkända ämnen.'], ['Godkänt i matematik', 'Matte räcker inte ensamt.']], r: 'De tre + minst 9 andra – för vissa program måste vissa ämnen finnas bland dem.' },
  { q: 'Vilka ämnen måste vara godkända för Naturvetenskaps- och Teknikprogrammet?', o: [['Biologi, fysik och kemi'], ['Geografi, historia, religionskunskap och samhällskunskap', 'De krävs för Ekonomi, Humanistiska och Samhällsvetenskap.'], ['Teknik och moderna språk', 'De krävs inte särskilt.'], ['Bara matematik', 'Matte krävs för alla – här krävs också biologi, fysik och kemi.']], r: 'Bland de nio andra ämnena ska biologi, fysik och kemi finnas.' },
  { q: 'Vilka ämnen måste vara godkända för Samhällsvetenskapsprogrammet?', o: [['Geografi, historia, religionskunskap och samhällskunskap'], ['Biologi, fysik och kemi', 'De krävs för Natur och Teknik.'], ['Moderna språk', 'Moderna språk krävs inte för behörighet.'], ['Inga särskilda', 'Jo – fyra SO-ämnen.']], r: 'Samma krav gäller Ekonomi- och Humanistiska programmet.' },
  { q: 'Vad kräver Estetiska programmet utöver svenska/sva, engelska och matte?', o: [['Minst 9 andra godkända ämnen – vilka som helst'], ['Godkänt i bild och musik', 'Estetiska kräver inga särskilda ämnen bland de nio.'], ['Ett meritvärde på minst 280', 'Behörighet handlar om godkända ämnen.'], ['Minst 5 andra ämnen', 'Fem räcker för yrkesprogram, inte för högskoleförberedande.']], r: 'Estetiska är högskoleförberedande: minst 9 andra, utan särskilda ämnen.' },
  { q: 'En elev har F i matematik i slutbetyget. Vad gäller?', o: [['Inte behörig till nationellt program – men introduktionsprogram finns'], ['Behörig till alla yrkesprogram', 'Även yrkesprogram kräver godkänt i matematik.'], ['Det spelar ingen roll om meritvärdet är högt', 'Svenska, engelska och matte krävs alltid.'], ['Behörig till Estetiska', 'Estetiska kräver också godkänd matematik.']], r: 'Svenska/sva, engelska och matematik krävs för alla nationella program.' },
  { q: 'Hur många nationella program finns det?', o: [['18'], ['12', '12 är yrkesprogrammen.'], ['6', '6 är de högskoleförberedande.'], ['24', 'Så många är det inte – räkna 6 + 12.']], r: '6 högskoleförberedande + 12 yrkesprogram.' },
  { q: 'Vilket är ett yrkesprogram?', o: [['El- och energiprogrammet'], ['Teknikprogrammet', 'Teknik är högskoleförberedande.'], ['Ekonomiprogrammet', 'Ekonomi är högskoleförberedande.'], ['Naturvetenskapsprogrammet', 'Natur är högskoleförberedande.']], r: 'El- och energiprogrammet leder bland annat till jobb som elektriker.' },
  { q: 'Vilket är ett högskoleförberedande program?', o: [['Humanistiska programmet'], ['Hotell- och turismprogrammet', 'Det är ett yrkesprogram.'], ['Industritekniska programmet', 'Det är ett yrkesprogram.'], ['Naturbruksprogrammet', 'Det är ett yrkesprogram.']], r: 'De sex högskoleförberedande: Ekonomi, Estetiska, Humanistiska, Naturvetenskap, Samhällsvetenskap, Teknik.' },
  { q: 'Du vill bli undersköterska. Vilket program?', o: [['Vård- och omsorgsprogrammet'], ['Barn- och fritidsprogrammet', 'Det leder till arbete med barn och fritid.'], ['Naturvetenskapsprogrammet', 'Det förbereder för högskolestudier.'], ['Försäljnings- och serviceprogrammet', 'Det leder till handel och service.']], r: 'Vård- och omsorgsprogrammet leder till arbete inom vård och omsorg.' },
  { q: 'Kan man bli behörig till högskolan från ett yrkesprogram?', o: [['Ja – kurserna för det finns på yrkesprogrammen'], ['Nej, aldrig', 'Jo – yrkesprogrammen har kurserna som krävs.'], ['Bara om man byter program', 'Man behöver inte byta program.'], ['Bara efter ett år till i gymnasiet', 'Kurserna ryms i de tre åren.']], r: 'Yrkesprogrammen innehåller kurserna för grundläggande behörighet.' },
  { q: 'Vad är antagningspoäng?', o: [['Meritvärdet för den sista som kom in ett visst år'], ['Ett krav som skolan bestämmer i förväg', 'Den bestäms av vilka som söker.'], ['Medelvärdet för alla som sökte', 'Det är den lägsta bland de antagna.'], ['Samma siffra varje år', 'Den ändras med sökande och platser.']], r: 'Den blir vad den sista antagna hade – och ändras från år till år.' },
  { q: 'Förra året var antagningspoängen 250. Du har 245. Vad stämmer?', o: [['Du kan ändå komma in'], ['Du kan inte komma in', 'Förra årets poäng är inget krav.'], ['Du kommer säkert in', 'Det beror på vilka som söker i år.'], ['Du måste ha minst 250', 'Det finns ingen sådan gräns i förväg.']], r: 'Poängen beror på årets sökande och platser.' },
  { q: 'Hur ska du rangordna dina val?', o: [['Det du helst vill gå först'], ['Det säkraste först', 'Du förlorar inget på att sätta drömvalet först – du prövas för nästa val om du inte kommer in.'], ['I bokstavsordning', 'Ordningen ska visa vad du helst vill gå.'], ['Bara ett val räknas ändå', 'Alla dina val prövas i ordning.']], r: 'Du prövas för varje val i ordning – sätt drömvalet först.' },
  { q: 'Var hittar du riktiga antagningspoäng för skolor nära dig?', o: [['Hos gymnasieantagningen i din region och på utbildningsinfo.se'], ['De är samma i hela Sverige', 'De är lokala – per skola och program.'], ['Skolan bestämmer dem i förväg', 'De blir vad den sista antagna hade.'], ['De finns inte', 'Jo – regionernas antagning publicerar dem.']], r: 'Antagningspoängen är lokala och ändras varje år.' },
  { q: 'Meritvärdet 240 för 16 ämnen – vilket betyg motsvarar det i snitt?', o: [['C'], ['B', 'B vore 17,5 i snitt = 280.'], ['D', 'D vore 12,5 i snitt = 200.'], ['E', 'E vore 10 i snitt = 160.']], r: '240 ÷ 16 = 15, och 15 är C.' },
  { q: 'Fem sökande har 200, 230, 245, 290 och 310. Vad är medianen?', o: [['245'], ['255', '255 är medelvärdet.'], ['230', 'Det är inte talet i mitten.'], ['290', 'Det är det näst högsta, inte det mittersta.']], r: 'Sorterade är 245 det mittersta talet.' },
  { q: 'Vad ger 8 A och 8 E (inget språk)?', o: [['240'], ['160', '160 vore E i allt.'], ['320', '320 vore A i allt.'], ['200', 'Räkna 8 × 20 och 8 × 10 var för sig.']], r: '8 × 20 + 8 × 10 = 160 + 80 = 240.' },
  { q: 'Vilket kan inte vara ett meritvärde?', o: [['251'], ['250', '250 går, till exempel med blandade betyg.'], ['252,5', '252,5 går – steg om 2,5.'], ['247,5', '247,5 går.']], r: 'Alla betygsvärden är steg om 2,5, så summan blir alltid ett tal i steg om 2,5.' },
  { q: 'Hur länge är ett nationellt gymnasieprogram?', o: [['Tre år'], ['Två år', 'De nationella programmen är längre än så.'], ['Fyra år', 'Så långa är de inte.'], ['Ett år', 'Ett år är för kort för ett nationellt program.']], r: 'De nationella programmen är treåriga.' },
];
STATIONS.quiz = {
  title: 'Slutquiz', intro: 'Åtta frågor från alla stationer. Fel svar förklaras – och frågor du missar kommer tillbaka en gång.',
  learned: 'räkna meritvärde, förstå behörighet och antagning och hitta rätt bland programmen – inför ditt eget gymnasieval.',
  discuss: 'Vad är viktigast för dig i valet – och var hittar du mer? Prata med din studie- och yrkesvägledare.',
  tasks: () => shuffle(BANK).slice(0, 8).map((b) => () => choiceTask({ prompt: b.q, options: b.o, right: b.r })),
};
