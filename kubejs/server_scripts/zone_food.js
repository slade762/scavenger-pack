// Food keeps you going, meds put you back together (Ward, 12/24). Prefix zfood.
// 1) Natural regeneration is OFF (gamerule), so food no longer heals by itself.
// 2) Slow free healing, checked once a second, never while Wounded (kubejs:wounded):
//      fed (hunger >= FED)               -> up to BASE_HP          (safety net, 3 hearts)
//      Well Fed (hot meal, 10 min)       -> up to 50% of max health
//      resting (standing still) at camp  -> up to full             (fed or Well Fed only)
//    Only the best one counts. Healing costs a little hunger.
// 3) Hot meals: Farmer's Delight gives its dishes and stews Comfort or Nourishment. Both are swapped for one effect,
//    kubejs:well_fed (startup script zone_effects.js). Well Fed also halves the hunger you burn.
// Off switch: ZFOOD.ON = false, then /kubejs reload server_scripts (turns natural regeneration back on).
// Op: /kubejs custom_command zone_food   = your state in chat (only you see it)
var ZFOOD = { ON: true, FED: 12, BASE_HP: 6, MEAL_PART: 0.5, MEAL_TICKS: 12000, STILL: 3,
  EVERY: { base: 8, meal: 6, camp: 3 },   // seconds per half heart
  COST: 1.5, SAVE: 0.5 }                  // hunger cost (exhaustion) per half heart; part of hunger use saved while Well Fed
var zfoodP = {}, zfoodTick = 0, zfoodWarned = {}, zfoodCamps = null, zfoodRule = false
function zfoodErr(k, e) { if (!zfoodWarned[k]) { zfoodWarned[k] = true; console.error('[zone] food ' + k + ': ' + e) } }
function zfoodHas(p, id) { try { return !!p.potionEffects.isActive(id) } catch (e) { zfoodErr('effect ' + id, e); return false } }
function zfoodSetRule(srv) {
  zfoodRule = true
  try { srv.runCommandSilent('gamerule naturalRegeneration ' + (ZFOOD.ON ? 'false' : 'true')) } catch (e) { zfoodErr('gamerule', e) }
}
function zfoodAtCamp(p) {
  try {
    if (!zfoodCamps) zfoodCamps = Java.loadClass('com.slade.survivalessentials.camp.Campsites')
    return !!zfoodCamps.isProtected(p.level, p.x, p.z)
  } catch (e) { zfoodErr('camp', e); return false }
}
function zfoodMeal(p) {
  var got = false
  ;['farmersdelight:comfort', 'farmersdelight:nourishment'].forEach(function (id) {
    if (!zfoodHas(p, id)) return
    got = true
    try { p.removeEffect(p.potionEffects.getActive(id).getEffect()) } catch (e) { zfoodErr('remove', e) }
  })
  if (got) try { p.potionEffects.add('kubejs:well_fed', ZFOOD.MEAL_TICKS, 0, false, false) } catch (e) { zfoodErr('well_fed', e) }
}
function zfoodSaveHunger(p, s, fed) {
  try {
    var fd = p.getFoodData(), now = Number(fd.getExhaustionLevel())
    if (fed && s.ex !== undefined) {
      var used = now >= s.ex ? now - s.ex : now + 4 - s.ex   // 4 = the point where Minecraft takes hunger and starts over
      if (used > 0) { now = Math.max(0, now - used * ZFOOD.SAVE); fd.setExhaustion(now) }
    }
    s.ex = now
  } catch (e) { zfoodErr('hunger', e) }
}
// what may heal this player now: { kind, cap } or null
function zfoodPlan(p, s, fed) {
  var hp = Number(p.health), max = Number(p.maxHealth), food = Number(p.foodLevel)
  if (hp <= 0 || hp >= max || zfoodHas(p, 'kubejs:wounded')) return null
  if ((food >= ZFOOD.FED || fed) && food > 0) {
    if (s.still >= ZFOOD.STILL && zfoodAtCamp(p)) return { kind: 'camp', cap: max }
    var mealCap = Math.max(ZFOOD.BASE_HP, max * ZFOOD.MEAL_PART)
    if (fed && hp < mealCap) return { kind: 'meal', cap: mealCap }
    if (hp < ZFOOD.BASE_HP) return { kind: 'base', cap: ZFOOD.BASE_HP }
  }
  return null
}
function zfoodStep(p) {
  var id = String(p.uuid), s = zfoodP[id] || (zfoodP[id] = { still: 0, wait: 0 })
  if (p.creative || p.spectator) { s.ex = undefined; return }
  var x = Number(p.x), y = Number(p.y), z = Number(p.z)
  s.still = s.x !== undefined && Math.abs(x - s.x) + Math.abs(y - s.y) + Math.abs(z - s.z) < 0.3 ? s.still + 1 : 0
  s.x = x; s.y = y; s.z = z
  zfoodMeal(p)
  var fed = zfoodHas(p, 'kubejs:well_fed')
  zfoodSaveHunger(p, s, fed)
  var plan = zfoodPlan(p, s, fed)
  s.kind = plan ? plan.kind : 'none'
  if (!plan) { s.wait = 0; return }
  if (++s.wait < ZFOOD.EVERY[plan.kind]) return
  s.wait = 0
  p.heal(Math.min(1, plan.cap - Number(p.health)))
  p.addExhaustion(ZFOOD.COST)
}
ServerEvents.loaded(function (event) { zfoodSetRule(event.server) })
ServerEvents.tick(function (event) {
  if (++zfoodTick % 20 !== 0) return
  if (!zfoodRule) zfoodSetRule(event.server)   // after a script reload
  if (!ZFOOD.ON) return
  event.server.players.forEach(function (p) { try { zfoodStep(p) } catch (e) { zfoodErr('step', e) } })
})
PlayerEvents.loggedOut(function (event) { delete zfoodP[String(event.player.uuid)] })
ServerEvents.customCommand('zone_food', function (event) {
  var p = event.player
  if (!p) return
  var s = zfoodP[String(p.uuid)] || {}
  p.tell(Text.of('Health ' + Number(p.health).toFixed(1) + '/' + Number(p.maxHealth) + ' | hunger ' + p.foodLevel + ' | Well Fed: ' + (zfoodHas(p, 'kubejs:well_fed') ? 'yes' : 'no') +
    ' | camp here: ' + (zfoodAtCamp(p) ? 'yes' : 'no') + ' | still ' + (s.still || 0) + ' s | healing: ' + (s.kind || 'none')).color(0x8A8A8A))
})
