// Custom status effects (Slade 12/08). Startup script: needs a game/server RESTART and ships with the publish
// (client and server must both have it, or the effect registry won't match and players can't join).
// kubejs:wounded = the icon for zone_wounded.js (server script): hurt by something -> no small heals for a few seconds.
// The effect itself does nothing; zone_wounded.js does the blocking and gives/clears the effect. Icon: kubejs/assets/kubejs/textures/mob_effect/wounded.png
StartupEvents.registry('mob_effect', event => {
  event.create('wounded')
    .displayName('Wounded')
    .color(0x8B1A1A)
    .harmful()
})
