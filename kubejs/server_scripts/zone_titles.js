// Title collection + title picker (Claude 12/14, Ward approved 12/14). Prefix ztit / ZTIT.
// Every title a player earns is kept in a collection. The Zone name shown is built as  <worn title> + ' ' + <bare name>
// 12/14b (Ward): with a title only the FIRST word of the name shows ("Knight Vitya"); No title = full name ("Vitya Chemist"). Players pick the worn title from the "Titles" tab on
// their inventory screen (zta 1.0.248+), which runs  /zone_title_pick <n>  (n = row, 0 = No title).
//
// Per player (persistentData):
//   zone_alias_name  bare Zone name without any title ("Raven")           ztit_cur     worn title ('' = none)
//   ztit_owned       JSON [[title, how], ...] in the order earned           ztit_picked  true once they used the picker
//   ztit_shown       the alias this script last set or saw                  ztit_v       migration done (1)
// Server persistentData ztit_known = JSON [titles granted through the API that aren't in ZTIT.BASE] (so names can be split).
//
// Other scripts (all typeof-check first:  if (global.zoneTitleGrant) ...):
//   global.zoneTitleGrant(p, title, how, wear)  adds a title. Never switches the worn title unless wear === true, or the
//                                               player wears nothing and has never used the picker. true if it was new.
//   global.zoneTitleOwned(p)    -> JS array of owned titles        global.zoneTitleCurrent(p) -> worn title ('' = none)
//   global.zoneTitleName(p)     -> bare Zone name                  global.zoneTitleWear(p, title) -> wear an owned title
//   global.zoneTitleRevoke(p, title)  takes one away (worn -> No title)
// Other scripts that still run "alias set" (oath, branches, Old Hand, intro) keep working: a changed alias is noticed
// within 5 s, its leading title (if any) is added to the collection and becomes the worn one, the rest is the bare name.
//
// No chat messages: action bar + console only. Commands: /zone_title_pick needs a restart or /reload to exist (KubeJS
// registers commands on server start / datapack reload, NOT on /kubejs reload server_scripts).
// Op: /kubejs custom_command zone_titles_me | zone_titles_reset_me | zone_titles_status
var ZTIT = {
  REV: '1214b', MAXLEN: 32, MAXOWN: 24, COLOR: 0xD9A441,
  // titles the server knows from the start (to split old aliases): longest first is handled in ztitKnown()
  BASE: ['Survivor', 'Collector', 'Abandoned', 'Vagabond', 'Exile', 'Nomad', 'Graverobber', 'Explorer', 'Recluse',
         'Brother', 'Sister', 'Sworn', 'Shieldbrother', 'Shieldsister', 'Shieldbearer', 'Valkyrie', 'Valkyrie Captain', 'Knight Captain',
         'Knight', 'Oathsworn', 'Old Hand', 'Legend'],
  HOW: { Survivor: "Tolik's question", Collector: "Tolik's question", Abandoned: "Tolik's question", Vagabond: "Tolik's question",
         Exile: "Tolik's question", Nomad: "Tolik's question", Graverobber: "Tolik's question", Explorer: "Tolik's question",
         Recluse: "Tolik's question", Brother: 'Armoury oath', Sister: 'Armoury oath', Sworn: 'Armoury oath',
         Shieldbrother: "Dunaev's shields", Shieldsister: "Dunaev's shields", Shieldbearer: "Dunaev's shields",
         Valkyrie: "Alimka's Valkyries", 'Valkyrie Captain': 'Valkyries, Armoury 1100', 'Knight Captain': "Dunaev's shields, Armoury 1100", Knight: 'Armoury 700',
         Oathsworn: 'Armoury 1100, sworn', 'Old Hand': 'Scavengers 1200', Legend: 'Scavengers 2000' },
  // rank titles, checked every 5 s (kept once earned)
  RANKS: [ { t: 'Knight', f: 'armoury', at: 700 },
           { t: 'Valkyrie Captain', f: 'armoury', at: 1100, branch: 'valkyrie' },   // Ward 12/14: captains at 1100
           { t: 'Knight Captain', f: 'armoury', at: 1100, branch: 'shield' },
           { t: 'Oathsworn', f: 'armoury', at: 1100, sworn: true },
           { t: 'Old Hand', f: 'scavengers', at: 1200 },
           { t: 'Legend', f: 'scavengers', at: 2000 } ],
  CLS: 'com.slade.zonetactical.titles.TitleBook'
}
var ztitTick = 0, ztitWarned = {}, ztitTB = null, ztitTBTry = -99999, ztitAL = null, ztitLastPick = {}

