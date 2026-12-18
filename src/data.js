// Beekeeper game data. All times are in game seconds; money in coins; honey and wax in lb.

export const GAME_ID = 'beekeeper';
export const SAVE_KEY = 'beekeeper.save';
export const MUTE_KEY = 'beekeeper.muted';
export const SAVE_VERSION = 1;

/** One year is four seasons. */
export const SEASON_LEN = 150;
export const YEAR_LEN = SEASON_LEN * 4;
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
export const SEASON_NAMES = { spring: 'Spring', summer: 'Summer', autumn: 'Autumn', winter: 'Winter' };

/** Offline progress is capped. The Night Lantern upgrade raises the cap. */
export const OFFLINE_CAP_H = 8;

/**
 * Flowers. Each patch gives nectar while it blooms; its honey sells for `price` a lb.
 * `rate` is lb of nectar a second a patch can give; `cost` is the price to sow a patch.
 */
export const FLOWERS = {
  dandelion: { name: 'Dandelion', honey: 'Dandelion honey', color: '#f4c430', center: '#e0a800', cost: 4, rate: 0.1, price: 4, seasons: ['spring', 'autumn'], meadows: ['home'], shape: 'puff' },
  clover: { name: 'Clover', honey: 'Clover honey', color: '#f2f2f2', center: '#e6a3c2', cost: 12, rate: 0.14, price: 8, seasons: ['spring', 'summer'], meadows: ['home', 'hill', 'orchard', 'river'], shape: 'clover' },
  rapeseed: { name: 'Oilseed rape', honey: 'Rapeseed honey', color: '#f7e14a', center: '#d9b80f', cost: 40, rate: 0.3, price: 5, seasons: ['spring'], meadows: ['home', 'orchard'], shape: 'cluster' },
  lavender: { name: 'Lavender', honey: 'Lavender honey', color: '#9b7fd4', center: '#6e55a8', cost: 80, rate: 0.16, price: 20, seasons: ['summer'], meadows: ['home', 'hill', 'river'], seed: 200, shape: 'spike' },
  sunflower: { name: 'Sunflower', honey: 'Sunflower honey', color: '#f6b51e', center: '#6b3f1d', cost: 300, rate: 0.26, price: 36, seasons: ['summer', 'autumn'], meadows: ['home', 'orchard', 'river'], seed: 1000, shape: 'big' },
  buckwheat: { name: 'Buckwheat', honey: 'Buckwheat honey', color: '#f7efe4', center: '#b55a3c', cost: 1500, rate: 0.22, price: 80, seasons: ['summer', 'autumn'], meadows: ['home', 'hill', 'river'], seed: 5000, shape: 'cluster' },
  borage: { name: 'Borage', honey: 'Borage honey', color: '#5b8fe0', center: '#2c4f9a', cost: 2500, rate: 0.2, price: 60, seasons: ['summer', 'autumn'], meadows: ['home', 'hill'], seed: 8000, shape: 'blossom' },
  ivy: { name: 'Ivy', honey: 'Ivy honey', color: '#c9d36a', center: '#6f8a2e', cost: 20000, rate: 0.24, price: 120, seasons: ['autumn'], meadows: ['home', 'hill', 'orchard', 'river'], seed: 40000, shape: 'cluster' },
  thyme: { name: 'Wild thyme', honey: 'Thyme honey', color: '#d8a1d8', center: '#8a4f8a', cost: 6000, rate: 0.2, price: 180, seasons: ['spring', 'summer'], meadows: ['hill'], shape: 'cluster' },
  rosemary: { name: 'Rosemary', honey: 'Rosemary honey', color: '#8fa8e8', center: '#4a5fa8', cost: 40000, rate: 0.2, price: 260, seasons: ['spring', 'summer'], meadows: ['hill'], shape: 'spike' },
  heather: { name: 'Heather', honey: 'Heather honey', color: '#c45a9c', center: '#7a2d5e', cost: 25000, rate: 0.24, price: 400, seasons: ['autumn'], meadows: ['hill'], shape: 'spike' },
  winterheath: { name: 'Winter heath', honey: 'Winter heath honey', color: '#e98bb0', center: '#a8456f', cost: 80000, rate: 0.12, price: 800, seasons: ['winter'], meadows: ['hill', 'orchard'], shape: 'spike' },
  orange: { name: 'Orange blossom', honey: 'Orange blossom honey', color: '#fffaf0', center: '#f29b38', cost: 500000, rate: 0.32, price: 2000, seasons: ['spring'], meadows: ['orchard'], shape: 'blossom' },
  apple: { name: 'Apple blossom', honey: 'Apple honey', color: '#f8d3dc', center: '#d97a8f', cost: 150000, rate: 0.28, price: 900, seasons: ['spring', 'summer'], meadows: ['orchard'], shape: 'blossom' },
  acacia: { name: 'Acacia', honey: 'Acacia honey', color: '#fbf8ee', center: '#e3dbb0', cost: 300000, rate: 0.3, price: 1400, seasons: ['spring'], meadows: ['orchard'], shape: 'spike' },
  linden: { name: 'Linden', honey: 'Linden honey', color: '#e3edb0', center: '#9bb04a', cost: 2500000, rate: 0.48, price: 5000, seasons: ['summer'], meadows: ['river'], shape: 'cluster' },
  chestnut: { name: 'Sweet chestnut', honey: 'Chestnut honey', color: '#efe3b0', center: '#8a6a2a', cost: 4000000, rate: 0.4, price: 4000, seasons: ['summer'], meadows: ['river'], shape: 'spike' },
  meadowsweet: { name: 'Meadowsweet', honey: 'Meadowsweet honey', color: '#fbf7e8', center: '#d8cfa0', cost: 8000000, rate: 0.44, price: 12000, seasons: ['summer', 'autumn'], meadows: ['river'], shape: 'cluster' },
};
export const FLOWER_IDS = Object.keys(FLOWERS);

