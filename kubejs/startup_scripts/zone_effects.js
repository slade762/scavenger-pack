// Custom status effects (Slade 12/08). Startup script: needs a game/server RESTART and ships with the publish
// (client and server must both have it, or the effect registry won't match and players can't join).
// kubejs:wounded = the icon for zone_wounded.js (server script): hurt by something -> no small heals for a few seconds.
// The effect itself does nothing; zone_wounded.js does the blocking and gives/clears the effect. Icon: kubejs/assets/kubejs/textures/mob_effect/wounded.png
// kubejs:well_fed (12/24) = the icon for zone_food.js: a hot meal heals you slowly up to 50% and halves hunger use for 10 minutes.
StartupEvents.registry('mob_effect', event => {
  event.create('wounded')
    .displayName('Wounded')
    .color(0x8B1A1A)
    .harmful()
  event.create('well_fed')
    .displayName('Well Fed')
    .color(0xC98A3A)
    .beneficial()
})
