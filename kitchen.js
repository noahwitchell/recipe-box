// The Pantry tab: what's in the house, and "What can we make?". The thinking is in pantry.js and swaps.js; this file draws it.
// Also: the pantry notes on a recipe card, "We made this" taking things out of the pantry, and the shopping list skipping what's already here.
'use strict';
let pantry = M.clean({ id: M.PANTRY }), pantryBusy = 0, makeTag = '';
const P = Pantry, STATE_WORDS = { have: 'Have', low: 'Low', out: 'Out' }, LEVEL = { family: 'your swap', good: 'good swap', close: 'close enough', pinch: 'in a pinch' };
const inUse = () => pantry.items.length > 0;

async function changePantry(ch, say, undo) {
  ch = Object.assign({ id: M.PANTRY, at: Date.now() }, ch); ch.set = Object.assign({ title: 'Pantry' }, ch.set);
  pantry = M.apply(pantry, ch); pantryBusy++; draw();
  let saved = null, failed = null;
  try { saved = await store.change(ch); } catch (e) { failed = e; }
  pantryBusy--;
  if (failed) { toast('Not saved. ' + failed.message); const pull = await store.reload().catch(() => null); if (pull) load(pull); return false; }
  if (!pantryBusy) { pantry = M.clean(saved); draw(); }
  if (say) toast(say, undo); return true;
}
const itemsBack = (before, made) => () => changePantry({ push: { items: before }, pull: { items: made } });

// ---- the pantry list ----
function addToPantry(text) {
  const now = pantry.items.map(i => Object.assign({}, i)), touched = new Set(), made = [], before = [];
  for (const line of text.split('\n').map(l => l.replace(/^\s*[-•*]\s*/, '').trim()).filter(Boolean)) {
    for (const part of Shopping.read(line).length > 1 && !/\d/.test(line) ? line.split(/,\s*/) : [line]) {
      const it = P.item(part); if (!it || !it.name) continue;
      const had = P.twin(now, it.key);
      if (!had) { const x = Object.assign({ id: M.newId('p'), state: 'have' }, it); now.push(x); made.push(x.id); touched.add(x.id); continue; }
      if (!touched.has(had.id)) before.push(pantry.items.find(i => i.id === had.id));
      had.count = had.count != null && it.count != null && had.unit === it.unit ? had.count + it.count : had.count != null ? Math.max(had.count, 1) : null; had.state = 'have'; touched.add(had.id);
    }
  }
  const push = now.filter(i => touched.has(i.id)); if (!push.length) return false;
  changePantry({ push: { items: push } }, push.length === 1 ? `${push[0].name}: in the pantry` : `${push.length} things in the pantry`, itemsBack(before, made));
  return true;
}
function drawStock() {
  const q = M.fold($('#stockq').value.trim()), items = pantry.items.filter(i => !q || M.fold(i.name).includes(q));
  const group = new Map(Shopping.ORDER.map(p => [p, []])); for (const i of items) group.get(Shopping.placeOf(i.name)).push(i);
  const row = i => `<div class="pitem ${P.has(i) ? i.state : 'out'}"><b>${esc(i.name)}</b>` + (i.count != null
    ? `<span class="count"><button data-dec="${esc(i.id)}" aria-label="One less ${esc(i.name)}">−</button><em>${Shopping.show(i.count)}${i.unit ? ' ' + esc(i.count === 1 ? i.unit : i.unit + 's') : ''}</em><button data-inc="${esc(i.id)}" aria-label="One more ${esc(i.name)}">+</button></span>`
    : `<span class="seg" role="group" aria-label="${esc(i.name)}">${Object.entries(STATE_WORDS).map(([s, w]) => `<button data-state="${s}" data-item="${esc(i.id)}" aria-pressed="${i.state === s}">${w}</button>`).join('')}</span>`)
    + `<button class="x" data-unstock="${esc(i.id)}" aria-label="Take ${esc(i.name)} off the pantry list">×</button></div>`;
  const low = pantry.items.filter(i => !P.has(i) || i.state === 'low').length;
  put($('#stocklist'), (!pantry.items.length ? '<div class="empty">Nothing here yet. Add what you have above. You can paste or scan a whole list at once, one thing per line.</div>' : !items.length ? '<div class="empty">Nothing in the pantry matches.</div>' : '')
    + [...group].filter(([, is]) => is.length).map(([p, is]) => `<h2>${p}</h2>` + is.sort((a, b) => alpha(a.name, b.name)).map(row).join('')).join('')
    + (pantry.items.length ? `<section class="myswaps"><h2>Our own swaps</h2><p class="muted">Swaps your family always makes. They come before the built-in ones.</p>`
      + pantry.swaps.map(s => `<div class="pitem"><span>Instead of <b>${esc(s.need)}</b>, use <b>${esc(s.use)}</b></span><button class="x" data-unswap="${esc(s.id)}" aria-label="Remove this swap">×</button></div>`).join('')
      + `<form id="swapform" class="bar"><input name="need" placeholder="Instead of" maxlength="60" autocomplete="off" aria-label="Instead of"><input name="use" placeholder="use" maxlength="60" autocomplete="off" aria-label="Use"><button>Add</button></form>`
      + (pantry.noswap.length ? `<p class="muted" style="margin-top:12px">Swaps turned down for one recipe:</p>` + pantry.noswap.map(n => { const [id, need] = n.split('|'), r = all.get(id); return `<div class="pitem"><span>${esc(need)} in ${esc(r ? r.title : 'a deleted recipe')}</span><button data-allow="${esc(n)}">Allow again</button></div>`; }).join('') : '') + '</section>' : ''));
  $('#restock').hidden = !low; $('#restock').textContent = `Add ${low} low or out to the shopping list`;
}

