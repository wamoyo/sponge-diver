// Aegean Diver — harbor UI, shop, training, dive loop orchestration

var save = loadSave()
var mode = 'harbor' // harbor | dive | result
var dive = null
var cam = { x: 0, y: 0 }
var lastTs = 0
var canvas, ctx
var panel = 'main' // main | shop | train | stats

// Side effect: boot game when DOM ready
function init () {
  canvas = document.getElementById('game')
  ctx = canvas.getContext('2d')
  resizeCanvas()
  window.addEventListener('resize', resizeCanvas)
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)

  bindHarborUi()
  refreshHarbor()
  requestAnimationFrame(frame)
}

// Side effect: fit canvas to container (large in dive mode)
function resizeCanvas () {
  var wrap = document.getElementById('canvas-wrap')
  var diving = document.body.classList.contains('diving')
  var wrapW = wrap.clientWidth || window.innerWidth - 32
  var maxW = diving
    ? Math.min(window.innerWidth - 28, Math.max(wrapW, 640))
    : Math.min(960, wrapW)
  var maxH = diving
    ? Math.min(Math.floor(window.innerHeight * 0.78), 780)
    : Math.min(520, Math.floor(window.innerHeight * 0.55))
  canvas.width = Math.max(480, maxW)
  canvas.height = Math.max(diving ? 420 : 340, maxH)
  // CSS size matches backing store so it is not scaled down tiny
  canvas.style.width = canvas.width + 'px'
  canvas.style.height = canvas.height + 'px'
  wrap.style.minHeight = canvas.height + 'px'
}

// Side effect: key down
function onKeyDown (e) {
  if (mode === 'dive' && dive) {
    dive.keys[e.key] = true
    if (e.key === 'e' || e.key === 'E' || e.key === ' ') {
      e.preventDefault()
      requestSurface(dive)
    }
    if (e.key === 'Escape') {
      // abandon: surface with current bag (no drown penalty)
      if (!dive.ended) endDive(dive, 'surface')
    }
  }
  if (e.key === 'Escape' && mode === 'result') {
    closeResult()
  }
}

// Side effect: key up
function onKeyUp (e) {
  if (mode === 'dive' && dive) {
    dive.keys[e.key] = false
  }
}

// Side effect: main rAF loop
function frame (ts) {
  var dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016
  lastTs = ts

  if (mode === 'dive' && dive) {
    if (!dive.ended) {
      stepDive(dive, dt)
    }
    renderDive(ctx, canvas, dive, cam)
    if (dive.ended) {
      // brief pause then show result once
      if (!dive._resultShown) {
        dive._resultShown = true
        setTimeout(function () {
          applyDiveRewards(dive)
          showResult(dive)
        }, 450)
      }
    }
  } else if (mode === 'harbor') {
    drawHarborPreview(ctx, canvas, ts / 1000)
  }

  requestAnimationFrame(frame)
}

