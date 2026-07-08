// Dive world simulation: player, loot, hazards, breath

var SURFACE_Y = 80
var WORLD_WIDTH = 1600
var MAX_WORLD_DEPTH = 1200
// slightly tighter pixels/meter so a 1200m abyss still scrolls smoothly
var PIXELS_PER_METER = 1.85

// Pure: meters from surface pixel y
function depthMeters (y) {
  return Math.max(0, (y - SURFACE_Y) / PIXELS_PER_METER)
}

// Pure: pixel y from meters
function yFromMeters (m) {
  return SURFACE_Y + m * PIXELS_PER_METER
}

// Pure: create a seeded-ish random from Math.random wrapper
function makeRng () {
  return function () { return Math.random() }
}

// Side effect: spawn a dive session state
// gear: owned gear levels map (for visuals + already baked into stats)
function createDive (stats, gear) {
  var rng = makeRng()
  var worldH = yFromMeters(MAX_WORLD_DEPTH) + 40
  var loot = spawnLootField(rng, worldH)
  var hazards = spawnHazards(rng, worldH)

  return {
    active: true,
    ended: false,
    endReason: null,
    bag: [],
    coinsEarned: 0,
    xpEarned: 0,
    maxDepthThisDive: 0,
    time: 0,
    breath: stats.maxBreath,
    maxBreath: stats.maxBreath,
    entangled: 0,
    flash: 0,
    message: '',
    messageT: 0,
    player: {
      x: WORLD_WIDTH * 0.5,
      y: SURFACE_Y - 10,
      vx: 0,
      vy: 0,
      facing: 1,
      invuln: 0,
      // body angle: 0 = head right, PI/2 = head down (swim frame of ref)
      angle: -Math.PI / 2,
      kickPhase: 0,
      // seconds of knife flash when used on eels / morays
      knifeFlash: 0
    },
    boatX: WORLD_WIDTH * 0.5,
    worldH: worldH,
    loot: loot,
    hazards: hazards,
    bubbles: [],
    particles: [],
    keys: {},
    // mobile / pointer stick: { x: -1..1, y: -1..1 }
    stick: { x: 0, y: 0 },
    stats: stats,
    gear: gear || {},
    inkT: 0,
    haulMsgT: 0
  }
}

// Pure-ish: generate loot pickups across depth bands
function spawnLootField (rng, worldH) {
  var items = []

  // guaranteed sponge beds in the shallows (tier 1 on-ramp)
  for (var s = 0; s < 20; s++) {
    var sm = 12 + rng() * 80
    items.push(makeLootPickup('sponge', sm, rng))
  }

  // mid → abyss bands (world goes to MAX_WORLD_DEPTH)
  var bands = [
    { n: 16, minM: 40, maxM: 140 },
    { n: 16, minM: 100, maxM: 260 },
    { n: 14, minM: 200, maxM: 420 },
    { n: 14, minM: 350, maxM: 650 },
    { n: 14, minM: 550, maxM: 900 },
    { n: 12, minM: 800, maxM: 1100 },
    { n: 8, minM: 1000, maxM: 1180 }
  ]
  for (var b = 0; b < bands.length; b++) {
    var band = bands[b]
    for (var i = 0; i < band.n; i++) {
      var m = band.minM + rng() * (band.maxM - band.minM)
      var type = pickLootType(m, rng)
      if (!type) continue
      if (type.tier >= 5 && rng() > 0.5) continue
      items.push(makeLootPickup(type.id, m, rng))
    }
  }

  // ONE abyssal treasure chest on the seafloor — heavy, guarded, legendary haul
  var chest = makeLootPickup('abyss_chest', 1135 + rng() * 40, rng)
  chest.x = WORLD_WIDTH * 0.48 + rng() * WORLD_WIDTH * 0.08
  chest.r = 26
  items.push(chest)

  return items
}