// ---- What can we make? ----
function drawMake() {
  const rs = live().filter(r => r.ingredients.trim() && (!makeTag || has(r, makeTag))), uses = t => live().filter(r => has(r, t)).length;
  const tags = [...M.PINNED, ...navTags().filter(t => !M.PINNED.includes(t)).sort((a, b) => uses(b) - uses(a))].filter(t => uses(t));
  put($('#makechips'), ['', ...tags].map(t => `<button data-mtag="${esc(t)}" aria-pressed="${t === makeTag}">${esc(t || 'All')}</button>`).join(''));
  if (!inUse()) return put($('#makelist'), '<div class="empty">Add what you have to the pantry, and this lists the recipes you can make with it.</div>');
  const groups = { ready: [], swap: [], missing1: [], missing2: [] }; let far = 0;
  for (const r of rs) { const s = P.standing(r, pantry); if (groups[s.group]) groups[s.group].push([r, s]); else far++; }
  const names = ls => ls.map(l => esc(l.name)).join(', ');
  const card = ([r, s]) => {
    const why = [...s.missing.map(l => `<li class="miss">Need <b>${esc(l.name)}</b>${l.state === 'short' ? ` <small>(you have ${Shopping.show(l.item.count)}, it takes ${Shopping.show(l.amount.n)})</small>` : ''}</li>`),
      ...s.swaps.map(l => { const w = l.swap; return `<li class="sw"><span>Use <b>${esc(w.use.join(' + '))}</b> for ${esc(l.name)}${w.amount ? ` (${esc(w.amount)})` : ''} <em>${LEVEL[w.level]}</em>${w.note ? `<small>${esc(w.note)}</small>` : ''}${w.risky ? '<small>It’s a baked good, so this may change how it turns out.</small>' : ''}</span>${w.level === 'family' ? '' : `<button class="quiet" data-noswap="${esc(r.id + '|' + w.need)}">Not for this one</button>`}</li>`; }),
      ...(s.close.length ? [`<li class="chk">Check: ${s.close.map(l => `is your <b>${esc(l.item.name)}</b> right for ${esc(l.name.toLowerCase())}?`).join(' ')}</li>`] : []),
      ...(s.low.length ? [`<li class="lw">Low on ${names(s.low)}</li>`] : [])].join('');
    return `<div class="mk"><div class="mkt"><button class="name" data-mk="${esc(r.id)}">${esc(r.title)}</button>${r.rating ? `<span class="stars">${'★'.repeat(r.rating)}</span>` : ''}<button data-mkplan="${esc(r.id)}" aria-pressed="${isPlanned(r.id)}">${isPlanned(r.id) ? 'On the plan' : 'Add to plan'}</button></div>${why ? `<ul>${why}</ul>` : ''}</div>`;
  };
  const by = (a, b) => b[0].rating - a[0].rating || a[1].close.length - b[1].close.length || alpha(a[0].title, b[0].title);
  const TITLES = { ready: 'Have everything', swap: 'Have everything, with a swap', missing1: 'Missing one thing', missing2: 'Missing two things' };
  const any = Object.values(groups).some(g => g.length);
  put($('#makelist'), (any ? '' : `<div class="empty">Nothing${makeTag ? ' tagged ' + esc(makeTag) : ''} is within two things of what’s in the pantry yet.</div>`)
    + Object.entries(groups).filter(([, g]) => g.length).map(([k, g]) => `<h2>${TITLES[k]} <span>${g.length}</span></h2>` + g.sort(by).map(card).join('')).join('')
    + (far ? `<p class="muted far">${far} more ${far === 1 ? 'recipe needs' : 'recipes need'} three or more things.</p>` : ''));
  $('#tomake').textContent = `What can we make?${groups.ready.length + groups.swap.length ? ` (${groups.ready.length + groups.swap.length})` : ''}`;
}

