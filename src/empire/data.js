// Authored content and every balance number for the endless tycoon ("Empire") mode.

export const TAGS = {
  fruit: { name: 'Fruit', color: '#c96a4f' },
  drink: { name: 'Drinks', color: '#4e8a86' },
  bake: { name: 'Baked', color: '#b07a35' },
  frozen: { name: 'Frozen', color: '#5d8fc0' },
  sweet: { name: 'Sweets', color: '#b8608c' },
  savoury: { name: 'Savoury', color: '#7b8a3c' },
};

// form = icon shape, look = 3D item shape, crop = what the farm grows.
export const PRODUCTS = {
  peachCup: { name: 'Peach Cups', tag: 'fruit', raw: 'Peaches', farm: 'Peach Orchard', kitchen: 'Wash House', shop: 'Fruit Stand', form: 'washed', look: 'cup', crop: 'tree', color: 0xf2a07b, dark: 0x9c4f3c },
  gardenTea: { name: 'Garden Tea', tag: 'drink', raw: 'Tea leaves', farm: 'Tea Garden', kitchen: 'Brew House', shop: 'Tea Room', form: 'cup', look: 'cup', crop: 'bush', color: 0x9fbf62, dark: 0x4f6b2c },
  appleJam: { name: 'Apple Jam', tag: 'fruit', raw: 'Apples', farm: 'Apple Orchard', kitchen: 'Jam Kitchen', shop: 'Jam Corner', form: 'jar', look: 'jar', crop: 'tree', color: 0xd9564c, dark: 0x7d2b2b },
  milkBun: { name: 'Milk Buns', tag: 'bake', raw: 'Wheat', farm: 'Wheat Field', kitchen: 'Bakehouse', shop: 'Bun Counter', form: 'flour', look: 'bun', crop: 'grain', color: 0xe8bd74, dark: 0x8b5f27 },
  iceCream: { name: 'Ice Cream', tag: 'frozen', raw: 'Milk', farm: 'Dairy Barn', kitchen: 'Freezer Hall', shop: 'Ice Cream Bar', form: 'tub', look: 'cone', crop: 'barn', color: 0xf4c6d4, dark: 0x9a5470 },
  fruitTart: { name: 'Fruit Tarts', tag: 'bake', raw: 'Berries', farm: 'Berry Patch', kitchen: 'Pastry Lab', shop: 'Patisserie', form: 'tart', look: 'bun', crop: 'bush', color: 0xe08a5b, dark: 0x8a3f3b },
  dumpling: { name: 'Dumplings', tag: 'savoury', raw: 'Cabbages', farm: 'Cabbage Field', kitchen: 'Steam Kitchen', shop: 'Dumpling Bar', form: 'mix', look: 'bun', crop: 'veg', color: 0xf0e2c4, dark: 0x77804a },
  chocolate: { name: 'Chocolate', tag: 'sweet', raw: 'Cocoa', farm: 'Cocoa Grove', kitchen: 'Chocolate Works', shop: 'Chocolatier', form: 'jar', look: 'box', crop: 'tree', color: 0x8a5638, dark: 0x45281a },
  berrySoda: { name: 'Berry Soda', tag: 'drink', raw: 'Blueberries', farm: 'Blueberry Patch', kitchen: 'Fizz Works', shop: 'Soda Fountain', form: 'cup', look: 'jar', crop: 'bush', color: 0x8d7ad0, dark: 0x443a80 },
  honeyCake: { name: 'Honey Cake', tag: 'sweet', raw: 'Honey', farm: 'Bee Meadow', kitchen: 'Cake Kitchen', shop: 'Cake Shop', form: 'tart', look: 'box', crop: 'hive', color: 0xf0b33e, dark: 0x8d5b12 },
  snowCone: { name: 'Snow Cones', tag: 'frozen', raw: 'Spring water', farm: 'Mountain Spring', kitchen: 'Ice Mill', shop: 'Snow Cone Cart', form: 'tub', look: 'cone', crop: 'spring', color: 0x9bd4ec, dark: 0x3c7793 },
  toastie: { name: 'Cheese Toasties', tag: 'savoury', raw: 'Cheese milk', farm: 'Goat Pasture', kitchen: 'Melt Kitchen', shop: 'Toastie Shack', form: 'flour', look: 'box', crop: 'barn', color: 0xf2cd5c, dark: 0x94661a },
  pancake: { name: 'Pancakes', tag: 'bake', raw: 'Oats', farm: 'Oat Field', kitchen: 'Griddle House', shop: 'Pancake House', form: 'tart', look: 'bun', crop: 'grain', color: 0xe3a552, dark: 0x7e4d1c },
  veggieSoup: { name: 'Veggie Soup', tag: 'savoury', raw: 'Carrots', farm: 'Carrot Field', kitchen: 'Soup Kitchen', shop: 'Soup Bar', form: 'mix', look: 'cup', crop: 'veg', color: 0xe98a3a, dark: 0x8c4413 },
  melonSmoothie: { name: 'Melon Smoothies', tag: 'drink', raw: 'Melons', farm: 'Melon Patch', kitchen: 'Blend House', shop: 'Smoothie Bar', form: 'cup', look: 'jar', crop: 'veg', color: 0x8fd08a, dark: 0x3c7a45 },
  candyFloss: { name: 'Candy Floss', tag: 'sweet', raw: 'Sugar cane', farm: 'Sugar Field', kitchen: 'Spin House', shop: 'Floss Cart', form: 'tub', look: 'cone', crop: 'grain', color: 0xf3a9cf, dark: 0x994878 },
};
export const FIRST_MENU = ['peachCup', 'gardenTea', 'milkBun', 'iceCream', 'appleJam', 'chocolate', 'dumpling', 'fruitTart'];