// Side effect: idle harbor water animation on canvas
function drawHarborPreview (ctx, canvas, t) {
  var w = canvas.width
  var h = canvas.height
  ctx.clearRect(0, 0, w, h)

  var sky = ctx.createLinearGradient(0, 0, 0, h * 0.45)
  sky.addColorStop(0, '#f2c98a')
  sky.addColorStop(1, '#87c5d6')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, h * 0.45)

  // sun
  ctx.fillStyle = 'rgba(255,220,100,0.85)'
  ctx.beginPath()
  ctx.arc(w * 0.78, h * 0.16, 34, 0, Math.PI * 2)
  ctx.fill()

  // islands
  ctx.fillStyle = '#3d5c3a'
  ctx.beginPath()
  ctx.ellipse(w * 0.2, h * 0.42, 90, 28, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#5a3a28'
  ctx.beginPath()
  ctx.moveTo(w * 0.15, h * 0.4)
  ctx.lineTo(w * 0.2, h * 0.28)
  ctx.lineTo(w * 0.28, h * 0.4)
  ctx.fill()

  // sea
  var sea = ctx.createLinearGradient(0, h * 0.42, 0, h)
  sea.addColorStop(0, '#3db8c9')
  sea.addColorStop(1, '#0a4a5c')
  ctx.fillStyle = sea
  ctx.fillRect(0, h * 0.42, w, h * 0.58)

  // waves
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'
  ctx.lineWidth = 2
  for (var row = 0; row < 5; row++) {
    ctx.beginPath()
    var yy = h * 0.48 + row * 28
    for (var x = 0; x <= w; x += 10) {
      var y = yy + Math.sin(x * 0.03 + t * 2 + row) * 4
      if (x === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
  }

  // boat
  var bx = w * 0.55 + Math.sin(t) * 6
  var by = h * 0.44 + Math.sin(t * 1.5) * 2
  ctx.fillStyle = '#6b3a22'
  ctx.beginPath()
  ctx.moveTo(bx - 50, by)
  ctx.quadraticCurveTo(bx, by + 24, bx + 50, by)
  ctx.lineTo(bx + 44, by - 10)
  ctx.lineTo(bx - 44, by - 10)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = '#4a2c12'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(bx, by - 10)
  ctx.lineTo(bx, by - 60)
  ctx.stroke()
  ctx.fillStyle = '#f4ecd6'
  ctx.beginPath()
  ctx.moveTo(bx + 2, by - 56)
  ctx.lineTo(bx + 34, by - 32)
  ctx.lineTo(bx + 2, by - 20)
  ctx.closePath()
  ctx.fill()

  // title watermark
  ctx.fillStyle = 'rgba(255,255,255,0.12)'
  ctx.font = 'bold 42px Georgia, serif'
  ctx.textAlign = 'center'
  ctx.fillText('Αἰγαῖον', w / 2, h * 0.72)
  ctx.font = '16px Georgia, serif'
  ctx.fillStyle = 'rgba(255,255,255,0.25)'
  ctx.fillText('The sponge beds await', w / 2, h * 0.78)
  ctx.textAlign = 'left'
}

// Side effect: wire harbor buttons
function bindHarborUi () {
  document.getElementById('btn-dive').addEventListener('click', startDive)
  document.getElementById('btn-shop').addEventListener('click', function () {
    panel = 'shop'
    refreshHarbor()
  })
  document.getElementById('btn-train').addEventListener('click', function () {
    panel = 'train'
    refreshHarbor()
  })
  document.getElementById('btn-stats').addEventListener('click', function () {
    panel = 'stats'
    refreshHarbor()
  })
  document.getElementById('btn-back').addEventListener('click', function () {
    panel = 'main'
    refreshHarbor()
  })
  document.getElementById('btn-result-ok').addEventListener('click', closeResult)
  document.getElementById('btn-reset').addEventListener('click', function () {
    if (confirm('Reset all progress? This cannot be undone.')) {
      save = resetSave()
      panel = 'main'
      refreshHarbor()
    }
  })
}

// Side effect: rebuild harbor panels from save
function refreshHarbor () {
  var st = computeDiverStats(save, save.gear)
  var lv = levelFromXp(save.xp)

  document.getElementById('stat-coins').textContent = save.coins + ' δ'
  document.getElementById('stat-level').textContent = 'Lv ' + st.level
  document.getElementById('stat-xp').textContent = st.xpInto + ' / ' + st.xpNeed + ' XP'
  document.getElementById('xp-bar').style.width = Math.min(100, (st.xpInto / st.xpNeed) * 100) + '%'
  document.getElementById('stat-breath').textContent = st.maxBreath.toFixed(1) + 's'
  document.getElementById('stat-speed').textContent = Math.round(st.swimSpeed)
  document.getElementById('stat-carry').textContent = st.carry
  document.getElementById('stat-depth').textContent = Math.round(save.bestDepth) + ' m'

  var mainEl = document.getElementById('panel-main')
  var shopEl = document.getElementById('panel-shop')
  var trainEl = document.getElementById('panel-train')
  var statsEl = document.getElementById('panel-stats')
  var backBtn = document.getElementById('btn-back')

  mainEl.hidden = panel !== 'main'
  shopEl.hidden = panel !== 'shop'
  trainEl.hidden = panel !== 'train'
  statsEl.hidden = panel !== 'stats'
  backBtn.hidden = panel === 'main'

  if (panel === 'shop') renderShop(st)
  if (panel === 'train') renderTrain(st)
  if (panel === 'stats') renderStats(st)
}

// Side effect: fill shop list
function renderShop (st) {
  var root = document.getElementById('shop-list')
  root.innerHTML = ''
  for (var i = 0; i < GEAR_CATALOG.length; i++) {
    var g = GEAR_CATALOG[i]
    var lvl = save.gear[g.id] || 0
    var cost = gearUpgradeCost(g, lvl)
    var card = document.createElement('div')
    card.className = 'card'
    var status = lvl >= g.maxLevel ? 'MAX' : cost + ' δ'
    var can = cost !== null && save.coins >= cost
    card.innerHTML =
      '<div class="card-top">' +
        '<strong>' + g.name + '</strong>' +
        '<span class="tag">Lv ' + lvl + '/' + g.maxLevel + '</span>' +
      '</div>' +
      '<p>' + g.desc + '</p>' +
      '<button class="btn small' + (can ? '' : ' disabled') + '" data-gear="' + g.id + '"' +
        (can ? '' : ' disabled') + '>' +
        (lvl >= g.maxLevel ? 'Mastered' : 'Upgrade — ' + status) +
      '</button>'
    root.appendChild(card)
  }
  root.querySelectorAll('button[data-gear]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      buyGear(btn.getAttribute('data-gear'))
    })
  })
}

