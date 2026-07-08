// Side effect: persistent game progress (localStorage)

var SAVE_KEY = 'aegean-diver-v1'

// Pure: default fresh save blob
function defaultSave () {
  return {
    coins: 0,
    xp: 0,
    trainBreath: 0,
    trainSpeed: 0,
    trainLungs: 0,
    gear: {},
    bestDepth: 0,
    totalDives: 0,
    totalLoot: 0,
    drownCount: 0,
    name: 'Diver'
  }
}

// Side effect: load save from localStorage
function loadSave () {
  try {
    var raw = localStorage.getItem(SAVE_KEY)
    if (!raw) return defaultSave()
    var data = JSON.parse(raw)
    var base = defaultSave()
    for (var k in base) {
      if (data[k] === undefined) data[k] = base[k]
    }
    if (!data.gear) data.gear = {}
    return data
  } catch (e) {
    return defaultSave()
  }
}

// Side effect: write save to localStorage
function writeSave (save) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save))
  } catch (e) {
    // ignore quota errors
  }
}

// Side effect: wipe progress
function resetSave () {
  var s = defaultSave()
  writeSave(s)
  return s
}
