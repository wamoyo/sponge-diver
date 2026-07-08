// Pure: loot tables, value, and depth-tier helpers for Aegean sponge diving

var LOOT_TYPES = [
  {
    id: 'sponge',
    name: 'Common Sponge',
    tier: 1,
    value: 4,
    xp: 3,
    minDepth: 8,
    maxDepth: 120,
    weight: 1,
    color: '#d4a574',
    r: 10
  },
  {
    id: 'fine_sponge',
    name: 'Fine Sponge',
    tier: 2,
    value: 14,
    xp: 8,
    minDepth: 40,
    maxDepth: 220,
    weight: 1,
    color: '#e8c49a',
    r: 11
  },
  {
    id: 'oyster',
    name: 'Oyster Cluster',
    tier: 2,
    value: 18,
    xp: 10,
    minDepth: 55,
    maxDepth: 280,
    weight: 1,
    color: '#a8b5c4',
    r: 9
  },
  {
    id: 'pearl',
    name: 'Pearl',
    tier: 3,
    value: 55,
    xp: 22,
    minDepth: 100,
    maxDepth: 420,
    weight: 1,
    color: '#f5f0e6',
    r: 7
  },
  {
    id: 'amphora',
    name: 'Amphora Shard',
    tier: 3,
    value: 40,
    xp: 18,
    minDepth: 90,
    maxDepth: 400,
    weight: 2,
    color: '#b86b3d',
    r: 12
  },
  {
    id: 'bronze',
    name: 'Bronze Tool',
    tier: 4,
    value: 95,
    xp: 35,
    minDepth: 200,
    maxDepth: 650,
    weight: 2,
    color: '#cd7f32',
    r: 10
  },
  {
    id: 'votive',
    name: 'Votive Offering',
    tier: 4,
    value: 120,
    xp: 42,
    minDepth: 250,
    maxDepth: 750,
    weight: 2,
    color: '#c9a227',
    r: 11
  },
  {
    id: 'oracle',
    name: 'Oracle Tablet',
    tier: 5,
    value: 280,
    xp: 80,
    minDepth: 450,
    maxDepth: 950,
    weight: 3,
    color: '#e8d5a3',
    r: 13
  },
  {
    id: 'trident',
    name: 'Trident Tip',
    tier: 5,
    value: 400,
    xp: 110,
    minDepth: 550,
    maxDepth: 1100,
    weight: 3,
    color: '#7ec8e3',
    r: 12
  },
  {
    id: 'fleece',
    name: 'Golden Fleece Scrap',
    tier: 5,
    value: 600,
    xp: 150,
    minDepth: 700,
    maxDepth: 1180,
    weight: 2,
    color: '#ffd700',
    r: 14
  },
  {
    id: 'coin_hoard',
    name: 'Drachma Hoard',
    tier: 4,
    value: 160,
    xp: 48,
    minDepth: 300,
    maxDepth: 800,
    weight: 3,
    color: '#e0c060',
    r: 12
  },
  {
    id: 'crown',
    name: 'Sunken Crown',
    tier: 5,
    value: 750,
    xp: 180,
    minDepth: 850,
    maxDepth: 1150,
    weight: 4,
    color: '#ffcc33',
    r: 13
  },
  {
    id: 'abyss_chest',
    name: 'Abyssal Treasure Chest',
    tier: 6,
    value: 1800,
    xp: 500,
    minDepth: 1100,
    maxDepth: 1200,
    weight: 10,
    color: '#c9a227',
    r: 26,
    heavy: true
  }
]

// Pure: returns loot type defs that can spawn at a given depth (meters)
function lootTypesForDepth (depth) {
  return LOOT_TYPES.filter(function (t) {
    return depth >= t.minDepth && depth <= t.maxDepth
  })
}

// Pure: pick a random loot type; deeper water biases toward higher tiers
// Never auto-picks abyss_chest (spawned once on the seafloor)
function pickLootType (depth, rng) {
  var candidates = lootTypesForDepth(depth).filter(function (t) {
    return t.id !== 'abyss_chest'
  })
  if (!candidates.length) return null
  var depthFactor = depth / 250
  var weights = candidates.map(function (t) {
    // shallow: prefer low tier; deep: prefer high tier
    var base = Math.max(0.4, 9 - t.tier * 1.35)
    if (depth > 200 && t.tier >= 3) base += depthFactor * (t.tier - 2)
    if (depth > 500 && t.tier >= 4) base += depthFactor * 1.4
    if (depth > 800 && t.tier >= 5) base += depthFactor * 2
    if (depth < 80 && t.tier === 1) base += 4
    return base
  })
  var total = weights.reduce(function (a, b) { return a + b }, 0)
  var roll = rng() * total
  var acc = 0
  for (var i = 0; i < candidates.length; i++) {
    acc += weights[i]
    if (roll <= acc) return candidates[i]
  }
  return candidates[candidates.length - 1]
}

// Pure: swim speed multiplier from bag weight (noticeable, not brutal)
function loadSpeedMul (weight) {
  // weight 0 → 1.0; weight 4 → ~0.89; weight 10 (chest) → ~0.77; weight 14 → ~0.71
  return 1 / (1 + weight * 0.03)
}

// Pure: mild extra drag when kicking upward with a heavy bag
function loadAscentMul (weight) {
  // weight 10 → ~0.91 (was ~0.56 — way too harsh)
  return 1 / (1 + weight * 0.01)
}

// Pure: look up loot type by id
function getLootType (id) {
  for (var i = 0; i < LOOT_TYPES.length; i++) {
    if (LOOT_TYPES[i].id === id) return LOOT_TYPES[i]
  }
  return null
}

// Pure: sum coin value of a bag of loot ids
function bagValue (bag) {
  return bag.reduce(function (sum, id) {
    var t = getLootType(id)
    return sum + (t ? t.value : 0)
  }, 0)
}

// Pure: sum XP from a bag of loot ids
function bagXp (bag) {
  return bag.reduce(function (sum, id) {
    var t = getLootType(id)
    return sum + (t ? t.xp : 0)
  }, 0)
}

// Pure: total carry weight of bag
function bagWeight (bag) {
  return bag.reduce(function (sum, id) {
    var t = getLootType(id)
    return sum + (t ? t.weight : 0)
  }, 0)
}