export const ROWS = 8;
export const STAGES = ['farm', 'kitchen', 'shop'];
export const STAGE_VERB = ['Grow', 'Make', 'Sell'];

export const BAL = {
  stageBase: [1.25, 1.0, 1.12],      // units per second per level
  stageCost: [6, 9, 7.5],            // multiplied by the line's cost scale
  stageGrowth: [1.14, 1.16, 1.15],
  costScale: 12,                     // cost ratio between neighbouring lines
  priceScale: 3.6,                   // price ratio between neighbouring lines
  openFactor: 300,                   // opening cost relative to the line's cost scale
  recipeBase: 1500, recipeGrowth: 300, recipeMult: 2.2,
  adBase: 20000, adGrowth: 150, adMult: 1.35,
  lotBase: 900, lotGrowth: 7,
  starBase: 8, starGrowth: 1.6,
  trendMult: 2, outMult: 0.6, trendSeconds: 120,
  offlineRate: 0.5, offlineHours: 8,
  max: 1e300,
};

// Town goals as log10(earnings), one entry every TOWN_GOAL_STEP towns. Measured by
// `node scripts/pace-empire.mjs calibrate`: what a tireless bot earns in 25 to 60 minutes, then
// lowered tenfold. People play less tightly than the bot, and for them the last tenth dragged.
// Rerun it after changing any balance number above.
export const TOWN_GOAL_STEP = 2;
export const TOWN_GOALS = [
  9.70, 10.98, 12.38, 14.12, 16.43, 18.88, 21.18, 22.81, 24.19, 25.36, 26.65, 27.73, 28.73, 30.03,
  31.07, 32.13, 33.30, 34.34, 35.36, 36.60, 37.60, 38.61, 39.82, 40.82, 41.99, 42.99, 43.98, 45.14,
  46.20, 47.27, 48.30, 49.39, 50.36, 51.44, 52.59, 53.50, 54.67, 55.61, 56.72, 57.78, 58.83,
];

// Support buildings. A lot touches the line above it and the line below it.
export const SUPPORT = {
  greenhouse: { name: 'Greenhouse', stage: 0, base: 0.6, desc: 'farms of both neighbouring lines' },
  toolshed: { name: 'Tool Works', stage: 1, base: 0.6, desc: 'kitchens of both neighbouring lines' },
  plaza: { name: 'Market Plaza', stage: 2, base: 0.6, desc: 'shops of both neighbouring lines' },
  billboard: { name: 'Billboard', stage: -1, base: 0.3, desc: 'prices of both neighbouring lines' },
};

