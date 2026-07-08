// Pure: diver stats from XP levels, training ranks, and gear

var BASE_BREATH = 12
var BASE_SPEED = 95
var BASE_RECOVERY = 4.5
// chest weighs 10 — early divers must upgrade the net bag to even lift it
var BASE_CARRY = 4
var BASE_VISION = 140

// Pure: XP required to go from level L to L+1
function xpForLevel (level) {
  return Math.floor(40 + level * 28 + level * level * 4)
}

// Pure: total XP needed to reach a level from 0
function totalXpToLevel (level) {
  var sum = 0
  for (var i = 0; i < level; i++) {
    sum += xpForLevel(i)
  }
  return sum
}

// Pure: level and remainder XP from total XP
function levelFromXp (xp) {
  var level = 0
  var remaining = xp
  while (remaining >= xpForLevel(level)) {
    remaining -= xpForLevel(level)
    level++
    if (level > 99) break
  }
  return { level: level, intoLevel: remaining, need: xpForLevel(level) }
}

// Pure: training cost for next rank of a training track
function trainingCost (track, currentRank) {
  var base = track === 'breath' ? 30 : track === 'speed' ? 28 : 32
  return Math.floor(base * Math.pow(1.45, currentRank))
}

// Pure: compute live diver stats from progress + gear
// progress: { xp, trainBreath, trainSpeed, trainLungs }
// owned: gear levels map
function computeDiverStats (progress, owned) {
  var lv = levelFromXp(progress.xp || 0)
  var gearBreath = gearEffectTotal(owned, 'breath')
  var gearSpeed = gearEffectTotal(owned, 'speed')
  var gearDescent = gearEffectTotal(owned, 'descent')
  var gearVision = gearEffectTotal(owned, 'vision')
  var gearCarry = gearEffectTotal(owned, 'carry')
  var gearCalm = gearEffectTotal(owned, 'calm')
  var gearRecovery = gearEffectTotal(owned, 'recovery')
  var gearKnife = gearEffectTotal(owned, 'knife')

  var breath = BASE_BREATH
    + lv.level * 1.1
    + (progress.trainBreath || 0) * 2.2
    + gearBreath * BASE_BREATH

  var speed = BASE_SPEED
    + lv.level * 4
    + (progress.trainSpeed || 0) * 10
    + gearSpeed * BASE_SPEED

  var recovery = BASE_RECOVERY
    + lv.level * 0.15
    + (progress.trainLungs || 0) * 0.55
    + gearRecovery * BASE_RECOVERY

  var carry = Math.floor(BASE_CARRY + gearCarry + Math.floor(lv.level / 4))
  var vision = BASE_VISION + gearVision * 120 + lv.level * 3
  var descentBonus = gearDescent
  var calm = gearCalm
  var knife = Math.floor(gearKnife)

  // 0..1 athletic look — levels + temple training (speed training especially shows in the legs)
  var trainSum = (progress.trainBreath || 0) + (progress.trainSpeed || 0) * 1.35 + (progress.trainLungs || 0)
  var fitness = Math.min(1, lv.level * 0.055 + trainSum * 0.038 + (progress.totalDives || 0) * 0.005)

  return {
    level: lv.level,
    xpInto: lv.intoLevel,
    xpNeed: lv.need,
    maxBreath: breath,
    swimSpeed: speed,
    recovery: recovery,
    carry: carry,
    vision: vision,
    descentBonus: descentBonus,
    calm: calm,
    knife: knife,
    fitness: fitness,
    trainSpeed: progress.trainSpeed || 0,
    trainBreath: progress.trainBreath || 0,
    trainLungs: progress.trainLungs || 0
  }
}
