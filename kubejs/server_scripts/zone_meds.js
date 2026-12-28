// priority: -30
// Meds (Ward, 12/24): one med list, one job each. Sold by Doc Ilya and Shieldsister Lesya, sell prices for the barrel. Prefix zmds.
// All LesRaisins Tactical meds share ONE item id (lrtactical:consumable) and all its grenades another (lrtactical:throwable);
// the NBT ConsumableId / ThrowableId says which one it is, so everything here goes by that id.
// Old Tarkov / Anomaly Zone / Extinction meds they replace are taken off these shelves (Zoya's whole Meds tab too). The items still exist.
// Runs after zone_armoury_infirmary, zone_bandit_work and zone_catalogues* load (alphabetical, one shared scope), before they register.
// 12/28 later (Ward: 'I only want those meds in the game'): Zhaba the bandit fence sells them too (BANDIT), every crafting recipe for an old med is removed (OLD).
// 12/28 (Ward): the doctors sell ONLY LesRaisins meds (+ Anti-Rads): bandage, Salewa and Grizzly are off the shelf.
var ZMDS = {
  // [ConsumableId or item id, price, tab, tier (2 = Trusted 150, 3 = Friend 350)]
  STOCK: [
    ['lrtactical:vaseline', 5000, 'Dressings', 1], ['lrtactical:goldenstar', 8000, 'Dressings', 1],
    ['lrtactical:ibuprofen', 5000, 'Pills', 1], ['lrtactical:amoxycillin', 12000, 'Pills', 1], ['itz:anti_rads', 15000, 'Pills', 1],
    ['lrtactical:ai2', 75000, 'Kits', 1], ['lrtactical:blood_pack', 20000, 'Kits', 2], ['lrtactical:cms', 150000, 'Kits', 2],
    ['lrtactical:carfak', 400000, 'Kits', 2],
    ['stimshot:adrenaline_stim', 40000, 'Injectors', 3], ['lrtactical:surv12', 1500000, 'Kits', 3]
  ],
  // Zhaba (zone_bandit_work.js); tier 2 = Brat 150
  BANDIT: [['lrtactical:vaseline', 5000, 'Medicine', 1], ['lrtactical:ibuprofen', 5000, 'Medicine', 1], ['lrtactical:ai2', 75000, 'Medicine', 1], ['lrtactical:carfak', 400000, 'Medicine', 2]],
  // old meds: off Zhaba's shelf, not craftable. The empty injector is NOT in here (quest 347 needs it)
  OLD: ['tarkovdayz:bandge', 'tarkovdayz:bandgecivil', 'tarkovdayz:painkillers', 'tarkovdayz:salewafirstaidkit', 'tarkovdayz:grizzly', 'tarkovdayz:morphine', 'tarkovdayz:ibuprofen', 'tarkovdayz:ai_2',
    'extinction:bandage', 'extinction:painkillers', 'extinction:first_aid_kit', 'extinction:morphine', 'extinction:adrenalin', 'extinction:dizziness_pill', 'extinction:protection_pill',
    'fracturepoint:propital', 'herbalists_delight:bandage', 'herbalists_delight:medkit',
    'anomalyzone:injection_800', 'anomalyzone:injection_run_heal', 'anomalyzone:adrenaline', 'anomalyzone:phoenix', 'anomalyzone:berserk', 'anomalyzone:neurostim', 'anomalyzone:adaptogen', 'anomalyzone:udar', 'anomalyzone:topot'],
  SELLERS: { 'Doc Ilya': 'the Scavengers', 'Shieldsister Lesya': 'The Armoury' },
  // what the sell barrel pays, rubles each (kits: shop prices went up 12/28 because they last long, these did not)
  SELL: {
   "lrtactical:ai2": 2000,
   "lrtactical:ibuprofen": 1000,
   "lrtactical:goldenstar": 1600,
   "lrtactical:vaseline": 1000,
   "lrtactical:amoxycillin": 2400,
   "lrtactical:blood_pack": 4000,
   "stimshot:adrenaline_stim": 8000,
   "lrtactical:carfak": 7000,
   "lrtactical:cms": 6000,
   "lrtactical:surv12": 18000,
   "lrtactical:condensed_milk": 400,
   "stimshot:cigars": 500,
   "stimshot:rgd_5": 500,
   "lrtactical:rgn": 500,
   "lrtactical:smoke_grenade": 300,
   "lrtactical:flash_grenade": 300,
   "lrtactical:molotov": 300
  }
}
var zmdsOn = false
try { zmdsOn = Item.exists('lrtactical:consumable') } catch (e) {}
function zmdsWarn(k, e) { console.error('[zone] meds ' + k + ': ' + e) }
function zmdsKey(stack) {      // 'lrtactical:ai2' for our meds and grenades, '' for anything else
  var id = String(stack.id)
  if (id !== 'lrtactical:consumable' && id !== 'lrtactical:throwable') return ''
  var t = stack.nbt
  return t ? String(t.getString(id === 'lrtactical:consumable' ? 'ConsumableId' : 'ThrowableId')) : ''
}
if (zmdsOn) {
  try { if (typeof ZINF !== 'undefined') ZINF.STOCK = [] } catch (e) { zmdsWarn('lesya', e) }
  try { if (typeof ZCAZ_SELL !== 'undefined') ZCAZ_SELL = ZCAZ_SELL.filter(function (r) { return r[4] !== 'med' && r[0] !== 'anomalyzone:adaptogen' }) } catch (e) { zmdsWarn('zoya', e) }
  try { if (typeof ZBDW !== 'undefined') ZBDW.GEAR = ZBDW.GEAR.filter(function (r) { return ZMDS.OLD.indexOf(r[0]) < 0 }) } catch (e) { zmdsWarn('bandits', e) }
  try {
    if (typeof zsbPrice === 'function') {
      var zmdsOldPrice = zsbPrice
      zsbPrice = function (stack) {
        try { var k = zmdsKey(stack); if (k && ZMDS.SELL[k] !== undefined) return ZMDS.SELL[k] } catch (e) {}
        return zmdsOldPrice(stack)
      }
    }
  } catch (e) { zmdsWarn('barrel', e) }
}
ServerEvents.recipes(function (event) {
  if (!zmdsOn) return
  ZMDS.OLD.forEach(function (id) { try { if (Item.exists(id)) event.remove({ output: id }) } catch (e) { zmdsWarn('recipe ' + id, e) } })
})
function zmdsRow(r, need) {
  var ours = r[0].indexOf('lrtactical:') === 0 || r[0].indexOf('stimshot:') === 0
  var e = { id: ours ? 'lrtactical:consumable' : r[0], count: 1, price: r[1], tab: r[2] }
  if (ours) e.nbt = '{ConsumableId:"' + r[0] + '"}'
  if (r[3] > 1) { e.tier = r[3]; e.need = need(r[3]) }
  return e
}
var zmdsTicks = 0
ServerEvents.tick(function (event) {
  if (!zmdsOn || ++zmdsTicks !== 140) return      // after Lesya (70), Zoya (80) and the Lazarus rows (100)
  try {
    var ZT = Java.loadClass('com.slade.zonetactical.trade.ZoneTrade')
    Object.keys(ZMDS.SELLERS).forEach(function (who) {
      var list = ZMDS.STOCK.map(function (r) {
        return zmdsRow(r, function (t) { return (t === 2 ? 'Trusted (150)' : 'Friend (350)') + ' with ' + ZMDS.SELLERS[who] })
      })
      console.info('[zone] meds: ' + who + ' + ' + list.length + ' (' + ZT.catalogueAdd(who, JSON.stringify(list)) + ' in the catalogue)')
    })
    if (typeof ZBDW !== 'undefined') {
      var bl = ZMDS.BANDIT.map(function (r) { return zmdsRow(r, function (t) { return ZBDW.NEED[t] }) })
      console.info('[zone] meds: ' + ZBDW.NAME + ' + ' + bl.length + ' (' + ZT.catalogueAdd(ZBDW.NAME, JSON.stringify(bl)) + ' in the catalogue)')
    }
  } catch (e) { zmdsWarn('shop', e) }
})