/** Meadows. Home is free; the rest are bought in the shop. */
export const MEADOWS = {
  home: { name: 'Home Meadow', plots: 6, maxPlots: 12, hives: 6, cost: 0, sky: '#bfe3f2', grass: '#9ccc6b', grassDark: '#7cb24f' },
  hill: { name: 'Heather Hill', plots: 8, maxPlots: 12, hives: 6, cost: 40000, sky: '#c9d8ea', grass: '#9fb87a', grassDark: '#7f9a5c' },
  orchard: { name: 'Old Orchard', plots: 8, maxPlots: 12, hives: 6, cost: 1500000, sky: '#d6e9f0', grass: '#a6cf7a', grassDark: '#83b058' },
  river: { name: 'River Meadow', plots: 10, maxPlots: 14, hives: 8, cost: 20000000, sky: '#c4e4ee', grass: '#8fc98a', grassDark: '#6daa69' },
  /** Opens after the royal warrant: every flower grows here. */
  royal: { label: 'Royal', tint: '#b98ae6', name: 'Royal Garden', plots: 12, maxPlots: 16, hives: 8, cost: 1e9, all: true, afterWarrant: true, sky: '#cfe6f5', grass: '#97cf7c', grassDark: '#74b25a' },
};
export const MEADOW_IDS = Object.keys(MEADOWS);

/** Bees. Numbers are bees (not thousands). */
export const BEE = {
  /** lb of nectar a bee can bring in per second when flowers allow */
  forage: 4e-5,
  /** honey made from a lb of nectar */
  ripen: 0.5,
  /** lb of honey a bee eats per second in winter */
  eat: 8e-6,
  startPop: 8000,
  baseCap: 20000,
  /** fraction of the gap to the cap filled per second, by season */
  grow: { spring: 0.006, summer: 0.004, autumn: 0.0015, winter: 0 },
  /** natural winter loss per second */
  winterLoss: 0.0012,
  minPop: 1500,
};

/** Sugar syrup fed in autumn or winter: lb of feed per purchase and its price. New hives come with some. */
export const SYRUP = { lb: 10, cost: 15, starter: 12 };

/** Hive storage: the brood box plus honey supers. */
export const HIVE = { baseStore: 30, superStore: 30, maxSupers: 6 };
/** Honey left in a hive when you harvest, so the bees can winter on it. */
export const DEFAULT_RESERVE = 25;
/** Wax that comes with each lb of honey harvested. */
export const WAX_PER_LB = 0.06;

