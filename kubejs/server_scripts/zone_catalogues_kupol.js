// Kupol hazard suit at Lev (Claude, 12/23; Ward: "definitely late game. 20M for the whole set").
// Needs survival_essentials 1.22.0+ and zone_tactical_anims 0.89+ (ZoneTrade.catalogueAdd). Olive only: players dye it (any piece + dye).
// 8M + 6M + 4M + 2M = 20M. Tier 3 = Friend (350) with the Scavengers, like his chemical suits.
var ZCAT_KUPOL = [
  ['survival_essentials:kupol_helmet', 8000000],
  ['survival_essentials:kupol_suit_jacket', 6000000],
  ['survival_essentials:kupol_suit_trousers', 4000000],
  ['survival_essentials:kupol_suit_boots', 2000000]
]
var zcatKupolTicks = 0
function zcatKupolRegister() {
  var ZT = null
  try { ZT = Java.loadClass('com.slade.zonetactical.trade.ZoneTrade') } catch (e) { return }
  try { if (typeof ZT.catalogueAdd !== 'function') return } catch (e) { return }
  var there = true
  try { there = Item.exists(ZCAT_KUPOL[0][0]) } catch (e) { there = true }
  if (!there) { console.info('[zone] catalogues: Kupol suit not in this survival_essentials version, skipped'); return }
  var list = ZCAT_KUPOL.map(function (r) {
    return { id: r[0], price: r[1], tab: 'Sealed suits', tier: 3, need: 'Friend (350) with the Scavengers' }
  })
  ZT.catalogueAdd('Lev', JSON.stringify(list))
  console.info('[zone] catalogues: + ' + list.length + ' Kupol entries at Lev')
}
ServerEvents.tick(function (event) { zcatKupolTicks++; if (zcatKupolTicks === 120) zcatKupolRegister() })
