// The pantry's thinking: what an ingredient line is, whether the pantry has it, what could stand in for it, and which recipes are within reach.
// No screen code here. Needs shopping.js (Shopping) and swaps.js (Swaps).
(function (root) {
  'use strict';
  const S = root.Shopping || require('./shopping'), SW = root.Swaps || require('./swaps');
  const fold = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’‘]/g, "'");
  const one = w => /(?:ss|us|is)$/.test(w) || w.length < 4 ? w : /ies$/.test(w) && w.length > 5 ? w.slice(0, -3) + 'y' : /(?:oes|ches|shes|xes)$/.test(w) ? w.slice(0, -2) : /ves$/.test(w) && !/(?:olive|chive|clove)s$/.test(w) ? w.slice(0, -3) + 'f' : w.replace(/s$/, '');

  // Words that say how much, how cut or how good, never what it is.
  const NOISE = new Set(('a an the of and for to or into in with your plus about each some large small medium big extra jumbo ripe lean boneless skinless bone-in skin-on organic raw cooked uncooked prepared homemade store-bought good quality ' +
    'chopped minced diced sliced grated shredded crumbled cubed halved quartered peeled seeded pitted trimmed rinsed drained washed packed sifted softened melted beaten divided thawed frozen chilled cold warm room temperature ' +
    'finely coarsely thinly roughly freshly lightly firmly heaping level link piece strip sprig stalk rib ear leaf sheet stick can jar package bag box bottle carton container tub bunch head heart bulb loaf pod cup smoky thick-cut center-cut cutlet tablespoon teaspoon pound ounce ' +
    'plain regular pure natural real unsalted salted kosher table sea fine coarse optional garnish serving taste needed more stuffing').split(' '));
  // Words that change what it is: "coconut milk" is not milk, and "sweet potato" is not a potato.
  const DIFF = new Set('tapioca potato arrowroot rye buckwheat semolina chickpea corn sour peanut coconut almond soy oat rice brown powdered confectioner sweetened unsweetened condensed evaporated baking ice sweet green ground hot chili cream butter evaporated cottage cake self-rising instant smoked dark white red yellow black'.split(' '));
  // Different names for one thing.
  const ALIAS = [[/ whole (?!wheat|milk|grain)/, ' '], [/ condensed (?=cream)/, ' '], [/ old[- ]fashioned oats?/, ' rolled oats'], [/ quick[- ]cooking (?:rolled )?oats?/, ' quick oats'], [/ eggs? (?:yolks?|whites?)/, ' eggs'], [/ garbanzo beans?/, ' chickpeas'],
    [/ scallions?/, ' green onions'], [/ cayenne pepper/, ' cayenne'], [/ crushed red pepper/, ' red pepper'], [/ semi-sweet/, ' semisweet'], [/ confectioners'? sugar/, ' powdered sugar'], [/ all[- ]purpose flour/, ' flour'], [/ hamburger( meat)?(?= )/, ' ground beef'], [/ cider vinegar/, ' apple cider vinegar'], [/ apple apple/, ' apple']];
  // Never worth checking the pantry for.
  const STAPLES = new Set(['salt', 'black pepper', 'pepper', 'water', 'ice', 'cooking spray', 'nonstick cooking spray', 'oil', 'vegetable oil', 'olive oil', 'canola oil', 'salt and pepper', 'salt and black pepper']);
  // Things counted one by one in the pantry, so a recipe can take some away.
  const COUNTED = /^(?:|can|jar|package|carton|container|tub|bag|box|bottle|bunch|head|heart|bulb|loaf|stick|slice|pod)$/;

  // "2 large sweet potatoes, washed and diced" -> the names it could be, as { key, hard: [words], soft: [words] }.
  function sense(name) {
    let s = fold(name).replace(/\([^)]*\)?/g, ' ').replace(/\*/g, '').split(/,|;| - | – /)[0];
    s = s.replace(/\bsalt (?:and|&) (?:black )?pepper\b/, 'salt');
    const options = s.split(/ or | and\/or |\//).map(x => x.replace(/[^a-z0-9' -]/g, ' ').replace(/(^|\s)-+|-+(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
    // "white or yellow cake mix": the words after the last option's first word belong to every option
    const tail = options.length > 1 ? options[options.length - 1].split(' ').slice(1).join(' ') : '';
    return options.map((o, i) => {
      if (tail && i < options.length - 1 && o.split(' ').length === 1) o += ' ' + tail;
      o = ALIAS.reduce((t, [re, to]) => t.replace(re, to), ' ' + o + ' ').trim();
      const words = o.split(' ').map(one).filter(w => w && !NOISE.has(w) && !/^\d/.test(w));
      const soft = words.filter(w => w === 'fresh' || w === 'dried'), hard = words.filter(w => w !== 'fresh' && w !== 'dried');
      let key = S.keyOf(hard.join(' ')) || hard.join(' '); if (/^dried /.test(key)) key = key.slice(6);   // the shopping list files "thyme" as dried; here fresh or dried is its own word
      key = key.replace(/^(?!(?:cream|cottage|goat|string|blue|swiss|american)\b)(.+) cheese$/, '$1');     // "cheddar cheese" = "cheddar", but "cream cheese" stays
      return { key, hard: key.split(' ').map(one), soft };
    }).filter(x => x.key);
  }
  // How sure a recipe ingredient and a pantry item are the same thing: 'yes', 'close' or ''.
  function same(r, p) {
    const R = r.hard, P = p.hard, head = a => a[a.length - 1], soft = r.soft.join() === p.soft.join() || !r.soft.length || !p.soft.length;
    if (r.key === p.key) return soft ? 'yes' : 'close';
    if (head(R) !== head(P)) return '';
    const inP = R.every(w => P.includes(w)), inR = P.every(w => R.includes(w));
    if (inP) { const extra = P.filter(w => !R.includes(w)); return extra.some(w => DIFF.has(w)) ? '' : soft ? 'yes' : 'close'; }
    if (inR) { const extra = R.filter(w => !P.includes(w)); return extra.some(w => DIFF.has(w)) ? '' : 'close'; }
    return '';
  }
  const has = it => it.state !== 'out' && !(it.count === 0);
  // The best pantry item for a recipe ingredient: { item, sure } or null.
  function find(items, name) {
    let best = null; const want = sense(name);
    for (const it of items) for (const w of want) for (const p of sense(it.name)) {
      const how = same(w, p); if (!how) continue;
      const score = (how === 'yes' ? 2 : 1) + (has(it) ? 4 : 0);
      if (!best || score > best.score) best = { item: it, sure: how === 'yes', score };
    }
    return best;
  }

  // One amount in a recipe line, for counting down and for working out a swap's amount.
  function amountOf(line) { const it = S.read(line)[0]; return it && it.lo ? { n: it.hi || it.lo, unit: it.unit } : null; }
  const SPOON = { tsp: 1, tbsp: 3, cup: 48 };
  function say(n, unit) {
    if (SPOON[unit]) { const t = n * SPOON[unit]; unit = t >= 12 ? 'cup' : t >= 3 ? 'tbsp' : 'tsp'; n = t / SPOON[unit]; }
    n = Math.round(n * 8) / 8 || 0.125; const many = n > 1, plural = { cup: 'cups', clove: 'cloves', can: 'cans' };
    return S.show(n) + (unit ? ' ' + (many && plural[unit] || unit) : '');
  }

  const isBaking = r => r.tags.some(t => /^(?:baked goods|dessert|frosting|birthday)$/i.test(t));
  const isOptional = line => /\boptional\b|\bfor (?:garnish|serving)\b|\bif desired\b/i.test(line);

  // Every ingredient line of a recipe, with what the pantry says about it.
  // state: have | low | close | short | swap | missing | staple | skip
  function check(recipe, pantry) {
    const items = pantry.items, out = [], baking = isBaking(recipe);
    recipe.ingredients.split('\n').map(l => l.trim()).filter(Boolean).forEach((line, idx) => {
      if (S.isHead(line)) return out.push({ line, idx, state: 'head' });
      const reads = S.read(line); if (!reads.length) return out.push({ line, idx, state: 'skip' });
      for (const read of reads) {                                // "½ tsp salt + 1 tsp sugar" is two things
        if (S.WATER.test(read.key)) { out.push({ line, idx, state: 'skip' }); continue; }
        const typed = reads.length > 1 ? '' : S.split(line).name, name = read.name.replace(/ \(optional\)$/, ''), look = /^(?:fresh |grated )?(?:juice|zest|peel) of\b/i.test(typed) || !typed ? name : typed, f = find(items, look);
        const amount = reads.length > 1 ? (read.lo ? { n: read.hi || read.lo, unit: read.unit } : null) : amountOf(line), staple = sense(look).some(x => STAPLES.has(x.key)), e = { line, idx, name, amount, item: f && f.item };
        if (f && has(f.item)) {
          const it = f.item; e.state = !f.sure ? 'close' : it.state === 'low' ? 'low' : 'have';
          if (it.count != null && amount && COUNTED.test(amount.unit) && (it.unit || '') === amount.unit && amount.n > it.count) e.state = 'short';
        } else if (staple) e.state = 'staple';
        else if (isOptional(line)) e.state = 'skip';
        else { const sw = swapFor(recipe, look, amount, pantry, baking); e.state = sw ? 'swap' : 'missing'; if (sw) e.swap = sw; }
        out.push(e);
      }
    });
    return out;
  }
  // What could stand in for an ingredient the pantry doesn't have. The family's own swaps come first.
  function swapFor(recipe, name, a, pantry, baking) {
    const want = sense(name), no = pantry.noswap || [];
    const fits = need => sense(need).some(n => want.some(w => same(w, n) === 'yes'));
    const all = [...(pantry.swaps || []).map(x => ({ need: x.need, use: [x.use], level: 'family' })), ...SW.LIST];
    let best = null;
    for (const s of all) {
      if (!fits(s.need) || (baking && s.bake === 'never')) continue;
      const found = s.use.map(u => find(pantry.items, u)), ok = found.every(f => f && f.sure && has(f.item));
      if (!ok || no.includes(recipe.id + '|' + sense(name)[0].key)) continue;
      const rank = { family: 0, good: 1, close: 2, pinch: 3 }[s.level];
      if (best && best.rank <= rank) continue;
      let amount = '';
      if (a && s.times) amount = say(a.n * s.times, s.unit || a.unit);
      best = { rank, need: sense(name)[0].key, use: s.use.map((u, i) => found[i].item.name), level: s.level, note: s.note || '', amount, risky: baking && s.bake === 'risky' };
    }
    return best;
  }
  // How a recipe stands: { lines, missing: [..], swaps: [..], low: [..], close: [..] } and a group to list it under.
  function standing(recipe, pantry) {
    const lines = check(recipe, pantry), pick = st => lines.filter(l => l.state === st);
    const missing = [...pick('missing'), ...pick('short')], swaps = pick('swap'), low = pick('low'), close = pick('close');
    const real = lines.filter(l => !/^(?:head|skip|staple)$/.test(l.state)).length;
    const group = !real ? '' : missing.length ? (missing.length <= 2 ? 'missing' + missing.length : '') : swaps.length ? 'swap' : 'ready';
    return { lines, missing, swaps, low, close, group, real };
  }

  // A line typed into the pantry -> { name, key, count, unit }. "2 cans black beans" is counted; "olive oil" isn't.
  function item(text) {
    const r = S.read(text)[0]; if (!r) return null;
    const typed = S.split(text), name = ('head' in typed ? '' : typed.name.replace(/[.,;\s]+$/, '')) || r.name.replace(/ \(optional\)$/, ''), counted = r.lo && COUNTED.test(r.unit);
    return { name, key: (sense(name)[0] || { key: S.keyOf(name) }).key, count: counted ? r.hi || r.lo : null, unit: counted ? r.unit : '' };
  }
  // The pantry item already standing for this one, if any.
  const twin = (items, key) => items.find(it => it.key === key || sense(it.name).some(p => p.key === key));

  const api = { sense, same, find, check, standing, swapFor, item, twin, amountOf, say, has, isBaking, STAPLES, COUNTED };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Pantry = api;
})(typeof self !== 'undefined' ? self : this);