/** Things made at the workbench. */
export const PRODUCTS = {
  jar: { short: 'Jars', name: 'Honey jar', plural: 'jars', emoji: '🍯', time: 3, honey: 1, wax: 0, cost: 0.5, mult: 1.8, unlock: 'labels', store: 'jars', perHoney: true, stat: 'jars' },
  comb: { short: 'Comb', name: 'Cut comb', plural: 'boxes of cut comb', emoji: '🧇', time: 5, honey: 1, wax: 0.1, cost: 0.5, mult: 2.4, unlock: 'combframes', store: 'comb', perHoney: true, stat: 'comb', season: { summer: 1.15 } },
  candle: { short: 'Candles', name: 'Beeswax candle', plural: 'candles', emoji: '🕯️', time: 6, honey: 0, wax: 0.25, cost: 0, value: 9, unlock: 'molds', store: 'candles', perHoney: false, stat: 'candles', season: { autumn: 1.2, winter: 1.6 } },
  polish: { short: 'Polish', name: 'Beeswax polish', plural: 'tins of polish', emoji: '🥫', time: 10, honey: 0, wax: 0.6, cost: 2, value: 34, unlock: 'tins', store: 'polish', perHoney: false, stat: 'polish' },
  mead: { short: 'Mead', name: 'Mead', plural: 'bottles of mead', emoji: '🍷', time: 120, honey: 3, wax: 0, cost: 2, mult: 9, unlock: 'cellar', store: 'mead', perHoney: true, stat: 'mead', season: { winter: 1.2 }, line: 'cellar' },
  cake: { short: 'Cakes', name: 'Honey cake', plural: 'honey cakes', emoji: '🍰', time: 60, honey: 2, wax: 0, cost: 4, mult: 6, unlock: 'oven', store: 'cake', perHoney: true, stat: 'cakes', season: { autumn: 1.25, winter: 1.25 }, line: 'oven' },
};
/** Production lines: the workbench does one job at a time; the cellar's barrels and the ovens work side by side. */
export const LINES = {
  bench: { name: 'Workbench', cap: 1, speed: 1 },
  cellar: { name: 'Mead cellar', cap: 6, speed: 1 },
  oven: { name: 'Bakehouse oven', cap: 2, speed: 1 },
};
/** Bulk honey sells for more in winter (little about) and a bit less in the summer glut. */
export const HONEY_SEASON = { spring: 1, summer: 0.9, autumn: 1.05, winter: 1.35 };
export const WAX_PRICE = 5;

/** After the warrant: each further 10× in coins earned adds a star, and each star adds 10% to every stall price. */
export const STARS = { first: 2.5e9, step: 10, bonus: 1.1 };

/** Selling the apiary after the warrant: favour = floor(sqrt(coins earned this run / per)). Each point adds price% to every price and forage% to every flower, for good. */
/** Above `softAt` favour the warrant target grows linearly (exponent 1) instead of ^warrantExp. */
export const FAVOUR = { per: 2.5e7, price: 0.1, forage: 0.05, warrant: 2.5e8, warrantExp: 1.5, softAt: 100, overflowAt: 3, overflowExp: 0.25 };

/** Customer orders at the stall. */
export const ORDERS = { first: 45, gapMin: 50, gapMax: 110, max: 3, lifeMin: 150, lifeMax: 260 };
/** After the royal warrant, some orders come from the court: bigger, slower, and better paid. */
export const ROYAL_ORDERS = { chance: 0.35, size: 3, life: 1.5, bonus: 1.5, who: ['the palace kitchen', 'the royal chapel', "the Queen's table", 'the royal nursery', 'a state banquet'] };
export const CUSTOMERS = ['the baker', 'a tea shop', 'the inn', 'a chemist', 'the vicarage', 'a candle maker', 'the school fete', 'a wedding party', 'the mill', 'a sweet shop', 'the doctor', 'a cheesemonger'];

