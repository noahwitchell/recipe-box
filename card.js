// Sorts the text scanned from a recipe card into name, ingredients and directions, and lists what looks misread.
// Rule: never drop a line and never quietly change an amount. Anything doubtful goes in `check` for the person to compare with the card.
(function (root) {
  'use strict';
  const S = typeof require === 'function' && typeof module !== 'undefined' ? require('./shopping') : root.Shopping;
  const UNIT = '(?:c|cups?|t|T|tsps?|tbsps?|Tbsps?|teaspoons?|tablespoons?|oz|ounces?|lbs?|pounds?|pints?|pts?|quarts?|qts?|sticks?|cans?|pkgs?|packages?|cloves?|g|ml)\\b\\.?';
  const NUM = '(?:\\d+(?:[ -]\\d+/\\d+|/\\d+|\\.\\d+)?[ -]?[¼-¾⅐-⅞]?|[¼-¾⅐-⅞])';
  const VERB = new RegExp('^(?:pre-?heat|heat|mix|combine|stir|add|beat|whisk|blend|bake|boil|simmer|cook|fry|saut[eé]|brown|pour|place|put|spread|sprinkle|drain|cover|uncover|remove|refrigerate|chill|freeze|cool|let|serve|fold|knead|roll|cut|slice|chop|dice|peel|wash|rinse|soak|grease|line|melt|dissolve|bring|reduce|turn|season|toss|marinate|grill|broil|roast|microwave|arrange|layer|drop|shape|form|press|brush|garnish|top with|top each|set|transfer|return|continue|repeat|make|take|use|prepare|separate|sift|strain|mash|puree|process|scoop|spoon|fill|stuff|wrap|store|allow|allowing|keep|check|test|rub|coat|dip|dredge|steam|toast|warm|whip|work|divide|scrape|punch|cream(?= (?!cheese|of|style|\\())|butter (?:a|the|an|pan|dish)|flour (?:a|the)|oven|in (?:a|an|the)\\b|on (?:a|the)\\b|with (?:a|an|the)\\b|when|while|then|until|after|before|meanwhile|once|if|gradually|slowly|gently|carefully|to (?:make|serve|prepare|assemble)|next|finally|first|do not|don.t|be sure|wh?isk|sp(?:r)?inkle|soften|sweat|grind|start|finish|salt (?:the|and pepper)|pepper the|in (?:\\w+ ){0,3}(?:bowl|pan|pot|skillet|saucepan|oven|mixer|blender)|it (?:is|will)|you (?:can|will|may)|these|this|i (?:use|like|add|make)|voila)(?![a-z])', 'i');
  const LATER = /^(?:\d{3}\s*(?:°|º|degrees?|F\b)|\d+\s*(?:-|to)?\s*\d*\s*(?:°|º|degrees?|min\b|mins\b|minutes?|hours?|hrs?\b)|about \d+ min)/i;
  // Words that carry on the line above, and words a line can't end on.
  const CARRY = /^(?:[(),&+]|(?:packed|chopped|minced|diced|sliced|grated|shredded|melted|softened|divided|drained|rinsed|beaten|crushed|peeled|seeded|cubed|crumbled|thawed|sifted|halved|quartered|cooked|toasted|undrained|separated|optional|and|or|to taste|to serve|for|at room|room temp|plus|if|such as|cut|into|with|of|in|about|until|lengthwise|crosswise|thinly|finely|coarsely)\b)/;
  const OPEN = /(?:[,&+(]|\b(?:and|or|of|with|to|for|in|plus|the|a|an|such as|firmly|finely|coarsely|thinly|freshly|lightly|pure|large|small|medium|fresh|dried|ground|unsalted|salted|all-purpose|purpose|boneless|skinless|extra|virgin|light|dark|heavy|low|fat|whole|room|cut|into))$/i;
  const PARTS = /^(?:for (?:the )?)?(?:[a-z]+ )?(?:frosting|topping|filling|crust|sauce|dressing|glaze|icing|dough|batter|marinade|cake|streusel|syrup|gravy|salad|meatballs)$/i;
  const LABEL = [['source', /^(?:from the kitchen of|from the recipe box of|from|source|submitted by|recipe by)\s*[:\-]\s*|^from the kitchen of\s+/i], ['title', /^(?:recipe(?: for| name)?|title|name|here.?s what.?s cook.{0,4})\s*[:\-]\s*|^recipe for\s+/i],
    ['servings', /^(?:serves|servings?|yields?|makes|serving size)\b\s*[:\-]?\s*/i], ['time', /^(?:(?:prep|preparation|cook|cooking|baking|total|bake) time|time)\b\s*[:\-]?\s*/i]];
  const SPLITLABEL = /\s+(?=(?:serves|servings|yield|makes|(?:prep|cook|total|baking) time)\b\s*:?)/i;
  const one = s => s.replace(/\s+/g, ' ').trim(), blankLabel = s => s.replace(/_{2,}|\.{3,}/g, ' ').trim();
  const titleCase = t => /[a-z]/.test(t) || !/[A-Z]{3}/.test(t) ? t : t.toLowerCase().replace(/(^|[\s(&/-])([a-z])/g, (_, a, b) => a + b.toUpperCase()).replace(/ (And|Or|Of|The|With|In|A|For) (?=\S)/g, m => m.toLowerCase());

  const startsAmount = l => { if (LATER.test(l)) return false; const r = S.split(l); return !r.head && !!(r.amount || r.unit) || new RegExp(`^\\d*\\s?%\\s*${UNIT}\\s`, 'i').test(l); };
  const bare = l => new RegExp(`^${NUM}(?:\\s*${UNIT})?$`).test(l);
  const strong = l => new RegExp(`^${NUM}\\s*${UNIT}`).test(l) && l.length < 46 && !/[.!]\s+[A-Z]|[^.]{12}\.$/.test(l) && !/\b(?:stir|mix|add|bake|until|then)\b/i.test(l);
  const isStep = l => VERB.test(l) && l.split(' ').length > 1 || chatty(l) || LATER.test(l) || l.length > 75 && /[.!]/.test(l);
  // Not an amount, and reads like talking: "a good ratio is one of each".
  const chatty = l => l.split(' ').length > 5 && /\b(?:the|is|are|it|you|your|until|then|into|will|add|added|mix|stir|combine|cook|bake)\b/i.test(l);
  const openParen = s => (s.match(/\(/g) || []).length > (s.match(/\)/g) || []).length;
  const join = (a, b) => /[a-z]-$/.test(a) && /^[a-z]/.test(b) && !/\b(?:all|half|self|semi|extra|low|non|bite|well|one|two|three|four|five|ten)-$/i.test(a) ? a.slice(0, -1) + b : /-$/.test(a) ? a + b : a + ' ' + b;

  // Scans sometimes arrive as one long line. Break it where amounts and instructions start.
  function unroll(text, check) {
    const lines = text.split('\n'), amounts = new RegExp(`(?<![(\\d/-])(?<!\\b(?:or|plus|to|and|of|the))\\s+(?=${NUM}\\s*${UNIT}\\s)`, 'g');
    return lines.flatMap(l => {
      if (l.length < 120 || (l.match(amounts) || []).length < 3) return [l];
      check.push({ line: one(l).slice(0, 40) + '…', why: 'This came in as one long line, so check where each ingredient ends.' });
      return l.replace(amounts, '\n').replace(/([a-z.)])\s+(?=(?:Preheat|Mix|Combine|Cream|Beat|Stir|Heat|Cook|Brown|Melt|Place|In a|Whisk|Sift|Blend)\b)/g, '$1\n').split('\n');
    });
  }

  function sort(text) {
    const out = { title: '', ingredients: '', steps: '', notes: '', servings: '', time: '', source: '', check: [] }, ing = [], steps = [], notes = [];
    const raw = String(text).replace(/\r\n?|\u2028|\u2029/g, '\n').replace(/[\u00a0\u2007\u202f]/g, ' ').replace(/⁄/g, '/').replace(/\b[lI|](?=\/[2348]\b)/g, '1').replace(/(\d) ?\/ ?(?=[2348]\b)/g, '$1/');
    const lines = [];
    for (let l of unroll(raw, out.check)) {
      l = blankLabel(l.replace(/^\s*(?:[-*•·▪◦○□☐]\s+|[•·▪◦○□☐]\s*)/, '')); if (!l || /^[\W_]+$/.test(l) && !/[¼-¾⅐-⅞]/.test(l)) { lines.push(''); continue; }
      const cols = l.split(/\t+| {3,}/).map(one).filter(Boolean);                 // two columns read straight across
      if (cols.length > 1 && cols.every(startsAmount)) lines.push(...cols);
      else if (LABEL.slice(2).some(([, re]) => re.test(l))) lines.push(...l.split(SPLITLABEL).map(one)); else lines.push(one(l));
    }
    const nextLine = i => { for (i++; i < lines.length; i++) if (lines[i]) return lines[i]; return ''; };
    // About how long a full line is on this card. A line the next word wouldn't have fit on probably wrapped.
    const lens = lines.map(l => l.length).filter(Boolean).sort((a, b) => b - a), width = lens[Math.min(2, lens.length - 1)] || 0;
    const wrapped = i => i > 0 && width > 18 && width < 70 && !!lines[i - 1] && lines[i - 1].length + 1 + lines[i].split(' ')[0].length > width;
    const firstAmount = lines.findIndex(startsAmount), hasIngLabel = lines.some(l => /^ingredients?\s*:?$/i.test(l));
    let part = '', gap = false;
    for (let i = 0; i < lines.length; i++) {
      let l = lines[i], m; if (!l) { gap = true; continue; } const wasGap = gap; gap = false;
      if (/^ingredients?\s*:?$/i.test(l)) { part = 'ing'; continue; }
      if ((m = /^(?:directions?|instructions?|method|steps|preparation|procedure)\s*(?::\s*(.*)|$)/i.exec(l))) { part = 'steps'; if (!m[1]) continue; l = m[1]; }
      if ((m = /^(?:notes?|tips?|hints?|p\.?s\.?)\s*(?::\s*(.*)|$)/i.exec(l))) { part = 'notes'; if (m[1]) notes.push(m[1]); continue; }
      const lab = part !== 'steps' || /^(?:serves|servings|yields?|makes|from the kitchen)\b/i.test(l) ? LABEL.find(([, re]) => re.test(l)) : null;
      if (lab && l.length < 60) {
        const v = l.replace(lab[1], '').replace(/\.$/, '').trim(), k = lab[0];
        if (!v) continue;
        if (k === 'servings' ? /^(?:about |approx\S* )?(?:\d|one|two|three|four|five|six|eight|ten|twelve|a )/i.test(v) : true) { if (k === 'time' && out.time) out.time += ', ' + one(l).toLowerCase(); else if (out[k]) notes.push(l); else out[k] = k === 'time' && /^(?:prep|cook|bak)/i.test(l) ? one(l).toLowerCase().replace(/:/, '') : k === 'title' ? titleCase(v) : v; continue; }
      }
      const amount = startsAmount(l), numbered = /^(?:step\s*)?\d{1,2}[.)]\s+(?=\S)/i.exec(l), rest = numbered ? l.slice(numbered[0].length) : l, number = numbered && !new RegExp('^' + UNIT + '\\s').test(rest);
      if (!out.title && !part && !amount && !(number && isStep(rest))) { out.title = titleCase(l); continue; }
      if (part === 'notes') { notes.push(l); continue; }
      const next = nextLine(i), head = !amount && (S.isHead(l) && l.length < 45 || PARTS.test(l) && startsAmount(next)) && !(wrapped(i) && /^[a-z]/.test(l));
      if (part === 'steps') {
        const prev = steps[steps.length - 1] || '', ended = !prev || /[.!?:)]$/.test(prev) || wasGap;
        if (head && strong(next) || (ended || !ing.length) && strong(l) && strong(next)) { part = 'ing'; if (!ing.length && steps.length) { notes.push(...steps.splice(0)); out.check.push({ line: notes[0].slice(0, 40), why: 'This came before the ingredients, so it went in Notes.' }); } }
        else {
          if (head) steps.push(l.replace(/:?$/, ':'));
          else if (number) steps.push(rest);
          else if (prev && !/:$/.test(prev) && !(ended && /^[^a-z]/.test(l)) && !(VERB.test(l) && /^[A-Z]/.test(l) && !OPEN.test(prev))) steps.push(join(steps.pop(), l));
          else steps.push(l);
          continue;
        }
      }
      if (head) { part = 'ing'; ing.push({ t: l.replace(/:?$/, ':'), head: true }); continue; }
      if (number && startsAmount(rest)) { part = 'ing'; ing.push({ t: rest }); continue; }                // a numbered list of ingredients
      if (number && !amount || number && isStep(rest) || number && rest.split(' ').length > 4) { part = 'steps'; steps.push(rest); continue; }
      const prev = ing[ing.length - 1];
      if (prev && !prev.head && !wasGap) {
        const must = openParen(prev.t) || bare(prev.t) && !amount, carries = amount ? /(?:[&+(]|\b(?:or|plus|and|of))$/i.test(prev.t) : OPEN.test(prev.t) || CARRY.test(l);
        const full = !amount && wrapped(i) && !(/^[A-Z]/.test(l) && isStep(l));
        if (must || carries || full) { const was = prev.t; prev.t = join(prev.t, l); if (!must && !amount && !OPEN.test(was) && l.includes(' ') && !/^(?:[(),&+]|(?:and|or|to|for|at|plus|if|such|into|with|of|in|about|until)\b)/.test(l) || !must && !carries && /^[A-Z]/.test(l)) prev.joined = true; continue; }
      }
      if (!amount && isStep(l)) { part = 'steps'; steps.push(l); continue; }
      if (!amount && !hasIngLabel && !ing.length && i < firstAmount) { notes.push(l); out.check.push({ line: l, why: 'Not sure what this is, so it went in Notes.' }); continue; }
      part = 'ing'; ing.push({ t: l });
    }
    for (const { t, head, joined } of ing) if (!head) { const why = doubt(t) || (joined ? 'I joined two lines here. Make sure it’s one ingredient.' : ''); if (why) out.check.push({ line: t, why, row: true }); }
    for (const t of steps) for (const m of t.matchAll(/\b([2-5]\d[05])0\b(?!\s*(?:ml|g|mg)\b)/g)) out.check.push({ line: around(t, m.index), why: `Should that be ${m[1]}°? The degree sign often reads as a 0.` });
    for (const t of steps) for (const m of t.matchAll(/(?:^|\s)%\s*(?=c\b|cup|tsp|tbsp|inch|of\b|hour)/gi)) out.check.push({ line: around(t, m.index), why: 'The % is probably a fraction like ½ or ¾.' });
    out.ingredients = ing.map(x => x.t).join('\n'); out.steps = steps.join('\n'); out.notes = notes.join('\n');
    if (!out.title) out.check.unshift({ line: '', why: 'No name found. Type one in.' });
    if (!ing.length) out.check.unshift({ line: '', why: 'No ingredients found. They may be mixed in with the directions.' });
    if (!steps.length) out.check.push({ line: '', why: 'No directions found. If they’re on the back, scan that side too.' });
    return out;
  }
  const around = (t, i) => (i > 18 ? '…' : '') + t.slice(Math.max(0, i - 18), i + 22).trim() + (t.length > i + 22 ? '…' : '');
  const FRACTION = { 12: '½', 14: '¼', 34: '¾', 13: '⅓', 23: '⅔', 18: '⅛' };

  // Why an ingredient line looks misread, or ''.
  function doubt(l) {
    if (/^(?:\d+\s*)?%/.test(l)) return 'The % is probably a fraction like ½ or ¾.';
    const r = S.split(l), spoon = /^(?:tsp|tbsp|cup)$/.test(r.unit), m = /^(\d?)(12|14|34|13|23|18)$/.exec(r.amount || '');
    if (m && spoon) return `Is that really ${r.amount}? It could be ${m[1]}${FRACTION[m[2]]}.`;
    if (spoon && +r.amount >= 10) return `Is that really ${r.amount} ${r.unit}${r.unit === 'cup' ? 's' : ''}?`;
    if (bare(l)) return 'There’s an amount but no ingredient.';
    if (/^(?:cups?|tsps?|tbsps?|teaspoons?|tablespoons?)\b/i.test(l)) return 'The amount is missing.';
    if (!r.amount && !r.unit && new RegExp(`^(?!an?\\b|one\\b|two\\b|three\\b|half\\b)\\S{1,4}\\s+${UNIT}\\s`, 'i').test(l) && !/^\S+\s+(?:can|stick|clove)/i.test(l)) return 'The amount didn’t read clearly.';
    if (/^[^a-z]*\b[tT]\b\.?\s/.test(l) && spoon) return `Teaspoon or tablespoon? A capital T means tablespoon and a small t means teaspoon, and they scan alike. I used ${r.unit}.`;
    if (!/^(?:an?|one|two|three)\b/i.test(l) && new RegExp(`[a-z)] ${NUM}\\s*${UNIT}\\s`).test(l.replace(/\([^)]*\)?/g, '').replace(/\b(?:or|plus|and|to|about)\s+(?=[\d¼-⅞])/gi, '+'))) return 'This might be two ingredients on one line.';
    return '';
  }
  const api = { sort, doubt };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Card = api;
})(typeof self !== 'undefined' ? self : this);
