// Pure: gear catalog and equip-effect helpers (ancient Greece skin, modern upgrade tree)

var GEAR_CATALOG = [
  {
    id: 'fins',
    name: 'Fin Sandals',
    desc: 'Leather fins for a stronger kick. +swim speed.',
    cost: 40,
    maxLevel: 5,
    effect: 'speed',
    perLevel: 0.12,
    icon: 'sandals'
  },
  {
    id: 'lead',
    name: 'Lead Belt',
    desc: 'Bronze-weighted belt. Faster descent, slightly slower ascent.',
    cost: 55,
    maxLevel: 4,
    effect: 'descent',
    perLevel: 0.18,
    icon: 'belt'
  },
  {
    id: 'knife',
    name: 'Bronze Knife',
    desc: 'Cut free of kelp and fend off eels.',
    cost: 70,
    maxLevel: 3,
    effect: 'knife',
    perLevel: 1,
    icon: 'knife'
  },
  {
    id: 'lens',
    name: 'Glass Lens',
    desc: 'Polished lens + oil lamp light. See deeper and farther.',
    cost: 90,
    maxLevel: 4,
    effect: 'vision',
    perLevel: 0.2,
    icon: 'lens'
  },
  {
    id: 'net',
    name: 'Net Bag',
    desc: 'Carry more spoils from the deep.',
    cost: 50,
    maxLevel: 5,
    effect: 'carry',
    perLevel: 2,
    icon: 'net'
  },
  {
    id: 'amulet',
    name: 'Amulet of Poseidon',
    desc: 'A charm from the temple. Longer breath hold.',
    cost: 120,
    maxLevel: 4,
    effect: 'breath',
    perLevel: 0.15,
    icon: 'amulet'
  },
  {
    id: 'rope',
    name: 'Guide Rope',
    desc: 'Know your depth. Less panic drain near limit.',
    cost: 65,
    maxLevel: 3,
    effect: 'calm',
    perLevel: 0.12,
    icon: 'rope'
  },
  {
    id: 'mask',
    name: 'Diving Mask',
    desc: 'Waxed linen & glass. Better surface recovery.',
    cost: 80,
    maxLevel: 3,
    effect: 'recovery',
    perLevel: 0.2,
    icon: 'mask'
  }
]

// Pure: cost to buy next level of a gear piece (level is current owned level 0..)
function gearUpgradeCost (gear, currentLevel) {
  if (currentLevel >= gear.maxLevel) return null
  return Math.floor(gear.cost * Math.pow(1.55, currentLevel))
}

// Pure: look up gear by id
function getGear (id) {
  for (var i = 0; i < GEAR_CATALOG.length; i++) {
    if (GEAR_CATALOG[i].id === id) return GEAR_CATALOG[i]
  }
  return null
}

// Pure: sum effect value for an effect key from owned gear levels map
function gearEffectTotal (owned, effectKey) {
  var total = 0
  for (var i = 0; i < GEAR_CATALOG.length; i++) {
    var g = GEAR_CATALOG[i]
    if (g.effect !== effectKey) continue
    var lvl = owned[g.id] || 0
    total += g.perLevel * lvl
  }
  return total
}
