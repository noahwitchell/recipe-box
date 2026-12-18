// Recipe Box screens. The same file runs in the Mac app and on the phones; `store` is whichever storage that device uses.
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const M = Model;
let all = new Map(), plan = M.clean({ id: M.PLAN }), tab = 'recipes', backTo = '', problems = [], view = 'all', picked = [], open = null, crossed = new Set(), toastTimer, wake = null;
const urls = new Map();                                        // photo name -> object URL

// view is 'all' or 'deleted'; picked = the tags a recipe must have to be listed.
const stat = r => M.status(r, Date.now()), has = (r, t) => r.tags.includes(t);
const live = () => [...all.values()].filter(r => stat(r) === 'in'), deleted = () => [...all.values()].filter(r => stat(r) === 'deleted');
const alpha = (a, b) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });
const usedTags = () => [...new Set(live().flatMap(r => r.tags))];
const navTags = () => [...M.PINNED, ...[...new Set([...usedTags(), ...picked])].filter(t => !M.PINNED.includes(t)).sort(alpha)];
const allTags = () => [...new Set([...M.PINNED, ...[...new Set([...M.STARTERS, ...usedTags()])].filter(t => !M.PINNED.includes(t)).sort(alpha)])];
const inView = () => view === 'deleted' ? deleted() : live().filter(r => picked.every(t => has(r, t)));
const viewName = () => view === 'deleted' ? 'Recently deleted' : picked.length ? picked.join(' + ') : 'All recipes';
// Tap a tag to narrow the list, tap it again to widen it. If nothing has both, the new tag takes over.
function pickTag(t) {
  view = 'all';
  if (picked.includes(t)) picked = picked.filter(x => x !== t);
  else picked = live().some(r => [...picked, t].every(x => has(r, x))) ? [...picked, t] : [t];
}

