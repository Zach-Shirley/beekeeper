# Beekeeper

**Tend hives in a quiet meadow. Sow flowers, harvest a dozen kinds of honey, and sell it at your market stall.**

A calm idle game for phone and desktop. Bees fly from your hives to the flowers you plant and bring the nectar home. Each of 18 flowers makes its own honey at its own price. Harvest it and sell it in bulk, or turn it into jars, cut comb, beeswax candles, polish, mead and honey cakes. Then grow: more hives and supers, a queen-rearing yard, three more meadows and a long climb to a royal warrant.

**Play it:** https://zach-shirley.github.io/beekeeper/

## How to play

- **Harvest.** A hive's gauge fills as the bees bring nectar in. Tap the hive (or Harvest in the Hives tab) to take the honey. Supers add room.
- **Sell.** The Stall tab sells honey and wax. Prices follow the seasons: honey fetches 35% more in winter and 10% less in the summer glut; candles sell best in autumn and winter.
- **Make.** Shop upgrades unlock six products on three production lines. The workbench does one job at a time (jars 1.8×, cut comb 2.4×, candles, polish) and works 50% faster on long winter evenings; the cellar brews 6 barrels of mead at once and the bakehouse oven bakes 2 honey cakes. An apprentice keeps every line busy with whatever earns most. Waiting jobs can be cancelled for their ingredients, and nothing (selling, crafting, the apprentice) touches stock held for an open order.
- **Orders.** Now and then a customer (the baker, the inn, a wedding party...) asks for a set amount of a honey, jars, candles or mead before a deadline, and pays 1.6 to 2.4 times the stall price. "Sell everything" keeps back what open orders need.
- **Sow.** Tap a plot to sow or replant. Flowers bloom in their own seasons, and each extra kind in bloom adds 15% nectar to the whole meadow, so a mixed meadow beats a single crop. Lavender, sunflower, buckwheat, borage and ivy need seeds first. Ivy blooms in autumn in every meadow, handy for winter stores.
- **Balance bees and flowers.** The Hives tab says which one is holding you back: more bees than flowers, or the other way round.
- **Seasons.** One year is 10 minutes: spring growth, a busy summer, an autumn harvest, then winter. In winter the bees live on stored honey. Harvests from autumn onward leave a reserve in each hive (automatically the winter's need plus 15%, or set by hand), and you can feed sugar syrup to a hive that is short. From autumn on, the top bar counts down to winter, and any hive short of winter food raises a red toast, a `!` on the Hives tab and a "Feed all short hives" button. Hard frosts make the bees burn food faster unless the hives have winter wraps (only slightly in the first winter). A hive that runs out shrinks.
- **Light events.** Rain keeps the bees home for a while, a summer warm spell boosts nectar, mites slowly shrink a hive until treated, wasps rob a hive, and a crowded hive may swarm: tap the swarm to catch it in a new hive.
- **Queens.** The queen-rearing yard raises golden (forage more), dark (hardy in winter), gentle (bigger colonies) and royal queens. The yard costs 1,500 coins and the first queen raised in each run is free. A scripted player clicking real buttons (sowing the first affordable flower, bottling jars, spending freely) saved for the old 3,500 yard for 38–42 minutes and never reached it while spending; with 1,500 it took about 28 minutes of saving. The arc bot's warrant stayed at 3h13 active and 3h55 lazy (slowest of 5; v1.12 was 3h14 and 4h00). The goal bar shows how much is saved toward the yard and Heather Hill and how long that takes at your rate, with tips to earn faster when it is long. The Meadow tab also shows a 💡 replant tip (the weakest plot and a flower worth at least twice as much, seeds included in the one-tap price; the tab shows 💡 when it is affordable). A scripted player that sows the cheapest flower but follows that tip opened Heather Hill at 63 minutes (one that never replants was about 7h 47m away); the arc bot is unchanged at 0h55 / 1h06 for Heather Hill and 3h13 / 3h55 for the warrant..
- **Meadows.** Heather Hill (wild thyme, rosemary, heather, winter heath), the Old Orchard (apple, acacia and orange blossom) and River Meadow (linden, sweet chestnut and meadowsweet), each with its own scenery.
- **Shop.** 19 upgrades for hives, meadows and the market, including an extractor and a stall keeper that work while you are away.
- **Away time.** Progress continues while you are away, capped at 8 hours (16 with the night lantern). The game shows what happened when you return.
- 23 goals and 44 achievements.
- **After the royal warrant** the game keeps going: the Royal Garden opens (1B coins, grows every flower), and each further 10× in coins earned adds a star to the warrant, each raising every stall price by 10%. About a third of new orders become **royal commissions** (purple cards): three times the size, half again as long to fill, and about 1.5× more over the stall price. Three achievements count them across sales. Measured with the chained sim over 14 hours (3 seeds, before and after): the active bot made 6 sales each time with late runs at 1h31 either way, and the lazy bot made 4–5 sales with late runs at about 1h52–2h05 either way. The change gives late players something to do without speeding the prestige loop.
- **Sell the apiary** (Goals tab, after the warrant) to start again with one hive and keep royal favour for good: floor(√(coins earned this run ÷ 25M)) points (slower past 3× the warrant target), each adding 10% to every price and 5% to every flower. Achievements and lifetime records carry over. Selling at the warrant gives about 3 points; staying on gives more, but coins beyond 3× the warrant target count far less. Saves in your browser.
- Keys: Space pauses, M mutes, H harvests all, S sells everything.

## Balance

`node tools/arc.mjs <seeds> <hours> [active|lazy]` plays the game with a simulated player that harvests, sells, fills orders, keeps the production lines busy, sows a mixed meadow, buys hives, supers, upgrades and meadows, raises queens and feeds for winter. The active bot acts every 10 seconds, the lazy one once a minute. Median time to each goal (6 seeds active, 4 lazy):

| Goal | Active | Lazy |
|---|---|---|
| Earn 500 coins | 3 min | 10 min |
| Keep 5 hives | 20 min | 24 min |
| Raise and install a queen | 39 min | 50 min |
| Open Heather Hill | 56 min | 1h07 |
| Earn 1,000,000 coins, Old Orchard | 1h28 | 1h48 |
| Earn 10,000,000 coins | 1h40 | 2h01 |
| Open River Meadow | 2h24 | 3h01 |
| Every honey, 26 hives | 3h04 | 3h53 |
| Earn 250M coins (last goal) | 3h15 | 4h05 |

Later runs, measured the same way (active bot, 3 seeds):

| Favour at the start | Warrant reached |
|---|---|
| 0 (first run) | 3h16 |
| 3 | 2h23 |
| 6 | 1h57 |
| 12 | 1h26 |
| 25 | 1h02 |

The warrant target rises with favour: 250M × (1 + favour/10)^1.5 coins (about 900M at 10 favour, 2.8B at 40), and warrant stars start at 10× that target. This soft cap keeps late runs from collapsing.

With `CHAIN=1` the bot decides for itself, selling once its favour per hour of the run starts to fall (in practice soon after each warrant). Over 30 hours (3 seeds) it sold 8–10 times. Runs went 3h26, 2h42, 2h12, 1h52, 1h39, then held at about 1h22–1h41, ending with 56–82 favour. With the old fixed 250M warrant, runs kept shrinking (down to 49 minutes by favour 40+). A steeper exponent of 2 made late runs grow back to 3–4h42, too grindy.

**Heritage breeds** (Queens tab) are five queen breeds unlocked for good across runs: Mountain Black (first sale), Ligurian Gold (10 favour), Wax-maker (three sales), Carpathian Calm (20 favour, never swarms) and Crown-line (40 favour). Once unlocked they can be raised in the queen yard, and every new apiary starts with a free queen of your strongest unlocked breed (one of each made no measurable difference, since a new apiary has one hive). Hives show their breed under the number, and heritage bees fly in their breed's colour. Measured over 30 chained hours (3 seeds), all five unlock by about the 8th sale (about 15 hours in). Late runs settle at about 1h20 for the active bot (about 1h30 without breeds) and about 1h43 for the lazy bot (about 1h55 without). The lazy bot's first run is still 4h13–4h32.

Two soft caps keep very long careers in shape. Past 100 favour, the warrant target grows only in step with favour. Favour from coins earned beyond 3× the warrant target grows with the fourth root, not the square root, so staying long after the warrant pays less. In a 40-hour lazy chain the lazy bot reaches the warrant at a steady 1h35–1h45 per run; its longest late runs fell from 3h42 to 2h45–3h03. The active bot was unchanged (about 1h20).

## Development

No build step: plain ES modules. `node tools/serve.mjs 5463 /play/beekeeper/` serves it under a hub-style path. `npm test` runs the simulation tests (Node 20+). `node tools/playtest.mjs <url>` runs a headless, muted smoke play at 375x812 touch and 1280x800, plus an old-save load (needs the `playwright` dev dependency).

All rights reserved; source is public to read.