// ---- on a recipe card: what the pantry says about each line ----
function pantryNotes(r) {
  if (!inUse()) return [];
  const notes = [];
  for (const l of P.check(r, pantry)) { const t = note(l); if (t) notes[l.idx] = notes[l.idx] ? notes[l.idx] + ' · ' + t : t; }
  return notes;
}
function note(l) {
  {
    if (l.state === 'missing') return l.item ? 'Out' : 'Not in the pantry';
    if (l.state === 'short') return `You have ${Shopping.show(l.item.count)}`;
    if (l.state === 'low') return 'Low';
    if (l.state === 'close') return `Check: you have ${l.item.name}`;
    if (l.state === 'swap') return `Use ${l.swap.use.join(' + ')}${l.swap.amount ? ', ' + l.swap.amount : ''} (${LEVEL[l.swap.level]})`;
    return '';
  }
}

// ---- after "We made this": take things out of the pantry ----
function afterCooking(r) {
  if (!inUse()) return;
  const used = new Map();
  for (const l of P.check(r, pantry)) {
    const its = l.state === 'swap' ? l.swap.use.map(u => (P.find(pantry.items, u) || {}).item) : [l.item];
    for (const it of its) if (it && P.has(it) && !used.has(it.id)) { const a = l.amount; used.set(it.id, { it, take: it.count != null && a && P.COUNTED.test(a.unit) && (a.unit === it.unit) ? Math.min(it.count, Math.ceil(a.n)) : it.count != null ? 1 : 0 }); }
  }
  if (!used.size) return;
  const d = $('#used'), rows = [...used.values()];
  d.innerHTML = `<form method="dialog"><div class="top"><h2>Update the pantry?</h2></div><div class="body"><p class="muted">Here’s what ${esc(r.title)} used. Fix anything that’s off.</p>`
    + rows.map(({ it, take }, n) => `<div class="pitem"><b>${esc(it.name)}</b>${it.count != null
      ? `<span class="count"><button type="button" data-n="${n}" data-by="-1" aria-label="Less">−</button><em data-left="${n}">${Shopping.show(it.count - take)} left</em><button type="button" data-n="${n}" data-by="1" aria-label="More">+</button></span>`
      : `<span class="seg">${Object.entries(STATE_WORDS).map(([s, w]) => `<button type="button" data-n="${n}" data-s="${s}" aria-pressed="${it.state === s}">${w}</button>`).join('')}</span>`}</div>`).join('')
    + `</div><div class="foot"><button value="skip">Skip</button><button class="main" value="save">Update pantry</button></div></form>`;
  const left = rows.map(({ it, take }) => it.count != null ? it.count - take : it.state);
  d.onclick = e => {
    const b = e.target.closest('button[data-n]'); if (!b) return; const n = +b.dataset.n;
    if (b.dataset.by) { left[n] = Math.max(0, Math.min(rows[n].it.count + 50, left[n] + +b.dataset.by)); d.querySelector(`[data-left="${n}"]`).textContent = Shopping.show(left[n]) + ' left'; }
    else { left[n] = b.dataset.s; b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); }
  };
  d.onclose = () => {
    if (d.returnValue !== 'save') return;
    const push = rows.map(({ it }, n) => typeof left[n] === 'number' ? Object.assign({}, it, { count: left[n], state: left[n] ? 'have' : 'out' }) : Object.assign({}, it, { state: left[n] })).filter((x, n) => JSON.stringify(x) !== JSON.stringify(rows[n].it));
    if (push.length) changePantry({ push: { items: push } }, 'Pantry updated', itemsBack(rows.map(x => x.it).filter(x => push.some(p => p.id === x.id)), []));
  };
  d.returnValue = ''; d.showModal();
}