function drawNav() {
  const now = view === 'deleted' ? live() : inView(), count = t => now.filter(r => has(r, t)).length, tags = navTags();
  const b = (attr, name, on, n) => `<button ${attr} aria-pressed="${on}" class="${n ? '' : 'none'}"><b>${esc(name)}</b><span>${n}</span></button>`;
  const allOn = view === 'all' && !picked.length;
  $('#side').innerHTML = b('data-view="all"', 'All recipes', allOn, live().length) + '<h2>Tags</h2>' + tags.map(t => b(`data-pick="${esc(t)}"`, t, picked.includes(t), count(t))).join('') + '<hr>' + b('data-view="deleted"', 'Recently deleted', view === 'deleted', deleted().length);
  const c = (attr, name, on) => `<button ${attr} aria-pressed="${on}">${esc(name)}</button>`, x = $('#chips').scrollLeft, total = t => live().filter(r => has(r, t)).length;
  const byUse = [...M.PINNED, ...tags.filter(t => !M.PINNED.includes(t)).sort((p, q) => total(q) - total(p))];
  $('#chips').innerHTML = c('data-view="all"', 'All', allOn) + byUse.map(t => c(`data-pick="${esc(t)}"`, t, picked.includes(t))).join('') + c('data-view="deleted"', 'Recently deleted', view === 'deleted');
  $('#chips').scrollLeft = x;
}
function drawList() {
  const q = $('#q').value, sort = $('#sort').value;
  let rs = inView().sort(view === 'deleted' ? (a, b) => b.removedAt - a.removedAt : M.SORTS[sort]);   // deleted: latest first
  $('#sort').hidden = view === 'deleted';
  rs = M.search(rs, q);
  $('#where').textContent = viewName();
  const row = r => {
    const last = M.lastCooked(r);
    const marks = r.rating ? `<span class="stars" aria-label="${r.rating} stars">${'★'.repeat(r.rating)}</span>` : '';
    const sub = view === 'deleted' ? `Gone for good in ${days(M.daysLeft(r, Date.now()))}` : [r.tags.join(', '), last && 'made ' + niceDate(last)].filter(Boolean).join(' · ');
    return `<button class="row" data-open="${esc(r.id)}" aria-current="${open === r.id}"><b>${esc(r.title)}</b><span class="marks">${marks}</span><small>${esc(sub)}</small></button>`;
  };
  let empty = '';
  if (!rs.length) {
    const other = q.trim() && (view !== 'all' || picked.length) ? M.search(live(), q).length : 0;
    empty = q.trim() ? `<div class="empty">Nothing in ${esc(viewName())} matches “${esc(q.trim())}”.${other ? `<br><button data-view="all">Search all recipes (${other})</button>` : ''}</div>`
      : `<div class="empty">${view === 'deleted' ? `Nothing here. Recipes you delete wait here for ${M.KEEP_DAYS} days in case you change your mind.` : picked.length ? `No recipes are tagged ${esc(viewName())} yet. Open one and tap Edit tags.` : 'The box is empty. Add your first recipe.'}</div>`;
  }
  $('#list').innerHTML = rs.map(row).join('') + empty + (problems.length && view === 'all' && !picked.length ? `<p class="empty">Couldn’t read ${problems.length === 1 ? 'one file' : problems.length + ' files'}: ${esc(problems.slice(0, 3).join(', '))}. It may still be syncing.</p>` : '');
}
const days = n => n + (n === 1 ? ' day' : ' days');
const niceDate = d => { const x = new Date(d + 'T12:00'); return isNaN(x) ? d : x.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }); };
const today = () => { const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'); };
const safeUrl = u => /^https?:\/\//i.test(u) ? u : '';

function drawCard(keep) {
  const el = $('#card'), r = all.get(open), y = el.scrollTop;
  el.classList.toggle('open', !!r);
  if (!r) { open = null; el.innerHTML = '<div class="empty" style="margin-top:30vh">Pick a recipe to open its card.</div>'; return; }
  const draft = keep && $('#cookform') ? [$('#cookform').date.value, $('#cookform').note.value] : null;
  const s = stat(r), lines = t => t.split('\n').map(l => l.trim()).filter(Boolean), head = Shopping.isHead;
  const notes = pantryNotes(r);
  const ing = lines(r.ingredients).map((l, i) => head(l) ? `<li class="h">${esc(l.slice(0, -1))}</li>` : `<li><label><input type="checkbox" data-cross="${i}" ${crossed.has(i) ? 'checked' : ''}><span>${esc(l)}${notes[i] ? `<small class="pt">${esc(notes[i])}</small>` : ''}</span></label></li>`).join('');
  const st = lines(r.steps), feeds = Servings.feeds(r), meta = [feeds && !feeds.guess && Servings.words(feeds), r.time, r.source && 'From ' + r.source].filter(Boolean).map(esc);
  if (feeds && feeds.guess) meta.unshift(`${esc(Servings.words(feeds))} <button class="guess" data-act="servings" title="This is worked out from the ingredients. Click to put in the real number.">(our guess)</button>`);
  const link = safeUrl(r.url);
  el.innerHTML = `
  <div class="tools"><button id="back" data-act="back">‹ Back</button><span class="sp"></span>${s === 'in' ? `<button data-act="plan" aria-pressed="${isPlanned(r.id)}">${isPlanned(r.id) ? 'On the plan' : 'Add to plan'}</button>` : ''}<button data-act="edit">Edit</button>${s === 'in' ? '<button data-act="remove" class="danger">Delete</button>' : ''}</div>
  <article class="paper">
    <h1>${esc(r.title)}</h1>
    <p class="meta">${meta.join(' · ')}${link ? ` · <a href="${esc(link)}" target="_blank" rel="noopener">Web page</a>` : ''}</p>
    <hr>
    <div class="rate" role="group" aria-label="Rating">${[1, 2, 3, 4, 5].map(n => `<button data-rate="${n}" class="${n <= r.rating ? 'on' : ''}" aria-label="${n} ${n === 1 ? 'star' : 'stars'}" aria-pressed="${n === r.rating}">★</button>`).join('')}</div>
    <div class="tags">${r.tags.map(t => `<button class="tag" data-only="${esc(t)}" title="Show everything tagged ${esc(t)}">${esc(t)}</button>`).join('')}<button data-act="tags">${r.tags.length ? 'Edit tags' : 'Add tags'}</button></div>
    ${s !== 'in' ? `<div class="notice"><p>Deleted. It’s gone for good in ${days(M.daysLeft(r, Date.now()))}.</p><button data-act="restore" class="main">Put it back</button><button data-act="destroy" class="danger">Erase now</button></div>` : ''}
    ${ing || st.length ? `<div class="cols ${ing && st.length ? '' : 'one'}">
      ${ing ? `<section><h2>Ingredients</h2><ul class="ing">${ing}</ul></section>` : ''}
      ${st.length ? `<section><h2>Directions</h2><ol class="steps ${st.filter(l => !head(l)).length < 2 ? 'single' : ''}">${st.map(l => `<li${head(l) ? ' class="h"' : ''}>${esc(l)}</li>`).join('')}</ol></section>` : ''}</div>` : ''}
    ${r.notes ? `<section class="sec"><h2>Notes</h2><p class="notes">${esc(r.notes)}</p></section>` : ''}
    <section class="sec"><h2>Photos</h2><div class="pics">${r.photos.map(n => `<button data-photo="${esc(n)}" aria-label="Open photo"><img alt="" data-img="${esc(n)}"></button>`).join('')}<button data-act="photo" style="background:none">Add photo</button></div></section>
    <section class="sec"><h2>When we made it</h2>
      <form class="cook" id="cookform"><input type="date" name="date" value="${today()}" max="${today()}" required aria-label="Date"><input name="note" placeholder="How was it? Any changes?" autocomplete="off" aria-label="Note"><button>We made this</button></form>
      <ul class="log">${r.cooked.map(c => `<li><time>${esc(niceDate(c.date))}</time><span>${esc(c.note)}</span><button class="quiet" data-uncook="${esc(c.id)}" aria-label="Remove this entry">Remove</button></li>`).join('')}</ul></section>
  </article>`;
  if (draft) { $('#cookform').date.value = draft[0]; $('#cookform').note.value = draft[1]; }
  el.scrollTop = keep ? y : 0;
  el.querySelectorAll('[data-img]').forEach(async i => { const u = await photoUrl(i.dataset.img); if (u) i.src = u; else i.replaceWith(Object.assign(document.createElement('span'), { className: 'muted', textContent: 'Not here yet' })); });
}
async function photoUrl(n) {
  if (!urls.has(n)) { const b = await store.photo(n).catch(() => null); if (!b) return ''; urls.set(n, URL.createObjectURL(b)); }
  return urls.get(n);
}
function draw() { drawNav(); drawList(); drawCard(true); drawPlan(); drawKitchen(); }

// ---- changes ----
async function change(ch, say, undo) {
  ch.at = Date.now();
  const before = all.get(ch.id);
  all.set(ch.id, M.apply(before, ch)); draw();
  try { all.set(ch.id, M.clean(await store.change(ch))); draw(); if (say) toast(say, undo && (() => change({ id: ch.id, set: undo }))); return true; }
  catch (e) { if (before) all.set(ch.id, before); else all.delete(ch.id); draw(); toast('Not saved. ' + e.message); return false; }
}
function toast(msg, undo) {
  const t = $('#toast'); t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button>Undo</button>' : ''}`; t.hidden = false;
  if (undo) t.querySelector('button').onclick = () => { t.hidden = true; undo(); };
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, undo ? 8000 : 5000);
}
const leave = () => { if (history.state && history.state.card) history.back(); close(); };
const ACTS = {
  back: () => leave(),
  edit: r => openForm(r),
  servings: r => { openForm(r); const i = $('#form [name=servings]'); i.scrollIntoView({ block: 'center' }); i.focus(); },
  tags: r => openTags(r.id),
  plan: r => toggleMeal(r, true),
  remove(r) { leave(); change({ id: r.id, set: { removedAt: Date.now() } }, 'Moved to Recently deleted', { removedAt: 0 }); },
  restore: r => change({ id: r.id, set: { removedAt: 0 } }, 'Back in the box'),
  async destroy(r) {
    if (!confirm(`Erase “${r.title}” now? This can’t be undone.`)) return;
    try { await store.destroy(r.id); all.delete(r.id); leave(); draw(); toast('Erased'); } catch (e) { toast('Not erased. ' + e.message); }
  },
  photo: r => pickPhoto(r.id),
};
function pickPhoto(id) {
  const i = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', multiple: true });
  i.onchange = async () => {
    for (const f of i.files) try {
      const name = M.newId('photo').replace('photo-', Date.now().toString(36) + '-') + '.jpg', blob = await shrink(f);
      await store.addPhoto(name, blob); urls.set(name, URL.createObjectURL(blob));
      await change({ id, push: { photos: name } });
    } catch (e) { toast('Photo not added. ' + e.message); }
  };
  i.click();
}
async function shrink(file) {
  let b; try { b = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { throw new Error('That file isn’t a picture this app can read.'); }
  const k = Math.min(1, 1800 / Math.max(b.width, b.height)), c = document.createElement('canvas');
  c.width = Math.round(b.width * k); c.height = Math.round(b.height * k);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob(x => x ? ok(x) : no(new Error('Couldn’t save that picture.')), 'image/jpeg', .86));
}