function ztitErr(k, e) { if (!ztitWarned[k]) { ztitWarned[k] = true; console.error('[zone] titles ' + k + ': ' + e) } }
function ztitBar(p, t) { try { p.statusMessage = Text.of(t).color(ZTIT.COLOR) } catch (e) {} }
function ztitSound(p, s, pitch) { try { p.server.runCommandSilent('execute as ' + p.username + ' at @s run playsound ' + s + ' player @s ~ ~ ~ 0.7 ' + (pitch || 1)) } catch (e) {} }
function ztitPD(p) { return p.persistentData }
function ztitStr(p, k) { return String(ztitPD(p).getString(k) || '') }
function ztitAlias(p) {
  try { if (!ztitAL) ztitAL = Java.loadClass('com.slade.zonetactical.anon.Aliases'); return String(ztitAL.of(p)) } catch (e) { ztitErr('alias', e); return String(p.username) }
}
function ztitRep(p, f) { try { return Number(global.zoneRep(p, f)) || 0 } catch (e) { ztitErr('rep', e); return 0 } }
function ztitClean(t) { return String(t || '').replace(/[;|\n\r\t]/g, ' ').replace(/\s+/g, ' ').trim() }

// ---------- collection ----------
function ztitOwnedList(p) {
  try { var a = JSON.parse(ztitStr(p, 'ztit_owned') || '[]'); return a && a.length !== undefined ? a : [] } catch (e) { return [] }
}
function ztitSaveOwned(p, a) { ztitPD(p).putString('ztit_owned', JSON.stringify(a)) }
function ztitIndex(a, t) { for (var i = 0; i < a.length; i++) if (String(a[i][0]).toLowerCase() === String(t).toLowerCase()) return i; return -1 }
function ztitKnownExtra(srv) { try { return JSON.parse(String(srv.persistentData.getString('ztit_known') || '[]')) } catch (e) { return [] } }
function ztitRemember(srv, t) {
  if (ZTIT.BASE.indexOf(t) >= 0) return
  var k = ztitKnownExtra(srv)
  if (k.indexOf(t) >= 0) return
  k.push(t)
  if (k.length > 200) k = k.slice(k.length - 200)
  srv.persistentData.putString('ztit_known', JSON.stringify(k))
}
function ztitKnown(srv, p) {
  var all = ZTIT.BASE.concat(ztitKnownExtra(srv))
  if (p) ztitOwnedList(p).forEach(function (e) { all.push(String(e[0])) })
  all.sort(function (a, b) { return b.length - a.length })   // "Valkyrie Captain" before "Valkyrie"
  return all
}
// "Valkyrie Captain Raven" -> { title: 'Valkyrie Captain', name: 'Raven' }; strips every leading known title, keeps the first
function ztitSplit(srv, p, alias) {
  var rest = String(alias || '').trim(), first = '', known = ztitKnown(srv, p), guard = 0
  while (guard++ < 4) {
    var hit = ''
    for (var i = 0; i < known.length; i++) {
      var t = known[i]
      if (rest.length > t.length + 1 && rest.substring(0, t.length + 1).toLowerCase() === (t + ' ').toLowerCase()) { hit = t; break }
    }
    if (!hit) break
    if (!first) first = hit
    rest = rest.substring(hit.length + 1).trim()
  }
  return { title: first, name: rest }
}
// 12/14b: a split of "Title First" only gives the first word; keep the surname we already know (stored name, or the
// full alias the old oath / Old Hand scripts saved before they cut it) when its first word matches.
function ztitFullName(p, short) {
  short = String(short || '').trim()
  if (!short || short.indexOf(' ') >= 0) return short
  var c = [ztitStr(p, 'zone_alias_name'), ztitStr(p, 'zone_alias_before'), ztitStr(p, 'zone_hl_alias_before')]
  for (var i = 0; i < c.length; i++) {
    if (!c[i]) continue
    var n = ztitSplit(p.server, p, c[i]).name || c[i]
    if (n.indexOf(' ') > 0 && ztitFirst(n) === short) return n
  }
  return short
}
// adds without wearing; quiet = no action bar. Returns true if new.
function ztitAdd(p, t, how, quiet) {
  t = ztitClean(t)
  if (!t || t.length > 24) return false
  var a = ztitOwnedList(p)
  if (ztitIndex(a, t) >= 0) return false
  if (a.length >= ZTIT.MAXOWN) { ztitErr('full ' + p.username, 'collection full, not added: ' + t); return false }
  a.push([t, ztitClean(how || ZTIT.HOW[t] || '')])
  ztitSaveOwned(p, a)
  ztitRemember(p.server, t)
  console.info('[zone] titles: ' + p.username + ' earned "' + t + '"')
  if (!quiet) {
    ztitBar(p, 'New title: ' + t + '. Wear it from the Titles tab in your inventory.')
    ztitSound(p, 'minecraft:ui.toast.challenge_complete', 1)
  }
  return true
}
function ztitName(p) {
  var n = ztitStr(p, 'zone_alias_name')
  if (n) return n
  return ztitSplit(p.server, p, ztitAlias(p)).name || ztitAlias(p)
}

