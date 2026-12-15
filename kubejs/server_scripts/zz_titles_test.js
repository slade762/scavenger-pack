// DEV ONLY (Claude 12/14): test helper for the title picker. Delete before publishing.
// /kubejs custom_command zone_titles_test  -> grants 4 test titles to you (op)
ServerEvents.customCommand('zone_titles_test', function (event) {
  var p = event.player
  if (!p || !p.hasPermissions(2) || !global.zoneTitleGrant) return
  ;['Survivor', 'Knight', 'Old Hand', 'Valkyrie Captain'].forEach(function (t) { global.zoneTitleGrant(p, t, 'Dev test', false) })
})
