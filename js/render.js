// Side effect: canvas drawing for dive scenes

// Side effect: draw full dive frame
function renderDive (ctx, canvas, dive, cam) {
  var w = canvas.width
  var h = canvas.height
  var t = dive.time

  // camera follow
  cam.x = dive.player.x - w / 2
  cam.y = dive.player.y - h * 0.42
  if (cam.x < 0) cam.x = 0
  if (cam.y < -40) cam.y = -40
  if (cam.x > WORLD_WIDTH - w) cam.x = Math.max(0, WORLD_WIDTH - w)
  if (cam.y > dive.worldH - h) cam.y = Math.max(-40, dive.worldH - h)

  ctx.save()
  ctx.clearRect(0, 0, w, h)

  // sky
  var skyGrad = ctx.createLinearGradient(0, 0, 0, SURFACE_Y - cam.y)
  skyGrad.addColorStop(0, '#f0c987')
  skyGrad.addColorStop(0.5, '#e8a45a')
  skyGrad.addColorStop(1, '#d4e8f0')
  ctx.fillStyle = skyGrad
  ctx.fillRect(0, 0, w, Math.max(0, SURFACE_Y - cam.y + 4))

  // sun
  ctx.beginPath()
  ctx.fillStyle = 'rgba(255, 220, 120, 0.9)'
  ctx.arc(w * 0.82, 36 - cam.y * 0.1, 28, 0, Math.PI * 2)
  ctx.fill()

  // water body
  var waterTop = SURFACE_Y - cam.y
  var waterGrad = ctx.createLinearGradient(0, waterTop, 0, h)
  waterGrad.addColorStop(0, '#3db8c9')
  waterGrad.addColorStop(0.25, '#1a7a8c')
  waterGrad.addColorStop(0.55, '#0d4f63')
  waterGrad.addColorStop(0.8, '#083040')
  waterGrad.addColorStop(1, '#021018')
  ctx.fillStyle = waterGrad
  ctx.fillRect(0, waterTop, w, h - waterTop + 2)

  // light shafts
  ctx.save()
  ctx.globalAlpha = 0.08
  for (var s = 0; s < 6; s++) {
    var sx = ((s * 220 + t * 12) % (WORLD_WIDTH + 100)) - cam.x
    ctx.beginPath()
    ctx.fillStyle = '#b8ecff'
    ctx.moveTo(sx, waterTop)
    ctx.lineTo(sx + 40, waterTop)
    ctx.lineTo(sx + 90, h)
    ctx.lineTo(sx - 30, h)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()

  // surface line / waves
  ctx.strokeStyle = 'rgba(255,255,255,0.45)'
  ctx.lineWidth = 2
  ctx.beginPath()
  for (var wx = 0; wx <= w; wx += 8) {
    var wy = SURFACE_Y - cam.y + Math.sin((wx + cam.x) * 0.04 + t * 2.5) * 3
    if (wx === 0) ctx.moveTo(wx, wy)
    else ctx.lineTo(wx, wy)
  }
  ctx.stroke()

  // boat
  drawBoat(ctx, dive.boatX - cam.x, SURFACE_Y - cam.y, t)

  // seafloor hints
  drawSeafloor(ctx, cam, w, h, dive.worldH)

  // loot
  for (var i = 0; i < dive.loot.length; i++) {
    var L = dive.loot[i]
    if (L.taken) continue
    var lx = L.x - cam.x
    var ly = L.y - cam.y + Math.sin(t * 2 + L.bob) * 3
    if (lx < -50 || lx > w + 50 || ly < -50 || ly > h + 50) continue
    // fog of vision — abyssal chest glows farther so you can hunt it
    var isChest = L.id === 'abyss_chest'
    if (!isChest && !inVision(dive, L.x, L.y)) continue
    if (isChest) {
      var cdx = L.x - dive.player.x
      var cdy = L.y - dive.player.y
      var cRange = visionRange(dive) * 2.2
      if (cdx * cdx + cdy * cdy > cRange * cRange) continue
    }
    drawLoot(ctx, lx, ly, L, t)
  }

  // hazards
  for (var hi = 0; hi < dive.hazards.length; hi++) {
    var hz = dive.hazards[hi]
    var isBoss = hz.kind === 'poseidon'
    if (!inVision(dive, hz.x, hz.y) && hz.kind !== 'current' && !isBoss) {
      // still draw currents faintly if near
      if (hz.kind !== 'kelp') continue
    }
    // Poseidon is huge — show him from farther so the vault reads
    if (isBoss) {
      var pdx = hz.x - dive.player.x
      var pdy = hz.y - dive.player.y
      var pRange = visionRange(dive) * 2.4
      if (pdx * pdx + pdy * pdy > pRange * pRange) continue
    }
    drawHazard(ctx, hz, cam, t, w, h)
  }

  // bubbles
  for (var bi = 0; bi < dive.bubbles.length; bi++) {
    var b = dive.bubbles[bi]
    ctx.beginPath()
    ctx.globalAlpha = Math.max(0, b.life)
    ctx.strokeStyle = 'rgba(200,240,255,0.8)'
    ctx.lineWidth = 1
    ctx.arc(b.x - cam.x, b.y - cam.y, b.r, 0, Math.PI * 2)
    ctx.stroke()
    ctx.globalAlpha = 1
  }

  // particles
  for (var pi = 0; pi < dive.particles.length; pi++) {
    var pt = dive.particles[pi]
    ctx.globalAlpha = Math.max(0, pt.life * 2)
    ctx.fillStyle = pt.color
    ctx.beginPath()
    ctx.arc(pt.x - cam.x, pt.y - cam.y, pt.r, 0, Math.PI * 2)
    ctx.fill()
    ctx.globalAlpha = 1
  }

  // player (SVG sprite)
  drawDiverSprite(ctx, dive.player.x - cam.x, dive.player.y - cam.y, dive, t)

  // depth darkness vignette based on vision
  drawDarkness(ctx, dive, cam, w, h)

  // hurt flash
  if (dive.flash > 0) {
    ctx.fillStyle = 'rgba(180,20,20,' + (dive.flash * 0.55) + ')'
    ctx.fillRect(0, 0, w, h)
  }

  // HUD
  drawHud(ctx, dive, w, h)

  ctx.restore()
}

// Pure: effective vision range (ink clouds shrink it)
function visionRange (dive) {
  var range = dive.stats.vision
  if (dive.inkT > 0) range *= 0.32
  // abyss is naturally darker even with gear
  var depth = depthMeters(dive.player.y)
  if (depth > 700) range *= 0.85
  if (depth > 1000) range *= 0.75
  return range
}

// Pure: is world point within player vision radius
function inVision (dive, x, y) {
  var dx = x - dive.player.x
  var dy = y - dive.player.y
  var range = visionRange(dive)
  // surface area always lit more
  if (dive.player.y < SURFACE_Y + 40 && y < SURFACE_Y + 120) return true
  // chest has a faint glow so you can find it at the bottom
  return dx * dx + dy * dy < range * range
}

// Side effect: darkness overlay outside vision
function drawDarkness (ctx, dive, cam, w, h) {
  var depth = depthMeters(dive.player.y)
  if (depth < 30 && dive.inkT <= 0) return
  var px = dive.player.x - cam.x
  var py = dive.player.y - cam.y
  var r = visionRange(dive)
  var alpha = Math.min(0.94, (depth - 30) / 280)
  if (dive.inkT > 0) alpha = Math.max(alpha, 0.88)

  ctx.save()
  ctx.fillStyle = 'rgba(0,8,16,' + alpha + ')'
  ctx.beginPath()
  ctx.rect(0, 0, w, h)
  ctx.arc(px, py, r, 0, Math.PI * 2, true)
  ctx.fill('evenodd')
  ctx.restore()
}

// Side effect: draw boat sprite
function drawBoat (ctx, x, y, t) {
  var bob = Math.sin(t * 1.5) * 2
  ctx.save()
  ctx.translate(x, y + bob)
  // hull
  ctx.fillStyle = '#6b3a22'
  ctx.beginPath()
  ctx.moveTo(-40, 0)
  ctx.quadraticCurveTo(0, 22, 40, 0)
  ctx.lineTo(36, -8)
  ctx.lineTo(-36, -8)
  ctx.closePath()
  ctx.fill()
  // deck
  ctx.fillStyle = '#8b5a2b'
  ctx.fillRect(-34, -14, 68, 8)
  // mast
  ctx.strokeStyle = '#4a2c12'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(0, -14)
  ctx.lineTo(0, -52)
  ctx.stroke()
  // sail
  ctx.fillStyle = 'rgba(244, 236, 214, 0.95)'
  ctx.beginPath()
  ctx.moveTo(2, -48)
  ctx.lineTo(28, -28)
  ctx.lineTo(2, -18)
  ctx.closePath()
  ctx.fill()
  // greek eye
  ctx.fillStyle = '#c45c26'
  ctx.beginPath()
  ctx.arc(-22, -4, 4, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

// Side effect: rocky abyssal bottom texture
function drawSeafloor (ctx, cam, w, h, worldH) {
  var floorY = worldH - 30 - cam.y
  if (floorY > h + 80) return
  // black basalt floor
  ctx.fillStyle = '#0a0806'
  ctx.fillRect(0, floorY, w, h - floorY + 60)
  // silt shelf
  ctx.fillStyle = '#1a1510'
  ctx.fillRect(0, floorY - 8, w, 18)
  ctx.fillStyle = '#2a2218'
  for (var i = 0; i < 28; i++) {
    var rx = ((i * 97) % WORLD_WIDTH) - cam.x
    var ry = floorY - 10 - (i % 5) * 4
    ctx.beginPath()
    ctx.ellipse(rx, ry, 30 + (i % 7) * 5, 12 + (i % 3) * 4, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  // faint ruin columns on the floor
  ctx.fillStyle = 'rgba(80, 70, 50, 0.55)'
  for (var c = 0; c < 6; c++) {
    var cx = ((c * 260 + 80) % WORLD_WIDTH) - cam.x
    ctx.fillRect(cx, floorY - 40 - (c % 3) * 12, 10, 40 + (c % 3) * 12)
  }
}

// Side effect: draw one loot pickup
function drawLoot (ctx, x, y, L, t) {
  var type = getLootType(L.id)
  if (!type) return
  ctx.save()
  ctx.translate(x, y)

  if (type.tier >= 4) {
    ctx.shadowColor = type.color
    ctx.shadowBlur = type.heavy ? 22 : 12
  }

  if (type.id === 'abyss_chest') {
    // giant treasure chest on the seafloor
    var bob = Math.sin(t * 2) * 1.5
    ctx.translate(0, bob)
    var pulse = 0.5 + Math.sin(t * 3) * 0.5
    ctx.shadowColor = '#ffd700'
    ctx.shadowBlur = 16 + pulse * 12
    // chest body
    ctx.fillStyle = '#6b3a18'
    ctx.fillRect(-22, -10, 44, 28)
    ctx.fillStyle = '#8b5a2b'
    ctx.fillRect(-22, -18, 44, 12)
    // gold bands
    ctx.fillStyle = '#c9a227'
    ctx.fillRect(-22, -2, 44, 4)
    ctx.fillRect(-3, -18, 6, 36)
    // lock
    ctx.fillStyle = '#ffd700'
    ctx.beginPath()
    ctx.arc(0, 2, 5, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#3a2a10'
    ctx.fillRect(-1.5, 1, 3, 5)
    // sparkles
    ctx.fillStyle = 'rgba(255, 240, 150, 0.8)'
    ctx.beginPath()
    ctx.arc(-14, -22 - pulse * 4, 2, 0, Math.PI * 2)
    ctx.arc(12, -26 - pulse * 3, 1.5, 0, Math.PI * 2)
    ctx.arc(0, -30 - pulse * 5, 2.2, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    return
  }

  if (type.id.indexOf('sponge') >= 0) {
    ctx.fillStyle = type.color
    ctx.beginPath()
    ctx.arc(0, 0, L.r, 0, Math.PI * 2)
    ctx.arc(-4, -3, L.r * 0.55, 0, Math.PI * 2)
    ctx.arc(5, -2, L.r * 0.45, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = 'rgba(0,0,0,0.15)'
    ctx.beginPath()
    ctx.arc(-2, 1, 2, 0, Math.PI * 2)
    ctx.arc(3, 2, 1.5, 0, Math.PI * 2)
    ctx.fill()
  } else if (type.id === 'pearl' || type.id === 'oyster') {
    ctx.fillStyle = '#8a9aaa'
    ctx.beginPath()
    ctx.ellipse(0, 2, L.r, L.r * 0.65, 0, 0, Math.PI * 2)
    ctx.fill()
    if (type.id === 'pearl') {
      ctx.fillStyle = '#f5f0e6'
      ctx.beginPath()
      ctx.arc(0, 0, 4, 0, Math.PI * 2)
      ctx.fill()
    }
  } else if (type.id === 'amphora') {
    ctx.fillStyle = type.color
    ctx.fillRect(-5, -8, 10, 14)
    ctx.beginPath()
    ctx.arc(0, -8, 6, Math.PI, 0)
    ctx.fill()
    ctx.fillRect(-7, 4, 14, 4)
  } else if (type.id === 'coin_hoard') {
    ctx.fillStyle = '#c9a227'
    for (var ci = 0; ci < 5; ci++) {
      ctx.beginPath()
      ctx.ellipse(-6 + ci * 3, 2 - (ci % 2) * 3, 5, 3, 0, 0, Math.PI * 2)
      ctx.fill()
    }
  } else if (type.id === 'crown') {
    ctx.fillStyle = '#ffcc33'
    ctx.beginPath()
    ctx.moveTo(-10, 4)
    ctx.lineTo(-10, -4)
    ctx.lineTo(-5, 2)
    ctx.lineTo(0, -8)
    ctx.lineTo(5, 2)
    ctx.lineTo(10, -4)
    ctx.lineTo(10, 4)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#c0392b'
    ctx.beginPath()
    ctx.arc(0, -6, 2, 0, Math.PI * 2)
    ctx.fill()
  } else {
    // gem / relic diamond-ish
    ctx.fillStyle = type.color
    ctx.beginPath()
    ctx.moveTo(0, -L.r)
    ctx.lineTo(L.r * 0.75, 0)
    ctx.lineTo(0, L.r)
    ctx.lineTo(-L.r * 0.75, 0)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'
    ctx.stroke()
  }

  ctx.restore()
}

// Side effect: draw hazard
function drawHazard (ctx, h, cam, t, vw, vh) {
  var x = h.x - cam.x
  var y = h.y - cam.y

  if (h.kind === 'kelp') {
    ctx.strokeStyle = '#1e6b3a'
    ctx.lineWidth = 4
    for (var k = 0; k < 4; k++) {
      var kx = x - h.w / 2 + (k + 0.5) * (h.w / 4)
      ctx.beginPath()
      ctx.moveTo(kx, y + h.h)
      for (var s = 0; s <= 6; s++) {
        var sy = y + h.h - (s / 6) * h.h
        var sx = kx + Math.sin(t * 1.5 + k + s * 0.4) * 8
        ctx.lineTo(sx, sy)
      }
      ctx.stroke()
    }
    return
  }

  if (h.kind === 'current') {
    ctx.save()
    ctx.globalAlpha = 0.2
    ctx.strokeStyle = '#9fe8ff'
    ctx.lineWidth = 2
    for (var c = 0; c < 4; c++) {
      var cy = y + (c + 1) * (h.h / 5)
      ctx.beginPath()
      for (var cx = 0; cx < h.w; cx += 10) {
        var px = x + cx
        var py = cy + Math.sin(t * 3 + cx * 0.1 + c) * 4
        if (cx === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.stroke()
    }
    ctx.restore()
    return
  }

  if (h.kind === 'urchin') {
    ctx.fillStyle = '#4a2060'
    ctx.beginPath()
    ctx.arc(x, y, h.r * 0.55, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#6b3080'
    ctx.lineWidth = 2
    for (var u = 0; u < 10; u++) {
      var a = (u / 10) * Math.PI * 2
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + Math.cos(a) * h.r, y + Math.sin(a) * h.r)
      ctx.stroke()
    }
    return
  }

  if (h.kind === 'eel' || h.kind === 'moray') {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(h.vx >= 0 ? 1 : -1, 1)
    var isMoray = h.kind === 'moray'
    ctx.strokeStyle = isMoray ? '#4a2040' : '#2d5a3a'
    ctx.lineWidth = isMoray ? 8 : 6
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(isMoray ? -22 : -16, 0)
    ctx.quadraticCurveTo(-4, Math.sin(t * 6) * (isMoray ? 9 : 6), 8, 0)
    ctx.quadraticCurveTo(14, -4, isMoray ? 22 : 18, 2)
    ctx.stroke()
    ctx.fillStyle = isMoray ? '#e74c3c' : '#c0392b'
    ctx.beginPath()
    ctx.arc(isMoray ? 20 : 16, 0, isMoray ? 4 : 3, 0, Math.PI * 2)
    ctx.fill()
    if (isMoray) {
      // teeth
      ctx.strokeStyle = '#eee'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(18, -3)
      ctx.lineTo(24, -1)
      ctx.moveTo(18, 3)
      ctx.lineTo(24, 1)
      ctx.stroke()
    }
    ctx.restore()
    return
  }

  if (h.kind === 'jellyfish') {
    ctx.save()
    ctx.translate(x, y)
    ctx.globalAlpha = 0.75
    ctx.fillStyle = 'rgba(220, 160, 220, 0.7)'
    ctx.beginPath()
    ctx.arc(0, 0, h.r, Math.PI, 0)
    ctx.fill()
    ctx.fillStyle = 'rgba(200, 120, 210, 0.45)'
    ctx.beginPath()
    ctx.ellipse(0, 2, h.r * 0.85, h.r * 0.5, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(240, 180, 255, 0.6)'
    ctx.lineWidth = 1.5
    for (var tenti = 0; tenti < 5; tenti++) {
      ctx.beginPath()
      ctx.moveTo(-h.r * 0.6 + tenti * (h.r * 0.3), 4)
      ctx.quadraticCurveTo(
        -h.r * 0.6 + tenti * (h.r * 0.3) + Math.sin(t * 3 + tenti) * 4,
        18 + tenti * 2,
        -h.r * 0.5 + tenti * (h.r * 0.28),
        28 + Math.sin(t * 4 + tenti) * 4
      )
      ctx.stroke()
    }
    ctx.restore()
    return
  }

  if (h.kind === 'squid') {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(h.vx >= 0 ? 1 : -1, 1)
    ctx.fillStyle = '#4a2060'
    ctx.beginPath()
    ctx.ellipse(0, 0, 14, 10, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#2a1040'
    for (var arm = 0; arm < 5; arm++) {
      ctx.beginPath()
      ctx.moveTo(-6, 4)
      ctx.quadraticCurveTo(
        -18 - arm,
        8 + arm * 3 + Math.sin(t * 5 + arm) * 4,
        -28 - arm * 2,
        4 + arm * 2
      )
      ctx.strokeStyle = '#3a1850'
      ctx.lineWidth = 2.5
      ctx.stroke()
    }
    ctx.fillStyle = '#e8c86a'
    ctx.beginPath()
    ctx.arc(8, -2, 3, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    return
  }

  if (h.kind === 'shark') {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(h.vx >= 0 ? 1 : -1, 1)
    var abyss = h.variant === 'abyss'
    ctx.fillStyle = abyss ? '#1a2230' : '#5a6a75'
    var sx = abyss ? 32 : 26
    var sy = abyss ? 13 : 10
    ctx.beginPath()
    ctx.ellipse(0, 0, sx, sy, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(8, -8)
    ctx.lineTo(0, abyss ? -28 : -22)
    ctx.lineTo(-6, -8)
    ctx.closePath()
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(-sx + 4, 0)
    ctx.lineTo(-sx - 12, 6)
    ctx.lineTo(-sx + 4, 4)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = abyss ? '#c0392b' : '#111'
    ctx.beginPath()
    ctx.arc(sx * 0.55, -2, abyss ? 3 : 2, 0, Math.PI * 2)
    ctx.fill()
    if (abyss) {
      ctx.strokeStyle = 'rgba(100, 180, 255, 0.35)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(-4, -4)
      ctx.lineTo(10, -4)
      ctx.stroke()
    }
    ctx.restore()
    return
  }

  if (h.kind === 'poseidon') {
    drawPoseidonSprite(ctx, x, y, h, t)
    return
  }

  // SVG-based critters
  if (h.kind === 'eel' || h.kind === 'moray' || h.kind === 'jellyfish' ||
      h.kind === 'shark' || h.kind === 'squid' || h.kind === 'urchin' ||
      h.kind === 'ketos') {
    drawEnemySprite(ctx, x, y, h, t)
    return
  }

  if (h.kind === 'ketos') {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(h.vx >= 0 ? 1 : -1, 1)
    // serpentine sea monster
    ctx.fillStyle = '#1a3a4a'
    ctx.beginPath()
    ctx.ellipse(0, 0, 42, 18, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#0d2833'
    for (var seg = 1; seg <= 3; seg++) {
      ctx.beginPath()
      ctx.ellipse(-30 - seg * 22, Math.sin(t * 2 + seg) * 6, 18, 12, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = '#c9a227'
    ctx.beginPath()
    ctx.arc(28, -4, 4, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#8b0000'
    ctx.beginPath()
    ctx.moveTo(30, 4)
    ctx.lineTo(48, 8)
    ctx.lineTo(30, 12)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }
}

// Side effect: diesel Poseidon — sea god with stabbing trident
// Drawn upright-ish in world space (not velocity-aligned)
function drawPoseidon (ctx, x, y, h, t) {
  var face = h.facing || -1
  var awake = h.awake
  var bob = Math.sin((h.phase || t) * 1.4) * 3
  var thrust = h.thrust || 0
  var stabA = h.stabAngle != null ? h.stabAngle : (face > 0 ? 0 : Math.PI)
  // when idle, hold trident at a heroic angle
  if (!awake || h.attack === 'idle' || h.attack === 'recover') {
    stabA = face > 0 ? -0.35 : Math.PI + 0.35
  }

  ctx.save()
  ctx.translate(x, y + bob)

  // godly aura (solid teal-gold, not ghostly white)
  if (awake) {
    var aura = ctx.createRadialGradient(0, 0, 10, 0, 0, 70)
    aura.addColorStop(0, 'rgba(30, 120, 140, 0.35)')
    aura.addColorStop(0.5, 'rgba(20, 80, 100, 0.15)')
    aura.addColorStop(1, 'rgba(10, 40, 60, 0)')
    ctx.fillStyle = aura
    ctx.beginPath()
    ctx.arc(0, 0, 70 + Math.sin(t * 3) * 4, 0, Math.PI * 2)
    ctx.fill()
  }

  ctx.scale(face, 1)

  // —— LEGS (planted, thick pillars) ——
  ctx.strokeStyle = '#b88858'
  ctx.lineCap = 'round'
  ctx.lineWidth = 9
  ctx.beginPath()
  ctx.moveTo(-8, 18)
  ctx.lineTo(-14, 48)
  ctx.moveTo(8, 18)
  ctx.lineTo(16, 48)
  ctx.stroke()
  // calves highlight
  ctx.strokeStyle = '#d4a878'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(-10, 28)
  ctx.lineTo(-13, 44)
  ctx.moveTo(10, 28)
  ctx.lineTo(14, 44)
  ctx.stroke()
  // feet
  ctx.fillStyle = '#a87848'
  ctx.beginPath()
  ctx.ellipse(-14, 50, 8, 4, 0, 0, Math.PI * 2)
  ctx.ellipse(16, 50, 8, 4, 0, 0, Math.PI * 2)
  ctx.fill()

  // —— SEA-CLOTH wrap ——
  ctx.fillStyle = '#0d4f63'
  ctx.beginPath()
  ctx.moveTo(-22, 8)
  ctx.quadraticCurveTo(0, 28, 22, 10)
  ctx.lineTo(18, 22)
  ctx.quadraticCurveTo(0, 40, -18, 22)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#1a7a8c'
  ctx.beginPath()
  ctx.moveTo(-12, 10)
  ctx.quadraticCurveTo(4, 24, 14, 12)
  ctx.lineTo(10, 20)
  ctx.quadraticCurveTo(0, 30, -8, 18)
  ctx.closePath()
  ctx.fill()
  // gold hem
  ctx.strokeStyle = '#c9a227'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(-20, 12)
  ctx.quadraticCurveTo(0, 30, 20, 12)
  ctx.stroke()

  // —— DIESEL TORSO ——
  // massive chest wedge
  var bodyGrad = ctx.createLinearGradient(-20, -30, 20, 20)
  bodyGrad.addColorStop(0, '#e0b888')
  bodyGrad.addColorStop(0.45, '#c9956a')
  bodyGrad.addColorStop(1, '#a07048')
  ctx.fillStyle = bodyGrad
  ctx.beginPath()
  ctx.moveTo(-26, -8)
  ctx.quadraticCurveTo(-28, -28, -14, -36)
  ctx.lineTo(14, -36)
  ctx.quadraticCurveTo(30, -28, 26, -6)
  ctx.lineTo(18, 16)
  ctx.quadraticCurveTo(0, 22, -18, 16)
  ctx.closePath()
  ctx.fill()

  // pec split
  ctx.strokeStyle = 'rgba(90, 50, 30, 0.35)'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(0, -28)
  ctx.lineTo(0, 4)
  ctx.stroke()
  // abs
  for (var ab = 0; ab < 3; ab++) {
    ctx.strokeStyle = 'rgba(90, 50, 30, ' + (0.2 + ab * 0.04) + ')'
    ctx.beginPath()
    ctx.ellipse(-5, -2 + ab * 6, 5, 2.5, 0, 0, Math.PI * 2)
    ctx.ellipse(5, -2 + ab * 6, 5, 2.5, 0, 0, Math.PI * 2)
    ctx.stroke()
  }
  // shoulders delts
  ctx.fillStyle = '#d4a070'
  ctx.beginPath()
  ctx.ellipse(-24, -24, 10, 8, -0.4, 0, Math.PI * 2)
  ctx.ellipse(24, -24, 10, 8, 0.4, 0, Math.PI * 2)
  ctx.fill()

  // —— ARMS ——
  // rear arm (holds nothing / fist)
  ctx.strokeStyle = '#c9956a'
  ctx.lineWidth = 8
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(-22, -22)
  ctx.quadraticCurveTo(-36, -8, -32, 10)
  ctx.stroke()
  ctx.fillStyle = '#c9956a'
  ctx.beginPath()
  ctx.arc(-32, 12, 6, 0, Math.PI * 2)
  ctx.fill()

  // —— HEAD ——
  ctx.fillStyle = '#d4a878'
  ctx.beginPath()
  ctx.arc(0, -48, 14, 0, Math.PI * 2)
  ctx.fill()
  // thick neck
  ctx.fillRect(-8, -42, 16, 12)

  // wild sea-god beard
  ctx.fillStyle = '#d8d0c0'
  ctx.beginPath()
  ctx.moveTo(-12, -42)
  ctx.quadraticCurveTo(-18, -28, -10, -18)
  ctx.quadraticCurveTo(0, -12, 10, -18)
  ctx.quadraticCurveTo(18, -28, 12, -42)
  ctx.closePath()
  ctx.fill()
  // beard curls
  ctx.fillStyle = '#c8c0b0'
  for (var bi = 0; bi < 5; bi++) {
    ctx.beginPath()
    ctx.arc(-8 + bi * 4, -20 + (bi % 2) * 3, 3.5, 0, Math.PI * 2)
    ctx.fill()
  }

  // hair / mane
  ctx.fillStyle = '#e8e0d0'
  ctx.beginPath()
  ctx.arc(0, -54, 15, Math.PI, 0)
  ctx.fill()
  for (var hi = 0; hi < 6; hi++) {
    ctx.beginPath()
    ctx.ellipse(-12 + hi * 5, -58 - Math.sin(t * 2 + hi) * 2, 4, 6, 0, 0, Math.PI * 2)
    ctx.fill()
  }

  // crown of coral / gold
  ctx.fillStyle = '#c9a227'
  ctx.beginPath()
  ctx.moveTo(-12, -60)
  ctx.lineTo(-10, -72)
  ctx.lineTo(-4, -62)
  ctx.lineTo(0, -76)
  ctx.lineTo(4, -62)
  ctx.lineTo(10, -72)
  ctx.lineTo(12, -60)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#1a7a8c'
  ctx.beginPath()
  ctx.arc(0, -74, 2.5, 0, Math.PI * 2)
  ctx.fill()

  // face
  ctx.fillStyle = awake ? '#1a4060' : '#3a3028'
  ctx.beginPath()
  ctx.arc(-5, -50, 2.2, 0, Math.PI * 2)
  ctx.arc(5, -50, 2.2, 0, Math.PI * 2)
  ctx.fill()
  if (awake) {
    ctx.fillStyle = '#7ec8e3'
    ctx.beginPath()
    ctx.arc(-5, -50, 1, 0, Math.PI * 2)
    ctx.arc(5, -50, 1, 0, Math.PI * 2)
    ctx.fill()
  }
  // stern brow
  ctx.strokeStyle = '#6a5040'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(-9, -54)
  ctx.lineTo(-2, -52)
  ctx.moveTo(9, -54)
  ctx.lineTo(2, -52)
  ctx.stroke()

  ctx.restore()

  // —— TRIDENT (world-oriented so stab aims true) ——
  drawPoseidonTrident(ctx, x, y + bob, stabA, thrust, h.attack, t)
}

// Side effect: Poseidon's trident shaft + three prongs, extends on thrust
function drawPoseidonTrident (ctx, px, py, angle, thrust, attack, t) {
  var reach = 42 + thrust
  // grip offset from body center toward rear hand
  var gripX = px + Math.cos(angle) * (8 + Math.min(0, thrust) * 0.3)
  var gripY = py + Math.sin(angle) * (8 + Math.min(0, thrust) * 0.3) - 8
  var tipX = gripX + Math.cos(angle) * reach
  var tipY = gripY + Math.sin(angle) * reach
  var perpX = -Math.sin(angle)
  var perpY = Math.cos(angle)

  ctx.save()
  // motion blur / water trail when thrusting
  if (attack === 'thrust') {
    ctx.strokeStyle = 'rgba(126, 200, 227, 0.35)'
    ctx.lineWidth = 10
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(gripX, gripY)
    ctx.lineTo(tipX, tipY)
    ctx.stroke()
  }

  // shaft
  ctx.strokeStyle = '#8b5a2b'
  ctx.lineWidth = 5
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(gripX, gripY)
  ctx.lineTo(tipX, tipY)
  ctx.stroke()
  // bronze sheath lines
  ctx.strokeStyle = '#c9a227'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(gripX + Math.cos(angle) * 10, gripY + Math.sin(angle) * 10)
  ctx.lineTo(gripX + Math.cos(angle) * 18, gripY + Math.sin(angle) * 18)
  ctx.stroke()

  // three prongs at tip
  var prongLen = 16
  var baseX = tipX - Math.cos(angle) * 6
  var baseY = tipY - Math.sin(angle) * 6
  ctx.strokeStyle = '#e8d49a'
  ctx.fillStyle = '#c9a227'
  ctx.lineWidth = 3
  // center prong
  ctx.beginPath()
  ctx.moveTo(baseX, baseY)
  ctx.lineTo(tipX + Math.cos(angle) * 4, tipY + Math.sin(angle) * 4)
  ctx.stroke()
  // side prongs
  for (var s = -1; s <= 1; s += 2) {
    var sx = baseX + perpX * 7 * s
    var sy = baseY + perpY * 7 * s
    var ex = sx + Math.cos(angle) * prongLen + perpX * s * 2
    var ey = sy + Math.sin(angle) * prongLen + perpY * s * 2
    ctx.beginPath()
    ctx.moveTo(baseX, baseY)
    ctx.lineTo(sx, sy)
    ctx.lineTo(ex, ey)
    ctx.stroke()
    // prong tip barbs
    ctx.beginPath()
    ctx.arc(ex, ey, 2.2, 0, Math.PI * 2)
    ctx.fill()
  }
  // center spear tip
  ctx.beginPath()
  ctx.moveTo(tipX + Math.cos(angle) * 8, tipY + Math.sin(angle) * 8)
  ctx.lineTo(tipX + Math.cos(angle) * 2 + perpX * 3, tipY + Math.sin(angle) * 2 + perpY * 3)
  ctx.lineTo(tipX + Math.cos(angle) * 2 - perpX * 3, tipY + Math.sin(angle) * 2 - perpY * 3)
  ctx.closePath()
  ctx.fill()

  // hand on grip
  ctx.fillStyle = '#c9956a'
  ctx.beginPath()
  ctx.arc(gripX, gripY, 6, 0, Math.PI * 2)
  ctx.fill()

  // spark when windup
  if (attack === 'windup') {
    ctx.strokeStyle = 'rgba(126, 200, 227, 0.6)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(tipX, tipY, 10 + Math.sin(t * 20) * 3, 0, Math.PI * 2)
    ctx.stroke()
  }

  ctx.restore()
}

// Pure: skin tone from fitness (pale apprentice → sun-bronzed hero)
function diverSkinColors (fitness) {
  // fitness 0..1
  var f = Math.max(0, Math.min(1, fitness || 0))
  return {
    base: lerpColorHex('#e8c9a8', '#c9956a', f),
    shadow: lerpColorHex('#d4a882', '#a87a55', f),
    cheek: lerpColorHex('#e8b090', '#c47a55', f),
    hair: lerpColorHex('#4a3428', '#1a120c', Math.min(1, f * 0.65)),
    hairHi: lerpColorHex('#6b4a32', '#3a2818', Math.min(1, f * 0.5))
  }
}

// Pure: lerp two #rrggbb colors (f 0..1)
function lerpColorHex (a, b, f) {
  function parse (h) {
    return {
      r: parseInt(h.slice(1, 3), 16),
      g: parseInt(h.slice(3, 5), 16),
      b: parseInt(h.slice(5, 7), 16)
    }
  }
  var A = parse(a)
  var B = parse(b)
  var r = Math.round(A.r + (B.r - A.r) * f)
  var g = Math.round(A.g + (B.g - A.g) * f)
  var bl = Math.round(A.b + (B.b - A.b) * f)
  return 'rgb(' + r + ',' + g + ',' + bl + ')'
}

// Side effect: draw the diver as a real swimming person
// Local frame: +x = head/forward, -x = feet
function drawDiver (ctx, x, y, dive, t) {
  var player = dive.player
  var gear = dive.gear || {}
  var st = dive.stats || {}
  var fit = st.fitness || 0
  var finsLvl = gear.fins || 0
  var maskLvl = gear.mask || 0
  var leadLvl = gear.lead || 0
  var knifeLvl = gear.knife || 0
  var lensLvl = gear.lens || 0
  var netLvl = gear.net || 0
  var amuletLvl = gear.amulet || 0
  var under = player.y > SURFACE_Y + 2
  var kick = Math.sin(player.kickPhase || t * 8)
  var kick2 = Math.sin((player.kickPhase || t * 8) + 0.9)
  var skin = diverSkinColors(fit)

  // build improves with fitness: broader torso, thicker limbs
  var muscle = 0.75 + fit * 0.45
  var torsoW = 10.5 * muscle
  var torsoH = 6.2 + fit * 1.8
  var legThick = 3.0 + fit * 1.6 + (st.trainSpeed || 0) * 0.08
  var armThick = 2.6 + fit * 1.2
  var headR = 6.6 + fit * 0.4
  var shoulder = 5.2 + fit * 1.6

  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(player.angle || 0)
  ctx.scale(1.4, 1.4)
  if (player.invuln > 0 && Math.floor(t * 12) % 2 === 0) {
    ctx.globalAlpha = 0.45
  }

  // lamp glow (glass lens gear)
  if (lensLvl > 0 && under) {
    var glowR = 20 + lensLvl * 7
    var glow = ctx.createRadialGradient(10, 0, 2, 10, 0, glowR)
    glow.addColorStop(0, 'rgba(255, 220, 120, 0.4)')
    glow.addColorStop(1, 'rgba(255, 200, 80, 0)')
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.arc(10, 0, glowR, 0, Math.PI * 2)
    ctx.fill()
  }

  // —— LEGS (flutter kick) ——
  var hipY1 = -2.2 * muscle
  var hipY2 = 2.2 * muscle
  var ankle1x = -22
  var ankle1y = hipY1 + kick * 6
  var ankle2x = -22
  var ankle2y = hipY2 + kick2 * 6

  drawLimb(ctx, -7, hipY1, -14, hipY1 + kick * 3.5, ankle1x, ankle1y, legThick, skin.base, skin.shadow)
  drawLimb(ctx, -7, hipY2, -14, hipY2 + kick2 * 3.5, ankle2x, ankle2y, legThick, skin.base, skin.shadow)

  var finLen = finsLvl > 0 ? 15 + finsLvl * 3.2 : 6
  var finW = finsLvl > 0 ? 5.5 + finsLvl * 0.9 : 3.2
  drawFinBlade(ctx, ankle1x, ankle1y, finLen, finW, kick * 0.3, finsLvl, skin.base)
  drawFinBlade(ctx, ankle2x, ankle2y, finLen, finW, kick2 * 0.3, finsLvl, skin.base)

  // —— TORSO ——
  // back muscle / side shadow
  ctx.fillStyle = skin.shadow
  ctx.beginPath()
  ctx.ellipse(-1, 0.8, torsoW * 0.95, torsoH * 0.95, 0, 0, Math.PI * 2)
  ctx.fill()
  // main torso (bare chest — Greek free diver)
  var torsoGrad = ctx.createLinearGradient(0, -torsoH, 0, torsoH)
  torsoGrad.addColorStop(0, skin.base)
  torsoGrad.addColorStop(0.5, skin.cheek)
  torsoGrad.addColorStop(1, skin.shadow)
  ctx.fillStyle = torsoGrad
  ctx.beginPath()
  ctx.ellipse(0, 0, torsoW, torsoH, 0, 0, Math.PI * 2)
  ctx.fill()

  // subtle ab suggestion when fit
  if (fit > 0.25) {
    ctx.strokeStyle = 'rgba(90, 50, 30, ' + (0.12 + fit * 0.2) + ')'
    ctx.lineWidth = 1
    for (var ab = 0; ab < 3; ab++) {
      ctx.beginPath()
      ctx.ellipse(-2 + ab * 0.3, 0, 2.2, torsoH * 0.35, 0, -0.4, 0.4)
      ctx.stroke()
    }
  }

  // chest definition when very fit
  if (fit > 0.45) {
    ctx.fillStyle = 'rgba(255, 220, 180, ' + (0.08 + fit * 0.1) + ')'
    ctx.beginPath()
    ctx.ellipse(4, -1.5, 4.5, 3.2, -0.2, 0, Math.PI * 2)
    ctx.fill()
  }

  // perizoma / cloth (terracotta wrap)
  ctx.fillStyle = '#b84820'
  ctx.beginPath()
  ctx.ellipse(-7, 0, 5.5, torsoH * 1.05, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#d4622e'
  ctx.beginPath()
  ctx.ellipse(-6.5, -1, 3.5, torsoH * 0.7, 0.1, 0, Math.PI * 2)
  ctx.fill()
  // cloth fold line
  ctx.strokeStyle = 'rgba(60, 20, 10, 0.35)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(-9, -torsoH * 0.6)
  ctx.quadraticCurveTo(-5, 0, -9, torsoH * 0.6)
  ctx.stroke()

  // lead belt (key gear)
  if (leadLvl > 0) {
    ctx.strokeStyle = '#3a3530'
    ctx.lineWidth = 3.5
    ctx.beginPath()
    ctx.ellipse(-1, 0, torsoW * 0.72, torsoH * 0.85, 0, 0.15, Math.PI * 2 - 0.15)
    ctx.stroke()
    ctx.fillStyle = leadLvl >= 3 ? '#5a5a62' : '#6b6560'
    for (var wi = 0; wi < Math.min(5, leadLvl + 2); wi++) {
      var wa = -0.9 + wi * 0.45
      ctx.beginPath()
      ctx.arc(
        -1 + Math.cos(wa) * torsoW * 0.72,
        Math.sin(wa) * torsoH * 0.85,
        2.4,
        0,
        Math.PI * 2
      )
      ctx.fill()
      ctx.strokeStyle = 'rgba(200,180,100,0.35)'
      ctx.lineWidth = 0.8
      ctx.stroke()
    }
  }

  // net bag on hip (key gear)
  if (netLvl > 0 || dive.bag.length > 0) {
    var bagBulge = 4.5 + Math.min(7, dive.bag.length) * 0.75 + netLvl * 0.55
    ctx.fillStyle = '#5c4830'
    ctx.beginPath()
    ctx.ellipse(-5, torsoH + 2, bagBulge * 0.75, bagBulge, 0.25, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(220, 190, 120, 0.55)'
    ctx.lineWidth = 1
    for (var mesh = -2; mesh <= 2; mesh++) {
      ctx.beginPath()
      ctx.moveTo(-5 + mesh * 2.2, torsoH + 2 - bagBulge)
      ctx.lineTo(-5 + mesh * 1.2, torsoH + 2 + bagBulge)
      ctx.stroke()
    }
    // strap
    ctx.strokeStyle = '#8a6a40'
    ctx.lineWidth = 1.8
    ctx.beginPath()
    ctx.moveTo(-2, 2)
    ctx.quadraticCurveTo(-4, torsoH, -5, torsoH + 2)
    ctx.stroke()
    if (dive.bag.indexOf('abyss_chest') >= 0) {
      ctx.fillStyle = '#c9a227'
      ctx.fillRect(-8, torsoH + 1, 6, 5)
    } else if (dive.bag.length > 0) {
      ctx.fillStyle = '#d4a574'
      ctx.beginPath()
      ctx.arc(-4, torsoH + 3, 2.8, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // —— ARMS (streamlined forward) ——
  var armKick = kick * 2.5
  var hand1x = 15
  var hand1y = 5.5 + armKick * 0.45
  var hand2x = 14
  var hand2y = -4.5 - armKick * 0.35

  drawLimb(ctx, 5, 3.5, 10, 6 + armKick * 0.2, hand1x, hand1y, armThick, skin.base, skin.shadow)
  drawLimb(ctx, 5, -3.5, 10, -5.5 - armKick * 0.2, hand2x, hand2y, armThick, skin.base, skin.shadow)

  // hands
  ctx.fillStyle = skin.base
  ctx.beginPath()
  ctx.ellipse(hand1x + 1.5, hand1y, 2.4, 1.7, 0.2, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.ellipse(hand2x + 1.5, hand2y, 2.4, 1.7, -0.2, 0, Math.PI * 2)
  ctx.fill()

  // bronze knife (key gear)
  if (knifeLvl > 0) {
    ctx.save()
    ctx.translate(hand1x + 2, hand1y)
    ctx.rotate(0.2)
    ctx.fillStyle = '#6b3a18'
    ctx.fillRect(-2.5, -1.5, 5, 3)
    // crossguard
    ctx.fillStyle = '#c9a227'
    ctx.fillRect(2, -2.5, 2, 5)
    ctx.fillStyle = knifeLvl >= 2 ? '#e8d49a' : '#b08d57'
    ctx.beginPath()
    ctx.moveTo(4, 0)
    ctx.lineTo(4 + 6 + knifeLvl * 1.5, -2.2)
    ctx.lineTo(4 + 7 + knifeLvl * 1.5, 0)
    ctx.lineTo(4 + 6 + knifeLvl * 1.5, 2.2)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }

  // —— SHOULDERS + NECK ——
  ctx.fillStyle = skin.base
  ctx.beginPath()
  ctx.ellipse(7.5, 0, 4.2, shoulder, 0, 0, Math.PI * 2)
  ctx.fill()
  // neck
  ctx.beginPath()
  ctx.ellipse(11, 0, 2.8, 3.4, 0, 0, Math.PI * 2)
  ctx.fill()

  // amulet on chest (key gear)
  if (amuletLvl > 0) {
    ctx.strokeStyle = '#c9a227'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.arc(3, 0, 5 + amuletLvl * 0.3, 0.4, Math.PI * 2 - 0.4)
    ctx.stroke()
    ctx.fillStyle = '#e8c84a'
    ctx.beginPath()
    ctx.arc(2.5, 0, 2.8 + amuletLvl * 0.25, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(80, 180, 255, ' + (0.45 + amuletLvl * 0.1) + ')'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.arc(2.5, 0, 4.5 + amuletLvl * 0.5, 0, Math.PI * 2)
    ctx.stroke()
    // trident etch
    ctx.strokeStyle = '#0d4f63'
    ctx.lineWidth = 1.1
    ctx.beginPath()
    ctx.moveTo(2.5, -1.6)
    ctx.lineTo(2.5, 1.6)
    ctx.moveTo(1, -0.4)
    ctx.lineTo(2.5, -1.6)
    ctx.lineTo(4, -0.4)
    ctx.stroke()
  }

  // —— HEAD ——
  // ear (back of profile)
  ctx.fillStyle = skin.cheek
  ctx.beginPath()
  ctx.ellipse(13.5, 2.8, 1.6, 2.2, 0.2, 0, Math.PI * 2)
  ctx.fill()

  // cranium
  var headGrad = ctx.createRadialGradient(15, -1, 1, 14.5, 0, headR + 1)
  headGrad.addColorStop(0, skin.base)
  headGrad.addColorStop(1, skin.shadow)
  ctx.fillStyle = headGrad
  ctx.beginPath()
  ctx.arc(14.5, 0, headR, 0, Math.PI * 2)
  ctx.fill()

  // jaw / chin slightly forward (profile)
  ctx.fillStyle = skin.base
  ctx.beginPath()
  ctx.ellipse(17.5, 1.2, 3.2, 3.8, 0.15, 0, Math.PI * 2)
  ctx.fill()

  // nose
  ctx.fillStyle = skin.cheek
  ctx.beginPath()
  ctx.moveTo(19.5, -0.5)
  ctx.lineTo(22, 0.8)
  ctx.lineTo(19.2, 1.6)
  ctx.closePath()
  ctx.fill()

  // mouth
  ctx.strokeStyle = 'rgba(120, 60, 50, 0.55)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(18.5, 2.8)
  ctx.quadraticCurveTo(20, 3.6, 21, 2.6)
  ctx.stroke()

  // brow
  ctx.strokeStyle = skin.hair
  ctx.lineWidth = 1.3
  ctx.beginPath()
  ctx.moveTo(17.2, -2.2)
  ctx.quadraticCurveTo(19, -3.2, 20.5, -1.8)
  ctx.stroke()

  // eye (or mask)
  if (maskLvl > 0) {
    // full face mask / goggles
    ctx.fillStyle = '#2a323c'
    ctx.beginPath()
    ctx.ellipse(18.2, -0.2, 4.2 + maskLvl * 0.25, 4.6, 0.05, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = 'rgba(140, 210, 230, 0.55)'
    ctx.beginPath()
    ctx.ellipse(18.8, -1.4, 2.1, 1.7, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.ellipse(18.8, 1.3, 2.1, 1.7, 0, 0, Math.PI * 2)
    ctx.fill()
    // glass highlight
    ctx.fillStyle = 'rgba(255,255,255,0.35)'
    ctx.beginPath()
    ctx.ellipse(18.2, -1.8, 0.8, 0.6, -0.4, 0, Math.PI * 2)
    ctx.fill()
    // strap around head
    ctx.strokeStyle = '#1a2028'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(14.5, 0, headR * 0.95, 0.6, Math.PI * 2 - 0.5)
    ctx.stroke()
  } else {
    // open eye
    ctx.fillStyle = '#fff8f0'
    ctx.beginPath()
    ctx.ellipse(18.8, -0.8, 2.0, 1.5, 0.1, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#3a5a4a'
    ctx.beginPath()
    ctx.arc(19.1, -0.8, 1.05, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#111'
    ctx.beginPath()
    ctx.arc(19.25, -0.8, 0.55, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,0.7)'
    ctx.beginPath()
    ctx.arc(19.5, -1.15, 0.3, 0, Math.PI * 2)
    ctx.fill()
  }

  // —— HAIR (the important part) ——
  drawDiverHair(ctx, 14.5, 0, headR, skin, under, t, kick, fit)

  // cheek warmth
  ctx.fillStyle = 'rgba(200, 90, 70, ' + (0.08 + fit * 0.06) + ')'
  ctx.beginPath()
  ctx.ellipse(16.5, 1.5, 2.2, 1.6, 0, 0, Math.PI * 2)
  ctx.fill()

  // breath bubbles near mouth
  if (under && Math.sin(t * 9 + player.kickPhase) > 0.55) {
    ctx.fillStyle = 'rgba(200, 240, 255, 0.5)'
    ctx.beginPath()
    ctx.arc(22.5, -1, 1.6, 0, Math.PI * 2)
    ctx.arc(25, -3, 1.2, 0, Math.PI * 2)
    ctx.arc(24, -5.5, 0.9, 0, Math.PI * 2)
    ctx.fill()
  }

  ctx.restore()
}

// Side effect: flowing Greek hair — denser/fuller as he gets fitter
function drawDiverHair (ctx, hx, hy, headR, skin, under, t, kick, fit) {
  var flow = under ? 1 : 0.35
  var wave = Math.sin(t * 5) * 1.5 * flow + kick * 1.2
  var volume = 0.85 + fit * 0.55

  // skull cap of dark curls
  ctx.fillStyle = skin.hair
  ctx.beginPath()
  ctx.ellipse(hx - 1.2, hy - 1.5, headR * 0.95 * volume, headR * 0.85, -0.25, 0, Math.PI * 2)
  ctx.fill()

  // crown bulk
  ctx.beginPath()
  ctx.arc(hx - 0.5, hy - 2.5, headR * 0.7 * volume, Math.PI * 0.9, Math.PI * 2.1)
  ctx.fill()

  // curly locks streaming backward (toward feet / -x)
  var locks = 7 + Math.floor(fit * 4)
  for (var i = 0; i < locks; i++) {
    var side = (i / (locks - 1) - 0.5) * 2
    var baseY = hy + side * (headR * 0.75)
    var baseX = hx - headR * 0.35
    var len = (10 + fit * 6 + (i % 3) * 2) * volume
    var midX = baseX - len * 0.45
    var midY = baseY + wave * (0.6 + side * 0.4) + Math.sin(t * 4 + i) * 1.8 * flow
    var endX = baseX - len
    var endY = baseY + wave * (1.1 + side * 0.5) + Math.sin(t * 3.5 + i * 0.7) * 2.5 * flow

    ctx.strokeStyle = i % 2 === 0 ? skin.hair : skin.hairHi
    ctx.lineWidth = 2.2 + fit * 0.8 - Math.abs(side) * 0.4
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(baseX, baseY)
    ctx.quadraticCurveTo(midX, midY, endX, endY)
    ctx.stroke()

    // curl tip
    ctx.beginPath()
    ctx.arc(endX, endY, 1.3 + fit * 0.5, 0, Math.PI * 2)
    ctx.fillStyle = skin.hair
    ctx.fill()
  }

  // forehead curls
  ctx.fillStyle = skin.hairHi
  for (var c = 0; c < 4; c++) {
    ctx.beginPath()
    ctx.arc(
      hx + 2 + c * 1.6,
      hy - headR * 0.55 + Math.sin(t * 2 + c) * 0.4,
      1.8 + (c % 2) * 0.4,
      0,
      Math.PI * 2
    )
    ctx.fill()
  }

  // wet sheen when underwater
  if (under) {
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.arc(hx + 1, hy - 3, headR * 0.5, -1.2, 0.2)
    ctx.stroke()
  }
}

// Side effect: tapered limb stroke (shoulder → elbow → wrist)
function drawLimb (ctx, x0, y0, x1, y1, x2, y2, thick, col, shadowCol) {
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  // shadow pass
  ctx.strokeStyle = shadowCol
  ctx.lineWidth = thick + 0.8
  ctx.beginPath()
  ctx.moveTo(x0, y0 + 0.6)
  ctx.quadraticCurveTo(x1, y1 + 0.5, x2, y2 + 0.5)
  ctx.stroke()
  // main
  ctx.strokeStyle = col
  ctx.lineWidth = thick
  ctx.beginPath()
  ctx.moveTo(x0, y0)
  ctx.quadraticCurveTo(x1, y1, x2, y2)
  ctx.stroke()
  // highlight
  ctx.strokeStyle = 'rgba(255, 240, 220, 0.22)'
  ctx.lineWidth = Math.max(1, thick * 0.35)
  ctx.beginPath()
  ctx.moveTo(x0, y0 - 0.8)
  ctx.quadraticCurveTo(x1, y1 - 0.7, x2, y2 - 0.5)
  ctx.stroke()
}

// Side effect: foot or long swim fin at ankle
function drawFinBlade (ctx, ax, ay, len, width, tilt, finsLvl, skinBase) {
  ctx.save()
  ctx.translate(ax, ay)
  ctx.rotate(tilt)
  if (finsLvl > 0) {
    var col = finsLvl >= 4 ? '#0e6e6e' : finsLvl >= 3 ? '#1a6b6b' : finsLvl >= 2 ? '#1a4a5c' : '#1a2a3a'
    var tip = finsLvl >= 3 ? '#2a9a8a' : col
    var grad = ctx.createLinearGradient(0, 0, -len, 0)
    grad.addColorStop(0, col)
    grad.addColorStop(1, tip)
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.moveTo(1, 0)
    ctx.quadraticCurveTo(-len * 0.3, -width * 1.15, -len, -width * 0.4)
    ctx.lineTo(-len * 0.9, 0)
    ctx.lineTo(-len, width * 0.4)
    ctx.quadraticCurveTo(-len * 0.3, width * 1.15, 1, 0)
    ctx.closePath()
    ctx.fill()
    // ribs
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(-3, 0)
    ctx.lineTo(-len * 0.88, 0)
    ctx.moveTo(-4, -width * 0.35)
    ctx.lineTo(-len * 0.7, -width * 0.15)
    ctx.moveTo(-4, width * 0.35)
    ctx.lineTo(-len * 0.7, width * 0.15)
    ctx.stroke()
    // foot pocket
    ctx.fillStyle = '#2a2018'
    ctx.beginPath()
    ctx.ellipse(0, 0, 4, 3.2, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(201, 162, 39, 0.4)'
    ctx.lineWidth = 1
    ctx.stroke()
  } else {
    // bare foot
    ctx.fillStyle = skinBase || '#c4a07a'
    ctx.beginPath()
    ctx.ellipse(-1.5, 0, 4, 2.5, 0, 0, Math.PI * 2)
    ctx.fill()
    // toes
    for (var toe = 0; toe < 3; toe++) {
      ctx.beginPath()
      ctx.arc(-4.5, -1.5 + toe * 1.5, 1.1, 0, Math.PI * 2)
      ctx.fill()
    }
    // leather sandal strap
    ctx.strokeStyle = '#5a3a22'
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.arc(0, 0, 2.8, -0.8, Math.PI + 0.8)
    ctx.stroke()
  }
  ctx.restore()
}

// Side effect: HUD bars and text
function drawHud (ctx, dive, w, h) {
  var breathRatio = dive.breath / dive.maxBreath
  var depth = depthMeters(dive.player.y)

  // breath bar
  ctx.fillStyle = 'rgba(0,0,0,0.45)'
  ctx.fillRect(16, 16, 200, 18)
  var breathColor = breathRatio > 0.4 ? '#3ecf8e' : breathRatio > 0.2 ? '#e6b422' : '#e74c3c'
  ctx.fillStyle = breathColor
  ctx.fillRect(16, 16, 200 * Math.max(0, breathRatio), 18)
  ctx.strokeStyle = 'rgba(255,255,255,0.4)'
  ctx.strokeRect(16, 16, 200, 18)
  ctx.fillStyle = '#fff'
  ctx.font = '12px Georgia, serif'
  ctx.fillText('Breath  ' + dive.breath.toFixed(1) + 's', 22, 29)

  // depth + load
  var loadW = bagWeight(dive.bag)
  var loadMul = loadSpeedMul(loadW)
  ctx.fillStyle = 'rgba(0,0,0,0.45)'
  ctx.fillRect(16, 42, 220, 52)
  ctx.fillStyle = '#d4e8f0'
  ctx.font = '13px Georgia, serif'
  ctx.fillText('Depth  ' + depth.toFixed(0) + ' m', 22, 56)
  ctx.fillStyle = loadW >= 8 ? '#e67e22' : '#c9a227'
  ctx.fillText('Bag  ' + loadW + '/' + dive.stats.carry + '  ·  ' + dive.bag.length + ' items', 22, 72)
  if (loadW > 0) {
    ctx.fillStyle = loadMul < 0.6 ? '#e74c3c' : 'rgba(255,255,255,0.45)'
    ctx.font = '11px Georgia, serif'
    ctx.fillText('Haul speed  ' + Math.round(loadMul * 100) + '%', 22, 88)
  }
  if (dive.bag.indexOf('abyss_chest') >= 0) {
    ctx.fillStyle = 'rgba(201, 162, 39, 0.9)'
    ctx.font = '12px Georgia, serif'
    ctx.fillText('⚓ Hauling Abyssal Chest!', 22, 110)
  }
  if (dive.inkT > 0) {
    ctx.fillStyle = 'rgba(120, 60, 160, 0.85)'
    ctx.font = '12px Georgia, serif'
    ctx.fillText('Ink-blinded!', 230, 29)
  }

  // near boat hint (keyboard + mobile)
  if (dive.nearBoat) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)'
    ctx.fillRect(w / 2 - 130, h - 52, 260, 32)
    ctx.fillStyle = '#f4e4b0'
    ctx.font = '14px Georgia, serif'
    ctx.textAlign = 'center'
    var boatHint = ('ontouchstart' in window || (navigator.maxTouchPoints > 0))
      ? 'Tap Surface — End dive & sell'
      : 'E / Space or Surface — End dive & sell'
    ctx.fillText(boatHint, w / 2, h - 30)
    ctx.textAlign = 'left'
  }

  // message toast
  if (dive.messageT > 0 && dive.message) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)'
    var tw = ctx.measureText(dive.message).width + 28
    ctx.fillRect(w / 2 - tw / 2, 90, tw, 28)
    ctx.fillStyle = '#fff'
    ctx.textAlign = 'center'
    ctx.font = '14px Georgia, serif'
    ctx.fillText(dive.message, w / 2, 109)
    ctx.textAlign = 'left'
  }

  // controls hint
  ctx.fillStyle = 'rgba(255,255,255,0.35)'
  ctx.font = '11px Georgia, serif'
  ctx.fillText('WASD / Arrows swim  ·  Esc harbor', 16, h - 14)
}
