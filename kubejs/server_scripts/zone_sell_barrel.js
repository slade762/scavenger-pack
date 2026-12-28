// Old Moe's Sell Barrel (Slade).
// A real barrel: put loot in (straight from your backpack with Backpack Side GUI), close it,
// and Old Moe pays cash: ruble notes appear in the barrel for you to take (bank them at the ATM).
// 11/21 (Ward): he buys EVERYTHING now, even if it's for pennies. Only cash, the starter gun and bags/containers stay in the barrel.
// If the barrel is too full for the notes, they go in your pockets.
function zoneActionBar(p, c) { if (p) p.statusMessage = (typeof c === 'string' ? Text.of(c) : c) }   // chat sweep 11/25: action bar, never chat
function zoneNoChat() { }   // chat sweep 11/25: dropped chat line (xaero waypoint)
var ZSB = {
  POS: { x: -1527, y: 83, z: 89 },
  // 12/04 (Ward): a second sell barrel in the Armoury; Quartermaster Rusak buys there, same prices
  SPOTS: [{ x: -1527, y: 83, z: 89, who: 'Old Moe' }, { x: 252, y: 71, z: -526, who: 'Quartermaster Rusak' },
    { x: 257, y: 71, z: -517, who: 'Galina' },   // 12/07 (Ward): Armoury hall, next to Galina the ammo clerk
    // 12/09 (Ward): buyer crates (ZCRATE below): only buy their own table, daily cap
    { x: 270, y: 47, z: -510, who: 'Foreman Bohdan', table: 'ore' }, { x: 216, y: 71, z: -483, who: 'Cook Halyna', table: 'food' },
    // 12/16 22:02 (Ward): Villa sell barrel, Grisha buys (Supplies, Moe's stock), same prices
    { x: -500, y: 82, z: 75, who: 'Grisha' }],
  RATE: 500,                        // rubles per coupon (prices below are in coupons)
  AZ_SHARE: 0.75,                   // artifacts/junk: Old Moe pays 75% of the Valhalla buyer's base price
  CAT_SHARE: 0.2,                   // anything our traders sell (zone_catalogues.js): 20% of the cheapest price
  // everything else, rubles each
  OTHER: { gun: 20000, attachment: 3000, armor: 2000, ammo: 10, food: 50, block: 2, item: 10, starter: 10 },
  // never bought (bags and containers would take their contents with them)
  KEEP: ['sophisticatedbackpacks:', 'survival_essentials:', 'anomalyzone:pda'],
  // item id (+ GunId for TaCZ guns) -> coupons
  GUNS: { 'ra1k:pm': 60, 'fzbe:izh18_0_0': 50, 'ra1k:m870_obrez': 64, 'ra1k:mp155': 100, 'ra1k:aks74u': 150,
          'ra1k:ak74': 250, 'ra1k:fort12': 100, 'tacz:sks_tactical': 250 },
  ITEMS: { 'itz:rookie_respirator': 30, 'itz:rookie_chestplate': 30, 'itz:rookie_leggings': 30, 'itz:rookie_boots': 30,
           // 12/03 (Ward): the green Mask-1Sh costs 1,000,000 now but elite bandits can drop one, so the barrel pays a flat 20,000
           'projectarmor_:alt_helmet': 40,
           // 12/07 23:19 (Ward): diamonds sell for 75,000 each
           // 12/09 (Ward): diamonds are a flat 25,000 everywhere now (same as Bohdan's crate)
           'minecraft:diamond': 50 }
}