// ---- tags ----
const tagBoxes = on => [...new Set([...allTags(), ...on])].map(t => tagBox(t, on.includes(t))).join('');
const tagBox = (t, on) => `<label><input type="checkbox" name="tag" value="${esc(t)}" ${on ? 'checked' : ''}><span>${esc(t)}</span></label>`;
const newTag = `<div class="bar newtag"><input name="newtag" placeholder="New tag" maxlength="40" autocomplete="off" aria-label="New tag"><button type="button" data-addtag>Add tag</button></div>`;
// Turns what's typed into a ticked tag, reusing the existing spelling. Commas make several. Returns the tags it ticked.
function addTyped(root) {
  const i = root.querySelector('[name=newtag]'), boxes = () => [...root.querySelectorAll('[name=tag]')], out = [];
  for (const raw of i.value.split(',')) {
    const t = M.sameTag(raw, boxes().map(b => b.value)); if (!t) continue;
    let b = boxes().find(x => x.value === t);
    if (!b) { root.querySelector('.pick').insertAdjacentHTML('beforeend', tagBox(t)); b = boxes().pop(); }
    if (!b.checked) { b.checked = true; out.push(t); }
  }
  i.value = ''; return out;
}
function openTags(id) {
  const d = $('#tagger'), r = all.get(id), add = t => change({ id, push: { tags: t } });
  d.innerHTML = `<div class="top"><h2>Tags for ${esc(r.title)}</h2><button class="main" data-done>Done</button></div><div class="body"><div class="pick">${tagBoxes(r.tags)}</div>${newTag}</div>`;
  const typed = () => addTyped(d).forEach(add);
  d.onchange = e => { if (e.target.name === 'tag') e.target.checked ? add(e.target.value) : change({ id, pull: { tags: e.target.value } }); };
  d.onclick = e => { if (e.target.closest('[data-addtag]')) typed(); if (e.target.closest('[data-done]')) { typed(); d.close(); } };
  d.onkeydown = e => { if (e.key === 'Enter' && e.target.name === 'newtag') { e.preventDefault(); typed(); } };
  d.showModal();
}