/** Queen strains, raised in the queen-rearing yard. */
export const STRAINS = {
  golden: { label: 'Golden', tint: '#f5c242', name: 'Golden queen', blurb: 'Forages 30% more', cost: 2500, time: 120, forage: 1.3 },
  dark: { label: 'Dark', tint: '#8c6a3c', name: 'Dark queen', blurb: 'Eats 45% less in winter, loses fewer bees', cost: 2500, time: 120, winter: 0.55 },
  gentle: { label: 'Gentle', tint: '#f2d38a', name: 'Gentle queen', blurb: 'Colony grows 40% bigger', cost: 4000, time: 150, cap: 1.4 },
  royal: { name: 'Royal queen', blurb: 'All three, a little less of each', cost: 400000, time: 300, forage: 1.2, winter: 0.7, cap: 1.25 },
  // Heritage breeds: unlocked for good by milestones across runs (see BREED_UNLOCKS). Every new run starts
  // with a queen of the strongest unlocked breed waiting in the yard.
  black: { label: 'Black', tint: '#6b5640', heritage: true, name: 'Mountain Black queen', blurb: 'Eats 55% less in winter, forages 15% more', cost: 20000, time: 150, winter: 0.45, forage: 1.15 },
  ligurian: { label: 'Ligurian', tint: '#ffd84d', heritage: true, name: 'Ligurian Gold queen', blurb: 'Forages 45% more, colony 20% bigger', cost: 150000, time: 180, forage: 1.45, cap: 1.2 },
  waxer: { label: 'Wax-maker', tint: '#e9c98a', heritage: true, name: 'Wax-maker queen', blurb: 'Twice the wax at every harvest, forages 20% more', cost: 60000, time: 150, wax: 2, forage: 1.2 },
  calm: { label: 'Calm', tint: '#9cc6dc', heritage: true, name: 'Carpathian Calm queen', blurb: 'Colony 60% bigger, never swarms, forages 15% more', cost: 2000000, time: 240, cap: 1.6, forage: 1.15, noSwarm: true },
  crown: { label: 'Crown', tint: '#c99af0', heritage: true, name: 'Crown-line queen', blurb: 'Forages 60% more, colony 50% bigger, eats half in winter, 1.5× wax', cost: 30000000, time: 300, forage: 1.6, cap: 1.5, winter: 0.5, wax: 1.5 },
};

/** How each heritage breed is unlocked; `s` is the state of the current run (favour and runs carry over). */
export const BREED_UNLOCKS = {
  black: { text: 'Sell the apiary once', test: (s) => (s.runs || 0) >= 1 },
  ligurian: { text: 'Hold 10 royal favour', test: (s) => (s.favour || 0) >= 10 },
  waxer: { text: 'Sell the apiary three times', test: (s) => (s.runs || 0) >= 3 },
  calm: { text: 'Hold 20 royal favour', test: (s) => (s.favour || 0) >= 20 },
  crown: { text: 'Hold 40 royal favour', test: (s) => (s.favour || 0) >= 40 },
};

/**
 * Shop upgrades. `max` levels; cost of level n (0-based) is cost × growth^n.
 * `req` is a condition checked against state (see sim.js `shopReq`).
 */
export const UPGRADES = {
  labels: { name: 'Jar labels', blurb: 'Bottle honey in labelled jars at the workbench (1.8× the bulk price).', cost: 150, max: 1, cat: 'market' },
  molds: { name: 'Candle molds', blurb: 'Pour beeswax candles (9 each, vs 5 a lb of wax).', cost: 400, max: 1, cat: 'market' },
  bench: { name: 'Bigger workbench', blurb: 'Work faster at the bench: +60% speed a level.', cost: 600, growth: 3.2, max: 5, cat: 'market' },
  sign: { name: 'Stall sign', blurb: 'More passers-by: everything sells for 15% more a level.', cost: 300, growth: 3.2, max: 12, cat: 'market' },
  combframes: { name: 'Comb frames', blurb: 'Cut whole comb from the frames (honey and a little wax, 2.4× the bulk price, dearer in summer).', cost: 3000, max: 1, cat: 'market' },
  tins: { name: 'Polish tins', blurb: 'Turn beeswax into furniture polish (34 a tin, from 0.6 lb of wax).', cost: 12000, max: 1, cat: 'market' },
  cellar: { name: 'Mead cellar', blurb: 'Brew mead from honey in 6 barrels at once (3 lb of honey makes a bottle worth 9 lb; slow).', cost: 8000, max: 1, cat: 'market' },
  oven: { name: 'Bakehouse oven', blurb: 'Bake honey cakes two at a time (2 lb of honey makes a cake worth 6 lb; dearer in autumn and winter).', cost: 600000, max: 1, cat: 'market' },
  apprentice: { name: 'Bench apprentice', blurb: 'Keeps the workbench busy on its own with whatever earns most.', cost: 6000, max: 1, cat: 'market' },
  keeper: { name: 'Stall keeper', blurb: 'Sells everything you make and harvest automatically, even while you are away.', cost: 2000, max: 1, cat: 'market' },
  extractor: { name: 'Honey extractor', blurb: 'Harvests full hives automatically, even while you are away.', cost: 1200, max: 1, cat: 'hives' },
  smoker: { name: 'Better smoker', blurb: '+25% wax from every harvest a level.', cost: 250, growth: 3, max: 4, cat: 'hives' },
  wraps: { name: 'Winter wraps', blurb: 'Insulated hives: bees eat 30% less and lose fewer in winter.', cost: 1500, max: 1, cat: 'hives' },
  mitetreat: { name: 'Mite treatment', blurb: 'Hives shrug off mites at once.', cost: 3000, max: 1, cat: 'hives' },
  traps: { name: 'Wasp traps', blurb: 'Wasps no longer rob your hives.', cost: 2500, max: 1, cat: 'hives' },
  soil: { name: 'Rich soil', blurb: 'Every flower patch gives 25% more nectar a level.', cost: 500, growth: 3.4, max: 12, cat: 'meadow' },
  vane: { name: 'Weather vane', blurb: 'Rain stops foraging for half as long.', cost: 1800, max: 1, cat: 'meadow' },
  yard: { name: 'Queen-rearing yard', blurb: 'Raise new queens with special traits for your hives. Your first one is free.', cost: 3500, max: 1, cat: 'hives' },
  lantern: { name: 'Night lantern', blurb: 'Offline progress counts up to 16 hours instead of 8.', cost: 150000, max: 1, cat: 'meadow' },
};

