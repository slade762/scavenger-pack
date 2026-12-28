// Searchable furniture (Slade 12/08). Any block can be a "search spot": a kitchen cabinet, a desk, a toilet, a pile of junk.
// Right-click it and you rummage for a moment (stay close), then a loot window opens.
// 12/23 Tarkov-style looting, step 1:
//  - SHARED loot (default): everybody opens the same contents, first come first served. A spot rolls new loot once its restock
//    time has passed since the last roll. "/zone_search mode personal" = the old Lootr-style way (own loot per player).
//  - Items start hidden and are revealed in the window by the Search Carefully mod (NBT "SearchTimeRemaining", in ticks). Its own
//    loot modifier only touches tables with chest(s) in the path, so ours never got it: zsrchHide sets the time, by item, below.
//  - Quest items never go in the shared window (somebody else could take them): the player on the quest gets them directly.
// 12/24 HANDS-ON (scavenger 0.10.0): no window. The furniture opens in the world, everything lies in it for real, one click = take.
//  - every spot except chests and barrels (and blocks the mod doesn't know): the loot window below stays for those
//  - nothing is hidden: looking through it IS the search. Shared mode only. Same tables, same restock times
//  - the loot lives in the furniture (MrCrayfish storage) or in data/scavenger_loot.dat (everything else), not in 'zsrch_shared'
// 12/28 LOOTR (scavenger 0.15.0): every Lootr chest and barrel is a hands-on spot too, wherever it stands, with its own loot table. No list and no command
//  needed: the lid opens, the loot lies in it, shared, same restock rules. A chest that a script puts back fresh (labs, weekly chest, dungeons) has a
//  new Lootr id = new loot at once. LOOTR false, /zone_search mode personal, or creative + sneaking = Lootr's own window as before.
// A spot can also hide a quest item: players with that CNPC quest active find it in there (once per quest run).
// Spots come from Zone Architect blueprints (zone_builder 'search' op -> global.zoneSearchAdd / zoneSearchDel, /build undo
// removes them again) or by hand with the op commands. Creative players sneaking use the block normally (to edit furniture).
//
// Data: server persistentData 'zone_search' = JSON { "x,y,z": { t: "zone:scavenge/kitchen", q: [[quest, "item id", count], ...] } } (overworld)
//       player persistentData 'zsrch' (compound): "x,y,z" -> { p: restock period (long), i: items (list), q<quest>: 1 once given }
// Loot tables: kubejs/data/zone/loot_tables/scavenge/<theme>.json (kitchen, bathroom, office, school, workshop, storage, armory,
//   bedroom, trash, camp, lab). New/changed tables need a /reload (datapack), not just a script reload.
// Ops: /zone_search add <theme|table>   (the block you look at)      /zone_search remove      /zone_search info
//      /zone_search near                 (count + sparkles on spots within 32, for you only)
//      /zone_search quest <id> <item> [count]   /zone_search unquest
//      /zone_search mode shared|personal        /zone_search reset   (your own data + shared spots within 32 blocks, for testing)
// Shared data: server persistentData 'zsrch_shared' (compound): "x,y,z" -> { e: day time it restocks at (long), i: items }
var ZSRCH = {
  TICKS: 10, RANGE: 5,   // 12/23: was 30; the searching now happens in the window
  // seconds to reveal one item: first match wins, everything else = 1.1 (each time +/- 25%)
  REVEAL: [
    [/tarkovdayz:(gpu|ledx|defibrillator|jammer|intelligence)/, 5],
    [/tarkovdayz:(gold_coin|tetriz|laptop|ssdc|zphone|xphone|sas|ms_4000|militarycircuitboards|gas_analyzer)$|gilded_relay|project_x|cipher_notebook|dossier|duty_log|data_chip|control_board|photo_album|anomalous_battery|repair_kit|berserk|charm_(crystal|skull|fang)/, 3.4],
    [/attachment|wedding_ring|cryo_container|waveguide|reagent|industrial_bearing|callsign|research_tablet|radio_tube|biosample|lead_ingot|motor|injection|neurostim|barricade|salewa|kevlar|armor_plate|battery|headlamp|charm_|rubble/, 2.1],
    [/smoke$|tarkovdayz:(tea|tape|tplug|vitamin|potassium|salinebag_empty)$|enamel_mug|playing_cards|kitchen_knife|bent_wrench|test_tube|:bolt$|:cola$|mayonnaise|solyanka|stew_can|energy_drink|copper_wire$|chemtape/, 0.7]
  ],
  LOOTR: true, LOOTR_ID: { 'lootr:lootr_chest': 1, 'lootr:lootr_trapped_chest': 1, 'lootr:lootr_barrel': 1 },
  ONCE: { '-1201,71,51': 1 },   // never by time, only when a script puts a fresh chest there (zone_weekly_chests.js)
  // restock periods in in-game days (default 3, like the caches' Lootr refresh)
  DAYS: { 'zone:scavenge/armory': 4, 'zone:scavenge/workshop': 4, 'zone:scavenge/storage': 4, 'zone:scavenge/camp': 4, 'zone:scavenge/lab': 4,
    // the good chests (Lootr gave these once per player, ever)
    'zone:chests/city_dungeon': 5, 'zone:chests/city_vault': 7, 'zone:chests/dungeon_t1': 7, 'zone:chests/cache_lab': 7, 'zone:chests/kollektor_stash': 7,
    'zone:chests/tunnels_stash': 7, 'anomalyzone:': 7, 'anomalyzone:chests/zombie_house_barrel_household': 3, 'anomalyzone:chests/zombie_house_barrel_stash': 4 },  // every other table: 3 days (12/09)
  // window size in rows (default 2)
  ROWS: { 'zone:scavenge/trash': 1, 'zone:scavenge/bathroom': 1, 'zone:scavenge/storage': 3, 'zone:scavenge/armory': 3, 'zone:scavenge/lab': 3, 'zone:scavenge/camp': 3 },
  SOUND: ['minecraft:item.armor.equip_leather', 'minecraft:block.wool.hit', 'minecraft:item.bundle.drop_contents']
}
var zsrchLive = global.zsrchLive || {}   // shared spots somebody has open: key -> { cont, e, views: [{ p, menu }] }; kept over script reloads
global.zsrchLive = zsrchLive
var zsrchMode = '', zsrchHasSC = null
var zsrchSpots = null, zsrchJ = null, zsrchWarned = {}, zsrchActive = {}, zsrchTick = 0, zsrchApi = null
function zsrchErr(k, e) { if (!zsrchWarned[k]) { zsrchWarned[k] = true; console.error('[zone] search ' + k + ': ' + e) } }
function zsrchLoad(srv) {
  if (zsrchSpots) return zsrchSpots
  try { zsrchSpots = JSON.parse(zbigGet(srv.persistentData, 'zone_search') || '{}') } catch (e) { zsrchSpots = {} }
  if (!zsrchSpots || typeof zsrchSpots !== 'object') zsrchSpots = {}
  return zsrchSpots
}
function zsrchSave(srv) { zbigPut(srv.persistentData, 'zone_search', JSON.stringify(zsrchSpots)) }   // 12/09: split save (zone_bigstr.js)
function zsrchDays(t) { return ZSRCH.DAYS[t] || ZSRCH.DAYS[String(t).split(':')[0] + ':'] || 3 }
// a Lootr chest or barrel as a spot, null = something else (or no hands-on looting right now)
function zsrchLootr(srv, b) {
  if (!ZSRCH.LOOTR || !ZSRCH.LOOTR_ID[String(b.id)] || !zsrchShared(srv)) return null
  var HO = zsrchHands(), lv = srv.getLevel('minecraft:overworld')
  if (!HO || typeof HO.lootrTable !== 'function') return null
  var t = String(HO.lootrTable(lv, b.x, b.y, b.z))
  return t ? { t: t, id: String(HO.lootrId(lv, b.x, b.y, b.z)) } : null
}
function zsrchTable(t) { t = String(t); return t.indexOf(':') >= 0 ? t : 'zone:scavenge/' + t }
function zsrchJava() {
  if (zsrchJ) return zsrchJ
  zsrchJ = {
    SC: Java.loadClass('net.minecraft.world.SimpleContainer'),
    CM: Java.loadClass('net.minecraft.world.inventory.ChestMenu'),
    MT: Java.loadClass('net.minecraft.world.inventory.MenuType'),
    MP: Java.loadClass('net.minecraft.world.SimpleMenuProvider'),
    RL: Java.loadClass('net.minecraft.resources.ResourceLocation'),
    LPB: Java.loadClass('net.minecraft.world.level.storage.loot.LootParams$Builder'),
    LCP: Java.loadClass('net.minecraft.world.level.storage.loot.parameters.LootContextParams'),
    LCS: Java.loadClass('net.minecraft.world.level.storage.loot.parameters.LootContextParamSets'),
    V3: Java.loadClass('net.minecraft.world.phys.Vec3'),
    BP: Java.loadClass('net.minecraft.core.BlockPos'),
    IS: Java.loadClass('net.minecraft.world.item.ItemStack'),
    LT: Java.loadClass('net.minecraft.nbt.ListTag'),
    CT: Java.loadClass('net.minecraft.nbt.CompoundTag'),
    TX: Java.loadClass('net.minecraft.network.chat.Component')
  }
  return zsrchJ
}
function zsrchIP(p) { if (!zsrchApi) zsrchApi = Java.loadClass('noppes.npcs.api.NpcAPI').Instance(); return zsrchApi.getIEntity(p) }
// ---- spots (also used by zone_builder: #search / #searchdel steps)
global.zoneSearchAdd = function (srv, x, y, z, table, q) {
  zsrchLoad(srv); var k = x + ',' + y + ',' + z, old = zsrchSpots[k]
  zsrchSpots[k] = { t: zsrchTable(table) }; if (q) zsrchSpots[k].q = q; else if (old && old.q) zsrchSpots[k].q = old.q
  zsrchSave(srv); return k
}
global.zoneSearchDel = function (srv, x, y, z) { zsrchLoad(srv); var k = x + ',' + y + ',' + z; if (!zsrchSpots[k]) return false; delete zsrchSpots[k]; zsrchSave(srv); return true }
// ---- one player's contents of one spot
function zsrchPeriod(level, table) { var d = zsrchDays(table); return Math.floor(Number(level.getDayTime()) / (24000 * d)) }
function zsrchRows(table) { return ZSRCH.ROWS[table] || 2 }
// hide a stack until it has been searched
function zsrchHide(st) {
  if (zsrchHasSC === null) zsrchHasSC = !!Platform.isLoaded('searchcarefully')
  if (!zsrchHasSC || st.isEmpty()) return
  var id = String(st.id), sec = 1.1
  for (var i = 0; i < ZSRCH.REVEAL.length; i++) if (ZSRCH.REVEAL[i][0].test(id)) { sec = ZSRCH.REVEAL[i][1]; break }
  st.getOrCreateTag().putDouble('SearchTimeRemaining', Math.max(4, sec * 20 * (0.75 + Math.random() * 0.5)))
}
// roll a spot's loot table into random slots of an empty container
function zsrchRoll(srv, level, p, q, spot, cont) {
  var J = zsrchJava(), size = cont.getContainerSize()
  try {
    var table = srv.getLootData().getLootTable(new J.RL(spot.t))
    var params = new J.LPB(level).withParameter(J.LCP.ORIGIN, new J.V3(q[0] + 0.5, q[1] + 0.5, q[2] + 0.5)).withParameter(J.LCP.THIS_ENTITY, p).withLuck(p.getLuck()).create(J.LCS.CHEST)
    var got = table.getRandomItems(params), slots = []
    for (var k = 0; k < size; k++) slots.push(k)
    for (var k2 = slots.length - 1; k2 > 0; k2--) { var r = Math.floor(Math.random() * (k2 + 1)), tmp = slots[k2]; slots[k2] = slots[r]; slots[r] = tmp }
    for (var g = 0; g < got.size() && g < size; g++) { var one = got.get(g); if (one.isEmpty()) continue; zsrchHide(one); cont.setItem(slots[g], one) }
  } catch (e) { zsrchErr('loot ' + spot.t, e) }
}
// ---- shared spots
// ---- hands-on (LootApi of the SCAVENGER mod)
var zsrchHO = null
// 12/28 (Ward: the search sound played endlessly in his inventory): Search Carefully marks everything from a chests/ table as not searched yet.
// Loot taken by hand has no window to be searched in, so the mark went along into the player's inventory. Off with it.
function zsrchBare(st) { try { var t = st.isEmpty() ? null : st.nbt; if (t && t.contains('SearchTimeRemaining')) st.removeTagKey('SearchTimeRemaining') } catch (e) { zsrchErr('bare', e) } return st }
// Safety net, once a second: takes the mark off what a player already carries, and lets the mod check its own sound (it only does that while
// something is being searched, so closing a window halfway left the sound on for good)
var zsrchSC = null, zsrchScTick = 0
ServerEvents.tick(function (event) {
  if (++zsrchScTick % 20 !== 5 || zsrchSC === false) return
  if (zsrchSC === null) {
    try { zsrchSC = Platform.isLoaded('searchcarefully') ? Java.loadClass('org.yanbwe.searchcarefully.manager.SearchSoundSessionManager') : false } catch (e) { zsrchSC = false; zsrchErr('search sound', e) }
    if (!zsrchSC) return
    console.info('[zone] search: sound watch on')
  }
  event.server.players.forEach(function (p) {
    try {
      var inv = p.getInventory()
      for (var i = 0; i < inv.getContainerSize(); i++) zsrchBare(inv.getItem(i))
      zsrchSC.updateSoundSession(p)
    } catch (e) { zsrchErr('search sound', e) }
  })
})
function zsrchHands() {
  if (zsrchHO === null) { try { zsrchHO = Java.loadClass('com.slade.scavenger.loot.LootApi') } catch (e) { zsrchHO = false; zsrchErr('hands-on', e) } }
  return zsrchHO
}
// true = the click is ours to cancel, false = let it through (MrCrayfish storage opens itself)
function zsrchHandsOn(srv, level, p, q, spot, HO) {
  var x = q[0], y = q[1], z = q[2]
  if (!HO.inUse(level, x, y, z)) {
    var now = Number(level.getDayTime()), span = 24000 * zsrchDays(spot.t), e = Number(HO.restockAt(level, x, y, z))
    if (ZSRCH.ONCE[q.join(',')] && e >= 0) e = now + 1
    if (e < 0 || now >= e || e - now > span * 1.3 || (spot.id && String(HO.tag(level, x, y, z)) !== spot.id)) {
      var J = zsrchJava(), b = HO.batch(), max = zsrchRows(spot.t) * 9
      try {
        var params = new J.LPB(level).withParameter(J.LCP.ORIGIN, new J.V3(x + 0.5, y + 0.5, z + 0.5)).withParameter(J.LCP.THIS_ENTITY, p).withLuck(p.getLuck()).create(J.LCS.CHEST)
        var got = srv.getLootData().getLootTable(new J.RL(spot.t)).getRandomItems(params)
        for (var g = 0; g < got.size() && b.size() < max; g++) b.add(zsrchBare(got.get(g)))
        HO.fill(level, x, y, z, b, Math.floor(now + span * (1 + Math.random() * 0.25)))
        if (spot.id) HO.setTag(level, x, y, z, spot.id)
      } catch (err) { zsrchErr('hands-on loot ' + spot.t, err) }
    }
  }
  zsrchQuestGive(p, q.join(','), spot)
  if (!HO.needsOpen(level, x, y, z)) return false
  HO.open(p, x, y, z)
  return true
}
function zsrchShared(srv) {
  if (!zsrchMode) zsrchMode = String(srv.persistentData.getString('zsrch_mode') || '') === 'personal' ? 'personal' : 'shared'
  return zsrchMode === 'shared'
}
function zsrchItems(cont) {
  var J = zsrchJava(), L = new J.LT()
  for (var i = 0; i < cont.getContainerSize(); i++) { var st = cont.getItem(i); if (st.isEmpty()) continue; var c = new J.CT(); c.putByte('Slot', i); st.save(c); L.add(c) }
  return L
}
function zsrchLiveSave(srv, key) {
  var J = zsrchJava(), l = zsrchLive[key], root = srv.persistentData.getCompound('zsrch_shared'), rec = new J.CT()
  rec.putLong('e', l.e); rec.put('i', zsrchItems(l.cont)); root.put(key, rec); srv.persistentData.put('zsrch_shared', root)
}
// the one container of a shared spot: the open one, else the saved one, else a fresh roll
function zsrchLiveGet(srv, level, p, key, spot, inv) {
  var l = zsrchLive[key]
  if (l && l.views.length) return l
  var J = zsrchJava(), rows = zsrchRows(spot.t), now = Number(level.getDayTime()), span = 24000 * zsrchDays(spot.t)
  var menu = rows === 1 ? J.CM.oneRow(0, inv) : rows === 3 ? J.CM.threeRows(0, inv) : J.CM.twoRows(0, inv), cont = menu.getContainer()
  var root = srv.persistentData.getCompound('zsrch_shared'), rec = root.getCompound(key), e = Number(rec.getLong('e'))
  if (root.contains(key) && now < e && e - now <= span * 1.3) {
    var L = rec.getList('i', 10)
    for (var i = 0; i < L.size(); i++) { var c = L.getCompound(i), sl = Number(c.getByte('Slot')); if (sl >= 0 && sl < cont.getContainerSize()) cont.setItem(sl, J.IS.of(c)) }
  } else {
    zsrchRoll(srv, level, p, key.split(',').map(Number), spot, cont)
    e = Math.floor(now + span * (1 + Math.random() * 0.25))   // spread out, so a building doesn't refill all at once
  }
  l = { cont: cont, e: e, rows: rows, views: [] }; zsrchLive[key] = l
  zsrchLiveSave(srv, key)
  return l
}
function zsrchSharedMenu(srv, level, p, key, spot, id, inv) {
  var J = zsrchJava(), l = zsrchLiveGet(srv, level, p, key, spot, inv)
  var type = l.rows === 1 ? J.MT.GENERIC_9x1 : l.rows === 3 ? J.MT.GENERIC_9x3 : J.MT.GENERIC_9x2
  var menu = new J.CM(type, id, inv, l.cont, l.rows)
  l.views.push({ p: p, menu: menu })
  return menu
}
// save what is open, forget what nobody has open any more
function zsrchLiveTick(srv) {
  Object.keys(zsrchLive).forEach(function (key) {
    try {
      var l = zsrchLive[key]
      l.views = l.views.filter(function (v) { return !v.p.isRemoved() && v.menu.equals(v.p.containerMenu) })
      zsrchLiveSave(srv, key)
      if (!l.views.length) delete zsrchLive[key]
    } catch (e) { delete zsrchLive[key]; zsrchErr('live', e) }
  })
}
// quest items at a shared spot: straight to the player on the quest, once per quest run
function zsrchQuestGive(p, key, spot) {
  if (!spot.q || !spot.q.length) return
  var J = zsrchJava(), ip = null
  try { ip = zsrchIP(p) } catch (e) { zsrchErr('cnpc', e); return }
  var root = p.persistentData.getCompound('zsrch'), me = root.getCompound(key), found = []
  spot.q.forEach(function (e) {
    try {
      var qid = Number(e[0]), flag = 'q' + qid
      if (!(ip && ip.hasActiveQuest(qid))) { if (me.contains(flag)) me.remove(flag); return }
      if (me.contains(flag)) return
      var stack = Item.of(String(e[1]), Number(e[2] || 1)), nm = stack.getHoverName()
      p.give(stack); me.putByte(flag, 1); found.push(nm)
    } catch (x) { zsrchErr('quest item ' + e[1], x) }
  })
  root.put(key, me); p.persistentData.put('zsrch', root)
  if (found.length) p.statusMessage = Text.of('Found: ').color(0xB8B0A0).append(found[0])
}
// 12/08: the loot window's container comes from ChestMenu.oneRow/twoRows/threeRows (Rhino picks the wrong SimpleContainer
// constructor for a plain number), so this fills whatever container it is given
function zsrchFill(srv, level, p, key, spot, cont) {
  var J = zsrchJava(), size = cont.getContainerSize()
  var root = p.persistentData.getCompound('zsrch'), me = root.getCompound(key), per = zsrchPeriod(level, spot.t)
  var q = key.split(',').map(Number)
  if (root.contains(key) && Number(me.getLong('p')) === per) {
    var L = me.getList('i', 10)
    for (var i = 0; i < L.size(); i++) { var c = L.getCompound(i), sl = Number(c.getByte('Slot')); if (sl >= 0 && sl < size) cont.setItem(sl, J.IS.of(c)) }
  } else {
    zsrchRoll(srv, level, p, q, spot, cont)
    me = new J.CT(); me.putLong('p', per)
    // quest flags survive a restock (a quest item is found once per quest run)
    var old = root.getCompound(key), it = old.getAllKeys().iterator(); while (it.hasNext()) { var ok = String(it.next()); if (/^q\d+$/.test(ok)) me.putByte(ok, 1) }
  }
  // quest items: for players on the quest who haven't been given it this run
  if (spot.q && spot.q.length) {
    var ip = null; try { ip = zsrchIP(p) } catch (e) { zsrchErr('cnpc', e) }
    spot.q.forEach(function (e) {
      try {
        var qid = Number(e[0]), flag = 'q' + qid, active = !!(ip && ip.hasActiveQuest(qid))
        if (!active) { if (me.contains(flag)) me.remove(flag); return }
        if (me.contains(flag)) return
        var stack = Item.of(String(e[1]), Number(e[2] || 1))
        for (var s = 0; s < size; s++) if (cont.getItem(s).isEmpty()) { cont.setItem(s, stack); me.putByte(flag, 1); break }
      } catch (x2) { zsrchErr('quest item ' + e[1], x2) }
    })
  }
  zsrchStore(p, key, cont, me)
}
function zsrchStore(p, key, cont, me) {
  var J = zsrchJava(), root = p.persistentData.getCompound('zsrch'), rec = me || root.getCompound(key), L = new J.LT()
  for (var i = 0; i < cont.getContainerSize(); i++) { var st = cont.getItem(i); if (st.isEmpty()) continue; var c = new J.CT(); c.putByte('Slot', i); st.save(c); L.add(c) }
  rec.put('i', L); root.put(key, rec); p.persistentData.put('zsrch', root)
}
function zsrchOpen(srv, p, key, spot, title) {
  var J = zsrchJava(), level = srv.getLevel('minecraft:overworld'), rows = zsrchRows(spot.t), filled = { empty: true }
  if (zsrchShared(srv)) {
    p.openMenu(new J.MP(function (id, inv, pl) {
      var menu = zsrchSharedMenu(srv, level, p, key, spot, id, inv)
      filled.empty = menu.getContainer().isEmpty()
      return menu
    }, title))
    if (filled.empty) p.statusMessage = Text.of('Nothing useful left in here.').color(0x8A8A8A)
    zsrchQuestGive(p, key, spot)
    return
  }
  p.openMenu(new J.MP(function (id, inv, pl) {
    var menu = rows === 1 ? J.CM.oneRow(id, inv) : rows === 3 ? J.CM.threeRows(id, inv) : J.CM.twoRows(id, inv), cont = menu.getContainer()
    try {
      zsrchFill(srv, level, p, key, spot, cont)
      for (var i = 0; i < cont.getContainerSize(); i++) if (!cont.getItem(i).isEmpty()) { filled.empty = false; break }
      cont.addListener(function (c) { try { zsrchStore(p, key, c) } catch (e) { zsrchErr('store', e) } })
    } catch (e) { zsrchErr('fill', e) }
    return menu
  }, title))
  if (filled.empty) p.statusMessage = Text.of('Nothing useful left in here.').color(0x8A8A8A)
}
function zsrchSound(srv, snd, x, y, z) { srv.runCommandSilent('execute in minecraft:overworld run playsound ' + snd + ' player @a ' + x + ' ' + y + ' ' + z + ' 0.7 ' + (0.85 + Math.random() * 0.3).toFixed(2)) }
// ---- the search itself: right-click, rummage, open
BlockEvents.rightClicked(function (event) {
  var cancel = false
  try {
    var b = event.block, p = event.player, srv = event.server
    if (!p || String(b.dimension) !== 'minecraft:overworld') return
    zsrchLoad(srv)
    var key = b.x + ',' + b.y + ',' + b.z, spot = zsrchSpots[key]
    if (ZSRCH.LOOTR_ID[String(b.id)]) spot = zsrchLootr(srv, b)
    if (!spot) return
    if (p.isCreative() && p.isShiftKeyDown()) return   // builders edit the furniture as usual
    var HO = zsrchShared(srv) ? zsrchHands() : false, lv = srv.getLevel('minecraft:overworld')
    if (HO && HO.supports(lv, b.x, b.y, b.z)) {
      if (HO.isOpening(p, b.x, b.y, b.z)) return   // the engine asks if he may click here: yes
      if (String(event.hand) != 'MAIN_HAND') { cancel = true; return }
      cancel = zsrchHandsOn(srv, lv, p, [b.x, b.y, b.z], spot, HO)
      return
    }
    cancel = true
    if (String(event.hand) != 'MAIN_HAND') return
    var u = String(p.uuid), a = zsrchActive[u]
    if (a && a.key === key) return
    var J = zsrchJava(), name = b.blockState.getBlock().getName()
    zsrchActive[u] = { key: key, t: 0, x: b.x + 0.5, y: b.y + 0.5, z: b.z + 0.5, name: name, p: p }
    zsrchSound(srv, ZSRCH.SOUND[0], b.x + 0.5, b.y + 0.5, b.z + 0.5)
  } catch (e) { zsrchErr('click', e) }
  finally { if (cancel) event.cancel() }
})
ServerEvents.tick(function (event) {
  zsrchTick++
  if (zsrchTick % 20 === 0) zsrchLiveTick(event.server)
  var ks = Object.keys(zsrchActive); if (!ks.length) return
  var srv = event.server
  ks.forEach(function (u) {
    var a = zsrchActive[u], p = a.p
    try {
      var ddx = p ? Number(p.x) - a.x : 0, ddy = p ? Number(p.y) + 1 - a.y : 0, ddz = p ? Number(p.z) - a.z : 0   // 12/08: distanceToSqr(x,y,z) doesn't resolve in Rhino
      if (!p || p.isRemoved() || !p.isAlive() || ddx * ddx + ddy * ddy + ddz * ddz > ZSRCH.RANGE * ZSRCH.RANGE) {
        delete zsrchActive[u]; if (p && !p.isRemoved()) p.statusMessage = Text.of('Search interrupted.').color(0x8A8A8A); return
      }
      a.t++
      if (a.t % 4 === 1) {
        var n = Math.min(10, Math.floor(a.t / ZSRCH.TICKS * 10))
        var s = ''; for (var i = 0; i < 10; i++) s += i < n ? '▮' : '▯'
        p.statusMessage = Text.of('Searching ').color(0xB8B0A0).append(Text.of(a.name).color(0xE0D6B8)).append(Text.of('  ' + s).color(0xB8A060))
      }
      if (a.t === Math.floor(ZSRCH.TICKS / 2)) zsrchSound(srv, ZSRCH.SOUND[1 + Math.floor(Math.random() * 2)], a.x, a.y, a.z)
      if (a.t >= ZSRCH.TICKS) {
        delete zsrchActive[u]
        var spot = zsrchSpots[a.key]; if (!spot) return
        var q = a.key.split(',').map(Number), id = String(p.level.getBlock(q[0], q[1], q[2]).id)
        if (id === 'minecraft:air') { p.statusMessage = Text.of('Nothing there any more.').color(0x8A8A8A); return }
        zsrchOpen(srv, p, a.key, spot, a.name)
      }
    } catch (e) { delete zsrchActive[u]; zsrchErr('tick', e) }
  })
})
// ---- op commands
function zsrchLook(p) {
  var h = p.pick(6, 0, false)
  if (!h || String(h.getType()) !== 'BLOCK') return null
  var bp = h.getBlockPos(); return [Number(bp.getX()), Number(bp.getY()), Number(bp.getZ())]
}
function zsrchSay(src, msg) { console.info('[zone] search: ' + msg); try { if (src.player) src.player.statusMessage = Text.of(msg).color(0x8A8A8A) } catch (e) {} }
ServerEvents.commandRegistry(function (event) {
  var C = event.commands, A = event.arguments
  var withLook = function (ctx, fn) { var p = ctx.source.player; if (!p) { zsrchSay(ctx.source, 'Run it in game, looking at a block'); return 0 } var w = zsrchLook(p); if (!w) { zsrchSay(ctx.source, 'Look at a block first'); return 0 } zsrchLoad(ctx.source.server); return fn(p, w, w.join(',')) }
  event.register(C.literal('zone_search').requires(function (s) { return s.hasPermission(2) })
    .then(C.literal('add').then(C.argument('table', A.STRING.create(event)).executes(function (ctx) {
      return withLook(ctx, function (p, w, k) { var t = zsrchTable(A.STRING.getResult(ctx, 'table')); global.zoneSearchAdd(ctx.source.server, w[0], w[1], w[2], t); zsrchSay(ctx.source, 'Search spot ' + k + ': ' + t); return 1 }) })))
    .then(C.literal('remove').executes(function (ctx) {
      return withLook(ctx, function (p, w, k) { zsrchSay(ctx.source, global.zoneSearchDel(ctx.source.server, w[0], w[1], w[2]) ? 'Removed search spot ' + k : 'No search spot at ' + k); return 1 }) }))
    .then(C.literal('info').executes(function (ctx) {
      return withLook(ctx, function (p, w, k) { var s = zsrchSpots[k]; zsrchSay(ctx.source, s ? k + ': ' + s.t + (s.q ? ', quest items ' + JSON.stringify(s.q) : '') : 'No search spot at ' + k); return 1 }) }))
    .then(C.literal('near').executes(function (ctx) {
      var p = ctx.source.player; if (!p) return 0; zsrchLoad(ctx.source.server); var n = 0, srv = ctx.source.server
      Object.keys(zsrchSpots).forEach(function (k) { var q = k.split(',').map(Number); if (Math.abs(q[0] - p.x) > 32 || Math.abs(q[2] - p.z) > 32 || Math.abs(q[1] - p.y) > 24) return; n++
        for (var t = 0; t < 10; t++) srv.scheduleInTicks(t * 20, function () { srv.runCommandSilent('particle minecraft:happy_villager ' + (q[0] + 0.5) + ' ' + (q[1] + 1.1) + ' ' + (q[2] + 0.5) + ' 0.2 0.2 0.2 0 4 force ' + p.profile.name) }) })
      zsrchSay(ctx.source, n + ' search spots within 32 blocks (sparkling for 10 s)'); return 1 }))
    .then(C.literal('quest').then(C.argument('id', A.INTEGER.create(event)).then(C.argument('item', A.STRING.create(event))
      .executes(function (ctx) { return zsrchQuestCmd(ctx, 1) })
      .then(C.argument('count', A.INTEGER.create(event)).executes(function (ctx) { return zsrchQuestCmd(ctx, A.INTEGER.getResult(ctx, 'count')) })))))
    .then(C.literal('unquest').executes(function (ctx) {
      return withLook(ctx, function (p, w, k) { var s = zsrchSpots[k]; if (s) { delete s.q; zsrchSave(ctx.source.server) } zsrchSay(ctx.source, s ? 'Quest items cleared at ' + k : 'No search spot at ' + k); return 1 }) }))
    .then(C.literal('reset').executes(function (ctx) { var p = ctx.source.player; if (!p) return 0; p.persistentData.remove('zsrch')
      var srv = ctx.source.server, root = srv.persistentData.getCompound('zsrch_shared'), n = 0
      zsrchLoad(srv); Object.keys(zsrchSpots).forEach(function (k) {
        var q = k.split(',').map(Number); if (Math.abs(q[0] - p.x) > 32 || Math.abs(q[2] - p.z) > 32 || Math.abs(q[1] - p.y) > 24) return
        if (zsrchLive[k] && zsrchLive[k].views.length) return
        var HO = zsrchHands(), lv = srv.getLevel('minecraft:overworld')
        if (HO && HO.supports(lv, q[0], q[1], q[2])) { if (HO.inUse(lv, q[0], q[1], q[2])) return; HO.unmark(lv, q[0], q[1], q[2]) }
        root.remove(k); delete zsrchLive[k]; n++ })
      try { var HF = zsrchHands(); if (HF && typeof HF.forgetNear === 'function') n += Number(HF.forgetNear(srv.getLevel('minecraft:overworld'), Math.floor(p.x), Math.floor(p.y), Math.floor(p.z), 32)) } catch (e) { zsrchErr('reset', e) }   // 12/28: Lootr chests too
      srv.persistentData.put('zsrch_shared', root)
      zsrchSay(ctx.source, n + ' search spots within 32 blocks are fresh again'); return 1 }))
    .then(C.literal('mode').then(C.literal('shared').executes(function (ctx) { return zsrchModeCmd(ctx, 'shared') })).then(C.literal('personal').executes(function (ctx) { return zsrchModeCmd(ctx, 'personal') }))))
  function zsrchModeCmd(ctx, m) { zsrchMode = m; ctx.source.server.persistentData.putString('zsrch_mode', m); zsrchSay(ctx.source, 'Search loot is now ' + m); return 1 }
  function zsrchQuestCmd(ctx, count) {
    return withLook(ctx, function (p, w, k) {
      var s = zsrchSpots[k]; if (!s) { zsrchSay(ctx.source, 'Make it a search spot first (/zone_search add <theme>)'); return 0 }
      var id = A.INTEGER.getResult(ctx, 'id'), item = String(A.STRING.getResult(ctx, 'item'))
      s.q = (s.q || []).filter(function (e) { return Number(e[0]) !== id }); s.q.push([id, item, count]); zsrchSave(ctx.source.server)
      zsrchSay(ctx.source, 'Quest ' + id + ': ' + count + ' x ' + item + ' hidden at ' + k); return 1 })
  }
})
ServerEvents.loaded(function (event) { try { Object.keys(zsrchLive).forEach(function (k) { delete zsrchLive[k] }); zsrchMode = ''; zsrchSpots = null; zsrchLoad(event.server); console.info('[zone] search: ' + Object.keys(zsrchSpots).length + ' search spots') } catch (e) { zsrchErr('load', e) } })