// ---- 12/09 (Ward): buyer crates. Foreman Bohdan buys ore, Cook Halyna buys food. ----
//  - A crate is a SPOT with a `table`: it only buys what's in its table (rubles each), everything else stays in the crate.
//  - Daily cap per player per crate per MC day (CAP rubles at full price, then CAP_AFTER of the price). Diamonds are flat
//    25,000 everywhere and don't count toward the cap (NOCAP).
//  - Anything a trader sells is never bought for more than BUY_SHARE of its cheapest catalogue price (no buy/sell loop).
var ZCRATE = {
  CAP: { ore: 200000, food: 200000 }, CAP_AFTER: 0.2, BUY_SHARE: 0.7,
  NOCAP: { 'minecraft:diamond': 1, 'minecraft:diamond_block': 1, 'minecraft:diamond_ore': 1, 'minecraft:deepslate_diamond_ore': 1 },
  FIRST: { ore: "Bohdan: That crate's mine. Ore, ingots, gems, I pay cash. Diamonds always, the rest until the Forge is fed for the day.",
           food: "Halyna: Bring me real food and I'll pay for it. Crops, fish, milk, anything cooked. Not the tins, I've got enough tins." },
  T: {
    ore: {
      'minecraft:coal': 100, 'minecraft:coal_block': 900, 'minecraft:coal_ore': 100, 'minecraft:deepslate_coal_ore': 100,
      'minecraft:raw_copper': 150, 'minecraft:copper_ingot': 200, 'minecraft:raw_copper_block': 1350, 'minecraft:copper_block': 1800,
      'minecraft:copper_ore': 150, 'minecraft:deepslate_copper_ore': 150,
      'minecraft:raw_iron': 600, 'minecraft:iron_ingot': 800, 'minecraft:iron_nugget': 80, 'minecraft:raw_iron_block': 5400,
      'minecraft:iron_block': 7200, 'minecraft:iron_ore': 600, 'minecraft:deepslate_iron_ore': 600,
      'minecraft:raw_gold': 2000, 'minecraft:gold_ingot': 2500, 'minecraft:gold_nugget': 250, 'minecraft:raw_gold_block': 18000,
      'minecraft:gold_block': 22500, 'minecraft:gold_ore': 2000, 'minecraft:deepslate_gold_ore': 2000,
      'minecraft:redstone': 100, 'minecraft:redstone_block': 900, 'minecraft:redstone_ore': 400, 'minecraft:deepslate_redstone_ore': 400,
      'minecraft:lapis_lazuli': 300, 'minecraft:lapis_block': 2700, 'minecraft:lapis_ore': 1500, 'minecraft:deepslate_lapis_ore': 1500,
      'minecraft:quartz': 150, 'minecraft:quartz_block': 600, 'minecraft:amethyst_shard': 200,
      'minecraft:emerald': 15000, 'minecraft:emerald_block': 135000, 'minecraft:emerald_ore': 15000, 'minecraft:deepslate_emerald_ore': 15000,
      'minecraft:diamond': 25000, 'minecraft:diamond_block': 225000, 'minecraft:diamond_ore': 25000, 'minecraft:deepslate_diamond_ore': 25000,
      // Tidal pearls (clams): "gems", so Bohdan takes them
      'tidal:pearl': 10000, 'tidal:white_pearl': 15000, 'tidal:yellow_pearl': 15000, 'tidal:orange_pearl': 15000,
      'tidal:green_pearl': 15000, 'tidal:blue_pearl': 15000, 'tidal:purple_pearl': 15000, 'tidal:red_pearl': 15000,
      'tidal:pink_pearl': 25000, 'tidal:black_pearl': 50000
    },
    food: {
      // crops and farm goods
      'minecraft:wheat': 150, 'minecraft:potato': 150, 'minecraft:carrot': 150, 'minecraft:beetroot': 150, 'minecraft:apple': 210,
      'minecraft:pumpkin': 600, 'minecraft:melon': 600, 'minecraft:melon_slice': 70, 'minecraft:sugar_cane': 150, 'minecraft:cocoa_beans': 200,
      'minecraft:sweet_berries': 150, 'minecraft:glow_berries': 300, 'minecraft:egg': 200, 'minecraft:honey_bottle': 600,
      'minecraft:honeycomb': 400, 'minecraft:brown_mushroom': 150, 'minecraft:red_mushroom': 150, 'minecraft:milk_bucket': 1500,
      'farmersdelight:cabbage': 300, 'farmersdelight:tomato': 300, 'farmersdelight:onion': 300, 'farmersdelight:rice': 200,
      'farmersdelight:cabbage_leaf': 100, 'farmersdelight:pumpkin_slice': 150, 'farmersdelight:milk_bottle': 400,
      'farmersdelight:tomato_sauce': 400, 'farmersdelight:wheat_dough': 200, 'farmersdelight:raw_pasta': 300, 'farmersdelight:pie_crust': 300,
      'tidal:coconutitem': 300, 'tidal:cracked_coconut': 300,
      // raw meat
      'minecraft:beef': 500, 'minecraft:porkchop': 500, 'minecraft:chicken': 400, 'minecraft:mutton': 400, 'minecraft:rabbit': 400,
      'farmersdelight:ham': 1000, 'farmersdelight:bacon': 200, 'farmersdelight:minced_beef': 250, 'farmersdelight:chicken_cuts': 150,
      'farmersdelight:mutton_chops': 200, 'farmersdelight:cod_slice': 150, 'farmersdelight:salmon_slice': 200,
      // fish
      'minecraft:cod': 600, 'minecraft:salmon': 800, 'minecraft:tropical_fish': 800, 'minecraft:pufferfish': 1000,
      'tidal:lion_fishitem': 1000, 'tidal:piranhaitem': 1000, 'tidal:raw_nautilus': 1000,
      // cooked (traded dishes = 70% of the cheapest Vera/Halyna price)
      'minecraft:bread': 280, 'minecraft:baked_potato': 210, 'minecraft:cooked_beef': 840, 'minecraft:cooked_chicken': 490,
      'minecraft:cooked_porkchop': 840, 'minecraft:cooked_mutton': 700, 'minecraft:cooked_cod': 600, 'minecraft:cooked_salmon': 700,
      'minecraft:cooked_rabbit': 600, 'minecraft:rabbit_stew': 1500, 'minecraft:mushroom_stew': 800, 'minecraft:beetroot_soup': 800,
      'minecraft:golden_carrot': 600, 'minecraft:pumpkin_pie': 1200, 'minecraft:cookie': 100, 'minecraft:cake': 2000,
      'farmersdelight:vegetable_soup': 1400, 'farmersdelight:beef_stew': 2100, 'farmersdelight:chicken_soup': 1750,
      'farmersdelight:fish_stew': 1750, 'farmersdelight:mushroom_rice': 1750, 'farmersdelight:fried_rice': 1750,
      'farmersdelight:pasta_with_meatballs': 2100, 'farmersdelight:baked_cod_stew': 1750, 'farmersdelight:bacon_and_eggs': 1750,
      'farmersdelight:hamburger': 2100, 'farmersdelight:mutton_wrap': 1750, 'farmersdelight:dumplings': 1050,
      'farmersdelight:hot_cocoa': 560, 'farmersdelight:apple_cider': 700, 'farmersdelight:steak_and_potatoes': 2450,
      'farmersdelight:roasted_mutton_chops': 2450, 'farmersdelight:stuffed_potato': 1750,
      'farmersdelight:roast_chicken_block': 10500, 'farmersdelight:shepherds_pie_block': 10500,
      'farmersdelight:honey_glazed_ham_block': 12600, 'farmersdelight:stuffed_pumpkin_block': 8400,
      'farmersdelight:roast_chicken': 1500, 'farmersdelight:shepherds_pie': 1500, 'farmersdelight:honey_glazed_ham': 1800,
      'farmersdelight:stuffed_pumpkin': 1200,
      'farmersdelight:bacon_sandwich': 1500, 'farmersdelight:chicken_sandwich': 1500, 'farmersdelight:egg_sandwich': 1000,
      'farmersdelight:barbecue_stick': 1200, 'farmersdelight:beef_patty': 500, 'farmersdelight:cabbage_rolls': 1200,
      'farmersdelight:cod_roll': 900, 'farmersdelight:salmon_roll': 900, 'farmersdelight:kelp_roll': 1200, 'farmersdelight:kelp_roll_slice': 200,
      'farmersdelight:fruit_salad': 1200, 'farmersdelight:mixed_salad': 1200, 'farmersdelight:gleaming_salad': 1500,
      'farmersdelight:glow_berry_custard': 1200, 'farmersdelight:grilled_salmon': 1500, 'farmersdelight:noodle_soup': 1500,
      'farmersdelight:onion_soup': 1200, 'farmersdelight:pumpkin_soup': 1500, 'farmersdelight:ratatouille': 1750,
      'farmersdelight:squid_ink_pasta': 1750, 'farmersdelight:pasta_with_mutton_chop': 1750, 'farmersdelight:vegetable_noodles': 1500,
      'farmersdelight:bone_broth': 600, 'farmersdelight:cooked_rice': 300, 'farmersdelight:cooked_bacon': 400,
      'farmersdelight:cooked_chicken_cuts': 250, 'farmersdelight:cooked_mutton_chops': 400, 'farmersdelight:cooked_cod_slice': 250,
      'farmersdelight:cooked_salmon_slice': 300, 'farmersdelight:smoked_ham': 1500, 'farmersdelight:fried_egg': 300,
      'farmersdelight:melon_juice': 400, 'farmersdelight:melon_popsicle': 400, 'farmersdelight:honey_cookie': 150,
      'farmersdelight:sweet_berry_cookie': 150, 'farmersdelight:cake_slice': 300, 'farmersdelight:apple_pie_slice': 400,
      'farmersdelight:pumpkin_pie_slice': 400, 'farmersdelight:chocolate_pie_slice': 400, 'farmersdelight:sweet_berry_cheesecake_slice': 400,
      'farmersdelight:apple_pie': 1600, 'farmersdelight:chocolate_pie': 1600, 'farmersdelight:sweet_berry_cheesecake': 1600
    }
  }
}
// Herbalist's Delight: herbs 300, dried herbs 400, stews 1500, teas/jams/smoothie 800, cookies 200
;(function () {
  var H = 'herbalists_delight:', F = ZCRATE.T.food
  ;['ghost_orchid', 'redroot', 'molten_rose', 'magmacap', 'goldleaf', 'sky_lily', 'ghastleaf', 'sundew_rose', 'soulbloom', 'blue_thistle',
    'crimson_tulip', 'glowroot', 'lavaroot', 'frostcap', 'ironleaf', 'weeping_fern', 'nightshade_berries', 'magmacap_slice', 'frostcap_slice',
    'sky_lily_petals', 'soulbloom_petals', 'crimson_tulip_petals', 'ghost_orchid_petals'].forEach(function (n) { F[H + n] = 300 })
  ;['dried_ghastleaf', 'dried_magmacap_slice', 'dried_goldleaf', 'dried_redroot', 'dried_weeping_fern', 'dried_blue_thistle', 'dried_lavaroot',
    'dried_ironleaf', 'dried_molten_rose', 'dried_sundew_rose', 'dried_frostcap_slice', 'dried_glowroot', 'dried_nightshade_berries'].forEach(function (n) { F[H + n] = 400 })
  ;['frostcap_stew', 'sundew_stew', 'fiery_stew', 'ghastleaf_stew', 'ironleaf_stew', 'goldleaf_stew', 'magmacap_stew'].forEach(function (n) { F[H + n] = 1500 })
  ;['sky_lily_smoothie', 'blue_tea', 'ghost_petal_tea', 'weeping_fern_tea', 'crimson_tea', 'lavaroot_jam', 'glowroot_jam', 'redroot_jam'].forEach(function (n) { F[H + n] = 800 })
  ;['soulbloom_cookie', 'nightshade_cookie'].forEach(function (n) { F[H + n] = 200 })
})()
function zcrateDay() { try { return String(Math.floor(Number(Utils.server.overworld().getDayTime()) / 24000)) } catch (e) { return '0' } }
// rubles for ONE item at a crate, 0 = this buyer doesn't want it
function zcratePrice(stack, table) {
  var id = String(stack.id)
  if (zsbNever(stack, id)) return 0
  var pr = ZCRATE.T[table][id]
  if (pr === undefined) {
    if (table !== 'food') return 0
    try { if (!zsbCall(stack.item, ['isEdible', 'm_41472_'])) return 0 } catch (e) { return 0 }
    pr = ZSB.OTHER.food                         // food nobody priced: same 50 as Old Moe
  }
  var cat = global.zoneCatPrice ? global.zoneCatPrice[id] : 0
  if (cat > 0) pr = Math.min(pr, Math.floor(cat * ZCRATE.BUY_SHARE))
  return pr
}
// never bought at a crate: cash, bags, containers, starter kit
function zsbNever(stack, id) {
  if (global.zoneNoteValue && global.zoneNoteValue[id]) return true
  for (var k = 0; k < ZSB.KEEP.length; k++) if (id.indexOf(ZSB.KEEP[k]) === 0) return true
  try {
    var tg = stack.nbt
    if (tg && (zsbCall(tg, ['getBoolean', 'm_128471_'], 'zone_starter') || zsbCall(tg, ['contains', 'm_128441_'], 'BlockEntityTag') ||
      zsbCall(tg, ['contains', 'm_128441_'], 'Items') || zsbCall(tg, ['contains', 'm_128441_'], 'contentsUuid'))) return true
  } catch (e) {}
  return false
}
function zcrateState(p, table) {
  var pd = p.persistentData, d = zcrateDay()
  if (String(pd.getString('zone_crate_day')) !== d) { pd.putString('zone_crate_day', d); pd.putInt('zone_crate_ore', 0); pd.putInt('zone_crate_food', 0) }
  return { table: table, used: Number(pd.getInt('zone_crate_' + table)), cap: ZCRATE.CAP[table], over: false }
}
function zcrateSave(p, c) { p.persistentData.putInt('zone_crate_' + c.table, Math.min(2000000000, Math.floor(c.used))) }