// Crew. Skills: rush = this line x5, cheer = whole town x2, cash = instant payday, sale = this line's upgrades at half price.
export const CREW = {
  mo: { name: 'Mo', animal: 'mole', tag: 'fruit', skill: 'rush', bio: 'Digs orchards, dislikes sunlight.' },
  pip: { name: 'Pip', animal: 'rabbit', tag: 'drink', skill: 'cash', bio: 'Never spills. Never sits, either.' },
  bram: { name: 'Bram', animal: 'bear', tag: 'bake', skill: 'rush', bio: 'Up at four to knead.' },
  fern: { name: 'Fern', animal: 'fox', tag: 'savoury', skill: 'sale', bio: 'Haggles for fun.' },
  suki: { name: 'Suki', animal: 'cat', tag: 'frozen', skill: 'cheer', bio: 'Cool under every kind of pressure.' },
  otto: { name: 'Otto', animal: 'dog', tag: 'sweet', skill: 'cash', bio: 'Tastes one in ten. Maybe two.' },
  wren: { name: 'Wren', animal: 'bird', tag: 'fruit', skill: 'cheer', bio: 'Sings the lunch specials.' },
  hugo: { name: 'Hugo', animal: 'frog', tag: 'drink', skill: 'rush', bio: 'Treats every kettle as a personal friend.' },
  tilly: { name: 'Tilly', animal: 'mouse', tag: 'savoury', skill: 'cash', bio: 'Knows a good cheese.' },
  gus: { name: 'Gus', animal: 'bear', tag: 'frozen', skill: 'sale', bio: 'Built his own ice house.' },
  nell: { name: 'Nell', animal: 'rabbit', tag: 'bake', skill: 'cheer', bio: 'Has opinions about crusts.' },
  ivo: { name: 'Ivo', animal: 'fox', tag: 'sweet', skill: 'rush', bio: 'Once sold candy floss in a storm.' },
};
export const SKILLS = {
  rush: { name: 'Rush', dur: 25, cd: 150, desc: 'This line works 5× faster for 25 s' },
  cheer: { name: 'Cheer', dur: 20, cd: 240, desc: 'The whole town earns 2× for 20 s' },
  cash: { name: 'Payday', dur: 0, cd: 180, desc: 'Collect 60 s of this line’s income now' },
  sale: { name: 'Bargain', dur: 15, cd: 200, desc: 'Upgrades on this line cost half for 15 s' },
};

export const PERKS = {
  fame: { name: 'Fame', max: Infinity, cost: 3, growth: 1.5, desc: l => `All income ×${(1.35 ** l).toFixed(2)}, in every town` },
  headstart: { name: 'Starter Fund', max: 9, cost: 2, growth: 1.8, desc: l => `Begin each new town with $${(l ? 60 * 12 ** (l - 1) : 0).toLocaleString('en')}` },
  thrift: { name: 'Good Suppliers', max: 10, cost: 4, growth: 1.6, desc: l => `Step upgrades cost ${4 * l}% less` },
  cookbook: { name: 'Family Cookbook', max: 5, cost: 8, growth: 2.4, desc: l => `New towns begin with ${l} recipe upgrade${l === 1 ? '' : 's'} on every line` },
  foreman: { name: 'Foreman', max: 1, cost: 6, growth: 1, desc: () => 'Automatically upgrades each line’s slowest step when it is cheap. Can be switched off.' },
  hands: { name: 'Quick Hands', max: 8, cost: 2, growth: 1.7, desc: l => `Helping by hand is ${l ? 2 ** l : 1}× stronger` },
  trend: { name: 'Trend Sense', max: 6, cost: 4, growth: 1.7, desc: l => `Trending food pays ×${(2 + l * 0.5).toFixed(1)}` },
  skill: { name: 'Crew Drills', max: 8, cost: 4, growth: 1.6, desc: l => `Crew skills recharge ${l * 6}% faster` },
  haggle: { name: 'Silver Tongue', max: 8, cost: 4, growth: 1.6, desc: l => `+${l * 20}% spoons from contracts and cook-offs` },
  charm: { name: 'Welcoming Town', max: 6, cost: 3, growth: 1.7, desc: l => `Golden guests visit ${l * 15}% more often` },
  night: { name: 'Night Shift', max: 5, cost: 3, growth: 1.8, desc: l => `Earn ${50 + l * 10}% of normal income while away` },
  larder: { name: 'Big Larder', max: 8, cost: 3, growth: 1.6, desc: l => `Away earnings last up to ${8 + l * 2} hours` },
};