// ---- the form ----
function openForm(r) {
  const f = $('#form'), isNew = !r, v = r || Object.assign(M.blank(), { tags: view === 'all' ? [...picked] : [] });
  const hint = r && Servings.feeds(r);
  const inp = (k, label, ph = '', type = 'text') => `<label class="f">${label}<input name="${k}" type="${type}" value="${esc(v[k])}" placeholder="${esc(ph)}" autocomplete="off"></label>`;
  f.innerHTML = `<form novalidate><div class="top"><h2>${isNew ? 'Add recipe' : 'Edit recipe'}</h2><button type="button" data-f="cancel">Cancel</button><button class="main">Save</button></div><div class="body">
    ${isNew ? `<div class="starter"><button type="button" data-f="card">Add from card</button><button type="button" data-f="paste">Paste a whole recipe</button>${store.canFetch ? '<button type="button" data-f="link">Get it from a web page</button>' : ''}</div><div id="start"></div>` : ''}
    <p class="err" role="alert" hidden></p>
    ${inp('title', 'Name')}
    <fieldset><legend>Tags</legend><div class="pick">${tagBoxes(v.tags)}</div>${newTag}</fieldset>
    <fieldset><legend>Ingredients</legend><div id="ings"></div></fieldset>
    <label class="f"><span>Directions <small>One step per line.</small></span><textarea name="steps" rows="9">${esc(v.steps)}</textarea></label>
    <div class="two">${inp('servings', 'Servings', hint && hint.guess ? Servings.words(hint).replace(/^\w+ /, '') + ' (our guess)' : hint && !v.servings ? Servings.words(hint).replace(/^\w+ /, '') : '4')}${inp('time', 'Time', '45 min')}</div>
    <div class="two">${inp('source', 'Who or where it’s from', 'Grandma, a cookbook, a website')}${inp('url', 'Web address', 'https://', 'url')}</div>
    <label class="f">Notes<textarea name="notes" rows="4">${esc(v.notes)}</textarea></label>
  </div></form>`;
  const form = f.querySelector('form'), err = t => { const e = f.querySelector('.err'); e.textContent = t; e.hidden = !t; if (t) e.scrollIntoView({ block: 'center' }); };
  const ings = ingredientRows(f.querySelector('#ings')), box = k => k === 'ingredients' ? ings : form[k]; ings.value = v.ingredients;
  const read = () => {
    const d = {}; for (const k of ['title', 'ingredients', 'steps', 'servings', 'time', 'source', 'url', 'notes']) d[k] = box(k).value.trim();
    d.tags = [...form.querySelectorAll('[name=tag]:checked')].map(x => x.value);
    return d;
  };
  const start = JSON.stringify(read());
  const cancel = () => { if (JSON.stringify(read()) === start && !form.newtag.value.trim() || confirm('Close without saving?')) f.close(); };
  f.oncancel = e => { e.preventDefault(); cancel(); };
  const fill = g => { for (const k of ['title', 'ingredients', 'steps', 'servings', 'time', 'source', 'url', 'notes']) if (g[k]) box(k).value = g[k]; f.querySelector('#start').innerHTML = ''; err(''); form.title.scrollIntoView({ block: 'center' }); };
  let scanned = '';                                            // kept, so the card's text can be fixed and sorted again
  const checklist = c => `<div class="notice checks"><p>${c.length ? `<b>Compare ${c.length === 1 ? 'this' : 'these'} with the card</b>` : '<b>Sorted.</b> Nothing looked misread, but check the amounts against the card.'}</p>${c.length ? `<ul>${c.map(x => `<li>${x.line ? `<b>${esc(x.line)}</b> ` : ''}${esc(x.why)}</li>`).join('')}</ul>` : ''}<button type="button" class="quiet" data-f="card">Back to the card’s text</button></div>`;
  f.onclick = async e => {
    if (e.target.closest('[data-addtag]')) addTyped(f);
    const a = e.target.closest('[data-f]'); if (!a) return; const s = f.querySelector('#start');
    if (a.dataset.f === 'cancel') cancel();
    if (a.dataset.f === 'paste') { s.innerHTML = '<label class="f"><span>Paste it here <small>It gets sorted into the boxes below, where you can fix anything.</small></span><textarea id="ptext" rows="8"></textarea></label><button type="button" class="main" data-f="sort" style="margin-top:8px">Sort it</button>'; $('#ptext').focus(); }
    if (a.dataset.f === 'sort') { if ($('#ptext').value.trim()) fill(M.parse($('#ptext').value)); }
    if (a.dataset.f === 'card') {
      s.innerHTML = `<label class="f"><span>Text from the card</span><textarea id="ctext" rows="9" placeholder="The card’s words go here"></textarea></label><ol class="how">${store.kind === 'mac' ? '<li>Open a photo of the card in Preview or Photos, select the words and copy them.</li><li>Paste them in the box above.</li>' : '<li>Tap the box, tap it again, then pick <b>Scan Text</b> and point at the card.</li><li>No Scan Text? Take a photo, press and hold on the words, copy them, and paste them here.</li>'}<li>For two columns or a back side, add one part at a time.</li></ol><button type="button" class="main" data-f="sortcard">Sort it</button>`;
      $('#ctext').value = scanned; $('#ctext').focus();
    }
    if (a.dataset.f === 'sortcard') { const t = $('#ctext').value; if (t.trim()) { scanned = t; const c = Card.sort(t); fill(c); ings.mark(c.check.filter(x => x.row).map(x => x.line)); s.innerHTML = checklist(c.check); ings.fit(); s.scrollIntoView({ block: 'start' }); } }
    if (a.dataset.f === 'link') { s.innerHTML = '<label class="f">Web address<input id="plink" type="url" placeholder="https://"></label><button type="button" class="main" data-f="get" style="margin-top:8px">Get recipe</button>'; $('#plink').focus(); }
    if (a.dataset.f === 'get') { a.disabled = true; a.textContent = 'Getting it…'; err(''); try { fill(await store.fromLink($('#plink').value.trim())); } catch (x) { err(x.message); a.disabled = false; a.textContent = 'Get recipe'; } }
  };
  form.onkeydown = e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); if (e.target.id === 'plink') f.querySelector('[data-f=get]').click(); if (e.target.name === 'newtag') addTyped(f); } };
  form.onsubmit = async e => {
    e.preventDefault(); addTyped(f); const d = read();
    if (!d.title) return err('Give the recipe a name.');
    const part = ings.unfinished(); if (part) { err(`What’s the ingredient for “${part}”?`); ings.unfinished(); return; }
    if (d.url && !safeUrl(d.url)) { d.url = 'https://' + d.url; }
    const was = JSON.parse(start), set = isNew ? d : Object.fromEntries(Object.entries(d).filter(([k, x]) => JSON.stringify(x) !== JSON.stringify(was[k])));
    if (!Object.keys(set).length) return f.close();
    const btn = form.querySelector('.main:not([type])'); btn.disabled = true;
    const id = isNew ? M.newId(d.title) : r.id, ok = await change({ id, set }, isNew ? 'Added to the box' : 'Saved'); btn.disabled = false;
    if (!ok) return err('That didn’t save. Your text is still here; try again.');
    f.close(); if (isNew) openCard(id);
  };
  f.showModal(); ings.fit(); if (isNew) form.title.focus({ preventScroll: true });
}