// Pure: one loot pickup blob at depth meters
function makeLootPickup (id, meters, rng) {
  var type = getLootType(id)
  return {
    id: id,
    x: 40 + rng() * (WORLD_WIDTH - 80),
    y: yFromMeters(meters),
    r: type ? type.r : 10,
    taken: false,
    bob: rng() * Math.PI * 2
  }
}

// Pure-ish: generate hazards scaled by depth band
function spawnHazards (rng, worldH) {
  var list = []
  var i

  // kelp — shallows / mid only
  for (i = 0; i < 16; i++) {
    var km = 25 + rng() * 320
    list.push({
      kind: 'kelp',
      x: 30 + rng() * (WORLD_WIDTH - 60),
      y: yFromMeters(km),
      w: 28 + rng() * 40,
      h: 50 + rng() * 90,
      phase: rng() * 10
    })
  }

  // urchins — mid shelf
  for (i = 0; i < 14; i++) {
    list.push({
      kind: 'urchin',
      x: 40 + rng() * (WORLD_WIDTH - 80),
      y: yFromMeters(60 + rng() * 450),
      r: 12 + rng() * 6,
      dmg: 1.8
    })
  }

  // common eels — mid
  for (i = 0; i < 10; i++) {
    var em = 50 + rng() * 400
    var eel = {
      kind: 'eel',
      x: 50 + rng() * (WORLD_WIDTH - 100),
      y: yFromMeters(em),
      vx: (rng() > 0.5 ? 1 : -1) * (40 + rng() * 50),
      range: 80 + rng() * 100,
      homeX: 0,
      r: 14,
      biteCd: 0,
      dmg: 2.5,
      power: 1
    }
    eel.homeX = eel.x
    list.push(eel)
  }

  // moray eels — deeper, meaner, knife-resistant
  for (i = 0; i < 6; i++) {
    var mm = 320 + rng() * 450
    var moray = {
      kind: 'moray',
      x: 50 + rng() * (WORLD_WIDTH - 100),
      y: yFromMeters(mm),
      vx: (rng() > 0.5 ? 1 : -1) * (50 + rng() * 40),
      range: 70 + rng() * 80,
      homeX: 0,
      r: 18,
      biteCd: 0,
      dmg: 4.2,
      power: 2
    }
    moray.homeX = moray.x
    list.push(moray)
  }

  // jellyfish — float mid-deep, sting + slow
  for (i = 0; i < 10; i++) {
    list.push({
      kind: 'jellyfish',
      x: 40 + rng() * (WORLD_WIDTH - 80),
      y: yFromMeters(140 + rng() * 550),
      phase: rng() * 10,
      r: 14 + rng() * 6,
      dmg: 2.2,
      drift: 18 + rng() * 20
    })
  }

  // reef sharks — mid
  for (i = 0; i < 5; i++) {
    list.push({
      kind: 'shark',
      x: 80 + rng() * (WORLD_WIDTH - 160),
      y: yFromMeters(160 + rng() * 400),
      vx: (rng() > 0.5 ? 1 : -1) * (55 + rng() * 40),
      r: 22,
      aggro: 150 + rng() * 70,
      biteCd: 0,
      dmg: 4.5,
      maxSp: 120,
      variant: 'reef'
    })
  }

  // abyss sharks — deep black hunters
  for (i = 0; i < 5; i++) {
    list.push({
      kind: 'shark',
      x: 80 + rng() * (WORLD_WIDTH - 160),
      y: yFromMeters(550 + rng() * 500),
      vx: (rng() > 0.5 ? 1 : -1) * (70 + rng() * 50),
      r: 28,
      aggro: 200 + rng() * 90,
      biteCd: 0,
      dmg: 6.5,
      maxSp: 155,
      variant: 'abyss'
    })
  }

  // ink squid — blinds you (vision shrink)
  for (i = 0; i < 4; i++) {
    list.push({
      kind: 'squid',
      x: 60 + rng() * (WORLD_WIDTH - 120),
      y: yFromMeters(400 + rng() * 500),
      vx: (rng() > 0.5 ? 1 : -1) * (35 + rng() * 30),
      r: 16,
      biteCd: 0,
      dmg: 1.5,
      phase: rng() * 8
    })
  }

  // currents — stronger deeper
  for (i = 0; i < 10; i++) {
    var cm = 100 + rng() * 950
    var depthPow = 1 + cm / 600
    list.push({
      kind: 'current',
      x: rng() * WORLD_WIDTH * 0.4,
      y: yFromMeters(cm),
      w: 200 + rng() * 300,
      h: 40 + rng() * 55,
      force: (rng() > 0.5 ? 1 : -1) * (70 + rng() * 90) * depthPow
    })
  }

  // ketos — escalate through the water column
  var ketosDepths = [480, 720, 960, 1120]
  for (i = 0; i < ketosDepths.length; i++) {
    list.push({
      kind: 'ketos',
      x: WORLD_WIDTH * (0.15 + i * 0.2),
      y: yFromMeters(ketosDepths[i]),
      vx: 28 + i * 10,
      r: 36 + i * 7,
      phase: rng() * 10,
      biteCd: 0,
      dmg: 6 + i * 1.8,
      power: i + 1
    })
  }

  // Poseidon himself — diesel sea god guarding the abyssal chest
  list.push({
    kind: 'poseidon',
    x: WORLD_WIDTH * 0.52,
    y: yFromMeters(1145),
    homeX: WORLD_WIDTH * 0.52,
    homeY: yFromMeters(1145),
    r: 48,
    aggro: 280,
    dmg: 10,
    awake: false,
    phase: 0,
    // trident stab state: idle | windup | thrust | recover
    attack: 'idle',
    attackT: 0,
    facing: -1,
    thrust: 0,
    stabAngle: -0.4
  })

  return list
}

