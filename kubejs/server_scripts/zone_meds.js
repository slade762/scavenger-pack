// Meds (Ward, 12/24): one med list, one job each. Sold by Doc Ilya and Shieldsister Lesya, sell prices for the barrel. Prefix zmed.
// All LesRaisins Tactical meds share ONE item id (lrtactical:consumable) and all its grenades another (lrtactical:throwable);
// the NBT ConsumableId / ThrowableId says which one it is, so everything here goes by that id.
// Old Tarkov / Anomaly Zone / Extinction meds they replace are taken off these shelves (Zoya's whole Meds tab too). The items still exist.
// Runs after zone_armoury_infirmary, zone_bandit_work and zone_catalogues* load (alphabetical, one shared scope), before they register.
var ZMED = {
  // [ConsumableId or item id, price, tab, tier (2 = Trusted 150, 3 = Friend 350)]
  STOCK: [
    ['tarkovdayz:bandge', 4000, 'Dressings', 1], ['lrtactical:vaseline', 5000, 'Dressings', 1], ['lrtactical:goldenstar', 8000, 'Dressings', 1],
    ['lrtactical:ibuprofen', 5000, 'Pills', 1], ['lrtactical:amoxycillin', 12000, 'Pills', 1], ['itz:anti_rads', 15000, 'Pills', 1],
    ['lrtactical:ai2', 10000, 'Kits', 1], ['lrtactical:blood_pack', 20000, 'Kits', 2], ['lrtactical:cms', 30000, 'Kits', 2],
    ['tarkovdayz:salewafirstaidkit', 30000, 'Kits', 2], ['lrtactical:carfak', 35000, 'Kits', 2],
    ['stimshot:adrenaline_stim', 40000, 'Injectors', 3], ['tarkovdayz:grizzly', 80000, 'Kits', 3], ['lrtactical:surv12', 90000, 'Kits', 3]
  ],
  SELLERS: { 'Doc Ilya': 'the Scavengers', 'Shieldsister Lesya': 'The Armoury' },
  // what the sell barrel pays, rubles each (about 20% of the shop price)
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
var zmedOn = false
try { zmedOn = Item.exists('lrtactical:consumable') } catch (e) {}
function zmedWarn(k, e) { console.error('[zone] meds ' + k + ': ' + e) }
function zmedKey(stack) {      // 'lrtactical:ai2' for our meds and grenades, '' for anything else
  var id = String(stack.id)
  if (id !== 'lrtactical:consumable' && id !== 'lrtactical:throwable') return ''
  var t = stack.nbt
  return t ? String(t.getString(id === 'lrtactical:consumable' ? 'ConsumableId' : 'ThrowableId')) : ''
}
if (zmedOn) {
  try { if (typeof ZINF !== 'undefined') ZINF.STOCK = [] } catch (e) { zmedWarn('lesya', e) }
  try { if (typeof ZCAZ_SELL !== 'undefined') ZCAZ_SELL = ZCAZ_SELL.filter(function (r) { return r[4] !== 'med' && r[0] !== 'anomalyzone:adaptogen' }) } catch (e) { zmedWarn('zoya', e) }
  try { if (typeof ZBDW !== 'undefined') ZBDW.GEAR = ZBDW.GEAR.filter(function (r) { return r[0] !== 'tarkovdayz:painkillers' }) } catch (e) { zmedWarn('bandits', e) }
  try {
    if (typeof zsbPrice === 'function') {
      var zmedOldPrice = zsbPrice
      zsbPrice = function (stack) {
        try { var k = zmedKey(stack); if (k && ZMED.SELL[k] !== undefined) return ZMED.SELL[k] } catch (e) {}
        return zmedOldPrice(stack)
      }
    }
  } catch (e) { zmedWarn('barrel', e) }
}
var zmedTicks = 0
ServerEvents.tick(function (event) {
  if (!zmedOn || ++zmedTicks !== 140) return      // after Lesya (70), Zoya (80) and the Lazarus rows (100)
  try {
    var ZT = Java.loadClass('com.slade.zonetactical.trade.ZoneTrade')
    Object.keys(ZMED.SELLERS).forEach(function (who) {
      var list = ZMED.STOCK.map(function (r) {
        var ours = r[0].indexOf('lrtactical:') === 0 || r[0].indexOf('stimshot:') === 0
        var e = { id: ours ? 'lrtactical:consumable' : r[0], count: 1, price: r[1], tab: r[2] }
        if (ours) e.nbt = '{ConsumableId:"' + r[0] + '"}'
        if (r[3] > 1) { e.tier = r[3]; e.need = (r[3] === 2 ? 'Trusted (150)' : 'Friend (350)') + ' with ' + ZMED.SELLERS[who] }
        return e
      })
      console.info('[zone] meds: ' + who + ' + ' + list.length + ' (' + ZT.catalogueAdd(who, JSON.stringify(list)) + ' in the catalogue)')
    })
  } catch (e) { zmedWarn('shop', e) }
})