// ---- moving around ----
function openCard(id) {
  const phone = matchMedia('(max-width: 760px)').matches;
  open = id; crossed = new Set(); if (phone && !(history.state && history.state.card)) history.pushState({ card: 1 }, '');
  drawList(); drawCard(); $('#card').focus({ preventScroll: true }); awake();
}
function close() { if (backTo) { setTab(backTo); backTo = ''; } open = null; drawList(); drawCard(); if (wake) { wake.release().catch(() => { }); wake = null; } }
window.addEventListener('popstate', () => { if (open) close(); });
// Keep a phone's screen on while a recipe is open, so it doesn't go dark mid-recipe.
async function awake() { if (store.kind !== 'mac' && open && document.visibilityState === 'visible' && navigator.wakeLock) try { wake = await navigator.wakeLock.request('screen'); } catch { } }
document.addEventListener('visibilitychange', awake);

document.addEventListener('click', e => {
  const t = e.target.closest('button, input[data-cross]'); if (!t || t.closest('dialog')) return; const d = t.dataset, r = all.get(open);
  if (d.tab) { if (open && d.tab !== tab && matchMedia('(max-width: 760px)').matches) { backTo = ''; leave(); } setTab(d.tab); }
  else if (d.view) { view = d.view; picked = []; if (t.closest('.empty') === null) $('#q').value = ''; drawNav(); drawList(); $('#list').scrollTop = 0; }
  else if (d.pick) { pickTag(d.pick); drawNav(); drawList(); $('#list').scrollTop = 0; }
  else if (d.open) openCard(d.open);
  else if (d.cross) { const n = +d.cross; crossed.has(n) ? crossed.delete(n) : crossed.add(n); }
  else if (d.rate) change({ id: r.id, set: { rating: r.rating === +d.rate ? 0 : +d.rate } });
  else if (d.uncook) change({ id: r.id, pull: { cooked: d.uncook } });
  else if (d.only) { view = 'all'; picked = [d.only]; $('#q').value = ''; if (matchMedia('(max-width: 760px)').matches) leave(); drawNav(); drawList(); $('#list').scrollTop = 0; }
  else if (d.photo) look(d.photo);
  else if (d.act && ACTS[d.act]) ACTS[d.act](r);
});
async function look(n) {
  const u = await photoUrl(n); if (!u) return; const l = $('#look'), id = open;
  l.innerHTML = `<img alt="Recipe photo" src="${u}"><div><button class="danger">Remove photo</button><button>Close</button></div>`;
  const [rm, cl] = l.querySelectorAll('button'); cl.onclick = () => l.close();
  rm.onclick = () => { l.close(); change({ id, pull: { photos: n } }); toast('Photo removed', () => change({ id, push: { photos: n } })); };
  l.showModal();
}
document.addEventListener('submit', async e => {
  if (e.target.id !== 'cookform') return; e.preventDefault(); const f = e.target, date = f.date.value, note = f.note.value.trim(); if (!date) return;
  const r = all.get(open); f.note.value = '';
  if (!await change({ id: open, push: { cooked: { id: M.newId('c'), date, note } } }, 'Logged')) { if ($('#cookform')) $('#cookform').note.value = note; return; }
  if (date === today()) afterCooking(r);
});
$('#q').addEventListener('input', () => { drawList(); $('#list').scrollTop = 0; });
$('#sort').addEventListener('change', () => { try { localStorage.setItem('rb.sort', $('#sort').value); } catch { } drawList(); });
$('#add').addEventListener('click', () => openForm());
// Delete key = the Delete button on the open recipe. Never while typing, in a dialog, when held down, or on one that's already deleted.
document.addEventListener('keydown', e => {
  if (tab !== 'recipes') return;
  if ((e.key !== 'Backspace' && e.key !== 'Delete') || e.repeat || e.altKey || e.ctrlKey || document.querySelector('dialog[open]')) return;
  if (e.target.closest && e.target.closest('input:not([type=checkbox]), textarea, select')) return;
  const r = all.get(open); if (!r || stat(r) !== 'in') return;
  e.preventDefault(); ACTS.remove(r);
});
document.addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key === 'f') { e.preventDefault(); setTab('recipes'); $('#q').focus(); $('#q').select(); } if ((e.metaKey || e.ctrlKey) && e.key === 'n' && !document.querySelector('dialog[open]')) { e.preventDefault(); setTab('recipes'); openForm(); } });

function load(s) { all = new Map(s.recipes.filter(r => r.id !== M.PLAN && r.id !== M.PANTRY).map(r => [r.id, r])); if (!planBusy) plan = s.recipes.find(r => r.id === M.PLAN) || M.clean({ id: M.PLAN }); if (!pantryBusy) pantry = s.recipes.find(r => r.id === M.PANTRY) || M.clean({ id: M.PANTRY }); problems = s.problems || []; draw(); }
document.addEventListener('DOMContentLoaded', async () => {
  try { $('#sort').value = localStorage.getItem('rb.sort') || 'name'; } catch { }
  if (!$('#sort').value) $('#sort').value = 'name';
  try { const s = await store.start(load); if (s) load(s); } catch (e) { $('#list').innerHTML = `<div class="empty">Couldn’t open the recipe folder. ${esc(e.message)}</div>`; }
});
