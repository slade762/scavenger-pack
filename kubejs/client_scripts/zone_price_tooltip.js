// zone_price_tooltip.js (client; Claude for Ward, 12/23): every item shows what Old Moe pays for it.
// The numbers come from the server (zone_price_tags.js). zpttPrice is a copy of zsbPrice in zone_sell_barrel.js: change both.
// The price goes right under the name (12/23), so it is never below a long stat list. Simply Tooltips' tabs (G key) are off in its config.
// Anomaly Zone's own price line ("₽ 500") is taken off: it's the mod's base price, not what the barrel pays.
let ZPTT = { warned: false, az: null, armor: null, block: null }
function zpttHas(tag, k) { return !!(tag && tag.contains(k)) }
// 12/27: a worn gun sells for its condition (scav_gunwear), same as the barrel (zone_gunwear_repair.js)
function zpttPrice(D, stack) {
  let n = zpttBase(D, stack)
  if (n > 0 && String(stack.id) == 'tacz:modern_kinetic_gun') {
    try {
      if (!ZPTT.wear) ZPTT.wear = Java.loadClass('com.slade.gunwear.Wear')
      n = Math.max(1, Math.floor(n * Number(ZPTT.wear.condition(stack))))
    } catch (e) {}
  }
  return n
}
function zpttBase(D, stack) {
  let id = String(stack.id), tag = stack.nbt
  if (tag && tag.contains('zone_starter') && tag.getBoolean('zone_starter')) return id == 'tacz:modern_kinetic_gun' ? 0 : D.other.starter
  if (D.cash[id]) return 0
  if (D.wear && D.wear[id] !== undefined) return D.wear[id]   // 12/28: clothes from loot
  for (let i = 0; i < D.keep.length; i++) if (id.indexOf(D.keep[i]) == 0) return 0
  if (zpttHas(tag, 'BlockEntityTag') || zpttHas(tag, 'Items') || zpttHas(tag, 'contentsUuid')) return 0
  if (D.meds && tag && (id == 'lrtactical:consumable' || id == 'lrtactical:throwable')) { let m = D.meds[String(tag.getString(id == 'lrtactical:consumable' ? 'ConsumableId' : 'ThrowableId'))]; if (m !== undefined) { let mx = Number(stack.maxDamage); return mx > 0 ? Math.max(1, Math.floor(m * (mx - Number(stack.damageValue)) / mx)) : m } }   // 12/28: a used kit sells for the uses it has left (zone_tarkov_prices_more.js)
  if (D.exact[id] !== undefined) return D.exact[id]
  if (id == 'tacz:modern_kinetic_gun' && tag) { let g = D.guns[String(tag.getString('GunId'))]; if (g !== undefined) return g }
  if (id.indexOf('anomalyzone:') == 0 || id.indexOf('scavenger:') == 0) {
    try {
      if (!ZPTT.az) ZPTT.az = Java.loadClass('com.anomalyzone.npc.TraderNpcEntity')
      let base = ZPTT.az.getSellBasePrice(stack)
      if (base !== null && base !== undefined && Number(base) > 0) return Math.floor(Number(base) * D.az)
    } catch (e) {}
  }
  if (D.cat[id] > 0) return D.cat[id]
  let O = D.other
  if (id == 'tacz:modern_kinetic_gun') return O.gun
  if (id == 'tacz:attachment') return O.attachment
  if (id == 'tacz:ammo') return O.ammo
  if (!ZPTT.armor) { ZPTT.armor = Java.loadClass('net.minecraft.world.item.ArmorItem'); ZPTT.block = Java.loadClass('net.minecraft.world.item.BlockItem') }
  let item = stack.item
  if (item instanceof ZPTT.armor) return O.armor
  let low = D.low && D.low[id] ? D.low[id] : 0   // 12/28: ore, crops, fish
  if (item.isEdible()) return Math.max(low, O.food)
  if (item instanceof ZPTT.block) return Math.max(low, O.block)
  return Math.max(low, O.item)
}
function zpttFmt(n) { return String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + ' \u20BD' }
function zpttLines(D, stack) {
  let id = String(stack.id), n = Number(stack.count), out = []
  if (D.cash[id]) return out
  let pr = zpttPrice(D, stack)
  if (pr <= 0) { out.push(["Old Moe won't buy this", '', '']); return out }
  out.push(['Sells for ', zpttFmt(pr), n > 1 ? '  (' + zpttFmt(pr * n) + ' for all ' + n + ')' : ''])
  let c = D.crate[id]
  if (c && c[1] > pr) out.push([c[0] + ' pays ', zpttFmt(c[1]), n > 1 ? '  (' + zpttFmt(c[1] * n) + ' for all ' + n + ')' : ''])
  return out
}
if (typeof NetworkEvents !== 'undefined') NetworkEvents.dataReceived('zone_prices', event => {
  try {
    let t = event.data, parts = t.getInt('j#n'), s = ''
    if (parts > 0) for (let i = 0; i < parts; i++) s += String(t.getString('j#' + i)); else s = String(t.getString('j'))
    global.zonePriceTags = JSON.parse(s)
    console.info('[zone] price tooltips: prices received (' + s.length + ' characters)')
  } catch (e) { console.error('[zone] price tooltips: ' + e) }
})
ItemEvents.tooltip(event => {
  event.addAdvancedToAll((stack, advanced, text) => {
    try {
      let D = global.zonePriceTags
      if (!D) return
      let id = String(stack.id)
      if (id.indexOf('anomalyzone:') == 0 || id.indexOf('scavenger:') == 0)
        text.removeIf(c => /^\u20BD\s*\d/.test(String(c.getString())))
      zpttLines(D, stack).forEach((l, i) => { let c = Text.gray(l[0]); if (l[1]) c = c.append(Text.gold(l[1])); if (l[2]) c = c.append(Text.darkGray(l[2])); if (text.size() > i + 1) text.add(i + 1, c); else text.add(c) })
    } catch (e) { if (!ZPTT.warned) { ZPTT.warned = true; console.error('[zone] price tooltips: ' + e) } }
  })
})
