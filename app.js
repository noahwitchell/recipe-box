// Recipe Box screens. The same file runs in the Mac app and on the phones; `store` is whichever storage that device uses.
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const M = Model;
let all = new Map(), problems = [], view = 'all', open = null, crossed = new Set(), toastTimer, wake = null;
const urls = new Map();                                        // photo name -> object URL

const VIEWS = {
  all: ['All recipes', r => true], again: ['Make again', r => r.again], classic: ['Family classics', r => r.classic], untried: ['Not rated yet', r => !r.rating && !r.again && !r.classic],
};
const stat = r => M.status(r, Date.now());
const catList = () => [...M.CATEGORIES, ...[...new Set([...all.values()].flatMap(r => r.cats))].filter(c => !M.CATEGORIES.includes(c)).sort()];
function inView(v) {
  const rs = [...all.values()];
  if (v === 'duds') return rs.filter(r => stat(r) === 'dud');
  if (v === 'gone') return rs.filter(r => stat(r) === 'gone');
  const live = rs.filter(r => stat(r) === 'in');
  return v.startsWith('cat:') ? live.filter(r => r.cats.includes(v.slice(4))) : live.filter(VIEWS[v][1]);
}
const viewName = v => v === 'duds' ? 'Duds' : v === 'gone' ? 'Removed' : v.startsWith('cat:') ? v.slice(4) : VIEWS[v][0];

