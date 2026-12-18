// The Meal plan tab: this week's meals and the shopping list made from them. Uses the helpers in app.js; the list itself comes from shopping.js.
'use strict';
let planBusy = 0, shopRows = [], shopping = null;
const isPlanned = id => plan.meals.some(m => m.recipe === id);

// "Feeds about 4–6", for this many times the recipe. Empty when there's nothing to go on.
const feeds = (r, times = 1, a = '', b = '') => { const w = Servings.words(Servings.feeds(r), times); return w && a + (a ? esc(w) : w) + b; };
function setTab(t) {
  tab = t; document.body.dataset.tab = t;
  const wide = !matchMedia('(max-width: 760px)').matches;
  document.querySelectorAll('#tabs button').forEach(b => b.setAttribute('aria-current', b.dataset.tab === t || (wide && t === 'shop' && b.dataset.tab === 'plan') || (t === 'make' && b.dataset.tab === 'pantry')));
}
async function changePlan(ch, say, undo) {
  ch = Object.assign({ id: M.PLAN, at: Date.now() }, ch); ch.set = Object.assign({ title: 'Meal plan' }, ch.set);
  plan = M.apply(plan, ch); planBusy++; draw();
  // With several quick taps, only the last answer is shown, so an earlier one can't untick a later tap.
  let saved = null, failed = null;
  try { saved = await store.change(ch); } catch (e) { failed = e; }
  planBusy--;
  if (failed) { toast('Not saved. ' + failed.message); const pull = await store.reload().catch(() => null); if (pull) load(pull); return false; }
  if (!planBusy) { plan = M.clean(saved); draw(); }
  if (say) toast(say, undo); return true;
}
function toggleMeal(r, say) {
  const had = plan.meals.filter(m => m.recipe === r.id);
  if (had.length) return changePlan({ pull: { meals: had.map(m => m.id) } }, say && 'Off the meal plan', () => changePlan({ push: { meals: had } }));
  return changePlan({ push: { meals: { id: M.newId('m'), recipe: r.id, title: r.title, day: '', times: 1 } } }, say && 'On the meal plan');
}
const put = (el, html) => { if (el.dataset.html !== html) { el.dataset.html = html; el.innerHTML = html; } };   // leaves the page alone if nothing changed, so an open menu isn't closed by a sync

function drawPlan() {
  const live = m => { const r = all.get(m.recipe); return r && stat(r) === 'in' ? r : null; };
  const order = m => m.day ? M.WEEK.indexOf(m.day) : 9, meals = [...plan.meals].sort((a, b) => order(a) - order(b));
  const opt = (v, label, on) => `<option value="${v}" ${on ? 'selected' : ''}>${label}</option>`;
  const DAYS = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday' };
  put($('#meallist'), meals.map(m => {
    const r = live(m), name = esc(r ? r.title : m.title);
    return `<div class="meal">${r ? `<button class="name" data-meal="${esc(m.recipe)}">${name}</button>` : `<b>${name}</b>`}<button class="x" data-unplan="${esc(m.id)}" aria-label="Take ${name} off the plan">×</button>
      <div class="opts">${r ? `<select data-day="${esc(m.id)}" aria-label="Day for ${name}">${opt('', 'Any day', !m.day)}${M.WEEK.map(d => opt(d, DAYS[d], d === m.day)).join('')}</select><select data-times="${esc(m.id)}" aria-label="How much of ${name}">${[[0.5, 'Half recipe'], [1, '1 recipe'], [2, 'Double'], [3, 'Triple']].map(([v, l]) => opt(v, l, v === m.times)).join('')}</select>${r.ingredients ? '' : '<small>No ingredients written down</small>'}${feeds(r, m.times, '<small class="feeds">', '</small>')}` : '<small>This recipe was deleted, so it’s not on the list.</small>'}</div></div>`;
  }).join('') + (meals.length || plan.extras.length ? '<button data-newweek style="margin-top:12px">Start a new week</button>' : '<div class="empty">Pick the meals you want this week and the shopping list fills itself in.</div>'));

  shopping = pantryShop(Shopping.build(meals.filter(live).map(m => ({ id: m.id, times: m.times, recipe: live(m) })), plan.extras, plan.have));
  shopRows = [];
  const row = (r, got) => `<div class="item ${got ? 'got' : ''}"><label><input type="checkbox" data-have="${shopRows.push({ r, got }) - 1}" ${got ? 'checked' : ''}><b>${esc(r.name)}</b><em>${esc(r.amount)}</em>${r.from.length || r.note ? `<small>${r.note ? `<i>${esc(r.note)}</i>${r.from.length ? ' · ' : ''}` : ''}${esc(r.from.join(', '))}</small>` : ''}</label>${r.extra ? `<button class="x" data-unextra="${esc(r.extra)}" aria-label="Remove ${esc(r.name)}">×</button>` : ''}</div>`;
  const { groups, open: need, done, here } = shopping; let swapsOn = false; try { swapsOn = localStorage.getItem('rb.useSwaps') === '1'; } catch { }
  put($('#shoplist'), (need.length ? `<p class="muted">Check off anything you already have. ${need.length} left to buy.</p>` : done.length ? '<div class="empty">You have everything.</div>' : '<div class="empty">Nothing to buy yet.</div>')
    + (inUse() ? `<label class="swapsopt"><input type="checkbox" id="useswaps" ${swapsOn ? 'checked' : ''}> Use good swaps from the pantry</label>` : '')
    + groups.map(([name, rs]) => `<h2>${name}</h2>` + rs.map(r => row(r)).join('')).join('') + (here.length ? `<h2>Already in the pantry (${here.length})</h2>` + here.map(r => row(r, true)).join('') : '') + (done.length ? `<h2>Have it (${done.length})</h2>` + done.map(r => row(r, true)).join('') : ''));
  $('#copylist').disabled = !need.length;
  $('#tabs [data-tab=plan]').innerHTML = '<span class="long">Meal plan</span><span class="short">Meals</span>' + (plan.meals.length ? ` <small>${plan.meals.length}</small>` : '');
  $('#tabs [data-tab=shop]').innerHTML = 'Shopping' + (need.length ? ` <small>${need.length}</small>` : '');
}

