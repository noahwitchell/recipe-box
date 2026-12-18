// Turns the ingredient lines of the planned meals into one shopping list. When it isn't sure two things are the same, it lists both.
(function (root) {
  'use strict';
  const FR = { '¼': 1 / 4, '½': 1 / 2, '¾': 3 / 4, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 1 / 8, '⅜': 3 / 8, '⅝': 5 / 8, '⅞': 7 / 8 }, F = '[¼½¾⅓⅔⅛⅜⅝⅞]';
  const N = `(?:\\d+[\\s-]+\\d+/\\d+|\\d+/\\d+|\\d+[\\s-]*${F}|${F}|\\d*\\.\\d+|\\d+)`;
  const AMOUNT = new RegExp(`^(${N})(?:\\s*(?:-|–|to)\\s*(${N}))?\\s*`);
  function num(s) {
    let m;
    if ((m = new RegExp(`^(\\d*)[\\s-]*(${F})$`).exec(s))) return (+m[1] || 0) + FR[m[2]];
    if ((m = /^(?:(\d+)[\s-]+)?(\d+)\/(\d+)$/.exec(s))) return (+m[1] || 0) + m[2] / m[3];
    return +s;
  }
  // [unit shown for one, unit shown for more, how it's written]. T and t differ, so those two are checked first.
  const UNITS = [['tbsp', 'tbsp', /^(?:T(?!-)|[Tt]bsps?|TBSP|tbs|[Tt]ablespoons?)\b\.?/], ['tsp', 'tsp', /^(?:t|[Tt]sps?|[Tt]easpoons?)\b\.?/], ['cup', 'cups', /^(?:c|cups?)\b\.?/i], ['fl oz', 'fl oz', /^fl\.? ?oz\b\.?/i], ['oz', 'oz', /^(?:oz|ounces?)\b\.?/i],
    ['lb', 'lb', /^(?:lbs?|pounds?)\b\.?/i], ['ml', 'ml', /^ml\b/i], ['g', 'g', /^(?:g|grams?)\b/i], ['pint', 'pints', /^pints?\b/i], ['quart', 'quarts', /^(?:qts?|quarts?)\b\.?/i], ['gallon', 'gallons', /^gallons?\b/i], ['liter', 'liters', /^(?:liters?|litres?)\b/i], ['kg', 'kg', /^(?:kg|kilos?|kilograms?)\b/i],
    ['can', 'cans', /^cans?\b/i], ['jar', 'jars', /^jars?\b/i], ['package', 'packages', /^(?:pkgs?|packages?)\b\.?/i], ['carton', 'cartons', /^cartons?\b/i], ['container', 'containers', /^containers?\b/i], ['tub', 'tubs', /^tubs?\b/i], ['bag', 'bags', /^bags?\b/i], ['box', 'boxes', /^box(?:es)?\b/i], ['bottle', 'bottles', /^bottles?\b/i],
    ['bunch', 'bunches', /^bunch(?:es)?\b/i], ['head', 'heads', /^heads?\b/i], ['heart', 'hearts', /^hearts?\b/i], ['bulb', 'bulbs', /^bulbs?\b/i], ['loaf', 'loaves', /^(?:loaf|loaves)\b/i], ['stick', 'sticks', /^sticks?\b/i], ['slice', 'slices', /^slices?\b/i],
    ['pinch', 'pinches', /^pinch(?:es)?\b/i], ['dash', 'dashes', /^dash(?:es)?\b/i], ['handful', 'handfuls', /^handfuls?\b/i], ['pod', 'pods', /^pods?\b/i], ['clove', 'cloves', /^cloves?\b(?=\s+(?:of\s+)?garlic)/i]];
  const PLURAL = Object.fromEntries(UNITS.map(u => [u[0], u[1]])), BOXED = /^(?:can|jar|package|carton|container|tub|bag|box|bottle)$/;
  const unitOf = s => { for (const [u, , re] of UNITS) { const m = re.exec(s); if (m) return [u, s.slice(m[0].length).replace(/^\s*of\b/i, '').trim()]; } return ['', s]; };

  const PREP = /\b(?:chop|minc|dice|slic|grat|peel|seed|melt|soften|cut|cube|drain|thaw|beaten|crushed|rins|cook|divided|to taste|thicken|left|whole$|toast|ground$|pellets|clean|brown|undiluted|whipped|core|coarse|fine|season|available|garnish|sprinkling|cool|uncook|smash|broken|about|give or take|boiled|drizzling|optional|browned|such as broccoli)/i;
  const LEAD = /^(?:cheap|dashes of|(?:extra[- ])?large|medium|small|heavy(?= (?:pinch|dash))|thin|heaping|ripe|fresh|freshly|finely|coarsely|thinly|firmly|packed|lightly|chopped|minced|grated|shredded|sliced|cubed|diced(?! tomato)|crumbled|softened|melted|cold|warm|sifted|uncooked|each|about|whole(?! (?:wheat|milk|grain)))\s+/i;
  const fold = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’‘]/g, "'");
  const SAME = { 'all purpose flour': 'flour', 'all-purpose flour': 'flour', 'granulated sugar': 'sugar', 'white sugar': 'sugar', 'light brown sugar': 'brown sugar', 'confectioners\' sugar': 'powdered sugar', 'confectioners sugar': 'powdered sugar', vanilla: 'vanilla extract', 'pure vanilla extract': 'vanilla extract',
    pepper: 'black pepper', 'ground black pepper': 'black pepper', evoo: 'olive oil', 'extra virgin olive oil': 'olive oil', 'extra-virgin olive oil': 'olive oil', 'unsalted butter': 'butter', 'ground cinnamon': 'cinnamon', 'ground clove': 'clove', 'ground cumin': 'cumin', 'ground ginger': 'ground ginger', soda: 'baking soda', 'taco seasoning mix': 'taco seasoning', 'wesson oil': 'vegetable oil',
    scallion: 'green onion', parmesan: 'parmesan cheese', mozzarella: 'mozzarella cheese', oregano: 'dried oregano', thyme: 'dried thyme', 'half and half': 'half-and-half', 'sugar-free applesauce': 'applesauce' };
  const one = w => /(?:ss|us|is)$/.test(w) || w.length < 4 ? w : /ies$/.test(w) && w.length > 5 ? w.slice(0, -3) + 'y' : /(?:oes|ches|shes)$/.test(w) ? w.slice(0, -2) : w.replace(/s$/, '');
  function keyOf(name) {
    let k = fold(name).replace(/\(optional\)/, '').replace(/[.*]/g, '').replace(/\s+/g, ' ').trim();
    k = k.replace(/\S+$/, one); return SAME[k] || k;
  }
  const WATER = /^(?:(?:warm|hot|cold|ice|boiling) )?water$/;

  // One written line -> [{ key, name, lo, hi, unit, size }]. lo = 0 means no amount was given.
  function read(line) {
    let s = String(line).replace(/^\s*[-•*]\s*/, '').replace(/\*+$/, '').replace(/\s+/g, ' ').trim(), size = '';
    s = s.replace(/\(([^()]*)\)/g, (_, p) => { const m = new RegExp(`(${N})(?: or \\d+)?\\s*(?:oz|ounces?)\\b`, 'i').exec(p); if (m && !size) size = show(num(m[1])) + ' oz'; return ' '; }).replace(/\s+/g, ' ').replace(/ ,/g, ',').replace(/,( ?,)+/g, ',').trim();
    if (!s || /[:,]$/.test(s) && !/^[\d¼-¾⅐-⅞]/.test(s)) return [];
    const two = s.split(/ \+ /); if (two.length > 1 && s.length < 70 && two.every(p => AMOUNT.test(p))) return two.flatMap(read);
    let m;
    if ((m = new RegExp(`^(?:fresh |grated )?(?:juice|zest|peel) of (${N})(?: (?:to|-) (${N}))? (lemon|lime|orange)s?`, 'i').exec(s))) return [item(m[3], num(m[1]), m[2] ? num(m[2]) : 0, '', '')];
    s = s.replace(/^(?:a|an|one)\s+(?=\S)/i, '1 ').replace(/^(?:several|a few|some)\s+/i, '').replace(/^(pinch|dash|handful)\b/i, '1 $1');
    let lo = 0, hi = 0, unit = '', rest = s;
    if ((m = AMOUNT.exec(s)) && !/^["”]/.test(s.slice(m[0].length))) {
      lo = num(m[1]); hi = m[2] ? num(m[2]) : lo; if (hi < lo) hi = lo; rest = s.slice(m[0].length);
      rest = rest.replace(/^heavy (?=pinch|dash)/i, '').replace(/^(?:large|small|medium) (?=can\b|cloves?\b|loaf\b|head\b|slices\b|bunch\b)/i, '');
      // "1 15 oz can", "28 ounce can", "6 oz pkg"
      const sz = new RegExp(`^(${N})[\\s-]?(?:oz|ounces?)\\b\\.?\\s+(?=(?:cans?|jars?|pkgs?|packages?)\\b)`, 'i').exec(rest), was = unitOf(rest);
      if (sz) { size = show(num(sz[1])) + ' oz'; rest = rest.slice(sz[0].length); }
      else if (was[0] === 'oz' && BOXED.test(unitOf(was[1])[0])) { size = show(lo) + ' oz'; lo = hi = 1; rest = was[1]; }
      [unit, rest] = unitOf(rest);
      rest = rest.replace(new RegExp(`^or ${N}\\s*(?:cups?|tbsp|oz)\\b\\.?\\s*`, 'i'), '');          // "1 stick or 1/2 cup butter"
      if ((m = /^(?:lemon|lime|orange)(?= (?:lemon|lime|orange) (?:zest|juice)$)/i.exec(rest))) return [item(m[0], lo, hi, '', '')];
      if ((m = /^(.*\b)?garlic cloves?\b/i.exec(rest))) { unit = 'clove'; rest = 'garlic' + rest.slice(m[0].length); }
      rest = rest.split(/ [–—-]+ |- (?=about)|;/)[0];
    } else {
      const parts = s.split(/,\s*/); if (parts.length > 1 && parts.every(p => p && p.split(' ').length < 3 && !PREP.test(p))) return parts.flatMap(read);
    }
    const optional = /\boptional\b/i.test(rest), [head, ...tail] = rest.split(/,\s*/);
    let name = head; const extra = tail.join(', '); if (extra && !PREP.test(extra) && !/^i use/i.test(extra)) name += ', ' + extra;
    for (let t; (t = name.replace(LEAD, '')) !== name;) name = t;
    name = name.replace(/ to taste$| plus more\b.*$/i, '').replace(/ (?:softened|melted|divided|minced)$/i, '').replace(/^of /i, '').replace(/[.,\s]+$/, '').trim();
    if (!name) return [];
    return [item(name + (optional ? ' (optional)' : ''), lo, hi, unit, BOXED.test(unit) ? size : '')];
  }
  function item(name, lo, hi, unit, size) { const key = keyOf(name); if (key !== fold(name).replace(/\S+$/, one) && Object.values(SAME).includes(key)) name = key === 'clove' ? 'cloves' : key; name = name[0].toUpperCase() + name.slice(1); return { key, name, lo, hi: hi || lo, unit, size }; }

  function show(n) {
    const w = Math.floor(n + 0.02), f = n - w; if (f < 0.04) return String(w || Math.round(n * 100) / 100);
    const near = Object.entries(FR).find(([, v]) => Math.abs(v - f) < 0.015); return near ? (w || '') + near[0] : String(Math.round(n * 100) / 100);
  }
  const range = (lo, hi, u, size) => (lo === hi ? show(lo) : show(lo) + '–' + show(hi)) + (u ? ' ' + (hi > 1 ? PLURAL[u] : u) : '') + (size ? ` (${size})` : '');
  const up = n => Math.ceil(n * 4 - 0.01) / 4;
  function total(items) {
    const by = new Map();
    for (const i of items) if (i.lo) { const k = i.unit + '|' + i.size, b = by.get(k) || { unit: i.unit, size: i.size, lo: 0, hi: 0 }; b.lo += i.lo; b.hi += i.hi; by.set(k, b); }
    let g = [...by.values()];
    if (g.length > 1) { const real = g.filter(b => !/^(?:dash|pinch)$/.test(b.unit)); if (real.length) g = real; }
    // Spoons and cups, or ounces and pounds, become one amount, rounded up.
    for (const set of [{ tsp: 1, tbsp: 3, cup: 48 }, { oz: 1, lb: 16 }]) {
      const mix = g.filter(b => set[b.unit]); if (mix.length < 2) continue;
      const lo = mix.reduce((t, b) => t + b.lo * set[b.unit], 0), hi = mix.reduce((t, b) => t + b.hi * set[b.unit], 0);
      const u = Object.keys(set).reverse().find(k => hi >= set[k] * (k === 'cup' ? 0.25 : 1));
      g = [...g.filter(b => !mix.includes(b)), { unit: u, size: '', lo: up(lo / set[u]), hi: up(hi / set[u]) }];
    }
    for (const b of g) if (/^(?:tsp|tbsp|cup)$/.test(b.unit)) for (const k of ['lo', 'hi']) if (/\.\d/.test(show(b[k]))) b[k] = up(b[k]);
    return g.map(b => range(b.lo, b.hi, b.unit, b.size)).join(' + ');
  }

  // Where it is in the store. First match wins, so "chicken broth" is pantry and not meat.
  const PLACES = [
    ['Pantry', /\b(?:broth|stock|soup|sauce|paste|puree|powder|vinegar|oil|dressing|vinaigrette|ketchup|mustard|mayonnaise|salsa|jell-?o|pudding|cake mix|mix|peanut butter|extract|seasoning|canned|syrup|honey(?! ham)|yellow cake|saltines|molasses|relish|jam|crackers?|noodles?|pasta|shells|macaroni|rice|beans?|chickpeas?|oats|coconut|raisins?|dried|chocolate|applesauce|evaporated|condensed|diced tomatoes|crushed tomatoes|stewed tomatoes|water chestnuts|juice concentrate|pesto|barley|nori|pineapple juice|coconut milk|pumpkin)\b/i],
    ['Frozen', /\b(?:frozen|ice cream(?! topping)|cool whip|whipped topping|puff pastry|pie shell)\b/i],
    ['Meat and fish', /\b(?:beef|turkey|chicken|pork|ham|bacon|sausage|shrimp|fish|salmon|tilapia|lamb|meat|steak)\b/i],
    ['Dairy and eggs', /\b(?:milk|butter|margarine|cheese|cream|yogurt|eggs?|yolks?|half-and-half|buttermilk|ricotta|mozzarella|parmesan|velveeta|crescent)\b/i],
    ['Spices and baking', /\b(?:salt|black pepper|^pepper|ground red pepper|cayenne|pepper flakes|paprika|cinnamon|nutmeg|cloves?$|allspice|cumin|coriander|cardamom|anise|annatto|oregano|thyme|rosemary|parsley flakes|basil$|spice|poppy seeds?|vanilla|sugar|flour|baking soda|yeast|tartar|starch|garlic powder|granulated garlic|walnuts?|pecans?|almonds?|pine nuts?|nuts?)\b/i],
    ['Bread and bakery', /\b(?:bread|buns?|rolls?|tortillas?|croutons|crumbs|pie crust|loaf)\b/i],
    ['Drinks', /\b(?:wine|beer|rum|cabernet|sauvignon|hops|malt|ale|spring water)\b/i],
    ['Fruit and vegetables', /\b(?:onions?|garlic|potato(?:es)?|tomato(?:es)?|lettuce|peppers?|jalapeno|carrots?|celery|cucumbers?|broccoli|spinach|fennel|daikon|avocados?|avacados?|lemons?|limes?|oranges?|apples?|peaches|plums?|strawberr\w+|blueberr\w+|blackberr\w+|pineapple|rhubarb|cilantro|basil|ginger|squash|veggies|vegetables|zucchini|mushrooms?|cabbage|corn|bananas?|herbs?|parsley|kale)\b/i]];
  const ORDER = ['Fruit and vegetables', 'Meat and fish', 'Dairy and eggs', 'Bread and bakery', 'Pantry', 'Spices and baking', 'Frozen', 'Drinks', 'Everything else'];
  const place = i => i.units.has('can') ? 'Pantry' : /tortilla/i.test(i.name) ? 'Bread and bakery' : /\b(?:orange|apple|grape|cranberry) juice$/i.test(i.name) ? 'Drinks' : /\bpowder$|red pepper$/i.test(i.name) ? 'Spices and baking' : (PLACES.find(([, re]) => re.test(i.name)) || ['Everything else'])[0];

  // meals: [{ id, times, recipe }], extras: [{ id, text }], have: ids already ticked. An item added by a later meal shows up again even if it was ticked for an earlier one.
  function build(meals, extras, have) {
    const got = new Set(have), open = new Map(), done = new Map();
    const put = (id, it, from, extra) => {
      const tick = id + '|' + it.key, m = got.has(tick) ? done : open; let r = m.get(it.key);
      if (!r) m.set(it.key, r = { key: it.key, name: it.name, items: [], from: [], ids: [], units: new Set(), extra: '' });
      r.items.push(it); r.units.add(it.unit); if (from && !r.from.includes(from)) r.from.push(from); if (!r.ids.includes(tick)) r.ids.push(tick); if (extra) r.extra = extra;
      if (!it.unit && it.hi > 1 && it.name.length > r.name.length && keyOf(it.name) === keyOf(r.name)) r.name = it.name;
    };
    for (const m of meals) for (const line of m.recipe.ingredients.split('\n')) for (const it of read(line)) if (!WATER.test(it.key)) put(m.id, Object.assign({}, it, { lo: it.lo * m.times, hi: it.hi * m.times }), m.recipe.title);
    for (const x of extras) for (const it of read(x.text).slice(0, 1)) put(x.id, it, '', x.id);
    const rows = m => [...m.values()].map(r => Object.assign(r, { amount: total(r.items), place: place(r) })).sort((a, b) => a.name.localeCompare(b.name));
    const list = rows(open);
    return { groups: ORDER.map(p => [p, list.filter(r => r.place === p)]).filter(g => g[1].length), open: list, done: rows(done) };
  }
  const text = l => l.groups.map(([p, rs]) => p + '\n' + rs.map(r => '- ' + r.name + (r.amount ? ', ' + r.amount : '')).join('\n')).join('\n\n');

  // For the recipe form: one written line <-> { head } or { amount, unit, name }. Anything it can't split stays whole in the name.
  const isHead = l => l.length < 60 && /:$/.test(l);
  function split(line) {
    const s = String(line).replace(/\s+/g, ' ').trim(); let m;
    if (isHead(s)) return { head: s.slice(0, -1) };
    if ((m = /^(?:an? )?(pinch|dash|handful)(?: of)? (.+)$/i.exec(s))) return { amount: '', unit: m[1].toLowerCase(), name: m[2] };
    if (!(m = AMOUNT.exec(s))) return { amount: '', unit: '', name: s };
    const rest = s.slice(m[0].length); if (/^["”%\/.-]/.test(rest)) return { amount: '', unit: '', name: s };   // 12" long, 2% milk, 9-inch
    const [unit, name] = unitOf(rest); return name ? { amount: m[0].trim(), unit, name } : { amount: m[0].trim(), unit: '', name: rest };
  }
  function join(r) {
    if ('head' in r) { const h = r.head.replace(/[:\s]+$/, '').trim(); return h && h + ':'; }
    const a = r.amount.trim(), m = AMOUNT.exec(a), many = m && num(m[2] || m[1]) > 1;
    return [a, r.unit && (many ? PLURAL[r.unit] : r.unit), r.name.trim()].filter(Boolean).join(' ').replace(/\s+/g, ' ');
  }
  // A tapped number goes with what's there: 1 then ½ makes 1½. Tapping the same one again takes it off.
  function tap(amount, key) {
    const m = AMOUNT.exec(amount.trim()), n = m && !m[2] && m[0].trim() === amount.trim() ? num(m[1]) : 0, f = FR[key];
    let w = Math.floor(n + 0.01), part = n - w; if (part < 0.01) part = 0;
    if (f) part = Math.abs(part - f) < 0.01 ? 0 : f; else w = w === +key ? 0 : +key;
    return w + part ? show(w + part) : '';
  }
  const api = { read, build, text, show, split, join, tap, isHead, keyOf, num, placeOf: name => place({ name, units: new Set() }), ORDER, WATER, UNITS: UNITS.map(u => u[0]) };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Shopping = api;
})(typeof self !== 'undefined' ? self : this);