function drawNav() {
  const b = v => `<button data-view="${esc(v)}" aria-pressed="${view === v}">${esc(viewName(v))}<span>${inView(v).length}</span></button>`;
  const used = catList().filter(c => M.CATEGORIES.includes(c) || inView('cat:' + c).length).map(c => 'cat:' + c);
  $('#side').innerHTML = ['all', 'again', 'classic', 'untried'].map(b).join('') + '<h2>Categories</h2>' + used.map(b).join('') + '<h2>On the way out</h2>' + ['duds', 'gone'].map(b).join('');
  const order = ['all', 'again', 'classic', ...used, 'untried', 'duds', 'gone'], x = $('#chips').scrollLeft;
  $('#chips').innerHTML = order.map(v => `<button data-view="${esc(v)}" aria-pressed="${view === v}">${esc(v === 'all' ? 'All' : viewName(v))}</button>`).join('');
  $('#chips').scrollLeft = x;
}
function drawList() {
  const q = $('#q').value, sort = $('#sort').value;
  let rs = inView(view).sort(M.SORTS[sort]);
  rs = M.search(rs, q);
  $('#where').textContent = viewName(view);
  const row = r => {
    const s = stat(r), last = M.lastCooked(r);
    const marks = [r.classic && '<span class="tagm classic">Classic</span>', r.again && '<span class="tagm again">Again</span>', r.rating && `<span class="stars" aria-label="${r.rating} stars">${'★'.repeat(r.rating)}</span>`].filter(Boolean).join('');
    const sub = s === 'dud' ? `Leaves the box in ${days(M.dudDaysLeft(r, Date.now()))}` : [r.cats.join(', '), last && 'made ' + niceDate(last)].filter(Boolean).join(' · ');
    return `<button class="row" data-open="${esc(r.id)}" aria-current="${open === r.id}"><b>${esc(r.title)}</b><span class="marks">${marks}</span><small>${esc(sub)}</small></button>`;
  };
  let empty = '';
  if (!rs.length) {
    const other = q.trim() && view !== 'all' ? M.search(inView('all'), q).length : 0;
    empty = q.trim() ? `<div class="empty">Nothing in ${esc(viewName(view))} matches “${esc(q.trim())}”.${other ? `<br><button data-view="all">Search all recipes (${other})</button>` : ''}</div>`
      : `<div class="empty">${({ all: 'The box is empty. Add your first recipe.', again: 'Tap “Make again” on a recipe you loved and it shows up here.', classic: 'Mark a recipe as a family classic and it stays in the box for good.', untried: 'Everything has been rated.', duds: `No duds. Anything you mark as a dud waits here for ${M.DUD_DAYS} days, then leaves the box.`, gone: 'Nothing has been removed.' })[view] || 'No recipes in this category yet.'}</div>`;
  }
  $('#list').innerHTML = rs.map(row).join('') + empty + (problems.length && view === 'all' ? `<p class="empty">Couldn’t read ${problems.length === 1 ? 'one file' : problems.length + ' files'}: ${esc(problems.slice(0, 3).join(', '))}. It may still be syncing.</p>` : '');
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
  const s = stat(r), lines = t => t.split('\n').map(l => l.trim()).filter(Boolean), head = l => l.length < 60 && /:$/.test(l);
  const ing = lines(r.ingredients).map((l, i) => head(l) ? `<li class="h">${esc(l.slice(0, -1))}</li>` : `<li><label><input type="checkbox" data-cross="${i}" ${crossed.has(i) ? 'checked' : ''}><span>${esc(l)}</span></label></li>`).join('');
  const st = lines(r.steps), meta = [r.servings && 'Serves ' + r.servings, r.time].filter(Boolean);
  if (r.servings && !/^[\d\s–-]+$/.test(r.servings)) meta[0] = 'Makes ' + r.servings;
  const link = safeUrl(r.url);
  el.innerHTML = `
  <div class="tools"><button id="back" data-act="back">‹ Recipes</button><span class="sp"></span><button data-act="edit">Edit</button>${s === 'in' ? '<button data-act="remove" class="danger">Remove</button>' : ''}</div>
  <article class="paper">
    <h1>${esc(r.title)}</h1>
    <p class="meta">${[r.cats.join(', '), ...meta, r.source && 'From ' + r.source].filter(Boolean).map(esc).join(' · ')}${link ? ` · <a href="${esc(link)}" target="_blank" rel="noopener">Web page</a>` : ''}</p>
    <hr>
    <div class="verdict">
      <div class="rate" role="group" aria-label="Rating">${[1, 2, 3, 4, 5].map(n => `<button data-rate="${n}" class="${n <= r.rating ? 'on' : ''}" aria-label="${n} ${n === 1 ? 'star' : 'stars'}" aria-pressed="${n === r.rating}">★</button>`).join('')}</div>
      <button class="again" data-act="again" aria-pressed="${r.again}">Make again</button>
      <button class="classic" data-act="classic" aria-pressed="${r.classic}">Family classic</button>
      <button class="dud" data-act="dud" aria-pressed="${!!r.dudAt}">Dud</button>
    </div>
    ${s === 'dud' ? `<div class="notice"><p>Marked as a dud. It leaves the box in ${days(M.dudDaysLeft(r, Date.now()))}.</p><button data-act="dud">Keep it</button><button data-act="remove" class="danger">Remove now</button></div>` : ''}
    ${s === 'gone' ? `<div class="notice"><p>This recipe has left the box.</p><button data-act="restore">Put it back</button><button data-act="destroy" class="danger">Delete for good</button></div>` : ''}
    ${ing || st.length ? `<div class="cols ${ing && st.length ? '' : 'one'}">
      ${ing ? `<section><h2>Ingredients</h2><ul class="ing">${ing}</ul></section>` : ''}
      ${st.length ? `<section><h2>Directions</h2><ol class="steps ${st.filter(l => !head(l)).length < 2 ? 'single' : ''}">${st.map(l => `<li${head(l) ? ' class="h"' : ''}>${esc(l)}</li>`).join('')}</ol></section>` : ''}</div>` : ''}
    ${r.notes ? `<section class="sec"><h2>Notes</h2><p class="notes">${esc(r.notes)}</p></section>` : ''}
    <section class="sec"><h2>Photos</h2><div class="pics">${r.photos.map(n => `<button data-photo="${esc(n)}" aria-label="Open photo"><img alt="" data-img="${esc(n)}"></button>`).join('')}<button data-act="photo" style="background:none">Add photo</button></div></section>
    <section class="sec"><h2>When we made it</h2>
      <form class="cook" id="cookform"><input type="date" name="date" value="${today()}" max="${today()}" required aria-label="Date"><input name="note" placeholder="How was it? Any changes?" autocomplete="off" aria-label="Note"><button>We made this</button></form>
      <ul class="log">${r.cooked.map(c => `<li><time>${esc(niceDate(c.date))}</time><span>${esc(c.note)}</span><button class="quiet" data-uncook="${esc(c.id)}" aria-label="Remove this entry">Remove</button></li>`).join('')}</ul></section>
    ${r.tags.length ? `<div class="tags">${r.tags.map(t => `<button data-tag="${esc(t)}">#${esc(t)}</button>`).join('')}</div>` : ''}
  </article>`;
  if (draft) { $('#cookform').date.value = draft[0]; $('#cookform').note.value = draft[1]; }
  el.scrollTop = keep ? y : 0;
  el.querySelectorAll('[data-img]').forEach(async i => { const u = await photoUrl(i.dataset.img); if (u) i.src = u; else i.replaceWith(Object.assign(document.createElement('span'), { className: 'muted', textContent: 'Not here yet' })); });
}
async function photoUrl(n) {
  if (!urls.has(n)) { const b = await store.photo(n).catch(() => null); if (!b) return ''; urls.set(n, URL.createObjectURL(b)); }
  return urls.get(n);
}
function draw() { drawNav(); drawList(); drawCard(true); }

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
const ACTS = {
  back() { history.state && history.state.card ? history.back() : close(); },
  edit: r => openForm(r),
  again: r => change({ id: r.id, set: { again: !r.again, dudAt: 0 } }),
  classic: r => change({ id: r.id, set: { classic: !r.classic, dudAt: 0 } }),
  dud(r) {
    if (r.dudAt) return change({ id: r.id, set: { dudAt: 0 } }, 'Back in the box');
    if (r.classic) return toast('That’s a family classic. Turn that off first.');
    change({ id: r.id, set: { dudAt: Date.now(), again: false } }, `Dud. It leaves the box in ${M.DUD_DAYS} days`, { dudAt: 0, again: r.again });
  },
  remove: r => change({ id: r.id, set: { removedAt: Date.now() } }, 'Moved to Removed', { removedAt: 0 }),
  restore: r => change({ id: r.id, set: { removedAt: 0, dudAt: 0 } }, 'Back in the box'),
  async destroy(r) {
    if (!confirm(`Delete “${r.title}” for good? Its photos go too.`)) return;
    try { await store.destroy(r.id); all.delete(r.id); close(); draw(); toast('Deleted'); } catch (e) { toast('Not deleted. ' + e.message); }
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

// ---- the form ----
function openForm(r) {
  const f = $('#form'), isNew = !r, v = r || Object.assign(M.blank(), { cats: view.startsWith('cat:') ? [view.slice(4)] : [] });
  const inp = (k, label, ph = '', type = 'text') => `<label class="f">${label}<input name="${k}" type="${type}" value="${esc(v[k])}" placeholder="${esc(ph)}" autocomplete="off"></label>`;
  f.innerHTML = `<form novalidate><div class="top"><h2>${isNew ? 'Add recipe' : 'Edit recipe'}</h2><button type="button" data-f="cancel">Cancel</button><button class="main">Save</button></div><div class="body">
    ${isNew ? `<div class="starter"><button type="button" data-f="paste">Paste a whole recipe</button>${store.canFetch ? '<button type="button" data-f="link">Get it from a web page</button>' : ''}</div><div id="start"></div>` : ''}
    <p class="err" role="alert" hidden></p>
    ${inp('title', 'Name')}
    <fieldset class="pick"><legend>Categories</legend>${catList().map(c => `<label><input type="checkbox" name="cat" value="${esc(c)}" ${v.cats.includes(c) ? 'checked' : ''}><span>${esc(c)}</span></label>`).join('')}</fieldset>
    <label class="f">New category <input name="newcat" placeholder="Only if none of these fit" autocomplete="off"></label>
    <label class="f"><span>Ingredients <small>One per line. End a line with a colon to make it a heading.</small></span><textarea name="ingredients" rows="9">${esc(v.ingredients)}</textarea></label>
    <label class="f"><span>Directions <small>One step per line.</small></span><textarea name="steps" rows="9">${esc(v.steps)}</textarea></label>
    <div class="two">${inp('servings', 'Servings', '4')}${inp('time', 'Time', '45 min')}</div>
    <div class="two">${inp('source', 'Who or where it’s from', 'Grandma, a cookbook, a website')}${inp('url', 'Web address', 'https://', 'url')}</div>
    <label class="f">Notes<textarea name="notes" rows="4">${esc(v.notes)}</textarea></label>
    <label class="f"><span>Tags <small>Separate with commas.</small></span><input name="tags" value="${esc(v.tags.join(', '))}" placeholder="slow cooker, gluten free, holiday" autocomplete="off" autocapitalize="none"></label>
  </div></form>`;
  const form = f.querySelector('form'), err = t => { const e = f.querySelector('.err'); e.textContent = t; e.hidden = !t; if (t) e.scrollIntoView({ block: 'center' }); };
  const read = () => {
    const d = {}; for (const k of ['title', 'ingredients', 'steps', 'servings', 'time', 'source', 'url', 'notes']) d[k] = form[k].value.trim();
    d.cats = [...form.querySelectorAll('[name=cat]:checked')].map(x => x.value); const nc = form.newcat.value.trim();
    if (nc) { const same = catList().find(c => c.toLowerCase() === nc.toLowerCase()) || nc; if (!d.cats.includes(same)) d.cats.push(same); }
    d.tags = [...new Set(form.tags.value.split(',').map(t => t.trim().replace(/^#/, '')).filter(Boolean))];
    return d;
  };
  const start = JSON.stringify(read());
  const cancel = () => { if (JSON.stringify(read()) === start || confirm('Close without saving?')) f.close(); };
  f.oncancel = e => { e.preventDefault(); cancel(); };
  const fill = g => { for (const k of ['title', 'ingredients', 'steps', 'servings', 'time', 'source', 'url', 'notes']) if (g[k]) form[k].value = g[k]; f.querySelector('#start').innerHTML = ''; err(''); form.title.scrollIntoView({ block: 'center' }); };
  f.onclick = async e => {
    const a = e.target.closest('[data-f]'); if (!a) return; const s = f.querySelector('#start');
    if (a.dataset.f === 'cancel') cancel();
    if (a.dataset.f === 'paste') { s.innerHTML = '<label class="f"><span>Paste it here <small>It gets sorted into the boxes below, where you can fix anything.</small></span><textarea id="ptext" rows="8"></textarea></label><button type="button" class="main" data-f="sort" style="margin-top:8px">Sort it</button>'; $('#ptext').focus(); }
    if (a.dataset.f === 'sort') { if ($('#ptext').value.trim()) fill(M.parse($('#ptext').value)); }
    if (a.dataset.f === 'link') { s.innerHTML = '<label class="f">Web address<input id="plink" type="url" placeholder="https://"></label><button type="button" class="main" data-f="get" style="margin-top:8px">Get recipe</button>'; $('#plink').focus(); }
    if (a.dataset.f === 'get') { a.disabled = true; a.textContent = 'Getting it…'; err(''); try { fill(await store.fromLink($('#plink').value.trim())); } catch (x) { err(x.message); a.disabled = false; a.textContent = 'Get recipe'; } }
  };
  form.onkeydown = e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); if (e.target.id === 'plink') f.querySelector('[data-f=get]').click(); } };
  form.onsubmit = async e => {
    e.preventDefault(); const d = read();
    if (!d.title) return err('Give the recipe a name.');
    if (d.url && !safeUrl(d.url)) { d.url = 'https://' + d.url; }
    const was = JSON.parse(start), set = isNew ? d : Object.fromEntries(Object.entries(d).filter(([k, x]) => JSON.stringify(x) !== JSON.stringify(was[k])));
    if (!Object.keys(set).length) return f.close();
    const btn = form.querySelector('.main:not([type])'); btn.disabled = true;
    const id = isNew ? M.newId(d.title) : r.id, ok = await change({ id, set }, isNew ? 'Added to the box' : 'Saved'); btn.disabled = false;
    if (!ok) return err('That didn’t save. Your text is still here; try again.');
    f.close(); if (isNew) openCard(id);
  };
  f.showModal(); if (isNew) form.title.focus({ preventScroll: true });
}

// ---- moving around ----
function openCard(id) {
  const phone = matchMedia('(max-width: 760px)').matches;
  open = id; crossed = new Set(); if (phone && !(history.state && history.state.card)) history.pushState({ card: 1 }, '');
  drawList(); drawCard(); $('#card').focus({ preventScroll: true }); awake();
}
function close() { open = null; drawList(); drawCard(); if (wake) { wake.release().catch(() => { }); wake = null; } }
window.addEventListener('popstate', () => { if (open) close(); });
// Keep a phone's screen on while a recipe is open, so it doesn't go dark mid-recipe.
async function awake() { if (store.kind !== 'mac' && open && document.visibilityState === 'visible' && navigator.wakeLock) try { wake = await navigator.wakeLock.request('screen'); } catch { } }
document.addEventListener('visibilitychange', awake);

document.addEventListener('click', e => {
  const t = e.target.closest('button, input[data-cross]'); if (!t || t.closest('dialog')) return; const d = t.dataset, r = all.get(open);
  if (d.view) { view = d.view; if (t.closest('.empty') === null) $('#q').value = ''; drawNav(); drawList(); $('#list').scrollTop = 0; }
  else if (d.open) openCard(d.open);
  else if (d.cross) { const n = +d.cross; crossed.has(n) ? crossed.delete(n) : crossed.add(n); }
  else if (d.rate) change({ id: r.id, set: { rating: r.rating === +d.rate ? 0 : +d.rate } });
  else if (d.uncook) change({ id: r.id, pull: { cooked: d.uncook } });
  else if (d.tag) { view = 'all'; $('#q').value = `#"${d.tag}"`; if ($('#card').classList.contains('open') && matchMedia('(max-width: 760px)').matches) ACTS.back(); drawNav(); drawList(); }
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
  f.note.value = ''; if (!await change({ id: open, push: { cooked: { id: M.newId('c'), date, note } } }, 'Logged') && $('#cookform')) $('#cookform').note.value = note;
});
$('#q').addEventListener('input', () => { drawList(); $('#list').scrollTop = 0; });
$('#sort').addEventListener('change', () => { try { localStorage.setItem('rb.sort', $('#sort').value); } catch { } drawList(); });
$('#add').addEventListener('click', () => openForm());
document.addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key === 'f') { e.preventDefault(); $('#q').focus(); $('#q').select(); } if ((e.metaKey || e.ctrlKey) && e.key === 'n' && !$('#form').open) { e.preventDefault(); openForm(); } });

function load(s) { all = new Map(s.recipes.map(r => [r.id, r])); problems = s.problems || []; draw(); }
(async () => {
  try { $('#sort').value = localStorage.getItem('rb.sort') || 'name'; } catch { }
  if (!$('#sort').value) $('#sort').value = 'name';
  try { const s = await store.start(load); if (s) load(s); } catch (e) { $('#list').innerHTML = `<div class="empty">Couldn’t open the recipe folder. ${esc(e.message)}</div>`; }
})();
