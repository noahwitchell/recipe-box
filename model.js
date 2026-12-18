// Recipe Box: the rules shared by the Mac app, the phone app and the tools. No screen or disk code in here.
(function (root) {
  'use strict';

  // Everything about a recipe other than its stars is a tag. PINNED tags are always listed first; STARTERS are offered even before they're used.
  const PINNED = ['Weekly rotation', 'Family classic'];
  const STARTERS = [...PINNED, 'Breakfast', 'Lunch', 'Dinner', 'Soups', 'Salads', 'Sides', 'Appetizers & Snacks', 'Baked Goods', 'Dessert', 'Sauces & Canning', 'Drinks'];
  const KEEP_DAYS = 60;                      // a deleted recipe can be put back for this many days
  const DAY = 86400000;

  const TEXT = ['title', 'source', 'url', 'servings', 'time', 'ingredients', 'steps', 'notes'];
  function blank() {
    return { id: '', title: '', tags: [], source: '', url: '', servings: '', time: '', ingredients: '', steps: '', notes: '',
      rating: 0, removedAt: 0, photos: [], cooked: [], added: 0, updated: 0 };
  }
  // The week's meals and shopping list are one more file in the recipe folder, so they sync and merge exactly like recipes.
  // meals: [{ id, recipe, title, day, times }], extras: [{ id, text }], have: ids of ticked shopping lines.
  const PLAN = 'meal-plan', WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  function cleanPlan(o) {
    const list = k => Array.isArray(o[k]) ? o[k] : [], rows = k => list(k).filter(x => x && typeof x.id === 'string' && x.id);
    return { id: PLAN, title: 'Meal plan', meals: rows('meals').filter(m => typeof m.recipe === 'string').map(m => ({ id: m.id, recipe: m.recipe, title: String(m.title || ''), day: WEEK.includes(m.day) ? m.day : '', times: [0.5, 1, 2, 3].includes(+m.times) ? +m.times : 1 })),
      extras: rows('extras').filter(x => typeof x.text === 'string').map(x => ({ id: x.id, text: x.text.slice(0, 120) })), have: [...new Set(list('have').filter(x => typeof x === 'string'))], added: +o.added || 0, updated: +o.updated || 0 };
  }
  // The pantry is one more file too. items: [{ id, name, key, state: have|low|out, count: number or null, unit }], swaps: the family's own [{ id, need, use }],
  // noswap: 'recipe id|ingredient' pairs where a swap was turned down.
  const PANTRY = 'pantry', STATES = ['have', 'low', 'out'];
  function cleanPantry(o) {
    const list = k => Array.isArray(o[k]) ? o[k] : [], rows = k => list(k).filter(x => x && typeof x.id === 'string' && x.id), str = (v, n) => String(v || '').slice(0, n);
    return { id: PANTRY, title: 'Pantry',
      items: rows('items').filter(x => typeof x.name === 'string' && x.name.trim()).map(x => ({ id: x.id, name: str(x.name, 80).trim(), key: str(x.key, 80), state: STATES.includes(x.state) ? x.state : 'have', count: Number.isFinite(x.count) && x.count >= 0 ? Math.round(x.count * 100) / 100 : null, unit: str(x.unit, 20) })),
      swaps: rows('swaps').filter(x => typeof x.need === 'string' && typeof x.use === 'string' && x.need.trim() && x.use.trim()).map(x => ({ id: x.id, need: str(x.need, 80).trim(), use: str(x.use, 80).trim() })),
      noswap: [...new Set(list('noswap').filter(x => typeof x === 'string'))], added: +o.added || 0, updated: +o.updated || 0 };
  }
  // Lists in a plan: push adds or replaces by id, pull removes by id. Either takes one or several.
  function applyPlan(rec, ch) {
    const tidy = ch.id === PANTRY ? cleanPantry : cleanPlan, flat = k => k === 'have' || k === 'noswap';
    const r = tidy(Object.assign({}, rec, ch.set)), many = v => [].concat(v);
    for (const [k, v] of Object.entries(ch.push || {})) for (const x of many(v)) { if (!Array.isArray(r[k])) continue; if (flat(k)) r[k].push(x); else { const i = r[k].findIndex(y => y.id === x.id); if (i < 0) r[k].push(x); else r[k][i] = x; } }
    for (const [k, v] of Object.entries(ch.pull || {})) if (Array.isArray(r[k])) r[k] = r[k].filter(x => !many(v).includes(flat(k) ? x : x.id));
    r.added = r.added || ch.at; r.updated = Math.max(r.updated, ch.at); return tidy(r);
  }
  // Make any object read from a file safe to use.
  function clean(o) {
    const r = blank();
    if (!o || typeof o !== 'object') return r;
    if (o.id === PLAN) return cleanPlan(o);
    if (o.id === PANTRY) return cleanPantry(o);
    r.id = String(o.id || '');
    for (const k of TEXT) r[k] = typeof o[k] === 'string' ? o[k] : '';
    const strings = a => Array.isArray(a) ? a.filter(x => typeof x === 'string' && x.trim()) : [];
    r.photos = [...new Set(strings(o.photos))];
    // Files from before tags had separate categories, "Family classic" and "Make again": those read as tags.
    r.tags = tidyTags([o.classic && 'Family classic', o.again && 'Make again', ...strings(o.cats), ...strings(o.tags)].filter(Boolean));
    r.cooked = Array.isArray(o.cooked) ? o.cooked.filter(c => c && typeof c.id === 'string' && typeof c.date === 'string').map(c => ({ id: c.id, date: c.date, note: String(c.note || '') })) : [];
    r.rating = Math.max(0, Math.min(5, Math.round(+o.rating || 0)));
    for (const k of ['removedAt', 'added', 'updated']) r[k] = +o[k] || 0;
    return r;
  }
  const tidyTag = t => String(t).replace(/["#,]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
  // "dessert" and "Dessert" are one tag; the first spelling wins.
  function tidyTags(a) { const m = new Map(); for (const t of a.map(tidyTag)) if (t && !m.has(fold(t))) m.set(fold(t), t); return [...m.values()]; }
  // The spelling already in use, if this tag exists.
  const sameTag = (t, known) => { t = tidyTag(t); return known.find(k => fold(k) === fold(t)) || t; };
  function newId(title) {
    const slug = String(title || 'recipe').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'recipe';
    return slug + '-' + Math.random().toString(36).slice(2, 8).padEnd(6, '0');
  }
  const goodId = id => /^[a-z0-9-]{3,60}$/.test(id);
  const goodPhoto = n => /^[a-z0-9-]+\.jpg$/.test(n);

  // A change is { id, at, set: {field: value}, push: {cooked|photos|tags: item}, pull: {cooked: id | photos: name | tags: name} }.
  // Changes are applied on top of the newest copy, so edits to different fields on two devices both survive.
  function apply(rec, ch) {
    if (ch.id === PLAN || ch.id === PANTRY) return applyPlan(rec, ch);
    const r = clean(Object.assign({}, rec ? clean(rec) : {}, ch.set || {}, { id: ch.id }));   // clean first, so old categories can't come back over new tags
    for (const [k, v] of Object.entries(ch.push || {})) {
      if (k === 'cooked' && !r.cooked.some(c => c.id === v.id)) r.cooked.push(v);
      if (k === 'photos' && !r.photos.includes(v)) r.photos.push(v);
      if (k === 'tags') r.tags = tidyTags([...r.tags, v]);
    }
    for (const [k, v] of Object.entries(ch.pull || {})) {
      if (k === 'cooked') r.cooked = r.cooked.filter(c => c.id !== v);
      if (k === 'photos') r.photos = r.photos.filter(n => n !== v);
      if (k === 'tags') r.tags = r.tags.filter(t => fold(t) !== fold(v));
    }
    r.cooked.sort((a, b) => b.date.localeCompare(a.date));
    if (!r.added) r.added = ch.at;
    r.updated = Math.max(r.updated, ch.at);
    return r;
  }

  // 'in' = in the box, 'deleted' = in Recently deleted, 'expired' = its time there is up and the Mac app clears it out.
  const status = (r, now) => !r.removedAt ? 'in' : now - r.removedAt < KEEP_DAYS * DAY ? 'deleted' : 'expired';
  const daysLeft = (r, now) => Math.max(1, Math.ceil((r.removedAt + KEEP_DAYS * DAY - now) / DAY));
  const lastCooked = r => r.cooked.reduce((m, c) => c.date > m ? c.date : m, '');

  const fold = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’‘]/g, "'");
  // Every word must appear somewhere; a #tag must match a tag. Title hits sort first.
  function search(list, q) {
    const tags = []; const rest = String(q).replace(/#"([^"]+)"/g, (_, t) => { tags.push(fold(t)); return ' '; });
    const words = fold(rest).split(/\s+/).filter(Boolean);
    if (!words.length && !tags.length) return list;
    const out = [];
    for (const r of list) {
      if (!tags.every(t => r.tags.some(x => fold(x) === t))) continue;
      const title = fold(r.title);
      const all = fold([r.title, r.source, r.tags.join(' '), r.ingredients, r.steps, r.notes].join('\n'));
      if (!words.every(w => all.includes(w))) continue;
      out.push([words.every(w => title.includes(w)) ? 0 : words.some(w => fold(r.ingredients).includes(w)) ? 1 : 2, r]);
    }
    return out.sort((a, b) => a[0] - b[0]).map(x => x[1]);
  }
  const byTitle = (a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base', numeric: true });
  const SORTS = {
    name: byTitle,
    rating: (a, b) => b.rating - a.rating || byTitle(a, b),
    added: (a, b) => b.added - a.added || byTitle(a, b),
    longest: (a, b) => lastCooked(a).localeCompare(lastCooked(b)) || byTitle(a, b),   // never made, then longest ago
  };

  // Split pasted text into title, ingredients, steps and notes. A best guess, always shown in the form before saving.
  const AMOUNT = /^\s*(?:[-*•#]\s*)?(?:[\d¼-¾⅐-⅞]|(?:a|an|one|two|three|half|pinch|dash|salt|pepper|juice of|zest of|several|handful)\b)/i;
  function parse(text) {
    const lines = String(text).replace(/\r/g, '').split('\n').map(l => l.replace(/ /g, ' ').trim());
    const out = { title: '', ingredients: '', steps: '', notes: '', servings: '' };
    const ing = [], steps = [], notes = [];
    let part = '', i = 0;
    while (i < lines.length && !lines[i]) i++;
    if (i < lines.length && !AMOUNT.test(lines[i]) || /^\d+[- ]?(minute|step|ingredient|layer)/i.test(lines[i] || '')) out.title = lines[i++] || '';
    for (; i < lines.length; i++) {
      const l = lines[i]; let m;
      if ((m = /^(?:serves|servings?|yields?|makes)\b[:\s]*(.+)$/i.exec(l)) && l.length < 50 && !out.servings) { out.servings = m[1].replace(/\.$/, ''); continue; }
      if (/^ingredients?\s*:?$/i.test(l)) { part = 'ing'; continue; }
      if ((m = /^(?:directions?|instructions?|method|steps|preparation|preparation instructions)\s*(?::\s*(.*))?$/i.exec(l))) { part = 'steps'; if (m[1]) steps.push(m[1]); continue; }
      if ((m = /^(?:notes?|tips?)\s*(?::\s*(.*))?$/i.exec(l))) { part = 'notes'; if (m[1]) notes.push(m[1]); continue; }
      if (part === 'notes') { notes.push(l); continue; }
      if (part === 'steps') { steps.push(l); continue; }
      const sentence = l.length > 75 || (/[.!]$/.test(l) && l.split(' ').length > 6 && !AMOUNT.test(l)) || /^(?:step\s*)?\d+[.)]\s+[A-Z]/.test(l);
      if (l && sentence) { part = 'steps'; steps.push(l); } else ing.push(l);
    }
    const tidy = a => a.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    out.ingredients = tidy(ing.map(l => l.replace(/^[-*•]\s*/, '')));
    out.steps = tidy(steps.map(l => l.replace(/^(?:step\s*)?\d+[.)]\s+/i, '')));
    out.notes = tidy(notes);
    return out;
  }

  const api = { PLAN, PANTRY, WEEK, PINNED, STARTERS, KEEP_DAYS, DAY, blank, clean, newId, goodId, goodPhoto, apply, status, daysLeft, tidyTag, sameTag, fold, lastCooked, search, SORTS, parse };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Model = api;
})(typeof self !== 'undefined' ? self : this);