export const BIOMES = {
  meadow: { name: 'Meadow', likes: [], ground: 0x9ed16a, grass: 0x8bc25a, tree: 0x5c9c45, tree2: 0x7bb655, sky: 0xcfeaf5, trunk: 0x7a5538, soil: 0xa97b50 },
  coast: { name: 'Coast', likes: ['frozen', 'savoury'], ground: 0xe9d8a2, grass: 0xd9c78d, tree: 0x4da07a, tree2: 0x72bd8f, sky: 0xbfe9f7, trunk: 0x9a7048, soil: 0xc09a68 },
  autumn: { name: 'Autumn hills', likes: ['bake', 'savoury'], ground: 0xc9b663, grass: 0xb8a352, tree: 0xd9743a, tree2: 0xe8a13f, sky: 0xf6e3c8, trunk: 0x6a4630, soil: 0x94663f },
  snow: { name: 'Snowfields', likes: ['bake', 'sweet'], ground: 0xe9f1f6, grass: 0xd6e4ec, tree: 0x4d8577, tree2: 0xa9cfd0, sky: 0xdbe9f5, trunk: 0x6b5344, soil: 0xa58c78 },
  blossom: { name: 'Blossom valley', likes: ['fruit', 'sweet'], ground: 0xb7d98a, grass: 0xa2ca78, tree: 0xf0a5bf, tree2: 0xf7c7d6, sky: 0xf8e4ec, trunk: 0x7b5142, soil: 0xa9795a },
  mesa: { name: 'Red mesa', likes: ['drink', 'frozen'], ground: 0xdf9f6c, grass: 0xd08d5b, tree: 0x7f9b55, tree2: 0x9bb068, sky: 0xfbe2c5, trunk: 0x80573a, soil: 0xb26f45 },
};
export const TRAITS = {
  plain: { name: 'Friendly town', desc: 'No surprises. A good place to learn the trade.' },
  cheap: { name: 'Cheap land', desc: 'Step upgrades cost 25% less.' },
  farms: { name: 'Rich soil', desc: 'Farms work 60% faster.' },
  kitchens: { name: 'Old bakers’ guild', desc: 'Kitchens work 60% faster.' },
  shops: { name: 'Busy high street', desc: 'Shops work 60% faster.' },
  trendy: { name: 'Fashion capital', desc: 'Trends pay 1 extra multiple and change twice as fast.' },
  sleepy: { name: 'Night market', desc: 'Away earnings are doubled.' },
  festival: { name: 'Festival town', desc: 'Golden guests visit twice as often.' },
  lots: { name: 'Wide plots', desc: 'Support buildings are 50% stronger.' },
};
export const TOWN_NAMES = [
  ['Moss', 'Amber', 'Willow', 'Pepper', 'Clover', 'Marble', 'Honey', 'Cinder', 'Juniper', 'Copper', 'Plum', 'Thistle', 'Barley', 'Silver', 'Maple', 'Saffron'],
  ['light', 'brook', 'ford', 'haven', 'wick', 'mere', 'field', 'gate', 'port', 'combe', 'ridge', 'stead'],
];