// ---------- wearing ----------
function ztitFirst(name) { var w = String(name || '').trim().split(' '); return w[0] || String(name || '') }
function ztitBuild(t, name) { return t ? t + ' ' + ztitFirst(name) : name }   // 12/14b: surname dropped while a title is worn
function ztitWear(p, t, why) {
  t = ztitClean(t)
  var a = ztitOwnedList(p)
  if (t) { var i = ztitIndex(a, t); if (i < 0) return false; t = String(a[i][0]) }
  var name = ztitName(p), full = ztitBuild(t, name)
  if (full.length > ZTIT.MAXLEN) { ztitBar(p, full + ' is too long for a Zone name (32 letters).'); return false }
  var pd = ztitPD(p)
  pd.putString('ztit_cur', t)
  pd.putString('zone_alias_name', name)
  if (ztitAlias(p) !== full) p.server.runCommandSilent('alias set ' + p.username + ' ' + full)
  pd.putString('ztit_shown', full)
  console.info('[zone] titles: ' + p.username + ' wears ' + (t ? '"' + t + '"' : 'no title') + ' -> ' + full + (why ? ' (' + why + ')' : ''))
  ztitPush(p)
  return true
}

// ---------- push to the client (zta 1.0.248 TitleBook) ----------
function ztitBook() {
  if (ztitTB) return ztitTB
  if (ztitTick - ztitTBTry < 1200) return null   // retry once a minute until the server jar has it
  ztitTBTry = ztitTick
  try { ztitTB = Java.loadClass(ZTIT.CLS); console.info('[zone] titles: inventory title picker connected') } catch (e) { ztitTB = null }
  return ztitTB
}
function ztitPush(p) {
  var TB = ztitBook()
  if (!TB) return
  try {
    var lines = [ztitName(p), ztitStr(p, 'ztit_cur')]
    ztitOwnedList(p).forEach(function (e) { lines.push(String(e[0]) + (e[1] ? '\t' + e[1] : '')) })
    TB.set(p, lines.join('\n'))
  } catch (e) { ztitErr('push', e) }
}