function zsbCall(o, names, a, b) {
  for (var i = 0; i < names.length; i++) {
    var f = o[names[i]]
    if (typeof f === 'function') return a === undefined ? f.call(o) : (b === undefined ? f.call(o, a) : f.call(o, a, b))
  }
  return undefined
}
var zsbAz = null, zsbJ = null
function zsbKinds() {
  if (!zsbJ) zsbJ = {
    armor: Java.loadClass('net.minecraft.world.item.ArmorItem'),
    block: Java.loadClass('net.minecraft.world.item.BlockItem')
  }
  return zsbJ
}
// rubles for ONE of an item Old Moe has no price for
function zsbOther(stack, id) {
  var O = ZSB.OTHER
  if (id === 'tacz:modern_kinetic_gun') return O.gun
  if (id === 'tacz:attachment') return O.attachment
  if (id === 'tacz:ammo') return O.ammo
  try {
    var J = zsbKinds(), item = stack.item
    if (item instanceof J.armor) return O.armor
    if (zsbCall(item, ['isEdible', 'm_41472_'])) return O.food
    if (item instanceof J.block) return O.block
  } catch (e) {}
  return O.item
}
function zsbPrice(stack) {          // rubles for ONE item, 0 = not bought
  var id = String(stack.id)
  try { var st0 = stack.nbt; if (st0 && zsbCall(st0, ['getBoolean', 'm_128471_'], 'zone_starter')) return id === 'tacz:modern_kinetic_gun' ? 0 : ZSB.OTHER.starter } catch (e0) {}   // starter clothes are free at the footlocker: pennies only; the starter gun is never bought
  if (global.zoneNoteValue && global.zoneNoteValue[id]) return 0     // never buys back his own cash
  for (var k = 0; k < ZSB.KEEP.length; k++) if (id.indexOf(ZSB.KEEP[k]) === 0) return 0
  try {                               // anything holding other items stays put
    var tg = stack.nbt
    if (tg && (zsbCall(tg, ['contains', 'm_128441_'], 'BlockEntityTag') || zsbCall(tg, ['contains', 'm_128441_'], 'Items') || zsbCall(tg, ['contains', 'm_128441_'], 'contentsUuid'))) return 0
  } catch (e1) {}
  if (ZSB.ITEMS[id] !== undefined) return ZSB.ITEMS[id] * ZSB.RATE
  if (id === 'tacz:modern_kinetic_gun') {
    var tag = stack.nbt
    var gid = tag ? String(zsbCall(tag, ['getString', 'm_128461_'], 'GunId')) : ''
    if (ZSB.GUNS[gid] !== undefined) return ZSB.GUNS[gid] * ZSB.RATE
  }
  try {
    if (!zsbAz) zsbAz = Java.loadClass('com.anomalyzone.npc.TraderNpcEntity')
    var base = zsbAz.getSellBasePrice(stack)
    if (base !== null && base !== undefined && Number(base) > 0) return Math.floor(Number(base) * ZSB.AZ_SHARE)
  } catch (e) {}
  var cat = global.zoneCatPrice ? global.zoneCatPrice[id] : 0
  if (cat > 0) return Math.max(1, Math.floor(cat * ZSB.CAT_SHARE))
  return zsbOther(stack, id)
}
function zsbName(stack) {
  try { return String(stack.hoverName.string) } catch (e) { return String(stack.id) }
}

