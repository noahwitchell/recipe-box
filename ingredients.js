// The ingredient rows in the recipe form: amount, unit, ingredient. Recipes still store plain lines, and a row nobody touches keeps its line exactly as it was.
'use strict';
const UNIT_GROUPS = [['Spoons and cups', ['tsp', 'tbsp', 'cup']], ['Weight', ['oz', 'lb', 'g', 'kg']], ['Liquid', ['fl oz', 'pint', 'quart', 'gallon', 'ml', 'liter']],
  ['Packages', ['can', 'jar', 'bottle', 'box', 'bag', 'package', 'carton', 'container', 'tub']], ['Pieces', ['clove', 'slice', 'stick', 'bunch', 'head', 'heart', 'bulb', 'loaf', 'pod']], ['A little', ['pinch', 'dash', 'handful']]];
const UNIT_OPTIONS = '<option value="">no unit</option>' + UNIT_GROUPS.map(([g, us]) => `<optgroup label="${g}">${us.map(u => `<option>${u}</option>`).join('')}</optgroup>`).join('');
const PRESETS = [['1', '2', '3', '4', '5', '6', '8', '12'], ['⅛', '¼', '⅓', '½', '⅔', '¾']];

function ingredientRows(root) {
  root.innerHTML = `<div class="irows"></div><div class="iadd"><button type="button" data-i="add">+ Add ingredient</button><button type="button" data-i="head">+ Add another part, like a sauce or glaze</button></div>`;
  const list = root.querySelector('.irows'), bar = document.createElement('div'); bar.className = 'presets';
  bar.innerHTML = PRESETS.map(g => `<div>${g.map(n => `<button type="button" tabindex="-1" data-n="${n}">${n}</button>`).join('')}</div>`).join('') + '<button type="button" tabindex="-1" class="parthere" data-i="parthere">↑ Start a new part here</button>';
  bar.onmousedown = e => e.preventDefault();                   // keeps the cursor in the amount box
  const rows = () => [...list.children], part = (row, c) => row.querySelector('.' + c);
  const values = row => part(row, 'hd') ? { head: part(row, 'hd').value } : { amount: part(row, 'amt').value, unit: part(row, 'unit').value, name: part(row, 'nm').value };
  const grow = t => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; };
  function make(v, raw = '') {
    const row = document.createElement('div'), head = 'head' in v; row.className = 'irow' + (head ? ' ihead' : '');
    row.innerHTML = `<button type="button" class="grip" tabindex="-1" aria-label="Move. Drag, or use the up and down arrow keys" title="Drag to move">⠿</button>` + (head
      ? '<input class="hd" maxlength="56" placeholder="Name this part, like Glaze" autocomplete="off" enterkeyhint="next" aria-label="Name of this part">'
      : `<input class="amt" placeholder="Amount" autocomplete="off" aria-label="Amount"><select class="unit" aria-label="Unit">${UNIT_OPTIONS}</select><textarea class="nm" rows="1" placeholder="Ingredient" autocomplete="off" enterkeyhint="next" aria-label="Ingredient"></textarea>`)
      + '<button type="button" class="x" data-i="remove" aria-label="Remove this line" title="Remove">×</button>';
    set(row, v); row.raw = raw; row.was = JSON.stringify(values(row)); return row;
  }
  function set(row, v) { if ('head' in v) part(row, 'hd').value = v.head; else { part(row, 'amt').value = v.amount; part(row, 'unit').value = v.unit; part(row, 'nm').value = v.name; } }
  const lineOf = row => row.raw && JSON.stringify(values(row)) === row.was ? row.raw : Shopping.join(values(row));
  const fromText = t => t.split('\n').map(l => l.trim()).filter(Boolean).map(l => make(Shopping.split(l), l));
  function add(v, after) { const row = make(v); after ? after.after(row) : list.append(row); part(row, 'head' in v ? 'hd' : 'amt').focus(); row.scrollIntoView({ block: 'nearest' }); return row; }
  // A new part starts above the given row, or at the end. Ingredients at the top with no heading get one to name; left empty, it isn't saved.
  function newPart(before) {
    const last = rows().pop(); if (!before && last && !lineOf(last)) { if (part(last, 'hd')) return part(last, 'hd').focus(); last.remove(); }
    const top = rows()[0]; if (top && top !== before && !part(top, 'hd')) { const h = make({ head: '' }); part(h, 'hd').placeholder = 'Name this part, like Sheet pan'; top.before(h); }
    const row = make({ head: '' }); before ? before.before(row) : list.append(row, make(blank())); part(row, 'hd').focus(); row.scrollIntoView({ block: 'nearest' });
  }
  const blank = () => ({ amount: '', unit: '', name: '' });

  root.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const row = b.closest('.irow');
    if (b.dataset.n) { const a = part(row, 'amt'); a.value = Shopping.tap(a.value, b.dataset.n); }
    else if (b.dataset.i === 'add') { const last = rows().pop(); last && !lineOf(last) && !part(last, 'hd') ? part(last, 'amt').focus() : add(blank()); }
    else if (b.dataset.i === 'head') newPart();
    else if (b.dataset.i === 'parthere') newPart(row);
    else if (b.dataset.i === 'remove') row.remove();
  };
  root.addEventListener('focusin', e => { const row = e.target.closest('.irow'); if (e.target.matches('.hd')) bar.remove(); if (!row || !e.target.matches('.amt, .nm')) return;
    bar.classList.toggle('slim', !e.target.matches('.amt')); const up = row.previousElementSibling; bar.lastChild.hidden = !up || !!part(up, 'hd'); row.append(bar); });
  root.addEventListener('input', e => { const row = e.target.closest('.irow'); if (row) row.classList.remove('check'); if (e.target.matches('.nm')) grow(e.target); });
  // Someone who types "2 cups flour" in the ingredient box gets it sorted into the three boxes.
  root.addEventListener('change', e => {
    if (!e.target.matches('.nm')) return; const row = e.target.closest('.irow'), v = values(row);
    if (!v.amount && !v.unit && v.name.trim()) { const s = Shopping.split(v.name); if (!('head' in s)) set(row, s); }
  });
  // Pasting several lines makes several rows.
  root.addEventListener('paste', e => {
    if (!e.target.matches('.nm, .amt')) return; const t = e.clipboardData.getData('text/plain'); if (!/\S\s*\n\s*\S/.test(t)) return;
    e.preventDefault(); const row = e.target.closest('.irow'), made = fromText(t.replace(/^[ \t]*[-•*][ \t]+/gm, '')); row.after(...made); if (!lineOf(row)) row.remove(); api.fit();
  });
  root.addEventListener('keydown', e => {
    const row = e.target.closest('.irow'); if (!row) return;
    if (e.key === 'Enter' && !e.isComposing && e.target.matches('.amt, .nm, .hd')) {
      e.preventDefault(); if (e.target.matches('.amt')) return part(row, 'nm').focus();
      if (!lineOf(row)) return; const next = row.nextElementSibling;
      next && !lineOf(next) && part(next, 'amt') ? part(next, 'amt').focus() : add(blank(), row);
    }
    if (e.target.matches('.grip') && /^Arrow(Up|Down)$/.test(e.key)) { e.preventDefault(); shift(row, e.key === 'ArrowUp' ? -1 : 1); }
  });
  // The neighbor moves, never the dragged row: taking a row off the page mid-drag would drop it.
  function shift(row, by) { const o = by < 0 ? row.previousElementSibling : row.nextElementSibling; if (!o) return false; by < 0 ? row.after(o) : row.before(o); return true; }
  list.addEventListener('pointerdown', e => {
    const g = e.target.closest('.grip'); if (!g || e.button) return; e.preventDefault(); const row = g.closest('.irow'), box = root.closest('.body'); row.classList.add('moving'); const off = new AbortController(), until = { signal: off.signal }; try { g.setPointerCapture(e.pointerId); } catch { }
    document.addEventListener('pointermove', m => {
      const edge = box && box.getBoundingClientRect(); if (edge) { if (m.clientY < edge.top + 40) box.scrollTop -= 12; if (m.clientY > edge.bottom - 40) box.scrollTop += 12; }
      for (let o; (o = row.previousElementSibling) && m.clientY < o.getBoundingClientRect().top + o.offsetHeight / 2;) shift(row, -1);
      for (let o; (o = row.nextElementSibling) && m.clientY > o.getBoundingClientRect().top + o.offsetHeight / 2;) shift(row, 1);
    }, until);
    for (const t of ['pointerup', 'pointercancel']) document.addEventListener(t, () => { off.abort(); row.classList.remove('moving'); }, until);
  });
  const api = {
    get value() { return rows().map(lineOf).filter(Boolean).join('\n'); },
    set value(t) { list.replaceChildren(...fromText(t)); if (!list.children.length) list.append(make(blank())); api.fit(); },
    fit() { root.querySelectorAll('.nm').forEach(grow); },
    // Outlines the rows whose lines look misread; fixing one clears it.
    mark(lines) { rows().forEach(r => r.classList.toggle('check', !!r.raw && lines.includes(r.raw))); },
    // The first row with an amount or unit but no ingredient, if any.
    unfinished() { const row = rows().find(r => { const v = values(r); return !('head' in v) && !v.name.trim() && (v.amount.trim() || v.unit); }); if (row) { part(row, 'nm').focus(); row.scrollIntoView({ block: 'center' }); } return row && lineOf(row); },
  };
  return api;
}