// Side effect: apply one simulation step; returns nothing, mutates dive
function stepDive (dive, dt) {
  if (!dive.active || dive.ended) return

  dive.time += dt
  if (dive.flash > 0) dive.flash -= dt
  if (dive.messageT > 0) dive.messageT -= dt
  if (dive.player.invuln > 0) dive.player.invuln -= dt
  if (dive.entangled > 0) dive.entangled -= dt
  if (dive.inkT > 0) dive.inkT -= dt
  if (dive.haulMsgT > 0) dive.haulMsgT -= dt
  if (dive.player.knifeFlash > 0) dive.player.knifeFlash -= dt

  var p = dive.player
  var st = dive.stats
  var under = p.y > SURFACE_Y + 2
  var depth = depthMeters(p.y)
  var loadW = bagWeight(dive.bag)

  // input (keyboard + mobile stick / canvas drag)
  var ax = 0
  var ay = 0
  if (dive.keys['ArrowLeft'] || dive.keys['a'] || dive.keys['A']) ax -= 1
  if (dive.keys['ArrowRight'] || dive.keys['d'] || dive.keys['D']) ax += 1
  if (dive.keys['ArrowUp'] || dive.keys['w'] || dive.keys['W']) ay -= 1
  if (dive.keys['ArrowDown'] || dive.keys['s'] || dive.keys['S']) ay += 1
  if (dive.stick) {
    ax += dive.stick.x || 0
    ay += dive.stick.y || 0
  }

  var speedMul = dive.entangled > 0 ? 0.35 : 1
  // heavy haul: chest / full bag makes you slog
  speedMul *= loadSpeedMul(loadW)
  var maxSp = st.swimSpeed * speedMul
  var accel = maxSp * 3.2

  // lead belt: easier down, only a light tax on the way up
  if (ay > 0) accel *= 1 + st.descentBonus
  if (ay < 0) {
    accel *= 1 - st.descentBonus * 0.18
    accel *= loadAscentMul(loadW)
  }

  if (ax !== 0 || ay !== 0) {
    var len = Math.sqrt(ax * ax + ay * ay)
    ax /= len
    ay /= len
    p.vx += ax * accel * dt
    p.vy += ay * accel * dt
    if (ax !== 0) p.facing = ax > 0 ? 1 : -1
  }

  // water drag
  var drag = under ? 2.8 : 4.5
  p.vx -= p.vx * drag * dt
  p.vy -= p.vy * drag * dt

  // surface gravity-ish float when above water a bit
  if (!under) {
    p.vy -= 40 * dt
    if (p.y < SURFACE_Y - 18) {
      p.y = SURFACE_Y - 18
      p.vy = Math.max(0, p.vy)
    }
  }

  // clamp speed
  var sp = Math.sqrt(p.vx * p.vx + p.vy * p.vy)
  if (sp > maxSp) {
    p.vx = (p.vx / sp) * maxSp
    p.vy = (p.vy / sp) * maxSp
    sp = maxSp
  }

  // orient body: swim along velocity when moving; upright at surface
  var targetAngle
  if (!under) {
    // floating / boat: head mostly up, slight lean into horizontal motion
    targetAngle = -Math.PI / 2 + clamp(p.vx / 220, -0.45, 0.45)
  } else if (sp > 18) {
    targetAngle = Math.atan2(p.vy, p.vx)
  } else {
    // drift: ease toward slight nose-down in facing direction
    targetAngle = p.facing >= 0 ? 0.55 : Math.PI - 0.55
  }
  p.angle = lerpAngle(p.angle, targetAngle, 1 - Math.pow(0.001, dt))

  // flutter-kick phase speeds up with effort
  var kickRate = under ? (4 + sp * 0.06) : (2 + Math.abs(p.vx) * 0.04)
  if (dive.entangled > 0) kickRate *= 0.4
  p.kickPhase += kickRate * dt

  p.x += p.vx * dt
  p.y += p.vy * dt

  // bounds
  if (p.x < 16) { p.x = 16; p.vx = 0 }
  if (p.x > WORLD_WIDTH - 16) { p.x = WORLD_WIDTH - 16; p.vx = 0 }
  if (p.y > dive.worldH - 20) { p.y = dive.worldH - 20; p.vy = 0 }

  depth = depthMeters(p.y)
  if (depth > dive.maxDepthThisDive) dive.maxDepthThisDive = depth

  // breath
  if (under) {
    var drain = 1
    // panic near empty
    var ratio = dive.breath / dive.maxBreath
    if (ratio < 0.25) drain += (0.25 - ratio) * 2.5 * (1 - st.calm)
    // depth pressure: ramps gently, then bites hard in the abyss
    if (depth > 200) drain += (depth - 200) / 500
    if (depth > 600) drain += (depth - 600) / 350
    if (depth > 900) drain += (depth - 900) / 250
    dive.breath -= drain * dt
    if (dive.breath <= 0) {
      dive.breath = 0
      endDive(dive, 'drown')
      return
    }
    // bubbles
    if (Math.random() < 0.08) {
      dive.bubbles.push({
        x: p.x + (Math.random() - 0.5) * 10,
        y: p.y,
        r: 2 + Math.random() * 3,
        life: 0.8 + Math.random() * 0.6,
        vy: -40 - Math.random() * 30
      })
    }
  } else {
    dive.breath = Math.min(dive.maxBreath, dive.breath + st.recovery * dt)
  }

  // hazards
  stepHazards(dive, dt)

  // loot pickup
  tryPickup(dive)

  // bubbles update
  for (var bi = dive.bubbles.length - 1; bi >= 0; bi--) {
    var b = dive.bubbles[bi]
    b.y += b.vy * dt
    b.x += Math.sin(dive.time * 4 + bi) * 12 * dt
    b.life -= dt
    if (b.life <= 0 || b.y < SURFACE_Y) dive.bubbles.splice(bi, 1)
  }

  // particles
  for (var pi = dive.particles.length - 1; pi >= 0; pi--) {
    var pt = dive.particles[pi]
    pt.x += pt.vx * dt
    pt.y += pt.vy * dt
    pt.life -= dt
    if (pt.life <= 0) dive.particles.splice(pi, 1)
  }

  // surface at boat to end dive voluntarily (E / Space near boat)
  if (!under && Math.abs(p.x - dive.boatX) < 55) {
    dive.nearBoat = true
  } else {
    dive.nearBoat = false
  }
}