// Side effect: purchase gear upgrade
function buyGear (id) {
  var g = getGear(id)
  if (!g) return
  var lvl = save.gear[id] || 0
  var cost = gearUpgradeCost(g, lvl)
  if (cost === null || save.coins < cost) return
  save.coins -= cost
  save.gear[id] = lvl + 1
  writeSave(save)
  refreshHarbor()
}

// Side effect: fill training list
function renderTrain (st) {
  var root = document.getElementById('train-list')
  var tracks = [
    {
      key: 'trainBreath',
      name: 'Apnea Training',
      desc: 'Hold breath longer at the temple baths. +2.2s breath / rank.',
      rank: save.trainBreath
    },
    {
      key: 'trainSpeed',
      name: 'Stroke Drills',
      desc: 'Race the harbor youth. +10 swim speed / rank.',
      rank: save.trainSpeed
    },
    {
      key: 'trainLungs',
      name: 'Lung Recovery',
      desc: 'Breathing patterns with the healer. Faster surface recovery.',
      rank: save.trainLungs
    }
  ]
  root.innerHTML = ''
  for (var i = 0; i < tracks.length; i++) {
    var tr = tracks[i]
    var short = tr.key === 'trainBreath' ? 'breath' : tr.key === 'trainSpeed' ? 'speed' : 'lungs'
    var cost = trainingCost(short, tr.rank)
    var can = save.coins >= cost && tr.rank < 12
    var card = document.createElement('div')
    card.className = 'card'
    card.innerHTML =
      '<div class="card-top">' +
        '<strong>' + tr.name + '</strong>' +
        '<span class="tag">Rank ' + tr.rank + '</span>' +
      '</div>' +
      '<p>' + tr.desc + '</p>' +
      '<button class="btn small" data-train="' + tr.key + '"' +
        (can ? '' : ' disabled') + '>' +
        (tr.rank >= 12 ? 'Peak form' : 'Train — ' + cost + ' δ') +
      '</button>'
    root.appendChild(card)
  }
  root.querySelectorAll('button[data-train]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      buyTraining(btn.getAttribute('data-train'))
    })
  })
}

// Side effect: buy a training rank
function buyTraining (key) {
  var rank = save[key] || 0
  if (rank >= 12) return
  var short = key === 'trainBreath' ? 'breath' : key === 'trainSpeed' ? 'speed' : 'lungs'
  var cost = trainingCost(short, rank)
  if (save.coins < cost) return
  save.coins -= cost
  save[key] = rank + 1
  writeSave(save)
  refreshHarbor()
}