// ---------- first sight: build the collection from what the player already has ----------
function ztitSelfTitles(p) {   // titles earned before this script existed / by other scripts
  var pd = ztitPD(p)
  var w = ztitStr(p, 'zwh_title'); if (w) ztitAdd(p, w, null, true)
  var o = ztitStr(p, 'zone_title_oath'); if (o) ztitAdd(p, o, ZTIT.HOW[o] || 'Armoury oath', true)
  var z = ztitStr(p, 'zone_title'); if (z) ztitAdd(p, z, ZTIT.HOW[z] || 'Armoury oath', true)
  if (pd.getBoolean('zone_hl_title')) ztitAdd(p, 'Old Hand', null, true)
}
function ztitRanks(p, quiet) {
  var sworn = !!ztitStr(p, 'zone_title'), branch = ztitStr(p, 'zone_branch'), got = []
  ZTIT.RANKS.forEach(function (r) {
    if (r.sworn && !sworn) return
    if (r.branch && branch !== r.branch) return
    if (ztitRep(p, r.f) >= r.at && ztitAdd(p, r.t, null, quiet)) got.push(r.t)
  })
  return got
}
function ztitMigrate(p) {
  var pd = ztitPD(p), alias = ztitAlias(p), sp = ztitSplit(p.server, p, alias)
  ztitSelfTitles(p)
  if (sp.title) ztitAdd(p, sp.title, null, true)
  ztitRanks(p, true)
  pd.putString('zone_alias_name', ztitFullName(p, sp.name || alias))
  pd.putString('ztit_cur', sp.title)
  pd.putString('ztit_shown', alias)
  pd.putInt('ztit_v', 2)
  console.info('[zone] titles: ' + p.username + ' set up: name "' + (sp.name || alias) + '", worn "' + sp.title + '", owned ' + ztitOwnedList(p).length)
}

// another script (oath, branches, Old Hand, intro, an op) renamed them: take the new name in
function ztitNoticeRename(p, alias) {
  var pd = ztitPD(p), sp = ztitSplit(p.server, p, alias)
  if (sp.title) ztitAdd(p, sp.title, null, true)
  var full = sp.title ? ztitFullName(p, sp.name || alias) : (sp.name || alias)
  pd.putString('zone_alias_name', full)
  pd.putString('ztit_cur', sp.title)
  pd.putString('ztit_shown', alias)
  console.info('[zone] titles: ' + p.username + ' renamed elsewhere -> "' + alias + '" (title "' + sp.title + '", name "' + full + '")')
  if (ztitBuild(sp.title, full) !== alias) ztitWear(p, sp.title, 'name style')   // 12/14b: "Title First" / full name
}

function ztitTickPlayer(p) {
  var pd = ztitPD(p)
  if (pd.getInt('ztit_v') < 1) ztitMigrate(p)
  if (pd.getInt('ztit_v') < 2) {   // 12/14b: set up by rev 1214a: get the surname back, show the new name style
    pd.putString('zone_alias_name', ztitFullName(p, ztitStr(p, 'zone_alias_name')))
    pd.putInt('ztit_v', 2)
    if (ztitAlias(p) === ztitStr(p, 'ztit_shown')) ztitWear(p, ztitStr(p, 'ztit_cur'), 'name style')
  }
  var alias = ztitAlias(p)
  if (alias !== ztitStr(p, 'ztit_shown')) ztitNoticeRename(p, alias)
  ztitSelfTitles(p)   // quiet: picks up oath / intro words set by other scripts
  var got = ztitRanks(p, false)
  if (got.length && !ztitStr(p, 'ztit_cur') && !pd.getBoolean('ztit_picked')) ztitWear(p, got[got.length - 1], 'first title')
  if (!pd.getBoolean('ztit_told') && ztitBook() && ztitOwnedList(p).length > 0) {
    pd.putBoolean('ztit_told', true)
    ztitBar(p, 'Your titles are collected now. Pick the one you wear from the Titles tab in your inventory.')
  }
  ztitPush(p)
}

ServerEvents.tick(function (event) {
  if (++ztitTick % 100 !== 41) return   // every 5 s
  event.server.players.forEach(function (p) { try { ztitTickPlayer(p) } catch (e) { ztitErr('tick', e) } })
})
PlayerEvents.loggedIn(function (event) {
  var p = event.player
  event.server.scheduleInTicks(60, function () { try { ztitTickPlayer(p) } catch (e) { ztitErr('login', e) } })
})