function zsbSpotAt(x, y, z) { var f = null; ZSB.SPOTS.forEach(function (q) { if (!f && q.x === x && q.y === y && q.z === z) f = q }); return f }
BlockEvents.rightClicked(event => {
  var b = event.block
  var sp = zsbSpotAt(b.x, b.y, b.z)
  if (!sp) return
  if (String(b.id) !== 'minecraft:barrel') return
  if (sp.table) {
    var pl = event.player, pd = pl.persistentData, key = 'zone_crate_seen_' + sp.table
    if (!pd.getBoolean(key)) { pd.putBoolean(key, true); pl.tell(Text.gold(ZCRATE.FIRST[sp.table])) }
    var st = zcrateState(pl, sp.table)
    zoneActionBar(pl, Text.gray(sp.who + "'s crate: put " + (sp.table === 'ore' ? 'ore, ingots and gems' : 'crops, fish, milk and cooked food') + ' in and close it. Full price today: ' + global.zoneFmt(Math.max(0, st.cap - st.used)) + ' \u20BD left' + (sp.table === 'ore' ? ' (diamonds always 25,000).' : '.')))
    return
  }
  zoneActionBar(event.player, Text.gray('Sell barrel: put anything in and close it. ' + sp.who + ' buys it all (guns, gear and artifacts pay best, junk pays pennies) and leaves your cash in the barrel. Bags and backpacks are not for sale.'))
})

