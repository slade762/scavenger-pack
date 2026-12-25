// The ATM block (scavenger:atm, SCAVENGER 0.13.0, Ward 12/25): the mod does the PIN, the buttons and the screen, this script does the money.
// Same bank as before (global.zoneBank ...), so nobody's balance changes. Prefix zam / ZAM.
// Every request gets exactly one reply; without one the screen says OUT OF SERVICE after 3 s and nothing is paid.
// Op: /atm_pin reset <player>   (forgotten PIN: they choose a new one at the next ATM)
var ZAM = { api: undefined, warned: false };
function zamApi() {
  if (ZAM.api === undefined) { try { ZAM.api = Java.loadClass('com.slade.scavenger.puzzle.AtmApi'); } catch (e) { ZAM.api = null; console.info('[zone] atm machine: needs SCAVENGER 0.13.0, off'); } }
  return ZAM.api;
}
function zamReply(p, text, ok) { zamApi().reply(p, Number(global.zoneBank(p)), Number(global.zoneCash(p, false)), text, ok); }
function zamDo(r) {
  var p = r.player, kind = String(r.kind), n = Number(r.amount);
  if (kind === 'deposit') {
    var cash = Number(global.zoneCash(p, true));
    if (cash <= 0) { zamReply(p, 'NO CASH ON YOU', false); return; }
    global.zoneAddRubles(p, cash);
    zamApi().notes(p, false);
    console.info('[zone] atm machine: ' + p.username + ' paid in ' + cash);
    zamReply(p, 'PAID IN ' + global.zoneFmt(cash) + ' ₽', true);
  } else if (kind === 'withdraw') {
    n = Math.floor(n / 1000) * 1000;   // notes are 1,000 each
    if (n <= 0 || Number(global.zoneBank(p)) < n || !global.zoneTakeRubles(p, n)) { zamReply(p, 'NOT ENOUGH IN THE BANK', false); return; }
    global.zoneGiveCash(p, n);
    zamApi().notes(p, true);
    console.info('[zone] atm machine: ' + p.username + ' took out ' + n);
    zamReply(p, 'TOOK OUT ' + global.zoneFmt(n) + ' ₽', true);
  } else zamReply(p, '', true);
}
ServerEvents.tick(function (event) {
  var A = zamApi(); if (!A) return;
  for (var i = 0; i < 20; i++) {
    var r = A.poll(); if (!r) return;
    try { zamDo(r); } catch (e) { if (!ZAM.warned) { ZAM.warned = true; console.error('[zone] atm machine ' + r.kind + ': ' + e); } }
  }
});