// ---------- the picker's command ----------
function ztitPick(p, n) {
  if (!p) return 0
  var u = String(p.uuid), now = Date.now()
  if (ztitLastPick[u] && now - ztitLastPick[u] < 800) return 0
  ztitLastPick[u] = now
  if (ztitPD(p).getInt('ztit_v') < 1) ztitMigrate(p)
  var a = ztitOwnedList(p)
  if (n < 0 || n > a.length) { ztitPush(p); return 0 }
  var t = n === 0 ? '' : String(a[n - 1][0])
  ztitPD(p).putBoolean('ztit_picked', true)
  if (t === ztitStr(p, 'ztit_cur') && ztitAlias(p) === ztitBuild(t, ztitName(p))) { ztitPush(p); return 1 }
  if (!ztitWear(p, t, 'picker')) { ztitPush(p); return 0 }
  ztitSound(p, 'minecraft:item.armor.equip_leather', 1.1)
  return 1
}
ServerEvents.commandRegistry(function (event) {
  var C = event.commands
  var node = C.literal('zone_title_pick')
  function mk(i) { return function (ctx) { try { return ztitPick(ctx.source.player, i) } catch (e) { ztitErr('pick', e); return 0 } } }
  for (var i = 0; i <= ZTIT.MAXOWN; i++) node = node.then(C.literal(String(i)).executes(mk(i)))
  event.register(node)
})

// ---------- API for other scripts ----------
global.zoneTitleGrant = function (p, title, how, wear) {
  try {
    if (!p) return false
    if (ztitPD(p).getInt('ztit_v') < 1) ztitMigrate(p)
    var isNew = ztitAdd(p, title, how, false)
    var t = ztitClean(title)
    if (wear === true) ztitWear(p, t, 'granted + worn')
    else if (isNew && !ztitStr(p, 'ztit_cur') && !ztitPD(p).getBoolean('ztit_picked')) ztitWear(p, t, 'first title')
    else ztitPush(p)
    return isNew
  } catch (e) { ztitErr('grant', e); return false }
}
global.zoneTitleOwned = function (p) { try { return ztitOwnedList(p).map(function (e) { return String(e[0]) }) } catch (e) { return [] } }
global.zoneTitleCurrent = function (p) { try { return ztitStr(p, 'ztit_cur') } catch (e) { return '' } }
global.zoneTitleName = function (p) { try { return ztitName(p) } catch (e) { return '' } }
global.zoneTitleWear = function (p, title) { try { return ztitWear(p, title, 'script') } catch (e) { ztitErr('wear', e); return false } }
global.zoneTitleRevoke = function (p, title) {
  try {
    var a = ztitOwnedList(p), i = ztitIndex(a, title)
    if (i < 0) return false
    var t = String(a[i][0])
    a.splice(i, 1); ztitSaveOwned(p, a)
    console.info('[zone] titles: ' + p.username + ' lost "' + t + '"')
    if (ztitStr(p, 'ztit_cur') === t) ztitWear(p, '', 'revoked'); else ztitPush(p)
    return true
  } catch (e) { ztitErr('revoke', e); return false }
}

// ---------- op ----------
ServerEvents.customCommand('zone_titles_me', function (event) {
  var p = event.player
  if (!p || !p.hasPermissions(2)) return
  var s = 'name "' + ztitName(p) + '", worn "' + ztitStr(p, 'ztit_cur') + '", owned: ' + global.zoneTitleOwned(p).join(', ')
  ztitBar(p, s); console.info('[zone] titles: ' + p.username + ': ' + s)
})
ServerEvents.customCommand('zone_titles_reset_me', function (event) {   // forgets the collection; rebuilt from the alias + flags in 5 s
  var p = event.player
  if (!p || !p.hasPermissions(2)) return
  ;['ztit_owned', 'ztit_cur', 'ztit_picked', 'ztit_shown', 'ztit_v', 'ztit_told'].forEach(function (k) { ztitPD(p).remove(k) })
  ztitBar(p, 'Titles reset. Rebuilt from your Zone name and flags in a few seconds.')
})
ServerEvents.customCommand('zone_titles_status', function (event) {
  var p = event.player
  if (!p || !p.hasPermissions(2)) return
  var parts = []
  event.server.players.forEach(function (q) { parts.push(q.username + ': ' + ztitAlias(q) + ' [' + global.zoneTitleOwned(q).length + ']') })
  ztitBar(p, parts.join(' | ') + (ztitBook() ? '' : '  (zta jar without TitleBook)'))
})
console.info('[zone] titles: loaded rev ' + ZTIT.REV)