// ---- the shopping list ----
// Moves what the pantry already has off the list. With swaps turned on, a good swap from the pantry counts too.
function pantryShop(list) {
  if (!inUse()) return Object.assign(list, { here: [] });
  let swaps = false; try { swaps = localStorage.getItem('rb.useSwaps') === '1'; } catch { }
  const here = [], open = [];
  for (const r of list.open) {
    const f = P.find(pantry.items, r.name), need = r.items.reduce((t, i) => t + (i.hi || 0), 0), unit = r.items[0] && r.items[0].unit;
    if (f && f.sure && P.has(f.item) && f.item.state === 'have' && !(f.item.count != null && unit === f.item.unit && need > f.item.count)) { here.push(Object.assign(r, { note: 'In the pantry' })); continue; }
    if (f && f.sure && f.item.state === 'low') r.note = 'Low in the pantry';
    const baking = r.from.some(t => [...all.values()].some(x => x.title === t && P.isBaking(x)));
    const sw = swaps && !f && P.swapFor({ id: '' }, r.name, null, pantry, baking);
    if (sw && (sw.level === 'good' || sw.level === 'family')) { here.push(Object.assign(r, { note: 'Use ' + sw.use.join(' + ') })); continue; }
    open.push(r);
  }
  return { groups: Shopping.ORDER.map(p => [p, open.filter(r => r.place === p)]).filter(g => g[1].length), open, done: list.done, here };
}
// Ticking something off the shopping list puts it in the pantry.
function stockFromShop(r) {
  if (!inUse()) return;
  const counted = r.items.every(i => i.lo && P.COUNTED.test(i.unit) && i.unit === r.items[0].unit), n = counted ? r.items.reduce((t, i) => t + (i.hi || i.lo), 0) : 0;
  const f = P.find(pantry.items, r.name), had = f && f.sure ? f.item : null;
  if (had) { const up = Object.assign({}, had, { state: 'have', count: had.count != null ? had.count + (counted && r.items[0].unit === had.unit ? n : 1) : null }); changePantry({ push: { items: up } }, `${had.name}: in the pantry`, itemsBack([had], [])); }
  else { const it = Object.assign({ id: M.newId('p'), state: 'have' }, P.item(r.name), counted ? { count: n, unit: r.items[0].unit } : {}); changePantry({ push: { items: it } }, `${it.name}: in the pantry`, itemsBack([], [it.id])); }
}

function drawKitchen() { drawStock(); drawMake(); }

$('#stockform').addEventListener('submit', e => { e.preventDefault(); const t = e.target.text; if (addToPantry(t.value)) { t.value = ''; t.style.height = ''; } });
// Enter adds one thing; a pasted or scanned list keeps its line breaks until Add is pressed.
$('#stockform').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !e.target.value.includes('\n')) { e.preventDefault(); e.target.form.requestSubmit(); } });
$('#stockform').addEventListener('input', e => { const t = e.target; t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight + 2, 240) + 'px'; t.style.overflowY = t.scrollHeight > 240 ? 'auto' : 'hidden'; });
$('#stockq').addEventListener('input', drawStock);
$('#tomake').addEventListener('click', () => { setTab('make'); $('#make').scrollTop = 0; });
$('#backpantry').addEventListener('click', () => setTab('pantry'));
$('#restock').addEventListener('click', () => {
  const want = pantry.items.filter(i => !P.has(i) || i.state === 'low'), have = new Set(plan.extras.map(x => P.sense(x.text)[0] && P.sense(x.text)[0].key));
  const push = want.filter(i => !have.has(i.key)).map(i => ({ id: M.newId('x'), text: i.name }));
  if (!push.length) return toast('They’re already on the shopping list.');
  changePlan({ push: { extras: push } }, `${push.length} added to the shopping list`, () => changePlan({ pull: { extras: push.map(x => x.id) } }));
});
$('#kitchen').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset, it = id => pantry.items.find(i => i.id === id);
  if (d.state) { const i = it(d.item); if (i && i.state !== d.state) changePantry({ push: { items: Object.assign({}, i, { state: d.state }) } }); }
  if (d.inc || d.dec) { const i = it(d.inc || d.dec), c = Math.max(0, i.count + (d.inc ? 1 : -1)); changePantry({ push: { items: Object.assign({}, i, { count: c, state: c ? 'have' : 'out' }) } }); }
  if (d.unstock) { const i = it(d.unstock); changePantry({ pull: { items: i.id } }, `${i.name}: off the pantry list`, () => changePantry({ push: { items: i } })); }
  if (d.unswap) { const s = pantry.swaps.find(x => x.id === d.unswap); changePantry({ pull: { swaps: s.id } }, 'Swap removed', () => changePantry({ push: { swaps: s } })); }
  if (d.allow) changePantry({ pull: { noswap: d.allow } });
  if (d.noswap) changePantry({ push: { noswap: d.noswap } }, 'That swap won’t be suggested for this recipe', () => changePantry({ pull: { noswap: d.noswap } }));
  if ('mtag' in d) { makeTag = d.mtag; drawMake(); $('#make').scrollTop = 0; }
  if (d.mkplan) toggleMeal(all.get(d.mkplan), true);
  if (d.mk) { const from = tab; setTab('recipes'); openCard(d.mk); if (matchMedia('(max-width: 760px)').matches) backTo = from; }
});
$('#kitchen').addEventListener('submit', e => {
  if (e.target.id !== 'swapform') return; e.preventDefault(); const f = e.target, need = f.need.value.trim(), use = f.use.value.trim();
  if (!need || !use) return (need ? f.use : f.need).focus();
  changePantry({ push: { swaps: { id: M.newId('s'), need, use } } }, 'Swap added'); f.reset(); f.need.focus();
});
