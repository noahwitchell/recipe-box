// Recipe Box: the rules shared by the Mac app, the phone app and the tools. No screen or disk code in here.
(function (root) {
  'use strict';

  const CATEGORIES = ['Breakfast', 'Lunch', 'Dinner', 'Soups', 'Salads', 'Sides', 'Appetizers & Snacks', 'Baked Goods', 'Dessert', 'Sauces & Canning', 'Drinks'];
  const DUD_DAYS = 60;                       // a dud leaves the box this many days after it was marked
  const DAY = 86400000;

  const TEXT = ['title', 'source', 'url', 'servings', 'time', 'ingredients', 'steps', 'notes'];
  function blank() {
    return { id: '', title: '', cats: [], tags: [], source: '', url: '', servings: '', time: '', ingredients: '', steps: '', notes: '',
      rating: 0, again: false, classic: false, dudAt: 0, removedAt: 0, photos: [], cooked: [], added: 0, updated: 0 };
  }
  // Make any object read from a file safe to use.
  function clean(o) {
    const r = blank();
    if (!o || typeof o !== 'object') return r;
    r.id = String(o.id || '');
    for (const k of TEXT) r[k] = typeof o[k] === 'string' ? o[k] : '';
    for (const k of ['cats', 'tags', 'photos']) r[k] = Array.isArray(o[k]) ? [...new Set(o[k].filter(x => typeof x === 'string' && x.trim()))] : [];
    r.cooked = Array.isArray(o.cooked) ? o.cooked.filter(c => c && typeof c.id === 'string' && typeof c.date === 'string').map(c => ({ id: c.id, date: c.date, note: String(c.note || '') })) : [];
    r.rating = Math.max(0, Math.min(5, Math.round(+o.rating || 0)));
    r.again = !!o.again; r.classic = !!o.classic;
    for (const k of ['dudAt', 'removedAt', 'added', 'updated']) r[k] = +o[k] || 0;
    return r;
  }
  function newId(title) {
    const slug = String(title || 'recipe').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'recipe';
    return slug + '-' + Math.random().toString(36).slice(2, 8).padEnd(6, '0');
  }
  const goodId = id => /^[a-z0-9-]{3,60}$/.test(id);
  const goodPhoto = n => /^[a-z0-9-]+\.jpg$/.test(n);

  // A change is { id, at, set: {field: value}, push: {cooked|photos: item}, pull: {cooked: id | photos: name} }.
  // Changes are applied on top of the newest copy, so edits to different fields on two devices both survive.
  function apply(rec, ch) {
    const r = clean(Object.assign({}, rec, ch.set || {}, { id: ch.id }));
    for (const [k, v] of Object.entries(ch.push || {})) {
      if (k === 'cooked' && !r.cooked.some(c => c.id === v.id)) r.cooked.push(v);
      if (k === 'photos' && !r.photos.includes(v)) r.photos.push(v);
    }
    for (const [k, v] of Object.entries(ch.pull || {})) {
      if (k === 'cooked') r.cooked = r.cooked.filter(c => c.id !== v);
      if (k === 'photos') r.photos = r.photos.filter(n => n !== v);
    }
    r.cooked.sort((a, b) => b.date.localeCompare(a.date));
    if (!r.added) r.added = ch.at;
    r.updated = Math.max(r.updated, ch.at);
    return r;
  }

  // 'in' = in the box, 'dud' = waiting to leave, 'gone' = left the box (still restorable). Family classics never leave by being a dud.
  function status(r, now) {
    if (r.removedAt) return 'gone';
    if (r.dudAt && !r.classic) return now - r.dudAt >= DUD_DAYS * DAY ? 'gone' : 'dud';
    return 'in';
  }
  const dudDaysLeft = (r, now) => Math.max(1, Math.ceil((r.dudAt + DUD_DAYS * DAY - now) / DAY));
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
      const all = fold([r.title, r.source, r.cats.join(' '), r.tags.join(' '), r.ingredients, r.steps, r.notes].join('\n'));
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

  const api = { CATEGORIES, DUD_DAYS, DAY, blank, clean, newId, goodId, goodPhoto, apply, status, dudDaysLeft, lastCooked, search, SORTS, parse };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Model = api;
})(typeof self !== 'undefined' ? self : this);
