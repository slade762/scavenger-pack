// zone_bigstr.js (Claude 12/09 03:50). Minecraft can't save one NBT string over 65,535 bytes. zbigPut/zbigGet split a long
// string into 20,000-char parts: key#n = part count, key#0.. = parts. Short strings stay in the plain key. (Same as the server's.)
var ZBIG_PART = 20000
function zbigGet(pd, key) {
  var n = Number(pd.getInt(key + '#n')) || 0
  if (n <= 0) return String(pd.getString(key) || '')
  var s = ''
  for (var i = 0; i < n; i++) s += String(pd.getString(key + '#' + i) || '')
  return s
}
function zbigPut(pd, key, str) {
  str = String(str)
  var old = Number(pd.getInt(key + '#n')) || 0, n = 0
  if (str.length <= ZBIG_PART) { pd.putString(key, str); pd.remove(key + '#n') }
  else {
    for (var i = 0; i < str.length; i += ZBIG_PART) { pd.putString(key + '#' + n, str.substring(i, i + ZBIG_PART)); n++ }
    pd.putInt(key + '#n', n); pd.remove(key)
  }
  for (var j = n; j < old; j++) pd.remove(key + '#' + j)
}
