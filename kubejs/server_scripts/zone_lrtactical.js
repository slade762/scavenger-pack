// LesRaisins Tactical + stims pack (Ward, 12/24): meds and grenades come from traders and loot only, never the gunsmith table.
// The switched-off weapons live in kubejs/data/{lrtactical,ciblr}/index (type "zone:disabled" = the mod skips them, one log line each).
// Recipes are re-read on /reload or a restart.
ServerEvents.recipes(function (event) {
  event.remove({ mod: 'lrtactical' })
  event.remove({ mod: 'stimshot' })
  ;['cib_smith_table', 'melee/katana', 'melee/batons', 'melee/191_bayonet', 'melee/81_bayonet', 'melee/95_bayonet',
    'throwable/dsy151', 'throwable/type86'].forEach(function (id) { event.remove({ id: 'ciblr:' + id }) })
})