export const ACHIEVEMENTS = [
  { id: 'firstHarvest', name: 'First comb', blurb: 'Harvest honey for the first time.' },
  { id: 'firstSale', name: 'Open for business', blurb: 'Sell something at the stall.' },
  { id: 'sow10', name: 'Green thumb', blurb: 'Sow 10 flower patches.' },
  { id: 'hives3', name: 'Small apiary', blurb: 'Keep 3 hives.' },
  { id: 'hives10', name: 'Busy apiary', blurb: 'Keep 10 hives.' },
  { id: 'hives24', name: 'Bee baron', blurb: 'Keep 24 hives.' },
  { id: 'bees100k', name: 'Hundred thousand wings', blurb: 'Have 100,000 bees.' },
  { id: 'bees1m', name: 'A million bees', blurb: 'Have 1,000,000 bees.' },
  { id: 'winter1', name: 'Through the cold', blurb: 'Bring every hive through a winter.' },
  { id: 'jar100', name: 'Pantry full', blurb: 'Fill 100 jars.' },
  { id: 'candle100', name: 'Candlelight', blurb: 'Pour 100 candles.' },
  { id: 'mead10', name: 'Mead maker', blurb: 'Brew 10 bottles of mead.' },
  { id: 'comb50', name: 'Straight from the frame', blurb: 'Cut 50 boxes of comb.' },
  { id: 'polish25', name: 'Shine', blurb: 'Fill 25 tins of polish.' },
  { id: 'cake25', name: 'Bakehouse', blurb: 'Bake 25 honey cakes.' },
  { id: 'winterSale', name: 'Winter market', blurb: 'Sell honey in winter, when it fetches the most.' },
  { id: 'winters5', name: 'Old hand', blurb: 'Bring every hive through 5 winters.' },
  { id: 'queen', name: 'Long live the queen', blurb: 'Install a reared queen.' },
  { id: 'royal', name: 'Royal court', blurb: 'Install a royal queen.' },
  { id: 'hill', name: 'Up the hill', blurb: 'Open Heather Hill.' },
  { id: 'orchard', name: 'In the orchard', blurb: 'Open the Old Orchard.' },
  { id: 'river', name: 'Down by the river', blurb: 'Open River Meadow.' },
  { id: 'varieties6', name: 'Taster', blurb: 'Harvest 6 kinds of honey.' },
  { id: 'varieties12', name: 'Connoisseur', blurb: 'Harvest every kind of honey.' },
  { id: 'earn10k', name: 'Market regular', blurb: 'Earn 10,000 coins in total.' },
  { id: 'earn1m', name: 'Honey fortune', blurb: 'Earn 1,000,000 coins in total.' },
  { id: 'earn100m', name: 'Royal warrant', blurb: 'Earn 100,000,000 coins in total.' },
  { id: 'storm', name: 'Weathered', blurb: 'Ride out 10 rain showers.' },
  { id: 'royalGarden', name: 'By appointment', blurb: 'Open the Royal Garden.' },
  { id: 'breed1', name: 'Heritage line', blurb: 'Unlock a heritage bee breed.' },
  { id: 'breedAll', name: 'Studbook', blurb: 'Unlock all five heritage breeds.' },
  { id: 'crownHive', name: 'Crowned', blurb: 'Install a Crown-line queen.' },
  { id: 'prestige1', name: 'A fresh start', blurb: 'Sell your apiary for royal favour.' },
  { id: 'royal1', name: 'By appointment', blurb: 'Fill a royal commission.' },
  { id: 'royal10', name: 'Court supplier', blurb: 'Fill 10 royal commissions.' },
  { id: 'royal30', name: 'Purveyor to the crown', blurb: 'Fill 30 royal commissions.' },
  { id: 'prestige3', name: 'Thrice sold', blurb: 'Sell your apiary three times.' },
  { id: 'favour20', name: 'Royal favourite', blurb: 'Hold 20 points of royal favour.' },
  { id: 'star1', name: 'Warrant star', blurb: 'Earn a star on your royal warrant.' },
  { id: 'star5', name: 'Five stars', blurb: 'Earn five stars on your royal warrant.' },
  { id: 'swarm', name: 'Swarm catcher', blurb: 'Catch a swarm into a new hive.' },
  { id: 'order1', name: 'Made to order', blurb: 'Fill a customer order at the stall.' },
  { id: 'order25', name: 'Regulars', blurb: 'Fill 25 customer orders.' },
  { id: 'order100', name: 'Talk of the market', blurb: 'Fill 100 customer orders.' },
];

