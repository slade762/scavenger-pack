// priority: -40
// zone_tarkov_prices_more.js (Claude for Ward, 12/28): sell prices for loot that Old Moe still paid 10 rubles for. Prefix ztkm.
// Loads after zone_sell_barrel, zone_meds and zone_tarkov_prices (alphabetical, one shared scope). zone_price_tags.js sends the same numbers
// to the tooltips, so tooltip = barrel. Rule: about 20% of the shop price; things found in chests that a shop sells for millions far less.
var ZTKM = {
  EXACT: {
    // Anomaly Zone rare finds nobody trades any more
    'anomalyzone:bolt': 30, 'anomalyzone:steel_nugget': 150, 'anomalyzone:steel_plate': 1500, 'anomalyzone:adamantium_shards': 1500,
    'anomalyzone:adamantium_ingot': 15000, 'anomalyzone:data_fragment_silence': 2000, 'anomalyzone:data_block_silence': 12000,
    'anomalyzone:northern_bush': 10000, 'anomalyzone:proto_artifact': 15000, 'anomalyzone:lab_journal': 4000,
    'anomalyzone:k105a_blueprint': 25000, 'anomalyzone:tishina_blueprint': 25000, 'anomalyzone:paladin_blueprint': 25000,
    'anomalyzone:experiment_n83_blueprint': 25000, 'anomalyzone:berloga_blueprint': 25000, 'anomalyzone:legend_zone_blueprint': 25000,
    'anomalyzone:shepot_blueprint': 25000, 'anomalyzone:ten_blueprint': 25000,
    // sold by Zoya / Luka, never on the barrel's list
    'anomalyzone:anomalous_core': 56000, 'anomalyzone:anomalous_battery_block': 10000, 'anomalyzone:elbrus': 15000, 'anomalyzone:buryat': 40000,
    'anomalyzone:phase_electro': 8000, 'anomalyzone:phase_anomalous': 12000, 'anomalyzone:proto_converter': 21000, 'anomalyzone:noo_converter': 42000,
    'anomalyzone:ksm': 25000, 'anomalyzone:kovcheg': 25000, 'anomalyzone:filter': 25000, 'anomalyzone:hive': 40000, 'anomalyzone:skif': 40000,
    'anomalyzone:frost': 40000, 'anomalyzone:screen': 40000, 'anomalyzone:kontur': 60000, 'anomalyzone:lead': 60000,
    'zone_tactical_anims:armoury_nv1': 40000, 'zone_tactical_anims:armoury_nv2': 150000, 'zone_tactical_anims:armoury_nv4': 300000,
    'esap:green_smoke_grenade': 300, 'esap:red_smoke_grenade': 300, 'esap:orange_smoke_grenade': 300,
    'toughasnails:leather_purified_water_canteen': 1000,
    // old meds players may still own
    'tarkovdayz:grizzly': 16000, 'tarkovdayz:ibuprofen': 1800, 'tarkovdayz:morphine': 5000, 'tarkovdayz:anti_radpill': 3000,
    'extinction:bandage': 1200, 'extinction:painkillers': 2000, 'extinction:first_aid_kit': 7000, 'extinction:morphine': 5000, 'extinction:adrenalin': 8000,
    'fracturepoint:propital': 12000, 'herbalists_delight:bandage': 300, 'herbalists_delight:medkit': 1500   // the last two can be crafted
  },
  // clothes that lie in loot: Moe buys these now (every other Survival Essentials item stays unsellable: bags, tents, frames, gifts)
  WEAR: { telogreika: 2500, denim_jacket: 3000, windbreaker: 4000, raincoat: 6000, flannel_work_jacket: 7000, sheepskin_coat: 15000, hunting_parka: 25000,
    watch_cap: 4000, ushanka: 8000, scarf_gray: 1500, scarf_olive: 1500, scarf_black: 1500, scarf_red: 1500 },
  // never bought: a 20 to 45 million frame must not go for 10 rubles by accident
  KEEP: ['exo_frame_beacon', 'titan_exo_beacon', 'bulwark_beacon', 'striker_frame_beacon', 'vanguard_frame_beacon', 'terrain_frame_beacon',
    'titan_drop_beacon', 'cyclops_frame_beacon', 'colossus_frame_beacon', 'spider_frame_beacon'],
  LOW: 0.2          // ore, ingots, crops, fish: Moe pays this share of what Bohdan's / Halyna's crate pays (same as the crate over its daily limit)
}
var ztkmWear = {}, ztkmLowMap = null
function ztkmErr(k, e) { console.error('[zone] more prices ' + k + ': ' + e) }
function ztkmLow() {
  if (ztkmLowMap) return ztkmLowMap
  var m = {}, C = global.zoneCatPrice || {}
  if (typeof ZCRATE !== 'undefined') ['ore', 'food'].forEach(function (t) {
    Object.keys(ZCRATE.T[t] || {}).forEach(function (k) {
      var pr = ZCRATE.T[t][k]; if (C[k] > 0) pr = Math.min(pr, Math.floor(C[k] * ZCRATE.BUY_SHARE))
      pr = Math.floor(pr * ZTKM.LOW); if (pr > (m[k] || 0)) m[k] = pr
    })
  })
  ztkmLowMap = m
  return m
}
// 12/28: a used kit sells for the uses it has left (zone_price_tooltip.js shows the same number: change both)
function ztkmUsed(stack, price) {
  var max = Number(stack.maxDamage)
  return max > 0 ? Math.max(1, Math.floor(price * (max - Number(stack.damageValue)) / max)) : price
}
try {
  Object.keys(ZTKM.EXACT).forEach(function (k) { ZSB.ITEMS[k] = ZTKM.EXACT[k] / ZSB.RATE })
  Object.keys(ZTKM.WEAR).forEach(function (k) { ztkmWear['survival_essentials:' + k] = ZTKM.WEAR[k] })
  ZTKM.KEEP.forEach(function (k) { ZSB.KEEP.push('titancombat:' + k) })
  var ztkmOldPrice = zsbPrice, ztkmOldOther = zsbOther
  // zone_meds.js loads BEFORE zone_sell_barrel.js, so its own price hook never found the barrel: every medkit and grenade sold for 10 (found 12/28)
  zsbPrice = function (stack) {
    try { var k = typeof zmdsKey === 'function' ? zmdsKey(stack) : ''; if (k && ZMDS.SELL[k] !== undefined) return ztkmUsed(stack, ZMDS.SELL[k]) } catch (e) {}
    try {
      var w = ztkmWear[String(stack.id)]
      if (w !== undefined) { var t = stack.nbt; return t && t.getBoolean('zone_starter') ? ZSB.OTHER.starter : w }
    } catch (e) {}
    return ztkmOldPrice(stack)
  }
  zsbOther = function (stack, id) { return Math.max(ztkmOldOther(stack, id), ztkmLow()[id] || 0) }
  console.info('[zone] more prices: ' + Object.keys(ZTKM.EXACT).length + ' items, ' + Object.keys(ztkmWear).length + ' clothes')
} catch (e) { ztkmErr('load', e) }