// Side effect: hazard AI and collisions
function stepHazards (dive, dt) {
  var p = dive.player
  var under = p.y > SURFACE_Y + 2

  for (var i = 0; i < dive.hazards.length; i++) {
    var h = dive.hazards[i]

    if (h.kind === 'eel' || h.kind === 'moray') {
      h.x += h.vx * dt
      if (Math.abs(h.x - h.homeX) > h.range) h.vx *= -1
      h.y += Math.sin(dive.time * 2 + i) * (h.kind === 'moray' ? 12 : 8) * dt
      if (h.biteCd > 0) h.biteCd -= dt
      var eelHitR = h.r + 12
      if (under && p.invuln <= 0 && dist(p.x, p.y, h.x, h.y) < eelHitR) {
        var canScare = dive.stats.knife > 0 && h.kind === 'eel'
        // moray only flees from knife rank 2+
        if (h.kind === 'moray') canScare = dive.stats.knife >= 2
        if (canScare && h.biteCd <= 0) {
          h.vx = (h.x < p.x ? -1 : 1) * 130
          h.biteCd = h.kind === 'moray' ? 1.8 : 2.5
          p.knifeFlash = Math.max(p.knifeFlash || 0, 1.1)
          showMsg(dive, h.kind === 'moray' ? 'Knife drives the moray back!' : 'Knife! Eel flees.')
          burst(dive, h.x, h.y, '#7dcea0', 6)
        } else if (h.biteCd <= 0) {
          hurt(dive, h.dmg || 2.5, h.kind === 'moray' ? 'Moray clamps down!' : 'An eel bites!')
          h.biteCd = h.kind === 'moray' ? 1.0 : 1.2
        }
      }
    }

    if (h.kind === 'jellyfish') {
      h.phase += dt
      h.y += Math.sin(h.phase * 0.8) * h.drift * dt
      h.x += Math.cos(h.phase * 0.5) * 12 * dt
      if (under && p.invuln <= 0 && dist(p.x, p.y, h.x, h.y) < h.r + 14) {
        hurt(dive, h.dmg || 2.2, 'Jellyfish sting!')
        dive.entangled = Math.max(dive.entangled, 0.7)
        p.vx *= 0.4
        p.vy *= 0.4
      }
    }

    if (h.kind === 'shark') {
      var dx = p.x - h.x
      var dy = p.y - h.y
      var d = Math.sqrt(dx * dx + dy * dy)
      var chase = h.variant === 'abyss' ? 55 : 40
      if (under && d < h.aggro) {
        h.vx += (dx / (d || 1)) * chase * dt
        h.y += (dy / (d || 1)) * (chase * 0.75) * dt
      } else {
        h.x += h.vx * dt
        if (h.x < 40 || h.x > WORLD_WIDTH - 40) h.vx *= -1
      }
      var maxShark = h.maxSp || 120
      var ssp = Math.abs(h.vx)
      if (ssp > maxShark) h.vx = (h.vx / ssp) * maxShark
      h.x += h.vx * dt * 0.3
      if (h.biteCd > 0) h.biteCd -= dt
      if (under && p.invuln <= 0 && d < h.r + 14) {
        var sMsg = h.variant === 'abyss' ? 'Abyss shark strikes!' : 'Shark strike!'
        hurt(dive, h.dmg || 4.5, sMsg)
        h.biteCd = h.variant === 'abyss' ? 1.1 : 1.5
        p.vx += (dx > 0 ? -1 : 1) * (h.variant === 'abyss' ? 160 : 120)
      }
    }

    if (h.kind === 'squid') {
      h.phase += dt
      h.x += h.vx * dt
      h.y += Math.sin(h.phase * 1.4) * 20 * dt
      if (h.x < 40 || h.x > WORLD_WIDTH - 40) h.vx *= -1
      if (h.biteCd > 0) h.biteCd -= dt
      var sqd = dist(p.x, p.y, h.x, h.y)
      if (under && sqd < 120 && h.biteCd <= 0 && sqd < h.r + 18) {
        hurt(dive, h.dmg || 1.5, 'Ink cloud!')
        dive.inkT = Math.max(dive.inkT, 3.5)
        h.biteCd = 2.8
        burst(dive, h.x, h.y, '#2a1040', 14)
        h.vx = (h.x < p.x ? -1 : 1) * 90
      }
    }

    if (h.kind === 'kelp') {
      if (under && rectHit(p.x, p.y, 10, h.x - h.w / 2, h.y, h.w, h.h)) {
        if (dive.stats.knife > 0) {
          // knife out while cutting free
          dive.entangled = Math.max(dive.entangled, 0.05)
          p.knifeFlash = Math.max(p.knifeFlash || 0, 0.35)
        } else {
          dive.entangled = Math.max(dive.entangled, 0.35)
        }
      }
    }

    if (h.kind === 'urchin') {
      if (under && p.invuln <= 0 && dist(p.x, p.y, h.x, h.y) < h.r + 10) {
        hurt(dive, h.dmg || 1.8, 'Urchin spines!')
        p.vx += (p.x < h.x ? -1 : 1) * 80
        p.vy -= 40
      }
    }

    if (h.kind === 'current') {
      if (under && rectHit(p.x, p.y, 8, h.x, h.y, h.w, h.h)) {
        p.vx += h.force * dt
      }
    }

    if (h.kind === 'ketos') {
      h.phase += dt
      h.x += h.vx * dt
      h.y += Math.sin(h.phase * 0.7) * 25 * dt
      if (h.x < 60 || h.x > WORLD_WIDTH - 60) h.vx *= -1
      // deeper ketos slowly home toward player when close
      var kd = dist(p.x, p.y, h.x, h.y)
      if (under && kd < 260 && (h.power || 1) >= 2) {
        h.x += (p.x - h.x) * 0.35 * dt
        h.y += (p.y - h.y) * 0.25 * dt
      }
      if (h.biteCd > 0) h.biteCd -= dt
      if (under && p.invuln <= 0 && kd < h.r + 16) {
        hurt(dive, h.dmg || 7, 'The Ketos finds you!')
        p.vx += (p.x < h.x ? -1 : 1) * 160
        p.vy -= 60
      }
    }

    if (h.kind === 'poseidon') {
      stepPoseidon(dive, h, dt, p, under)
    }
  }
}