// Choices that pop up while playing. Effects are applied by applyEffect in sim.js.
export const DILEMMAS = [
  { who: 'A food critic', text: 'wants a private tasting. It would slow service, but the review could be glowing.', a: { label: 'Host the tasting', fx: [['buff', 0.6, 30], ['later', 'buff', 2.2, 90, 30]], hint: 'Income −40% for 30 s, then ×2.2 for 90 s' }, b: { label: 'Not today', fx: [['cash', 20]], hint: '20 s of income' } },
  { who: 'The school', text: 'asks you to feed the sports day.', a: { label: 'Donate lunch', fx: [['cash', -60], ['tokens', 4]], hint: 'Costs 60 s of income, +4 spoons' }, b: { label: 'Offer a discount', fx: [['cash', 45]], hint: '45 s of income' } },
  { who: 'A travelling merchant', text: 'offers a mystery crate. No refunds.', a: { label: 'Buy the crate', fx: [['gamble', 60, 240, 0.5]], hint: 'Costs 60 s of income. Even odds of 240 s back' }, b: { label: 'Keep walking', fx: [], hint: 'Nothing happens' } },
  { who: 'Your crew', text: 'would like an afternoon off by the river.', a: { label: 'Give them the day', fx: [['buff', 0.5, 40], ['cooldowns', 0]], hint: 'Income halves for 40 s, all skills recharge' }, b: { label: 'Bring snacks instead', fx: [['cash', -20], ['buff', 1.3, 60]], hint: 'Costs 20 s of income, ×1.3 for 60 s' } },
  { who: 'A film crew', text: 'wants to shoot on your street.', a: { label: 'Roll cameras', fx: [['buff', 1.8, 75]], hint: 'Income ×1.8 for 75 s' }, b: { label: 'Charge a location fee', fx: [['cash', 90]], hint: '90 s of income now' } },
  { who: 'The mayor', text: 'needs a sponsor for the new fountain.', a: { label: 'Sponsor it', fx: [['cash', -90], ['tokens', 6]], hint: 'Costs 90 s of income, +6 spoons' }, b: { label: 'Send flowers', fx: [['tokens', 1]], hint: '+1 spoon' } },
  { who: 'A rival cook', text: 'dares you to a bet on today’s takings.', a: { label: 'Take the bet', fx: [['gamble', 45, 135, 0.6]], hint: 'Costs 45 s of income. 60% chance of 135 s back' }, b: { label: 'Laugh it off', fx: [['cash', 10]], hint: '10 s of income' } },
  { who: 'A farmer', text: 'has a glut of produce and a full cart.', a: { label: 'Take it all', fx: [['cash', -30], ['buff', 1.6, 80]], hint: 'Costs 30 s of income, ×1.6 for 80 s' }, b: { label: 'Take a basket', fx: [['cash', 30]], hint: '30 s of income' } },
  { who: 'A trend writer', text: 'will print whatever you tell them.', a: { label: 'Shift the fashion', fx: [['trend']], hint: 'The next trend starts right now' }, b: { label: 'Tell the truth', fx: [['tokens', 1]], hint: '+1 spoon' } },
  { who: 'A lost tour bus', text: 'has stopped outside. Forty hungry visitors.', a: { label: 'Feed everyone', fx: [['buff', 2.5, 35]], hint: 'Income ×2.5 for 35 s' }, b: { label: 'Sell them maps', fx: [['cash', 50]], hint: '50 s of income' } },
];

export const RIVALS = ['Baron Bunsworth', 'Madame Glaze', 'The Fry Brothers', 'Count Custard', 'Big Batch Inc.', 'Chef Vinaigre', 'Duchess Dumpling'];

// Endless trophies: tier n needs base * growth^n.
export const TROPHIES = {
  earned: { name: 'Money maker', unit: 'earned in total', base: 1e4, growth: 100, money: true },
  units: { name: 'Crowd feeder', unit: 'portions served', base: 1e3, growth: 10 },
  levels: { name: 'Builder', unit: 'step upgrades bought', base: 50, growth: 2.2 },
  contracts: { name: 'Reliable partner', unit: 'contracts finished', base: 3, growth: 2 },
  cookoffs: { name: 'Cook-off champion', unit: 'cook-offs won', base: 2, growth: 2 },
  golden: { name: 'Golden host', unit: 'golden guests greeted', base: 5, growth: 2.2 },
  training: { name: 'Mentor', unit: 'crew levels trained', base: 5, growth: 1.9 },
  towns: { name: 'Empire builder', unit: 'towns completed', base: 1, growth: 2 },
};

// How each kind of food is run. The numbers live in lineRule() in sim.js.
export const LINE_RULES = {
  fruit: { on: 'Ripe ×1.5', off: 'Grow 2× ahead for ripe ×1.5', help: 'Fruit pays ×1.5 when the farm is at least twice as fast as the slower of the other two steps.' },
  drink: { on: 'Refills', off: 'Tap to pour refills', help: 'Each tap pours refills and raises the price, up to double. It fades over 45 seconds.' },
  bake: { on: 'Tray ready: tap!', off: 'Tray baking', help: 'A tray bakes every 45 seconds. Tap to sell it for 20 seconds of income.' },
  frozen: { on: 'Ice cold ×1.5', off: 'Sell 1.6× ahead for ×1.5', bad: 'Melting ×0.8', help: 'Frozen food melts when selling is the slowest step. Keep the shop 1.6 times ahead for ×1.5.' },
  sweet: { on: 'Sugar rush ×2', off: 'Upgrade for a sugar rush', help: 'Any upgrade you buy here starts a 15 second sugar rush: double price.' },
  savoury: { on: 'Simmering', off: 'Left to simmer', help: 'The pot simmers up to double price over 4 minutes. Buying a Make upgrade starts it again, so buy in bulk.' },
};
