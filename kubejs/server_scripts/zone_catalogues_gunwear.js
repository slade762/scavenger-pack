// priority: -10
// Weapon repair kits at the traders (Claude, 12/26; Ward 15:35: "Yeah that's good for me"). Prefix zgwk.
// Items come from scav_gunwear 1.1.0+. Without that mod nothing is added. No rank needed.
// [trader names (Rusak: live server name, then Dev's old name), item, price]
var ZGWK = [
  [['Old Moe'], 'scav_gunwear:cleaning_kit', 40000],
  [['Semyon'], 'scav_gunwear:repair_kit', 250000],
  [['Quartermaster Rusak', 'Forgemaster Rusak'], 'scav_gunwear:armourer_kit', 1500000]
]
var zgwkOn = false, zgwkTicks = 0
try { zgwkOn = Item.exists('scav_gunwear:armourer_kit') } catch (e) { console.error('[zone] repair kits: ' + e) }
// the sell barrel pays its usual 20 % of these (priority above = load after zone_catalogues.js, which makes that list)
if (zgwkOn && global.zoneCatPrice) ZGWK.forEach(function (r) { global.zoneCatPrice[r[1]] = r[2] })
function zgwkRegister() {
  var ZT = Java.loadClass('com.slade.zonetactical.trade.ZoneTrade')
  ZGWK.forEach(function (r) {
    r[0].forEach(function (who) {
      var n = ZT.catalogueAdd(who, JSON.stringify([{ id: r[1], price: r[2], tab: 'Weapon care' }]))
      console.info('[zone] repair kits: ' + who + ' + ' + r[1] + ' for ' + r[2] + ' (' + n + ' in the catalogue)')
    })
  })
}
// tick 150: after zone_catalogues_az.js (80), which replaces Semyon's whole list
ServerEvents.tick(function (event) {
  if (++zgwkTicks !== 150) return
  if (!zgwkOn) { console.info('[zone] repair kits: scav_gunwear is not installed, skipped'); return }
  try { zgwkRegister() } catch (e) { console.error('[zone] repair kits: ' + e) }
})
