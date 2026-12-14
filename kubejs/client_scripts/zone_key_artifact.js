// zone_key_artifact.js (client; Claude 12/13 for Ward)
// Ward 12/13: Anomaly Zone's "pick up artifact" key moves from G to RIGHT CLICK.
// New installs get it from zone_server_kit/default_keybinds.txt. Everyone who already has the pack keeps their
// own options.txt (packwiz never overwrites it), so this moves the key ONCE per install, the first time you join
// a world, and then leaves it alone (marker file kubejs/config/zone_key_artifact_rmb.json). If a player rebinds
// it afterwards, their choice stays.
ClientEvents.loggedIn(event => {
  try {
    let mark = 'kubejs/config/zone_key_artifact_rmb.json'
    if (JsonIO.read(mark)) return
    let KeyMapping = Java.loadClass('net.minecraft.client.KeyMapping')
    let InputConstants = Java.loadClass('com.mojang.blaze3d.platform.InputConstants')
    let mc = Client
    let maps = mc.options.keyMappings
    let moved = false
    for (let i = 0; i < maps.length; i++) {
      let k = maps[i]
      if (String(k.getName()) == 'key.anomalyzone.pickup_artifact') {
        mc.options.setKey(k, InputConstants.Type.MOUSE.getOrCreate(1))
        moved = true
      }
    }
    if (moved) {
      KeyMapping.resetMapping()
      mc.options.save()
      console.info('[zone] artifact pickup key moved to right click')
    } else {
      console.info('[zone] artifact pickup key not found (Anomaly Zone missing?)')
    }
    JsonIO.write(mark, { moved: moved, rev: '1213a' })
  } catch (e) {
    console.error('[zone] artifact key migration: ' + e)
  }
})