// Side effect: Poseidon AI — patrols the chest, winds up, stabs with trident
function stepPoseidon (dive, h, dt, p, under) {
  h.phase += dt
  var gd = dist(p.x, p.y, h.x, h.y)

  if (under && gd < h.aggro) h.awake = true

  // always face the diver when awake
  if (h.awake && under) {
    h.facing = p.x >= h.x ? 1 : -1
    h.stabAngle = Math.atan2(p.y - h.y, p.x - h.x)
  }

  if (!h.awake || !under) {
    // idle: slow patrol near the chest, godly presence
    h.attack = 'idle'
    h.thrust = 0
    h.x = h.homeX + Math.sin(h.phase * 0.55) * 28
    h.y = h.homeY + Math.sin(h.phase * 0.35) * 10
    return
  }

  // approach until stab range, but stay leashed to the vault
  if (h.attack === 'idle') {
    if (gd > 95) {
      var gsp = 70
      h.x += ((p.x - h.x) / (gd || 1)) * gsp * dt
      h.y += ((p.y - h.y) / (gd || 1)) * gsp * 0.65 * dt
    } else {
      // wind up the trident
      h.attack = 'windup'
      h.attackT = 0.55
      h.thrust = 0
      showMsg(dive, 'Poseidon raises his trident!')
    }
    // leash
    var homeD = dist(h.x, h.y, h.homeX, h.homeY)
    if (homeD > 320) {
      h.x += (h.homeX - h.x) * 1.1 * dt
      h.y += (h.homeY - h.y) * 1.1 * dt
    }
  } else if (h.attack === 'windup') {
    h.attackT -= dt
    // pull trident back
    h.thrust = -18 - (0.55 - Math.max(0, h.attackT)) * 20
    // slight lean back
    h.x -= h.facing * 8 * dt
    if (h.attackT <= 0) {
      h.attack = 'thrust'
      h.attackT = 0.22
      h.thrust = 0
    }
  } else if (h.attack === 'thrust') {
    h.attackT -= dt
    // spear lunge
    var thrustProg = 1 - Math.max(0, h.attackT) / 0.22
    h.thrust = thrustProg * 78
    h.x += Math.cos(h.stabAngle) * 140 * dt
    h.y += Math.sin(h.stabAngle) * 100 * dt

    // trident tip hitbox
    var tipX = h.x + Math.cos(h.stabAngle) * (42 + h.thrust)
    var tipY = h.y + Math.sin(h.stabAngle) * (42 + h.thrust)
    if (p.invuln <= 0 && dist(p.x, p.y, tipX, tipY) < 28) {
      hurt(dive, h.dmg || 10, 'Poseidon impales the deep!')
      p.vx += Math.cos(h.stabAngle) * 220
      p.vy += Math.sin(h.stabAngle) * 180
      burst(dive, tipX, tipY, '#7ec8e3', 12)
      burst(dive, tipX, tipY, '#c9a227', 8)
    }
    // body bump
    if (p.invuln <= 0 && dist(p.x, p.y, h.x, h.y) < h.r) {
      hurt(dive, 5, 'Crushed by the sea god!')
      p.vx += (p.x < h.x ? -1 : 1) * 160
    }

    if (h.attackT <= 0) {
      h.attack = 'recover'
      h.attackT = 0.85
    }
  } else if (h.attack === 'recover') {
    h.attackT -= dt
    h.thrust *= 0.88
    // drift back toward home a bit
    h.x += (h.homeX - h.x) * 0.9 * dt
    h.y += (h.homeY - h.y) * 0.9 * dt
    if (h.attackT <= 0) {
      h.attack = 'idle'
      h.thrust = 0
    }
  }
}

