// How many people a recipe feeds. Uses what the recipe says if it says; otherwise guesses from the pan size or the amounts. Returns null when it has nothing to go on.
(function (root) {
  'use strict';
  const Shop = typeof module !== 'undefined' && module.exports ? require('./shopping') : root.Shopping;
  const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 };
  const NUM = `(\\d+|${Object.keys(WORDS).join('|')})`, SPAN = `${NUM}(?:\\s*(?:-|–|to|or)\\s*${NUM})?`, n = s => +s || WORDS[s.toLowerCase()];
  const SAID = [new RegExp(`\\bserves:?\\s+(?:about\\s+)?${SPAN}(?!\\s*(?:°|minutes|hours))\\b`, 'i'), new RegExp(`\\b${SPAN}\\s+servings?\\b(?! size)`, 'i'), new RegExp(`\\bfeeds\\s+(?:about\\s+)?${SPAN}\\b`, 'i')];
  // Numbers people actually say.
  const NICE = [1, 2, 3, 4, 6, 8, 10, 12, 15, 18, 20, 24, 30, 36, 40, 48, 60], near = x => NICE.reduce((a, b) => Math.abs(b - x) < Math.abs(a - x) ? b : a);
  const guess = (lo, hi, what = '') => { lo = near(lo); hi = near(hi); if (hi <= lo && lo > 2) hi = NICE[NICE.indexOf(lo) + 1] || lo; return { lo, hi: Math.max(lo, hi), what, guess: true }; };

  function said(r) {
    const s = String(r.servings || '').trim();
    if (s) { const m = new RegExp(`^(?:about |serves )?${SPAN}(?:\\s*(?:servings?|people))?\\.?$`, 'i').exec(s); return m ? { lo: n(m[1]), hi: m[2] ? n(m[2]) : n(m[1]), what: '' } : { text: s }; }
    for (const re of SAID) { const m = re.exec(r.steps) || re.exec(r.notes); if (m) return { lo: n(m[1]), hi: m[2] ? n(m[2]) : n(m[1]), what: '' }; }
    return null;
  }
  // "two 8x8" -> { count: 2, area: 64 }
  function pan(r) {
    const re = new RegExp(`(?:\\b${NUM}\\s+)?\\b(\\d{1,2})(?:\\s?(?:"|-?inch(?:es)?))?\\s*(?:x|×|by)\\s*(\\d{1,2})`, 'i');
    const notes = /\bdouble\b/i.test(r.notes) ? '' : r.notes, m = re.exec(r.steps) || re.exec(notes); if (!m) return null;
    const area = m[2] * m[3]; return area < 36 || area > 400 ? null : { count: m[1] ? Math.min(4, n(m[1])) : 1, area };
  }

  const MEAT = /\b(?:beef|turkey|chicken|pork|ham|sausage|shrimp|fish|salmon|tilapia|cod|lamb|meat|steak|tofu)\b/i, NOTMEAT = /\b(?:broth|stock|soup|bouillon|seasoning|rub|bacon|sauce)\b/i;
  const CUPS = { cup: 1, pint: 2, quart: 4, gallon: 16, oz: 1 / 8, 'fl oz': 1 / 8, tbsp: 1 / 16, ml: 1 / 237, carton: 4, can: 1.75 };
  // Ingredient lines, stopping at a recipe within the recipe ("French Roll Recipe:").
  function items(r) {
    const out = [];
    for (const line of r.ingredients.split('\n')) {
      if (/\brecipe\b[^:]*:/i.test(line)) break;
      const w = /([\d.]+(?:\s*[½¼¾])?(?:\s+\d\/\d)?)\s*-?(?:lbs?|pounds?)\b/i.exec(line);
      for (const i of Shop.read(line)) out.push(Object.assign(i, { mid: (i.lo + i.hi) / 2, lb: i.unit === 'lb' ? (i.lo + i.hi) / 2 : w ? parseFloat(w[1]) : i.unit === 'oz' && !i.size ? i.lo / 16 : i.unit === 'g' ? i.lo / 454 : 0, cups: (CUPS[i.unit] || 0) * (i.lo + i.hi) / 2, ounces: i.size ? parseFloat(i.size) * (i.lo || 1) : 0 }));
    }
    return out;
  }
  const sum = (list, re, f) => list.filter(i => re.test(i.name)).reduce((t, i) => t + f(i), 0);

  const flourCups = i => i.lb * 3.6 || i.cups;                 // weight first: an ounce of flour isn't a fluid ounce
  function baked(r, list, t) {
    const flour = sum(list, /\bflour\b/i, flourCups), box = sum(list, /\bcake mix\b|^yellow cake$|^white cake$/i, i => i.mid || 1);
    if (/\bmuffins?\b|cupcakes?\b/.test(t)) return flour ? guess(flour * 4, flour * 4, 'muffins') : null;
    if (/\b(?:waffles?|pancakes?)\b/.test(t)) return flour ? guess(flour * 1.8, flour * 2.5) : null;
    if (/\bcookies?\b(?! bar)/.test(t)) return flour ? guess(flour * 10, flour * 14, 'cookies') : null;
    const p = pan(r); if (p) return p.area >= 100 ? guess(12 * p.count, 15 * p.count) : guess(8 * p.count, 10 * p.count);
    if (/\bbundt\b/i.test(r.steps)) return guess(12, 15);
    if (/\bpie\b/.test(t) || list.some(i => /\bpie (?:shell|crust)\b|\bready crust\b/i.test(i.name))) return guess(8, 8);
    if (box) return guess(12 * box, 15 * box);
    const crumbs = sum(list, /\bcrumbs\b|\boats\b/i, i => i.cups), dry = flour + crumbs * 0.8;
    return dry >= 1 ? guess(dry * 4.2, dry * 5.8) : null;
  }
  function meal(r, list, t, tags) {
    const p = pan(r), side = /\bsides?\b/.test(tags) && !/\bdinner\b/.test(tags);
    const rolls = sum(list, /\b(?:slider|hawaiian|hamburger|hot dog)\b.*\b(?:rolls?|buns?)\b|\bbuns?\b/i, i => i.unit ? 0 : i.mid);
    if (rolls) return /slider/.test(t) || rolls >= 16 ? guess(rolls / 3, rolls / 2) : guess(rolls * 0.75, rolls);
    if (p && !side) return p.area >= 100 ? guess(6 * p.count, 8 * p.count) : guess(4 * p.count, 6 * p.count);
    if (/\bpie\b/.test(t)) return guess(4, 6);
    const slices = list.some(i => i.unit === 'slice' && /bread/i.test(i.name));   // French toast: the bread says how much, not the eggs
    let protein = 0, starch = 0, veg = 0, meat = 0;
    for (const i of list) {
      const k = i.name, q = i.mid;
      if (MEAT.test(k) && !NOTMEAT.test(k)) meat += i.lb ? Math.min(i.lb * 3, /cutlet/i.test(k) && !i.unit && q ? q * 0.5 : 99) : i.unit === 'package' ? 3.5 : i.unit ? 0.3 * q : q * (/cutlet|thigh|drumstick|wing/i.test(k) ? 0.5 : /slice/.test(i.unit) ? 0.3 : 1);
      else if (/\b(?:beans?|chickpeas?|lentils?)\b/i.test(k) && !/green bean/i.test(k)) protein += i.unit === 'can' ? 1.4 * q : i.cups * 1.2 || i.lb * 6;
      else if (/\bricotta|cottage cheese\b/i.test(k)) protein += i.ounces ? i.ounces / 12 : i.cups * 1.3;
      else if (/\bcheese|mozzarella|cheddar|parmesan|velveeta\b/i.test(k)) protein += i.cups * 0.7 + (i.unit === 'oz' ? q / 10 : 0);
      else if (/\beggs?\b/i.test(k)) protein += slices ? 0 : q * 0.4;
      else if (/\bpotato(?:es)?\b/i.test(k)) starch += i.lb ? i.lb * 2.5 : i.cups || q;
      else if (/\b(?:noodles?|shells|manicotti)\b/i.test(k) && !i.unit) starch += q > 1 ? q * (/lasagna/i.test(k) ? 0.35 : 0.2) : 0;
      else if (/\b(?:pasta|rotini|penne|spaghetti|macaroni|noodles?|orzo|shells|ziti|linguine|fettuccine|farfalle|rigatoni|bow ?ties?)\b/i.test(k)) starch += i.ounces ? i.ounces / 3 : i.lb ? i.lb * 5.3 : i.cups * 1.3 || (q ? 4 : 0);
      else if (/\brice\b/i.test(k) && !/vinegar/i.test(k)) starch += i.cups * 2;
      else if (/\btortillas?\b/i.test(k)) starch += q * 0.35;
      else if (/\boats\b/i.test(k)) starch += i.cups * 2;
      else if (/\bcrumbs\b|\bcroutons\b/i.test(k)) starch += i.cups * 0.7;
      else if (/\bbread\b(?! flour)|\bloaf\b/i.test(k)) starch += i.unit === 'slice' ? q / 3 : i.unit === 'loaf' ? (protein || meat ? 2 : 4.5) * q : 0;
      else if (/\bflour\b/i.test(k) && flourCups(i) >= 1) starch += flourCups(i) * 1.15;
      else if (/\b(?:romaine|lettuce|cabbage|kale|greens)\b/i.test(k)) veg += (i.unit === 'head' ? 1.5 : 0.75) * (q || 0);
      else if (/\b(?:onions?|tomato(?:es)?|peppers?|carrots?|cucumbers?|avocados?|avacados?|celery|broccoli|squash|zucchini|spinach|fennel|mushrooms?|cauliflower|corn)\b/i.test(k) && !/flakes|powder|green onion|^black|cayenne|sauce|paste/i.test(k)) veg += i.unit === 'can' ? 0.35 * q : /^(?:cup|)$/.test(i.unit) ? Math.min(0.3 * q, 1.5) : 0.3 * Math.min(q, 4);
    }
    if (/\bsoups?\b/.test(t + ' ' + tags) && !meat) {
      const wet = sum(list, /\b(?:broth|stock|milk|half-and-half|cream|water|puree)\b/i, i => i.cups || i.ounces / 8); if (!wet) return null;
      const bowls = (wet + veg * 1.6) / 1.5; return guess(bowls * 0.85, bowls * 1.15);
    }
    if (/\bchili\b|\bstew\b|\bsoups?\b/.test(t)) starch *= 0.8;
    protein += meat;                                            // with meat in the dish, the pasta or rice stretches it but doesn't double it
    const all = (protein + Math.min(starch, meat ? Math.max(protein * 0.6, 1.5) : 99) + Math.min(veg, meat ? 1 : 2)) * (side ? (starch && !sum(list, /potato/i, () => 1) ? 1.7 : 1) : 1);
    return all < 1.5 ? null : guess(all * 0.85, all * 1.15);
  }

  // { lo, hi, what: '' for people or 'muffins', guess } or { text } when the recipe says it in its own words.
  function feeds(r) {
    const s = said(r); if (s) return s;
    if (!r.ingredients.trim()) return null;
    const t = r.title.toLowerCase(), tags = r.tags.join(' ').toLowerCase(), list = items(r);
    const gallons = sum(list, /\bwater\b/i, i => i.unit === 'gallon' ? i.mid : 0);
    if (/\bbeer\b/.test(t + ' ' + tags) && gallons) return { lo: Math.round(gallons * 9), hi: Math.round(gallons * 10), what: 'bottles', guess: true };
    if (!/ with /.test(t) && /\b(?:frosting|icing|topping|seasoning|spice (?:mix|blend)|glaze|dressing|marinade|rub)$/.test(t) || /canning|seasoning|\bdrinks\b/.test(tags) || /\b(?:pizza|pasta|bbq|barbecue|hot) sauce$/.test(t)) return null;
    const dinner = /\b(?:dinner|lunch|soups|salads|sides|breakfast)\b/.test(tags), sweet = /\bdessert\b/.test(tags) || /\bbaked goods\b/.test(tags) && (!dinner || /muffin/.test(t)) || /\b(?:cake|cookies?|brownies?|cobbler|cupcakes?)\b/.test(t) && !dinner;
    return sweet ? baked(r, list, t) : meal(r, list, t, tags);
  }
  // The words for a card. times = 2 for a double recipe.
  function words(f, times = 1) {
    if (!f) return ''; if (f.text) return 'Makes ' + f.text + (times === 1 ? '' : times < 1 ? ' (half that)' : ` (times ${times})`);
    const lo = Math.max(1, Math.round(f.lo * times)), hi = Math.max(1, Math.round(f.hi * times)), span = lo === hi ? lo : lo + '–' + hi;
    return f.what ? `Makes about ${span} ${f.what}` : f.guess ? `Feeds about ${span}` : `Serves ${span}`;
  }
  const api = { feeds, words };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Servings = api;
})(typeof self !== 'undefined' ? self : this);