// Side effect: stats panel text
function renderStats (st) {
  var el = document.getElementById('stats-body')
  el.innerHTML =
    '<ul class="stats-list">' +
      '<li><span>Diver level</span><b>' + st.level + '</b></li>' +
      '<li><span>Total XP</span><b>' + save.xp + '</b></li>' +
      '<li><span>Dives completed</span><b>' + save.totalDives + '</b></li>' +
      '<li><span>Items recovered</span><b>' + save.totalLoot + '</b></li>' +
      '<li><span>Best depth</span><b>' + Math.round(save.bestDepth) + ' m</b></li>' +
      '<li><span>Blackouts</span><b>' + save.drownCount + '</b></li>' +
      '<li><span>Max breath</span><b>' + st.maxBreath.toFixed(1) + ' s</b></li>' +
      '<li><span>Swim speed</span><b>' + Math.round(st.swimSpeed) + '</b></li>' +
      '<li><span>Vision range</span><b>' + Math.round(st.vision) + '</b></li>' +
      '<li><span>Knife rank</span><b>' + st.knife + '</b></li>' +
    '</ul>'
}

// Side effect: enter dive mode
function startDive () {
  var st = computeDiverStats(save, save.gear)
  dive = createDive(st, save.gear)
  if (typeof preloadCommonSprites === 'function') preloadCommonSprites()
  mode = 'dive'
  document.getElementById('harbor').hidden = true
  document.getElementById('dive-chrome').hidden = false
  document.body.classList.add('diving')
  // reflow then size canvas to full stage (harbor column is gone)
  requestAnimationFrame(function () {
    resizeCanvas()
  })
}

// Side effect: bank rewards into save
function applyDiveRewards (d) {
  save.coins += d.coinsEarned
  save.xp += d.xpEarned
  save.totalDives += 1
  save.totalLoot += d.bag.length
  if (d.maxDepthThisDive > save.bestDepth) save.bestDepth = d.maxDepthThisDive
  if (d.endReason === 'drown') save.drownCount += 1
  writeSave(save)
}

// Side effect: show end-of-dive modal
function showResult (d) {
  mode = 'result'
  var modal = document.getElementById('result')
  modal.hidden = false
  var title = d.endReason === 'drown' ? 'Blackout in the deep…' : 'Safe on deck!'
  document.getElementById('result-title').textContent = title
  var lines = []
  if (d.endReason === 'drown') {
    lines.push('You blacked out. Half your bag was lost to the sea.')
  } else {
    lines.push('The crew hauls you aboard. Merchants wait at the quay.')
  }
  lines.push('Depth reached: ' + d.maxDepthThisDive.toFixed(0) + ' m')
  lines.push('Loot sold: ' + d.coinsEarned + ' δ')
  lines.push('XP gained: ' + d.xpEarned)

  if (d.bag.length) {
    var counts = {}
    for (var i = 0; i < d.bag.length; i++) {
      counts[d.bag[i]] = (counts[d.bag[i]] || 0) + 1
    }
    var parts = []
    for (var id in counts) {
      var t = getLootType(id)
      parts.push((t ? t.name : id) + ' ×' + counts[id])
    }
    lines.push('Recovered: ' + parts.join(', '))
  } else {
    lines.push('Bag empty — only experience remains.')
  }

  document.getElementById('result-body').innerHTML = lines.map(function (l) {
    return '<p>' + l + '</p>'
  }).join('')
}

// Side effect: close result, back to harbor
function closeResult () {
  document.getElementById('result').hidden = true
  dive = null
  mode = 'harbor'
  panel = 'main'
  document.getElementById('harbor').hidden = false
  document.getElementById('dive-chrome').hidden = true
  document.body.classList.remove('diving')
  canvas.style.width = ''
  canvas.style.height = ''
  refreshHarbor()
  requestAnimationFrame(function () {
    resizeCanvas()
  })
}

document.addEventListener('DOMContentLoaded', init)