// Side effect: damage breath / invuln frames
function hurt (dive, breathLoss, msg) {
  if (dive.player.invuln > 0) return
  dive.breath = Math.max(0, dive.breath - breathLoss)
  dive.player.invuln = 0.9
  dive.flash = 0.25
  showMsg(dive, msg)
  burst(dive, dive.player.x, dive.player.y, '#e74c3c', 8)
  if (dive.breath <= 0) {
    dive.breath = 0
    endDive(dive, 'drown')
  }
}

// Side effect: set toast message
function showMsg (dive, text) {
  dive.message = text
  dive.messageT = 2.2
}

// Side effect: particle burst
function burst (dive, x, y, color, n) {
  for (var i = 0; i < n; i++) {
    var a = Math.random() * Math.PI * 2
    var sp = 30 + Math.random() * 70
    dive.particles.push({
      x: x,
      y: y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life: 0.3 + Math.random() * 0.4,
      color: color,
      r: 2 + Math.random() * 3
    })
  }
}

// Side effect: collect nearby loot if carry allows
function tryPickup (dive) {
  var p = dive.player
  var st = dive.stats
  var weight = bagWeight(dive.bag)
  for (var i = 0; i < dive.loot.length; i++) {
    var L = dive.loot[i]
    if (L.taken) continue
    var reach = (L.r || 10) + 14
    if (dist(p.x, p.y, L.x, L.y) < reach) {
      var type = getLootType(L.id)
      if (!type) continue
      if (weight + type.weight > st.carry) {
        if (type.heavy) {
          showMsg(dive, 'Chest too heavy! Need carry ' + type.weight + ' (have ' + st.carry + '). Upgrade your net!')
        } else {
          showMsg(dive, 'Bag full! Surface to sell.')
        }
        continue
      }
      L.taken = true
      dive.bag.push(L.id)
      weight += type.weight
      if (type.heavy) {
        showMsg(dive, 'Abyssal chest claimed! Haul is heavy — swim for the boat!')
        dive.haulMsgT = 5
        burst(dive, L.x, L.y, '#ffd700', 24)
        burst(dive, L.x, L.y, '#c9a227', 16)
      } else {
        showMsg(dive, type.name + ' (+' + type.value + 'δ)')
        burst(dive, L.x, L.y, type.color, 10)
      }
    }
  }
}