/** The long arc: goals shown one at a time. `test(s)` reads derived stats from sim.js. */
export const GOALS = [
  { id: 'g1', text: 'Harvest your first honey', test: (g) => g.harvested >= 1 },
  { id: 'g2', text: 'Sow 4 flower patches', hint: 'tap an empty plot: dandelion 4¢, clover 12¢', test: (g) => g.patches >= 4 },
  { id: 'g3', text: 'Build a second hive', hint: 'Hives tab, 60¢', test: (g) => g.hives >= 2 },
  { id: 'g4', text: 'Earn 500 coins', test: (g) => g.earned >= 500 },
  { id: 'g5', text: 'Bottle 20 jars of honey', hint: 'buy Jar labels in the Shop', test: (g) => g.jars >= 20 },
  { id: 'g6', text: 'Bring your bees through a winter', hint: 'no hive may run out of food', test: (g) => g.winters >= 1 },
  { id: 'g7', text: 'Keep 5 hives', test: (g) => g.hives >= 5 },
  { id: 'g8', text: 'Raise and install a queen', hint: 'Queen-rearing yard in the Shop, then the Queens tab: the first queen is free', test: (g) => g.queens >= 1 },
  { id: 'g9', text: 'Open Heather Hill', test: (g) => g.meadows >= 2 },
  { id: 'g10', text: 'Harvest heather honey', test: (g) => g.kinds.includes('heather') },
  { id: 'g11', text: 'Earn 100,000 coins', test: (g) => g.earned >= 1e5 },
  { id: 'g12', text: 'Keep 12 hives', test: (g) => g.hives >= 12 },
  { id: 'g13', text: 'Open the Old Orchard', test: (g) => g.meadows >= 3 },
  { id: 'g14', text: 'Brew 25 bottles of mead', test: (g) => g.mead >= 25 },
  { id: 'g15', text: 'Earn 1,000,000 coins', test: (g) => g.earned >= 1e6 },
  { id: 'g15b', text: 'Harvest orange blossom honey', hint: 'Old Orchard, blooms in spring', test: (g) => g.kinds.includes('orange') },
  { id: 'g15c', text: 'Fill 25 customer orders', hint: 'Stall tab', test: (g) => g.orders >= 25 },
  { id: 'g15d', text: 'Earn 10,000,000 coins', test: (g) => g.earned >= 1e7 },
  { id: 'g17', text: 'Open River Meadow', test: (g) => g.meadows >= 4 },
  { id: 'g16', text: 'Have 500,000 bees', test: (g) => g.bees >= 5e5 },
  { id: 'g18', text: 'Harvest every kind of honey', test: (g) => g.kinds.length >= FLOWER_IDS.length },
  { id: 'g19', text: 'Keep 26 hives', test: (g) => g.hives >= 26 },
  { id: 'g20', text: 'Earn 250,000,000 coins: a royal warrant', test: (g) => g.earned >= g.warrantNeed },
];
