// zone_price_tags.js (server; Claude for Ward, 12/23). Sends every player the numbers behind Old Moe's sell barrel, so the client
// script zone_price_tooltip.js can show the real sell price on every item. Nothing is priced here: it all comes from ZSB / ZCRATE
// (zone_sell_barrel.js), zone_tarkov_prices.js and global.zoneCatPrice, so a price change there shows up by itself.
// Sent on login, and to everybody after a script reload. Channel 'zone_prices', JSON in 20,000-char parts (zbigPut).
var zptgJson = null, zptgFirst = false, zptgWarned = false
function zptgErr(e) { if (!zptgWarned) { zptgWarned = true; console.error('[zone] price tags: ' + e) } }
function zptgBuild() {
  if (zptgJson) return zptgJson
  if (typeof ZSB === 'undefined') return null
  var d = { exact: {}, cat: {}, guns: {}, other: ZSB.OTHER, keep: ZSB.KEEP || [], cash: {}, az: ZSB.AZ_SHARE, crate: {} }, C = global.zoneCatPrice || {}
  Object.keys(ZSB.ITEMS).forEach(function (k) { d.exact[k] = Math.round(ZSB.ITEMS[k] * ZSB.RATE) })
  Object.keys(ZSB.GUNS).forEach(function (k) { d.guns[k] = Math.round(ZSB.GUNS[k] * ZSB.RATE) })
  Object.keys(C).forEach(function (k) { if (C[k] > 0) d.cat[k] = Math.max(1, Math.floor(C[k] * ZSB.CAT_SHARE)) })
  Object.keys(global.zoneNoteValue || {}).forEach(function (k) { d.cash[k] = 1 })
  if (typeof ZCRATE !== 'undefined') ['ore', 'food'].forEach(function (t) {
    Object.keys(ZCRATE.T[t] || {}).forEach(function (k) {
      var pr = ZCRATE.T[t][k]; if (C[k] > 0) pr = Math.min(pr, Math.floor(C[k] * ZCRATE.BUY_SHARE))
      var o = d.crate[k]; if (!o || pr > o[1]) d.crate[k] = [t === 'ore' ? 'Bohdan' : 'Halyna', pr]
    })
  })
  if (typeof ZMDS !== 'undefined') d.meds = ZMDS.SELL   // 12/24: LesRaisins Tactical meds + grenades, by ConsumableId / ThrowableId (zone_meds.js)
  if (typeof ztkmLow === 'function') { d.low = ztkmLow(); d.wear = ztkmWear }   // 12/28: zone_tarkov_prices_more.js
  zptgJson = JSON.stringify(d)
  return zptgJson
}
function zptgSend(p) {
  try {
    var j = zptgBuild(); if (!j) return
    var CT = Java.loadClass('net.minecraft.nbt.CompoundTag'), tag = new CT()
    zbigPut(tag, 'j', j); p.sendData('zone_prices', tag)
  } catch (e) { zptgErr(e) }
}
PlayerEvents.loggedIn(function (event) { var p = event.player; event.server.scheduleInTicks(40, function () { zptgSend(p) }) })
ServerEvents.tick(function (event) {
  if (zptgFirst) return
  zptgFirst = true
  var j = zptgBuild(); console.info('[zone] price tags: ' + (j ? j.length + ' characters' : 'no sell barrel script'))
  event.server.players.forEach(function (p) { zptgSend(p) })
})