PlayerEvents.inventoryClosed(event => {
  try {
    var p = event.player
    var lvl = p.level
    if (String(lvl.dimension).indexOf('overworld') < 0) return
    var menu = event.inventoryContainer
    var cont = zsbCall(menu, ['getContainer', 'm_39261_'])
    if (!cont) return
    var sp = null, be = null              // 12/09: match the barrel actually opened (Rusak's and Galina's are 9 blocks apart)
    ZSB.SPOTS.forEach(function (q) {
      if (sp || Math.abs(p.x - q.x) > 8 || Math.abs(p.z - q.z) > 8) return
      var blk = lvl.getBlock(q.x, q.y, q.z)
      if (String(blk.id) !== 'minecraft:barrel') return
      var e0 = blk.entity
      if (e0 && e0 === cont) { sp = q; be = e0 }
    })
    if (!sp) return
    var size = zsbCall(be, ['getContainerSize', 'm_6643_'])
    var total = 0, sold = [], left = []
    var crate = sp.table ? zcrateState(p, sp.table) : null
    // 12/09 (Ward, The Forge Eats): reported the seam = Bohdan's crate pays you +25% (zfe_bonus, set in zone_forge_eats.js). Diamonds stay a flat 25,000.
    var zfeMul = 1
    try { if (sp.table === 'ore' && Number(p.persistentData.getByte('zfe_bonus')) === 1) zfeMul = 1.25 } catch (eB) { zfeMul = 1 }
    // 12/09 (Ward, Bread for the Hearth): first harvest to the Hearth or shared with the Bar = Halyna's food crate pays +15% (zbh_bonus, zone_bread_hearth.js)
    var zbhMul = false
    try { if (sp.table === 'food' && Number(p.persistentData.getByte('zbh_bonus')) === 1) { zfeMul = 1.15; zbhMul = true } } catch (eC) {}
    for (var i = 0; i < size; i++) {
      var s = zsbCall(be, ['getItem', 'm_8020_'], i)
      if (!s || s.isEmpty()) continue
      var price = sp.table ? zcratePrice(s, sp.table) : zsbPrice(s)
      if (price <= 0) { if (sp.table) left.push(zsbName(s)); continue }
      var n = s.count
      if (crate && !ZCRATE.NOCAP[String(s.id)]) {
        var full = crate.used >= crate.cap ? 0 : Math.min(n, Math.ceil((crate.cap - crate.used) / price))
        crate.used += full * price
        if (n > full) crate.over = true
        total += (full * price + (n - full) * price * ZCRATE.CAP_AFTER) * zfeMul
      } else total += price * n
      sold.push(n + 'x ' + zsbName(s))
      s.setCount(0)                    // take it out of the barrel
    }
    if (crate) zcrateSave(p, crate)
    var extra = ''
    if (crate) extra = crate.over ? ' Over today\'s limit, so the rest paid 20%.' : ' Full price left today: ' + global.zoneFmt(Math.max(0, crate.cap - crate.used)) + ' \u20BD.'
    if (zfeMul > 1) extra += zbhMul ? ' Harvest bonus +15%.' : ' Seam bonus +25%.'
    if (left.length) extra += ' Not buying: ' + left.slice(0, 4).join(', ') + (left.length > 4 ? ' and more' : '') + ' (Old Moe takes anything).'
    if (total <= 0) { if (left.length) zoneActionBar(p, Text.gold(sp.who + ': ').append(Text.white('I don\'t buy that. ' + extra))); return }
    total = Math.floor(total)
    var change = total % 1000                // notes are 1,000 only: the change goes to the bank
    total -= change
    if (change > 0) global.zoneAddRubles(p, change)
    var pocket = 0
    global.zoneNoteStacks(total).forEach(function (st) {      // notes go into the barrel's free slots
      for (var j = 0; j < size; j++) {
        var cur = zsbCall(be, ['getItem', 'm_8020_'], j)
        if (cur && !cur.isEmpty()) continue
        zsbCall(be, ['setItem', 'm_6836_'], j, Item.of(st[0], st[1]))
        return
      }
      pocket += global.zoneNoteValue[st[0]] * st[1]
      p.give(Item.of(st[0], st[1]))
    })
    zsbCall(be, ['setChanged', 'm_6596_'])
    var fmt = global.zoneFmt
    if (sold.length > 8) sold = sold.slice(0, 8).concat(['and ' + (sold.length - 8) + ' more'])
    zoneActionBar(p, Text.gold(sp.who + ': ').append(Text.white('Sold ' + sold.join(', ') + ' for ' + fmt(total + change) + ' \u20BD' + (change > 0 ? ' (' + fmt(change) + ' \u20BD of it to your bank)' : '') + '. ' +
      (pocket > 0 ? 'Barrel was full, so ' + fmt(pocket) + ' \u20BD went in your pockets.' : (total > 0 ? 'Your cash is in the barrel.' : '')) + extra)))
    try { p.server.runCommandSilent('playsound minecraft:entity.villager.trade player ' + p.username + ' ' + sp.x + ' ' + sp.y + ' ' + sp.z + ' 0.8 1') } catch (e2) {}
  } catch (err) {
    console.error('[zone] sell barrel failed: ' + err)
  }
})