function openPicker() {
  const d = $('#picker'); let tag = '', q = '';
  const uses = t => live().filter(r => has(r, t)).length, tags = [...M.PINNED, ...navTags().filter(t => !M.PINNED.includes(t)).sort((a, b) => uses(b) - uses(a))];
  d.innerHTML = `<div class="top"><h2>Pick this week’s meals</h2><button class="main" data-done>Done</button></div><div class="find"><input type="search" placeholder="Search" aria-label="Search recipes" autocomplete="off"><div class="chips" role="group" aria-label="Tags">${['', ...tags].map(t => `<button data-t="${esc(t)}">${esc(t || 'All')}</button>`).join('')}</div></div><div class="rows"></div>`;
  const rows = () => {
    const rs = M.search(live().filter(r => !tag || has(r, tag)).sort(M.SORTS.name), q);
    d.querySelector('.rows').innerHTML = rs.map(r => `<label><input type="checkbox" value="${esc(r.id)}" ${isPlanned(r.id) ? 'checked' : ''}><span>${esc(r.title)}<small>${esc([feeds(r), r.tags.join(', ')].filter(Boolean).join(' · '))}</small></span>${r.rating ? `<span class="stars" style="flex:none">${'★'.repeat(r.rating)}</span>` : ''}</label>`).join('') || `<div class="empty">${q ? 'Nothing matches.' : `No recipes are tagged ${esc(tag)} yet.`}</div>`;
    d.querySelectorAll('[data-t]').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === tag));
  };
  d.oninput = e => { if (e.target.type === 'search') { q = e.target.value; rows(); } };
  d.onchange = e => { const r = e.target.type === 'checkbox' && all.get(e.target.value); if (r && isPlanned(r.id) !== e.target.checked) toggleMeal(r); };
  d.onclick = e => { const b = e.target.closest('button'); if (!b) return; if ('done' in b.dataset) d.close(); else { tag = b.dataset.t; rows(); d.querySelector('.rows').scrollTop = 0; } };
  rows(); d.showModal();
}

$('#addmeals').addEventListener('click', openPicker);
$('#plan').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.meal) { const from = tab; setTab('recipes'); openCard(d.meal); if (matchMedia('(max-width: 760px)').matches) backTo = from; }
  if (d.unplan) { const m = plan.meals.find(x => x.id === d.unplan); changePlan({ pull: { meals: d.unplan } }, 'Off the meal plan', () => changePlan({ push: { meals: m } })); }
  if (d.unextra) changePlan({ pull: { extras: d.unextra } });
  if ('newweek' in d) { const { meals, extras, have } = plan; changePlan({ set: { meals: [], extras: [], have: [] } }, 'Ready for a new week', () => changePlan({ set: { meals, extras, have } })); }
});
$('#plan').addEventListener('change', e => {
  const d = e.target.dataset, edit = (id, f) => { const m = plan.meals.find(x => x.id === id); if (m) changePlan({ push: { meals: Object.assign({}, m, f) } }); };
  if (e.target.id === 'useswaps') { try { localStorage.setItem('rb.useSwaps', e.target.checked ? '1' : ''); } catch { } drawPlan(); }
  if (d.have) { const { r, got } = shopRows[+d.have]; if (r.note && got && !plan.have.some(x => r.ids.includes(x))) return drawPlan(); changePlan(got ? { pull: { have: r.ids } } : { push: { have: r.ids } }); if (!got) stockFromShop(r); }
  if (d.day) edit(d.day, { day: e.target.value });
  if (d.times) edit(d.times, { times: +e.target.value });
});
$('#extraform').addEventListener('submit', async e => {
  e.preventDefault(); const i = e.target.text, text = i.value.trim(); if (!text) return;
  i.value = ''; if (!await changePlan({ push: { extras: { id: M.newId('x'), text } } })) i.value = text;
});
$('#copylist').addEventListener('click', async () => { try { await navigator.clipboard.writeText(Shopping.text(shopping)); toast('List copied'); } catch { toast('Couldn’t copy the list.'); } });
matchMedia('(max-width: 760px)').addEventListener('change', () => setTab(tab));
setTab('recipes');
