// priority: -10
// Wallet on the belt + bank card (Ward 01/01; survival_essentials 1.39+). Replaces the old "wallet retired" stub. Prefix zwal.
//  - global.zoneCash counts and takes ALL cash on a player: pockets, packs (also the big packs' extra rows, which the ATM
//    and Doc Ilya never saw before), off hand and the worn wallet. priority -10 = loads after zone_rubles.js and replaces its version.
//  - global.zonePay(p, rubles): the way to charge a player. Cash first; not enough cash and a bank card on them = from the bank.
//    Returns 'cash', 'card' or '' (nothing taken). global.zoneCanPay(p, rubles): the same question without taking anything.
//  - Notes given with p.give / give / global.zoneGiveCash land in the worn wallet by themselves (done in the mod).
//  - Old Moe sells both: wallet for everyone, bank card only at the highest Scavenger rank (Legend, 2000; tier 5 in zone_trader_tiers.js).
// With an older survival_essentials everything works as before (no wallet, no card, nothing for sale).
var ZWAL = { WALLET: 'survival_essentials:wallet', CARD: 'survival_essentials:bank_card', WALLET_PRICE: 50000, CARD_PRICE: 15000000, TAB: 'Supplies', CARD_TIER: 5, CARD_NEED: 'Legend (2000) with the Scavengers' }
var zwalM = null, zwalTicks = 0
try { zwalM = Java.loadClass('com.slade.survivalessentials.wallet.Money') } catch (e) { zwalM = null }
if (zwalM) {
  global.zoneCash = function (p, take) {
    var n = Number(zwalM.notes(p))
    if (take && n > 0 && !zwalM.takeNotes(p, n)) return 0
    return n * 1000
  }
}
global.zoneWalletNotes = function (p) { return zwalM ? Number(zwalM.walletNotes(p)) : 0 }
global.zoneTakeWalletNotes = function (p, n) { return zwalM ? Number(zwalM.takeWallet(p, n)) : 0 }
global.zoneCard = function (p) { return zwalM ? !!zwalM.hasCard(p) : false }
global.zoneCanPay = function (p, rub) {
  if (Number(global.zoneCash(p, false)) >= rub) return true
  return global.zoneCard(p) && Number(global.zoneBank(p)) >= rub
}
global.zonePay = function (p, rub) {
  rub = Math.round(Number(rub) || 0)
  if (rub <= 0) return 'cash'
  var cash = Number(global.zoneCash(p, false))
  if (cash >= rub) {
    if (zwalM) {
      var n = Math.ceil(rub / 1000)
      if (!zwalM.takeNotes(p, n)) return ''
      if (n * 1000 > rub) global.zoneAddRubles(p, n * 1000 - rub)      // change under 1,000 goes to the bank, as always
    } else {
      global.zoneCash(p, true)
      if (cash > rub) global.zoneGiveCash(p, cash - rub)
    }
    return 'cash'
  }
  if (global.zoneCard(p) && global.zoneTakeRubles(p, rub)) {
    console.info('[zone] card: ' + p.username + ' paid ' + rub + ' from the bank')
    return 'card'
  }
  return ''
}
function zwalRegister() {
  if (!Item.exists(ZWAL.WALLET)) { console.info('[zone] wallet: item not on the server yet, skipped'); return }
  var ZT = Java.loadClass('com.slade.zonetactical.trade.ZoneTrade')
  var n = ZT.catalogueAdd('Old Moe', JSON.stringify([
    { id: ZWAL.WALLET, price: ZWAL.WALLET_PRICE, tab: ZWAL.TAB },
    { id: ZWAL.CARD, price: ZWAL.CARD_PRICE, tab: ZWAL.TAB, tier: ZWAL.CARD_TIER, need: ZWAL.CARD_NEED }
  ]))
  console.info('[zone] wallet: Old Moe + wallet and bank card (' + n + ' in his catalogue)')
}
// after the scripts that replace whole lists
ServerEvents.tick(function (event) {
  if (++zwalTicks !== 187) return
  try { zwalRegister() } catch (e) { console.error('[zone] wallet: ' + e) }
})
