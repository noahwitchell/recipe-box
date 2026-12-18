// Swaps: what can stand in for what. A fixed list, so the answer is the same every time.
// Each line: need > use [+ also needed] | level | extras | note
//   level: g = good swap, c = close enough (changes it a little), p = in a pinch (made from other things)
//   extras: x1/3 = use a third as much, u:tsp = in teaspoons, bake! = may change a baked good, bake!! = never in baking
(function (root) {
  'use strict';
  const TEXT = `
ground beef > ground turkey | g
ground beef > ground chicken | g
ground beef > ground pork | g
ground beef > ground bison | g
ground beef > ground lamb | c
ground turkey > ground beef | g
ground turkey > ground chicken | g
ground chicken > ground turkey | g
ground chicken > ground pork | c
ground pork > ground beef | g
ground pork > ground turkey | c
ground lamb > ground beef | c
italian sausage > chicken sausage | g
italian sausage > turkey sausage | g
italian sausage > ground pork | c | | Add a pinch of fennel and red pepper flakes.
chicken sausage > turkey sausage | g
chicken sausage > italian sausage | g
chicken sausage > smoked sausage | g
chicken sausage > kielbasa | g
smoked sausage > kielbasa | g
smoked sausage > chicken sausage | g
kielbasa > smoked sausage | g
andouille sausage > smoked sausage | c | | Less spicy; add cayenne.
breakfast sausage > ground pork | c | | Add sage and black pepper.
chicken breast > chicken thigh | g | | Cook a few minutes longer.
chicken thigh > chicken breast | g | | Cook a little less so it stays juicy.
chicken breast > turkey breast | g
chicken tender > chicken breast | g | | Cut into strips.
chicken > turkey | c
rotisserie chicken > chicken breast | c | | Cook it first.
bacon > pancetta | g
bacon > turkey bacon | c
pancetta > bacon | g
ham > canadian bacon | g
canadian bacon > ham | g
pork chop > chicken breast | c
beef stew meat > chuck roast | g | | Cut into cubes.
chuck roast > beef stew meat | g
shrimp > scallop | c
tilapia > cod | g
cod > tilapia | g
salmon > trout | g
chicken broth > chicken stock | g
chicken stock > chicken broth | g
beef broth > beef stock | g
beef stock > beef broth | g
vegetable broth > chicken broth | g
chicken broth > vegetable broth | g
beef broth > chicken broth | c
chicken broth > chicken bouillon + water | g | | 1 cube or 1 tsp to 1 cup water.
beef broth > beef bouillon + water | g | | 1 cube or 1 tsp to 1 cup water.
vegetable broth > vegetable bouillon + water | g | | 1 cube or 1 tsp to 1 cup water.
buttermilk > milk + lemon juice | p | | 1 tbsp lemon juice in 1 cup milk; let it sit 5 minutes.
buttermilk > milk + white vinegar | p | | 1 tbsp vinegar in 1 cup milk; let it sit 5 minutes.
buttermilk > milk + lemon | p | | Juice of half a lemon in 1 cup milk; let it sit 5 minutes.
buttermilk > plain yogurt | c | | Thin it with a little milk.
sour cream > greek yogurt | g
sour cream > plain yogurt | c
greek yogurt > sour cream | g
plain yogurt > greek yogurt | g | | Thin it with a little milk.
plain yogurt > sour cream | c
heavy cream > half-and-half | c | bake! | It won’t whip.
heavy cream > milk + butter | p | bake! | ¾ cup milk plus ¼ cup melted butter for 1 cup. It won’t whip.
heavy cream > coconut milk | c | | Use the full-fat kind.
whipping cream > heavy cream | g
heavy cream > whipping cream | g
half-and-half > milk + heavy cream | g | | Half of each.
half-and-half > milk + butter | p | | 1 cup milk plus 1 tbsp melted butter.
milk > half-and-half | c | | Richer.
milk > evaporated milk + water | g | | Half of each.
milk > almond milk | c | bake!
milk > oat milk | c | bake!
evaporated milk > half-and-half | c
butter > margarine | g | bake!
butter > vegetable oil | c | x3/4 bake!! | Use ¾ as much.
butter > olive oil | c | x3/4 bake!! | Use ¾ as much.
butter > coconut oil | c | bake!
margarine > butter | g
cream cheese > neufchatel cheese | g
neufchatel cheese > cream cheese | g
ricotta cheese > cottage cheese | g | | Blend it smooth first.
cottage cheese > ricotta cheese | g
parmesan cheese > pecorino romano | g
pecorino romano > parmesan cheese | g
parmesan cheese > asiago cheese | c
cheddar cheese > colby jack cheese | g
cheddar cheese > monterey jack cheese | c
cheddar cheese > mexican blend cheese | g
mexican blend cheese > cheddar cheese | g
monterey jack cheese > pepper jack cheese | c | | Spicier.
monterey jack cheese > cheddar cheese | c
mozzarella cheese > provolone cheese | c
provolone cheese > mozzarella cheese | c
swiss cheese > gruyere cheese | g
gruyere cheese > swiss cheese | g
feta cheese > goat cheese | c
goat cheese > feta cheese | c
egg > ground flaxseed + water | p | bake! | 1 tbsp flaxseed plus 3 tbsp water for each egg; let it sit 5 minutes.
baking powder > baking soda + cream of tartar | p | | ¼ tsp baking soda plus ½ tsp cream of tartar for each tsp.
self-rising flour > flour + baking powder + salt | p | | 1 cup flour plus 1½ tsp baking powder and ¼ tsp salt.
cake flour > flour + cornstarch | p | | 1 cup flour, take out 2 tbsp, add 2 tbsp cornstarch.
bread flour > flour | c | bake!
whole wheat flour > flour | c | bake!
brown sugar > sugar + molasses | p | | 1 cup sugar plus 1 tbsp molasses.
brown sugar > sugar | c | bake! | Less moist.
dark brown sugar > brown sugar | g
light brown sugar > brown sugar | g
powdered sugar > sugar + cornstarch | p | | Blend 1 cup sugar with 1 tbsp cornstarch until fine.
sugar > honey | c | x3/4 bake! | Use ¾ as much.
honey > maple syrup | g
honey > agave | g
maple syrup > honey | g
agave > honey | g
corn syrup > honey | c | bake!
molasses > honey | c | bake!
cornstarch > flour | c | x2 bake!! | Use twice as much.
semisweet chocolate chip > milk chocolate chip | c
milk chocolate chip > semisweet chocolate chip | c
bread crumb > panko | g
panko > bread crumb | g
bread crumb > crushed cracker | c
bread crumb > oat | c
old-fashioned oat > quick oat | g
quick oat > old-fashioned oat | c
vegetable oil > canola oil | g
canola oil > vegetable oil | g
vegetable oil > olive oil | c | bake!
olive oil > vegetable oil | c
olive oil > avocado oil | g
avocado oil > olive oil | g
white wine vinegar > apple cider vinegar | g
apple cider vinegar > white wine vinegar | g
red wine vinegar > white wine vinegar | g
white wine vinegar > red wine vinegar | g
rice vinegar > apple cider vinegar | c
balsamic vinegar > red wine vinegar + sugar | p | | A pinch of sugar per tablespoon.
white vinegar > apple cider vinegar | c
lemon juice > lime juice | g
lime juice > lemon juice | g
lemon juice > white vinegar | c | x1/2 | Use half as much.
lemon > lemon juice | g | | About 3 tbsp juice per lemon.
lime > lime juice | g | | About 2 tbsp juice per lime.
white wine > chicken broth + lemon juice | c | | A splash of lemon juice per cup of broth.
red wine > beef broth | c
onion > shallot | g
onion > red onion | g
onion > onion powder | c | x1 u:tbsp | About 1 tbsp powder per onion.
red onion > onion | c
shallot > onion | g | | Use a little less.
shallot > red onion | g
green onion > chive | g
chive > green onion | g
leek > onion | c
garlic > garlic powder | c | x1/8 u:tsp | ⅛ tsp powder per clove.
garlic > minced garlic | g | x1/2 u:tsp | ½ tsp from the jar per clove.
minced garlic > garlic | g
garlic powder > garlic | c | x8 u:clove | 1 clove per ⅛ tsp powder.
fresh ginger > ground ginger | c | x1/4 | ¼ as much.
ginger > ground ginger | c | x1/4 | ¼ as much.
sweet potato > butternut squash | g
butternut squash > sweet potato | g
sweet potato > potato | c
potato > sweet potato | c
brussels sprout > broccoli | c
broccoli > cauliflower | g
cauliflower > broccoli | g
spinach > kale | c | | Cook it a little longer.
kale > spinach | c | | Cook it less.
zucchini > yellow squash | g
yellow squash > zucchini | g
red bell pepper > orange bell pepper | g
red bell pepper > yellow bell pepper | g
red bell pepper > green bell pepper | c | | Less sweet.
green bell pepper > red bell pepper | c | | Sweeter.
celery > fennel | c
tomato > diced tomato | c | | A 14 oz can for about 2 tomatoes.
diced tomato > crushed tomato | c
crushed tomato > diced tomato | c | | Blend them a little.
tomato sauce > tomato paste + water | p | | 1 part paste to 1 part water.
tomato paste > tomato sauce | c | x3 | Use 3 times as much and cook it down.
jalapeno > serrano pepper | c | | Hotter.
jalapeno > red pepper flake | c | | ¼ tsp flakes per pepper.
cayenne > red pepper flake | g
red pepper flake > cayenne | g | x1/2 | Half as much.
chili powder > cumin + paprika | p | | Add a pinch of cayenne.
paprika > smoked paprika | c | | Smokier.
smoked paprika > paprika | c
taco seasoning > chili powder + cumin | p | | 1 tbsp chili powder plus 1 tsp cumin, with salt and garlic powder.
italian seasoning > dried oregano + dried basil | p | | Half of each.
allspice > cinnamon + nutmeg | p | | Mostly cinnamon.
pumpkin pie spice > cinnamon + ground ginger + nutmeg | p | | 4 parts cinnamon, 2 ginger, 1 nutmeg.
apple pie spice > cinnamon + nutmeg | p | | 4 parts cinnamon to 1 nutmeg.
black bean > pinto bean | g
pinto bean > black bean | g
kidney bean > pinto bean | g
kidney bean > black bean | g
cannellini bean > great northern bean | g
great northern bean > cannellini bean | g
chickpea > cannellini bean | c
white rice > brown rice | c | | Cooks about twice as long.
brown rice > white rice | c | | Cooks about half as long.
rice > quinoa | c
penne > rotini | g
rotini > penne | g
spaghetti > linguine | g
linguine > spaghetti | g
macaroni > shell | g
egg noodle > pasta | c
soy sauce > tamari | g
tamari > soy sauce | g
soy sauce > coconut aminos | c
worcestershire sauce > soy sauce | c
mayonnaise > greek yogurt | c
dijon mustard > stone ground mustard | g
dijon mustard > yellow mustard | c | | Milder.
yellow mustard > dijon mustard | c | | Sharper.
ketchup > tomato sauce + sugar | p | | A little sugar and vinegar.
walnut > pecan | g
pecan > walnut | g
almond > walnut | c
raisin > dried cranberry | g
dried cranberry > raisin | g
flour tortilla > corn tortilla | c
corn tortilla > flour tortilla | c
coconut milk > heavy cream | c
peanut butter > almond butter | g
almond butter > peanut butter | g
cream of mushroom soup > cream of chicken soup | g
cream of chicken soup > cream of mushroom soup | g
cream of celery soup > cream of chicken soup | g
cream of chicken soup > cream of celery soup | g
`;
  // Fresh herbs to dried: a third as much. Dried to fresh: three times.
  const HERBS = ['basil', 'oregano', 'thyme', 'rosemary', 'parsley', 'dill', 'sage', 'tarragon', 'marjoram', 'mint', 'cilantro', 'chive'];
  const herbLines = HERBS.flatMap(h => [`fresh ${h} > dried ${h} | ${/cilantro|mint|parsley|chive/.test(h) ? 'c' : 'g'} | x1/3 | A third as much.`, `dried ${h} > fresh ${h} | g | x3 | Three times as much.`]);
  const frac = s => { const [a, b] = s.split('/'); return b ? a / b : +a; };
  const LIST = [...TEXT.split('\n'), ...herbLines].map(l => l.trim()).filter(Boolean).map(l => {
    const [pair, lv, extra = '', note = ''] = l.split('|').map(x => x.trim()), [need, use] = pair.split('>').map(x => x.trim());
    const x = /\bx([\d/]+)/.exec(extra), u = /\bu:(\w+)/.exec(extra);
    return { need, use: use.split(' + ').map(x => x.trim()), level: { g: 'good', c: 'close', p: 'pinch' }[lv], times: x ? frac(x[1]) : 0, unit: u ? u[1] : '',
      bake: /bake!!/.test(extra) ? 'never' : /bake!/.test(extra) ? 'risky' : '', note };
  });
  const api = { LIST };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Swaps = api;
})(typeof self !== 'undefined' ? self : this);