// Side effect: finish dive session
function endDive (dive, reason) {
  if (dive.ended) return
  dive.ended = true
  dive.active = false
  dive.endReason = reason
  dive.coinsEarned = bagValue(dive.bag)
  dive.xpEarned = bagXp(dive.bag)
  // depth bonus XP (abyss pays better)
  var depthBonus = dive.maxDepthThisDive * 0.35
  if (dive.maxDepthThisDive > 600) depthBonus += (dive.maxDepthThisDive - 600) * 0.25
  if (dive.maxDepthThisDive > 1000) depthBonus += (dive.maxDepthThisDive - 1000) * 0.4
  dive.xpEarned += Math.floor(depthBonus)
  if (reason === 'surface') {
    dive.xpEarned += 8
    // bonus for hauling the chest home alive
    if (dive.bag.indexOf('abyss_chest') >= 0) {
      dive.xpEarned += 200
      dive.coinsEarned += 100
    }
  }
  if (reason === 'drown') {
    // lose half the bag; chest is first to sink if present
    var chestIdx = dive.bag.indexOf('abyss_chest')
    if (chestIdx >= 0) {
      dive.bag.splice(chestIdx, 1)
    }
    var keep = Math.ceil(dive.bag.length / 2)
    dive.bag = dive.bag.slice(0, keep)
    dive.coinsEarned = bagValue(dive.bag)
    dive.xpEarned = Math.floor(bagXp(dive.bag) * 0.5 + dive.maxDepthThisDive * 0.15)
  }
}

