// SCAVENGER PDA feed (Claude 12/05, Ward: "our own PDA replaces the Anomaly Zone PDA", plan doc
// https://claude.ai/artifact/EnB5ifD69fUFojvJanfQhL). Needs the zone_pda mod (com.slade.zonepda.server.Pda); without it
// this script does nothing ("zone_pda not installed" once in the log).
//  - Every 5 s, and right away when someone opens their PDA (F1), each player gets two PDA sections:
//      tasks: {"q":[{id, n: name, c: category, o: objective, j: journal}], "jobs":[{g: giver, w: what, s: status, p: pay ₽, x, z}]}
//             Quests with a global.zoneObjective provider send no o/j here: the client takes those from zta QuestText.
//             Other quests send Custom NPCs' own objective lines (kills/items/"talk to") and their log text.
//      kg:    {"h": holder, "m": meter, "s": your side, "a": the side you fought} once you're part of the Kindergarten story.
//      pois:  [{n: name, x, z}] the places you've discovered (zone_quest_markers.js zone_poi_found), for the PDA map.
//  - Messages, Factions (zone_rep.js -> zta Reputation), the Map markers (zone_quest_markers.js) and the bank
//    (persistentData 'zone_bank', zone_rubles.js) reach the PDA by their own roads.
// Op: /kubejs custom_command zone_pda_status (what your PDA was sent)  |  zone_pda_give (hand yourself a PDA)
// Prefix zpdf. Semicolons everywhere.
var zpdfTick = 0, zpdfPDA = undefined, zpdfApi = null, zpdfWarned = {};
function zpdfErr(k, e) { if (!zpdfWarned[k]) { zpdfWarned[k] = true; console.error('[zone] pda feed ' + k + ': ' + e); } }
function zpdfClass() {
  if (zpdfPDA !== undefined) return zpdfPDA;
  try { zpdfPDA = Java.loadClass('com.slade.zonepda.server.Pda'); console.info('[zone] pda feed: on'); }
  catch (e) { zpdfPDA = null; console.info('[zone] pda feed: zone_pda not installed, off'); }
  return zpdfPDA;
}
function zpdfIP(p) { if (!zpdfApi) zpdfApi = Java.loadClass('noppes.npcs.api.NpcAPI').Instance(); return zpdfApi.getIEntity(p); }
function zpdfStr(s) { return s == null ? '' : String(s); }

function zpdfQuests(srv, p) {
  var ip = zpdfIP(p), qs = ip.getActiveQuests(), out = [];
  var prov = global.zoneObjective || {};
  for (var i = 0; i < qs.length; i++) {
    var q = qs[i], id = Number(q.getId()), e = { id: id, n: '', c: '', o: '', j: '' };
    try { e.n = zpdfStr(q.getName()); } catch (x) {}
    try { e.c = zpdfStr(q.getCategory().getName()); } catch (x) {}
    if (typeof prov[id] !== 'function') {
      try {
        var objs = q.getObjectives(ip), t = [];
        for (var k = 0; k < objs.length; k++) {
          var s = zpdfStr(objs[k].getText());
          if (s && s.indexOf('(unread)') < 0) t.push(s + (objs[k].isCompleted() ? '  (done)' : ''));
        }
        e.o = t.join('\n');
      } catch (x) { zpdfErr('objectives', x); }
      try { e.j = zpdfStr(q.getLogText()); } catch (x) {}
    }
    out.push(e);
  }
  return out;
}

function zpdfJobs(p) {
  var out = [];
  if (typeof zjLoad !== 'function' || typeof ZJOB === 'undefined') return out;
  var d = zjLoad(p);
  Object.keys(d.jobs || {}).forEach(function (gk) {
    var j = d.jobs[gk], G = ZJOB.GIVERS[gk], e = { g: G ? G.name : gk, w: zpdfStr(j.what), s: '', p: Number(j.pay || 0) * 1000 };
    try { e.s = typeof zjStatusText === 'function' ? zpdfStr(zjStatusText(p, j)) : ''; } catch (x) {}
    if (j.x != null && j.z != null) { e.x = Math.round(Number(j.x)); e.z = Math.round(Number(j.z)); }
    out.push(e);
  });
  return out;
}

function zpdfKg(srv, p) {
  var pd = p.persistentData, st = zpdfStr(pd.getString('zone_kg')), side = zpdfStr(pd.getString('zone_kg_side'));
  if (!st && !side) return '';
  var w = null;
  try { w = JSON.parse(zpdfStr(srv.persistentData.getString('zkg')) || 'null'); } catch (x) {}
  if (!w) w = { holder: 'military', meter: 100 };
  return JSON.stringify({ h: w.holder || 'military', m: Math.round(Number(w.meter == null ? 100 : w.meter)), s: side, a: zpdfStr(pd.getString('zone_kg_against')) });
}

function zpdfPois(srv, p) {
  if (typeof zqmDiscoverList !== 'function') return '[]';
  var found = {};
  try { found = JSON.parse(zpdfStr(p.persistentData.getString('zone_poi_found')) || '{}'); } catch (x) {}
  var out = [];
  zqmDiscoverList(srv).forEach(function (d) { if (found[d.name]) out.push({ n: String(d.name), x: Math.round(Number(d.x)), z: Math.round(Number(d.z)) }); });
  return JSON.stringify(out);
}

function zpdfPush(srv, p, force) {
  var PDA = zpdfClass(); if (!PDA) return;
  var tasks = '', kg = '';
  try { tasks = JSON.stringify({ q: zpdfQuests(srv, p), jobs: zpdfJobs(p) }); } catch (x) { zpdfErr('tasks', x); return; }
  try { kg = zpdfKg(srv, p); } catch (x) { zpdfErr('kg', x); }
  var pois = '[]';
  try { pois = zpdfPois(srv, p); } catch (x) { zpdfErr('pois', x); }
  if (force) { PDA.resend(p, 'tasks', tasks); PDA.resend(p, 'kg', kg); }
  else { PDA.set(p, 'tasks', tasks); PDA.set(p, 'kg', kg); }
  PDA.set(p, 'pois', pois);
}

ServerEvents.tick(function (event) {
  zpdfTick++;
  var PDA = zpdfClass(); if (!PDA) return;
  var srv = event.server;
  // someone just pressed F1: fresh data now
  try {
    var op = PDA.opened();
    for (var i = 0; i < op.size(); i++) { try { zpdfPush(srv, op.get(i), true); } catch (e) { zpdfErr('open', e); } }
  } catch (e) { zpdfErr('opened', e); }
  if (zpdfTick % 100 !== 61) return;
  srv.players.forEach(function (p) { try { zpdfPush(srv, p, false); } catch (e) { zpdfErr('push', e); } });
});

ServerEvents.customCommand('zone_pda_status', function (event) {
  var p = event.player; if (!p) return;
  var PDA = zpdfClass();
  if (!PDA) { console.info('[zone] pda: zone_pda not installed'); return; }
  var q = zpdfQuests(event.server, p), j = zpdfJobs(p);
  console.info('[zone] pda ' + p.username + ': has PDA ' + PDA.has(p) + ', bank ' + PDA.bank(p) + ', quests ' + q.length +
    ' [' + q.map(function (e) { return e.id; }).join(',') + '], jobs ' + j.length + ', kg ' + (zpdfKg(event.server, p) || '-'));
});
ServerEvents.customCommand('zone_pda_give', function (event) {
  var p = event.player, PDA = zpdfClass();
  if (p && PDA) { PDA.give(p); console.info('[zone] pda: gave ' + p.username + ' a PDA'); }
});