// Side effect: player requests surface end at boat
function requestSurface (dive) {
  if (!dive.active || dive.ended) return
  var p = dive.player
  if (p.y <= SURFACE_Y + 4 && Math.abs(p.x - dive.boatX) < 60) {
    endDive(dive, 'surface')
  } else {
    showMsg(dive, 'Reach the boat at the surface.')
  }
}

// Pure: distance
function dist (x1, y1, x2, y2) {
  var dx = x1 - x2
  var dy = y1 - y2
  return Math.sqrt(dx * dx + dy * dy)
}

// Pure: circle vs rect rough hit (point with radius)
function rectHit (px, py, pr, rx, ry, rw, rh) {
  var cx = Math.max(rx, Math.min(px, rx + rw))
  var cy = Math.max(ry, Math.min(py, ry + rh))
  var dx = px - cx
  var dy = py - cy
  return dx * dx + dy * dy < pr * pr
}

// Pure: clamp number into [lo, hi]
function clamp (v, lo, hi) {
  return Math.max(lo, Math.min(hi, v))
}

// Pure: shortest-path angle interpolation
function lerpAngle (from, to, t) {
  var diff = to - from
  while (diff > Math.PI) diff -= Math.PI * 2
  while (diff < -Math.PI) diff += Math.PI * 2
  return from + diff * clamp(t, 0, 1)
}
