// Clean flat-vector character sprites (SVG → cached Image)
// Art style: simple shapes, readable silhouette, matches jellyfish/loot look

var SPRITE_CACHE = {}
var SPRITE_PENDING = {}

// Pure: 0..1 fitness → skin / hair colors
function spriteSkin (fit) {
  var f = Math.max(0, Math.min(1, fit || 0))
  return {
    skin: lerpHex('#f0d0b0', '#c9956a', f),
    skinDeep: lerpHex('#e0b898', '#a87850', f),
    hair: lerpHex('#5a4030', '#2a1810', f * 0.7),
    hairLite: lerpHex('#7a5840', '#4a3020', f * 0.5),
    cloth: '#c45c26',
    clothLite: '#e07840'
  }
}

// Pure: lerp #rrggbb
function lerpHex (a, b, t) {
  function p (h) {
    return [
      parseInt(h.slice(1, 3), 16),
      parseInt(h.slice(3, 5), 16),
      parseInt(h.slice(5, 7), 16)
    ]
  }
  var A = p(a)
  var B = p(b)
  var r = Math.round(A[0] + (B[0] - A[0]) * t)
  var g = Math.round(A[1] + (B[1] - A[1]) * t)
  var bl = Math.round(A[2] + (B[2] - A[2]) * t)
  return '#' + [r, g, bl].map(function (n) {
    var s = n.toString(16)
    return s.length < 2 ? '0' + s : s
  }).join('')
}

// Pure: build diver SVG facing +x (head right). Kick -1..1 for leg offset.
// Fitness changes SHAPE (athlete vs soft), not just “bigger + tanner”.
// opts: { fit, fins, mask, lens, kick, knifeDrawn }
function buildDiverSvg (opts) {
  var o = opts || {}
  var fit = Math.max(0, Math.min(1, o.fit || 0))
  var kick = o.kick || 0
  var c = spriteSkin(fit)
  var knifeDrawn = !!o.knifeDrawn

  // —— athletic metrics (low fit = soft, high fit = free-diver athlete) ——
  // shoulder depth (lateral half-width near head), waist (near hips), length
  var shoulder = 5.0 + fit * 3.8          // broader shoulders
  var waist = 6.4 - fit * 2.2             // lean waist when fit (not fatter)
  var torsoLen = 11.5                     // keep overall size stable
  var thigh = 2.4 + fit * 3.6             // thick athletic thighs
  var calf = 1.9 + fit * 1.4              // calves grow, still taper under thigh
  var armUpper = 2.2 + fit * 2.4          // delts / upper arm
  var armFore = 1.9 + fit * 0.9
  var headR = 7.0 + fit * 0.12            // head stays similar
  var hipCloth = 7.0 - fit * 1.2          // tighter wrap when lean

  // flutter kick offsets
  var k1 = kick * 5
  var k2 = -kick * 5
  var knee1 = -3.5 + k1 * 0.35
  var knee2 = 3.5 + k2 * 0.35
  var ankle1 = -5.5 + k1
  var ankle2 = 5.5 + k2
  var ankleX = -34
  var hipX = -6
  var finLen = o.fins > 0 ? 20 + o.fins * 2.5 : 0
  var finCol = o.fins >= 4 ? '#0e8a7a' : o.fins >= 2 ? '#1a6b6b' : '#1a4050'

  // muscle line opacity
  var def = Math.max(0, (fit - 0.2) / 0.8) // 0 at low, 1 at max
  var defA = (0.12 + def * 0.28).toFixed(2)

  var s = []
  s.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-56 -30 112 60" width="224" height="120">')

  if (o.lens > 0) {
    s.push('<circle cx="10" cy="0" r="' + (20 + o.lens * 2) + '" fill="#ffdc78" fill-opacity="0.18"/>')
    s.push('<circle cx="12" cy="0" r="' + (10 + o.lens) + '" fill="#ffe9a0" fill-opacity="0.22"/>')
  }

  // —— LEGS: thigh bulge → calf taper (athlete), even sticks (novice) ——
  // filled tapered limbs via dual strokes (outer skin + inner shade)
  function legPath (kneeY, ankleY, sideSign) {
    var th = thigh
    var cf = calf
    // thigh (hip → mid)
    s.push('<path d="M' + hipX + ' 0 Q-16 ' + kneeY + ' -22 ' + (kneeY * 0.9) +
      '" stroke="' + c.skin + '" stroke-width="' + th + '" stroke-linecap="round" fill="none"/>')
    // calf (mid → ankle), thinner taper
    s.push('<path d="M-21 ' + (kneeY * 0.75) + ' Q-28 ' + (ankleY * 0.7) + ' ' + ankleX + ' ' + ankleY +
      '" stroke="' + c.skin + '" stroke-width="' + cf + '" stroke-linecap="round" fill="none"/>')
    // quad sweep
    if (fit > 0.22) {
      s.push('<path d="M' + (hipX - 1) + ' ' + (sideSign * 1.1) + ' Q-15 ' + (kneeY + sideSign * 0.9) +
        ' -21 ' + (kneeY * 0.65) + '" stroke="' + c.skinDeep + '" stroke-width="' +
        (1.4 + fit * 1.2) + '" stroke-opacity="' + defA + '" stroke-linecap="round" fill="none"/>')
    }
    // thigh mass + calf head when athletic
    if (fit > 0.35) {
      s.push('<ellipse cx="-14" cy="' + (kneeY * 0.45) + '" rx="' + (2.5 + fit * 1.8) +
        '" ry="' + (2 + fit) + '" fill="' + c.skinDeep + '" fill-opacity="' + (0.12 + fit * 0.14) + '"/>')
    }
    if (fit > 0.5) {
      s.push('<ellipse cx="-27" cy="' + (ankleY * 0.5 + kneeY * 0.25) + '" rx="' + (2.4 + fit * 0.8) +
        '" ry="' + (1.8 + fit * 0.6) + '" fill="' + c.skinDeep + '" fill-opacity="' + (0.14 + fit * 0.12) + '"/>')
    }
  }

  legPath(knee1, ankle1, -1)
  legPath(knee2, ankle2, 1)

  // feet / fins
  if (o.fins > 0) {
    s.push(finPath(ankleX, ankle1, finLen, 5.5 + o.fins * 0.4).replace('<path ', '<path fill="' + finCol + '" '))
    s.push(finPath(ankleX, ankle2, finLen, 5.5 + o.fins * 0.4).replace('<path ', '<path fill="' + finCol + '" '))
    if (o.fins >= 3) {
      s.push('<circle cx="' + (ankleX - finLen + 4) + '" cy="' + ankle1 + '" r="1.4" fill="#c9a227"/>')
      s.push('<circle cx="' + (ankleX - finLen + 4) + '" cy="' + ankle2 + '" r="1.4" fill="#c9a227"/>')
    }
    s.push('<ellipse cx="' + ankleX + '" cy="' + ankle1 + '" rx="4" ry="3.2" fill="#2a2018"/>')
    s.push('<ellipse cx="' + ankleX + '" cy="' + ankle2 + '" rx="4" ry="3.2" fill="#2a2018"/>')
  } else {
    s.push('<ellipse cx="' + (ankleX - 1) + '" cy="' + ankle1 + '" rx="4.5" ry="2.8" fill="' + c.skin + '"/>')
    s.push('<ellipse cx="' + (ankleX - 1) + '" cy="' + ankle2 + '" rx="4.5" ry="2.8" fill="' + c.skin + '"/>')
    s.push('<path d="M' + (ankleX - 3) + ' ' + (ankle1 - 2) + ' Q' + ankleX + ' ' + ankle1 + ' ' +
      (ankleX - 3) + ' ' + (ankle1 + 2) + '" stroke="#5a3a22" stroke-width="1.2" fill="none"/>')
    s.push('<path d="M' + (ankleX - 3) + ' ' + (ankle2 - 2) + ' Q' + ankleX + ' ' + ankle2 + ' ' +
      (ankleX - 3) + ' ' + (ankle2 + 2) + '" stroke="#5a3a22" stroke-width="1.2" fill="none"/>')
  }

  // —— TORSO: V-taper athlete vs soft oval novice ——
  // Built as a single filled path: wide at shoulders (near +x), narrow at hips (near -x)
  var shX = torsoLen * 0.45
  var midX = 0
  var hipTx = -torsoLen * 0.75
  // soft: more equal shoulder/waist; fit: big shoulder, tight waist
  var sh = shoulder
  var wa = waist
  // top edge (back) and bottom edge (belly) of profile
  s.push('<path d="' +
    'M' + hipTx + ',' + (-wa * 0.55) +
    ' C' + midX + ',' + (-sh * 0.75) + ' ' + (shX - 2) + ',' + (-sh) + ' ' + shX + ',' + (-sh * 0.85) +
    ' L' + (shX + 2) + ',0' +
    ' L' + shX + ',' + (sh * 0.85) +
    ' C' + (shX - 2) + ',' + sh + ' ' + midX + ',' + (sh * 0.7) + ' ' + hipTx + ',' + (wa * 0.55) +
    ' C' + (hipTx - 1) + ',0 ' + (hipTx - 1) + ',0 ' + hipTx + ',' + (-wa * 0.55) +
    'Z" fill="' + c.skin + '"/>')

  // soft belly only when UNFIT (fit removes the soft gut)
  if (fit < 0.45) {
    var belly = (0.45 - fit) * 4.5
    s.push('<ellipse cx="' + (midX - 1) + '" cy="1.5" rx="' + (5 + belly * 0.3) +
      '" ry="' + (3.5 + belly) + '" fill="' + c.skinDeep + '" fill-opacity="0.28"/>')
  }

  // powerful pec / chest shelf when fit (upper torso toward head)
  if (fit > 0.25) {
    s.push('<ellipse cx="' + (shX - 1) + '" cy="-1.2" rx="' + (3.5 + fit * 2) +
      '" ry="' + (2.8 + fit * 1.8) + '" fill="' + c.skinDeep + '" fill-opacity="' + (0.12 + fit * 0.18) + '"/>')
    s.push('<ellipse cx="' + (shX - 1) + '" cy="1.2" rx="' + (3.2 + fit * 1.6) +
      '" ry="' + (2.4 + fit * 1.4) + '" fill="' + c.skinDeep + '" fill-opacity="' + (0.1 + fit * 0.14) + '"/>')
  }

  // lat / side contour line
  if (fit > 0.35) {
    s.push('<path d="M' + (shX - 1) + ' ' + (-sh * 0.5) + ' Q' + midX + ' ' + (-wa * 0.2) + ' ' +
      hipTx + ' ' + (-wa * 0.2) + '" stroke="' + c.skinDeep + '" stroke-width="1.2" stroke-opacity="' +
      defA + '" fill="none" stroke-linecap="round"/>')
  }

  // abs (only high fitness — lean midsection)
  if (fit > 0.5) {
    var absOp = (0.1 + (fit - 0.5) * 0.35).toFixed(2)
    for (var ai = 0; ai < 3; ai++) {
      var ax = midX - 1 - ai * 2.2
      s.push('<ellipse cx="' + ax + '" cy="-1.6" rx="1.8" ry="1.1" fill="none" stroke="' +
        c.skinDeep + '" stroke-width="0.9" stroke-opacity="' + absOp + '"/>')
      s.push('<ellipse cx="' + ax + '" cy="1.6" rx="1.8" ry="1.1" fill="none" stroke="' +
        c.skinDeep + '" stroke-width="0.9" stroke-opacity="' + absOp + '"/>')
    }
  }

  // deltoid cap at shoulder (near head)
  s.push('<ellipse cx="' + (shX + 1) + '" cy="0" rx="' + (3.2 + fit * 2.2) +
    '" ry="' + (4.2 + fit * 2.5) + '" fill="' + c.skin + '"/>')
  if (fit > 0.4) {
    s.push('<path d="M' + shX + ' ' + (-sh * 0.4) + ' Q' + (shX + 3) + ' 0 ' + shX + ' ' +
      (sh * 0.4) + '" stroke="' + c.skinDeep + '" stroke-width="1.4" stroke-opacity="' +
      defA + '" fill="none"/>')
  }

  // terracotta perizoma — tighter on athletes
  s.push('<ellipse cx="' + (hipTx + 1) + '" cy="0" rx="' + (hipCloth * 0.55) +
    '" ry="' + hipCloth + '" fill="' + c.cloth + '"/>')
  s.push('<ellipse cx="' + (hipTx + 2) + '" cy="-1.5" rx="' + (hipCloth * 0.3) +
    '" ry="' + (hipCloth * 0.55) + '" fill="' + c.clothLite + '" fill-opacity="0.8"/>')

  // —— ARMS: thick upper arm, thinner forearm when fit ——
  var handX = knifeDrawn ? 26 : 21.5
  var handY = knifeDrawn ? 7 : 6
  // upper arm
  s.push('<path d="M' + (shX + 2) + ' 3.5 Q14 7 17 6.2" stroke="' + c.skin +
    '" stroke-width="' + armUpper + '" stroke-linecap="round" fill="none"/>')
  s.push('<path d="M' + (shX + 2) + ' -3.5 Q14 -6 17 -5" stroke="' + c.skin +
    '" stroke-width="' + armUpper + '" stroke-linecap="round" fill="none"/>')
  // forearm
  s.push('<path d="M17 6.2 Q20 7.2 ' + handX + ' ' + handY + '" stroke="' + c.skin +
    '" stroke-width="' + armFore + '" stroke-linecap="round" fill="none"/>')
  s.push('<path d="M17 -5 Q19 -5.5 20.5 -5" stroke="' + c.skin +
    '" stroke-width="' + armFore + '" stroke-linecap="round" fill="none"/>')
  s.push('<ellipse cx="' + handX + '" cy="' + handY + '" rx="2.6" ry="2" fill="' + c.skin + '"/>')
  s.push('<ellipse cx="20.5" cy="-5" rx="2.6" ry="2" fill="' + c.skin + '"/>')
  // bicep hint
  if (fit > 0.4) {
    s.push('<ellipse cx="13" cy="5.5" rx="' + (1.8 + fit) + '" ry="' + (1.4 + fit * 0.6) +
      '" fill="' + c.skinDeep + '" fill-opacity="' + (0.15 + fit * 0.15) + '"/>')
  }

  // bronze knife — only when auto-deployed
  if (knifeDrawn) {
    var tipX = handX + 14
    s.push('<rect x="' + (handX - 1) + '" y="' + (handY - 1.6) + '" width="5" height="3.2" rx="0.5" fill="#6b3a18"/>')
    s.push('<rect x="' + (handX + 3.5) + '" y="' + (handY - 2.4) + '" width="2.2" height="4.8" fill="#c9a227"/>')
    s.push('<polygon points="' + (handX + 5.5) + ',' + handY + ' ' + tipX + ',' + (handY - 3) + ' ' +
      (tipX + 2) + ',' + handY + ' ' + tipX + ',' + (handY + 3) +
      '" fill="#e8d49a" stroke="#a89050" stroke-width="0.5"/>')
  }

  // —— HEAD ——
  s.push('<ellipse cx="13" cy="0" rx="3.2" ry="4.2" fill="' + c.skin + '"/>')
  s.push('<circle cx="19" cy="0" r="' + headR + '" fill="' + c.skin + '"/>')
  s.push('<ellipse cx="21.5" cy="1" rx="3.6" ry="4" fill="' + c.skin + '"/>')
  // stronger jaw when fit
  if (fit > 0.4) {
    s.push('<path d="M20 3.5 Q22 5.2 24.5 3" stroke="' + c.skinDeep + '" stroke-width="1.3" stroke-opacity="' +
      (0.2 + fit * 0.25) + '" fill="none"/>')
  }
  s.push('<path d="M24.5,-1 L27.5,0.6 L24.2,1.5Z" fill="' + c.skinDeep + '"/>')
  s.push('<ellipse cx="15.5" cy="2.5" rx="1.8" ry="2.4" fill="' + c.skinDeep + '"/>')
  s.push('<path d="M23.5,2.8 Q25,3.6 26.2,2.6" stroke="#a06050" stroke-width="0.9" fill="none" stroke-linecap="round"/>')

  // hair
  s.push('<ellipse cx="17" cy="-5.5" rx="7.5" ry="5" fill="' + c.hair + '"/>')
  s.push('<path d="M12,-2 Q14,-9 20,-9.5 Q25,-9 25,-3 Q23,-7 18,-7.2 Q13.5,-6.5 12,-2Z" fill="' + c.hair + '"/>')
  s.push('<ellipse cx="13.5" cy="-1" rx="2.8" ry="3.2" fill="' + c.hair + '"/>')
  s.push('<circle cx="16" cy="-8.5" r="' + (1.9 + fit * 0.5) + '" fill="' + c.hairLite + '"/>')
  s.push('<circle cx="20.5" cy="-8" r="' + (1.6 + fit * 0.4) + '" fill="' + c.hair + '"/>')
  if (fit > 0.5) {
    s.push('<circle cx="18.5" cy="-10" r="1.8" fill="' + c.hair + '"/>')
  }

  // face: mask or eye
  if (o.mask > 0) {
    s.push('<ellipse cx="23.5" cy="0" rx="5" ry="5.5" fill="#2a323c"/>')
    s.push('<ellipse cx="24.5" cy="-1.6" rx="2.3" ry="1.8" fill="#9ad4e8" fill-opacity="0.55"/>')
    s.push('<ellipse cx="24.5" cy="1.7" rx="2.3" ry="1.8" fill="#9ad4e8" fill-opacity="0.55"/>')
    s.push('<circle cx="23.5" cy="-2" r="0.7" fill="#fff" fill-opacity="0.4"/>')
    s.push('<path d="M15,-5 Q12.5,0 15,5" stroke="#1a2028" stroke-width="2" fill="none"/>')
  } else {
    s.push('<ellipse cx="24" cy="-1.2" rx="2.2" ry="1.7" fill="#fff8f0"/>')
    s.push('<circle cx="24.4" cy="-1.2" r="1.15" fill="#3d6a58"/>')
    s.push('<circle cx="24.6" cy="-1.2" r="0.55" fill="#111"/>')
    s.push('<circle cx="25" cy="-1.5" r="0.3" fill="#fff" fill-opacity="0.8"/>')
    s.push('<path d="M22,-3.2 Q24.5,-4 26.5,-2.5" stroke="' + c.hair +
      '" stroke-width="1.2" fill="none" stroke-linecap="round"/>')
  }

  s.push('<circle cx="29" cy="-3.5" r="1.4" fill="#c8f0ff" fill-opacity="0.5"/>')
  s.push('<circle cx="32" cy="-5.5" r="1" fill="#c8f0ff" fill-opacity="0.35"/>')

  s.push('</svg>')
  return s.join('')
}

// Pure: fin leaf path at ankle
function finPath (ax, ay, len, w) {
  return '<path d="M' + ax + ',' + ay +
    ' Q' + (ax - len * 0.35) + ',' + (ay - w) +
    ' ' + (ax - len) + ',' + (ay - w * 0.3) +
    ' L' + (ax - len * 0.9) + ',' + ay +
    ' L' + (ax - len) + ',' + (ay + w * 0.3) +
    ' Q' + (ax - len * 0.35) + ',' + (ay + w) +
    ' ' + ax + ',' + ay + 'Z"/>'
}

// Pure: Poseidon SVG — upright diesel god, optional thrust
function buildPoseidonSvg (opts) {
  var o = opts || {}
  var awake = o.awake
  var thrust = o.thrust || 0
  var face = o.facing >= 0 ? 1 : -1
  // trident held to the side he faces (in local +x after flip)
  var tReach = 48 + thrust

  var svg = []
  svg.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-70 -90 140 170" width="220" height="260">')
  if (awake) {
    svg.push('<defs><radialGradient id="paura" cx="50%" cy="45%" r="50%">')
    svg.push('<stop offset="0%" stop-color="#1e7890" stop-opacity="0.4"/>')
    svg.push('<stop offset="100%" stop-color="#0a2838" stop-opacity="0"/>')
    svg.push('</radialGradient></defs>')
    svg.push('<circle cx="0" cy="0" r="65" fill="url(#paura)"/>')
  }
  svg.push('<g transform="scale(' + face + ',1)">')

  // legs
  svg.push('<path d="M-10 20 L-16 55" stroke="#c9956a" stroke-width="10" stroke-linecap="round"/>')
  svg.push('<path d="M10 20 L16 55" stroke="#c9956a" stroke-width="10" stroke-linecap="round"/>')
  svg.push('<ellipse cx="-16" cy="58" rx="9" ry="4" fill="#a87848"/>')
  svg.push('<ellipse cx="16" cy="58" rx="9" ry="4" fill="#a87848"/>')

  // cloth
  svg.push('<path d="M-24 6 Q0 32 24 6 L20 24 Q0 44 -20 24Z" fill="#0d4f63"/>')
  svg.push('<path d="M-14 8 Q2 26 16 10 L12 20 Q0 32 -8 18Z" fill="#1a7a8c"/>')
  svg.push('<path d="M-22 10 Q0 30 22 10" stroke="#c9a227" stroke-width="2" fill="none"/>')

  // torso — clean muscular wedge
  svg.push('<path d="M-28 -10 Q-30 -32 -16 -40 L16 -40 Q30 -32 28 -8 L20 18 Q0 26 -20 18Z" fill="#d4a070"/>')
  svg.push('<path d="M-20 -30 Q0 -34 20 -30 L16 -8 Q0 -4 -16 -8Z" fill="#e0b888" opacity="0.5"/>')
  // pec line + abs (minimal)
  svg.push('<path d="M0 -32 L0 6" stroke="#8a6040" stroke-width="1.2" opacity="0.35"/>')
  svg.push('<ellipse cx="-6" cy="0" rx="6" ry="3" fill="none" stroke="#8a6040" stroke-width="1" opacity="0.3"/>')
  svg.push('<ellipse cx="6" cy="0" rx="6" ry="3" fill="none" stroke="#8a6040" stroke-width="1" opacity="0.3"/>')
  svg.push('<ellipse cx="-6" cy="8" rx="6" ry="3" fill="none" stroke="#8a6040" stroke-width="1" opacity="0.3"/>')
  svg.push('<ellipse cx="6" cy="8" rx="6" ry="3" fill="none" stroke="#8a6040" stroke-width="1" opacity="0.3"/>')

  // shoulders
  svg.push('<ellipse cx="-26" cy="-28" rx="11" ry="9" fill="#d4a070"/>')
  svg.push('<ellipse cx="26" cy="-28" rx="11" ry="9" fill="#d4a070"/>')

  // rear arm
  svg.push('<path d="M-24 -24 Q-40 -10 -34 12" stroke="#c9956a" stroke-width="9" stroke-linecap="round" fill="none"/>')
  svg.push('<circle cx="-34" cy="14" r="6" fill="#c9956a"/>')

  // front arm holds trident — drawn after head in local, trident separate
  svg.push('<path d="M24 -24 Q36 -6 32 8" stroke="#c9956a" stroke-width="9" stroke-linecap="round" fill="none"/>')

  // neck + head
  svg.push('<rect x="-9" y="-52" width="18" height="16" rx="4" fill="#d4a070"/>')
  svg.push('<circle cx="0" cy="-58" r="15" fill="#d4a878"/>')

  // beard — single clean shape
  svg.push('<path d="M-13 -50 Q-16 -30 -8 -22 Q0 -16 8 -22 Q16 -30 13 -50Z" fill="#e4dcd0"/>')
  svg.push('<ellipse cx="-6" cy="-28" rx="4" ry="5" fill="#d4ccc0"/>')
  svg.push('<ellipse cx="6" cy="-28" rx="4" ry="5" fill="#d4ccc0"/>')
  svg.push('<ellipse cx="0" cy="-24" rx="5" ry="4" fill="#d4ccc0"/>')

  // hair mane — simple
  svg.push('<ellipse cx="0" cy="-66" rx="16" ry="12" fill="#ebe4d8"/>')
  svg.push('<circle cx="-12" cy="-68" r="6" fill="#ebe4d8"/>')
  svg.push('<circle cx="12" cy="-68" r="6" fill="#ebe4d8"/>')
  svg.push('<circle cx="0" cy="-74" r="5" fill="#ebe4d8"/>')

  // crown
  svg.push('<path d="M-12 -70 L-9 -82 L-4 -72 L0 -86 L4 -72 L9 -82 L12 -70Z" fill="#c9a227"/>')
  svg.push('<circle cx="0" cy="-84" r="2.5" fill="#1a7a8c"/>')

  // face
  svg.push('<circle cx="-5" cy="-58" r="2.3" fill="' + (awake ? '#1a4060' : '#4a4038') + '"/>')
  svg.push('<circle cx="5" cy="-58" r="2.3" fill="' + (awake ? '#1a4060' : '#4a4038') + '"/>')
  if (awake) {
    svg.push('<circle cx="-5" cy="-58" r="1" fill="#7ec8e3"/>')
    svg.push('<circle cx="5" cy="-58" r="1" fill="#7ec8e3"/>')
  }
  svg.push('<path d="M-8 -62 L-2 -60 M8 -62 L2 -60" stroke="#6a5040" stroke-width="2" stroke-linecap="round"/>')

  // trident in local space (pointing roughly right / attack angle simplified)
  var gripX = 30
  var gripY = 4 - Math.min(0, thrust) * 0.2
  var tipX = gripX + tReach * 0.85
  var tipY = gripY - 8 - Math.max(0, thrust) * 0.05
  svg.push(tridentSvgGroup(gripX, gripY, tipX, tipY, o.attack === 'thrust'))
  svg.push('<circle cx="' + gripX + '" cy="' + gripY + '" r="6" fill="#c9956a"/>')

  svg.push('</g></svg>')
  return svg.join('')
}

// Pure: trident line from grip to tip
function tridentSvgGroup (gx, gy, tx, ty, thrusting) {
  var dx = tx - gx
  var dy = ty - gy
  var len = Math.sqrt(dx * dx + dy * dy) || 1
  var px = -dy / len
  var py = dx / len
  var parts = []
  if (thrusting) {
    parts.push('<line x1="' + gx + '" y1="' + gy + '" x2="' + tx + '" y2="' + ty + '" stroke="#7ec8e3" stroke-width="8" stroke-opacity="0.3" stroke-linecap="round"/>')
  }
  parts.push('<line x1="' + gx + '" y1="' + gy + '" x2="' + tx + '" y2="' + ty + '" stroke="#8b5a2b" stroke-width="4.5" stroke-linecap="round"/>')
  parts.push('<line x1="' + gx + '" y1="' + gy + '" x2="' + (gx + dx * 0.2) + '" y2="' + (gy + dy * 0.2) + '" stroke="#c9a227" stroke-width="2"/>')
  // prongs
  var bx = tx - dx / len * 8
  var by = ty - dy / len * 8
  for (var s = -1; s <= 1; s++) {
    var sx = bx + px * 8 * s
    var sy = by + py * 8 * s
    var ex = sx + dx / len * 14 + px * s * 2
    var ey = sy + dy / len * 14 + py * s * 2
    parts.push('<line x1="' + bx + '" y1="' + by + '" x2="' + sx + '" y2="' + sy + '" stroke="#e8d49a" stroke-width="2.5"/>')
    parts.push('<line x1="' + sx + '" y1="' + sy + '" x2="' + ex + '" y2="' + ey + '" stroke="#e8d49a" stroke-width="2.5" stroke-linecap="round"/>')
    parts.push('<circle cx="' + ex + '" cy="' + ey + '" r="2" fill="#c9a227"/>')
  }
  parts.push('<polygon points="' +
    (tx + dx / len * 6) + ',' + (ty + dy / len * 6) + ' ' +
    (tx + px * 3) + ',' + (ty + py * 3) + ' ' +
    (tx - px * 3) + ',' + (ty - py * 3) +
    '" fill="#c9a227"/>')
  return parts.join('')
}

// Pure: enemy SVG by kind
function buildEnemySvg (kind, opts) {
  var o = opts || {}
  if (kind === 'jellyfish') return buildJellySvg()
  if (kind === 'eel') return buildEelSvg(false)
  if (kind === 'moray') return buildEelSvg(true)
  if (kind === 'shark') return buildSharkSvg(o.variant === 'abyss')
  if (kind === 'squid') return buildSquidSvg()
  if (kind === 'urchin') return buildUrchinSvg()
  if (kind === 'ketos') return buildKetosSvg()
  return buildEelSvg(false)
}

function buildJellySvg () {
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-20 -16 40 48" width="80" height="96">' +
    '<path d="M-14 0 A14 14 0 0 1 14 0 L10 4 Q0 8 -10 4Z" fill="#e0a0e0" fill-opacity="0.75"/>' +
    '<ellipse cx="0" cy="2" rx="11" ry="5" fill="#c878d0" fill-opacity="0.45"/>' +
    '<path d="M-8 4 Q-10 20 -6 28" stroke="#f0b4ff" stroke-width="1.5" fill="none" stroke-opacity="0.7"/>' +
    '<path d="M-3 5 Q-2 22 0 30" stroke="#f0b4ff" stroke-width="1.5" fill="none" stroke-opacity="0.7"/>' +
    '<path d="M3 5 Q4 22 2 29" stroke="#f0b4ff" stroke-width="1.5" fill="none" stroke-opacity="0.7"/>' +
    '<path d="M8 4 Q10 20 7 27" stroke="#f0b4ff" stroke-width="1.5" fill="none" stroke-opacity="0.7"/>' +
    '</svg>'
}

function buildEelSvg (moray) {
  var body = moray ? '#5a2850' : '#2d5a3a'
  var eye = moray ? '#e74c3c' : '#c0392b'
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-24 -10 48 20" width="96" height="40">' +
    '<path d="M-18 0 Q-6 -6 4 0 Q12 4 18 0" stroke="' + body + '" stroke-width="' + (moray ? 8 : 6) + '" fill="none" stroke-linecap="round"/>' +
    '<circle cx="16" cy="0" r="' + (moray ? 3.5 : 2.5) + '" fill="' + eye + '"/>' +
    (moray ? '<path d="M14 -3 L20 -1 M14 3 L20 1" stroke="#eee" stroke-width="1"/>' : '') +
    '</svg>'
}

function buildSharkSvg (abyss) {
  var fill = abyss ? '#1a2230' : '#5a6a75'
  var eye = abyss ? '#c0392b' : '#111'
  var w = abyss ? 36 : 28
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-40 -24 80 48" width="120" height="72">' +
    '<ellipse cx="0" cy="0" rx="' + w + '" ry="' + (abyss ? 12 : 9) + '" fill="' + fill + '"/>' +
    '<polygon points="6,-8 0,-22 -8,-8" fill="' + fill + '"/>' +
    '<polygon points="' + (-w + 2) + ',0 ' + (-w - 12) + ',6 ' + (-w + 2) + ',4" fill="' + fill + '"/>' +
    '<circle cx="' + (w * 0.5) + '" cy="-2" r="' + (abyss ? 2.5 : 2) + '" fill="' + eye + '"/>' +
    '</svg>'
}

function buildSquidSvg () {
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-30 -14 60 36" width="100" height="60">' +
    '<ellipse cx="2" cy="0" rx="14" ry="10" fill="#4a2060"/>' +
    '<path d="M-8 4 Q-18 10 -26 6" stroke="#3a1850" stroke-width="2.5" fill="none"/>' +
    '<path d="M-8 2 Q-20 0 -28 -2" stroke="#3a1850" stroke-width="2.5" fill="none"/>' +
    '<path d="M-8 6 Q-18 14 -24 12" stroke="#3a1850" stroke-width="2.5" fill="none"/>' +
    '<circle cx="10" cy="-2" r="3" fill="#e8c86a"/>' +
    '</svg>'
}

function buildUrchinSvg () {
  var spikes = ''
  for (var i = 0; i < 10; i++) {
    var a = (i / 10) * Math.PI * 2
    spikes += '<line x1="0" y1="0" x2="' + (Math.cos(a) * 14).toFixed(1) + '" y2="' + (Math.sin(a) * 14).toFixed(1) + '" stroke="#6b3080" stroke-width="2"/>'
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-16 -16 32 32" width="64" height="64">' +
    spikes +
    '<circle cx="0" cy="0" r="6" fill="#4a2060"/>' +
    '</svg>'
}

function buildKetosSvg () {
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-90 -30 140 60" width="200" height="86">' +
    '<ellipse cx="0" cy="0" rx="40" ry="16" fill="#1a3a4a"/>' +
    '<ellipse cx="-40" cy="4" rx="16" ry="11" fill="#0d2833"/>' +
    '<ellipse cx="-62" cy="2" rx="14" ry="10" fill="#0d2833"/>' +
    '<ellipse cx="-82" cy="0" rx="12" ry="8" fill="#0d2833"/>' +
    '<circle cx="28" cy="-4" r="4" fill="#c9a227"/>' +
    '<polygon points="30,4 48,8 30,12" fill="#8b0000"/>' +
    '</svg>'
}

// Side effect: ensure SVG image is cached; returns Image or null if still loading
function getSpriteImage (key, svgString) {
  if (SPRITE_CACHE[key]) return SPRITE_CACHE[key]
  if (SPRITE_PENDING[key]) return null
  SPRITE_PENDING[key] = true
  var img = new Image()
  img.onload = function () {
    SPRITE_CACHE[key] = img
    delete SPRITE_PENDING[key]
  }
  img.onerror = function () {
    delete SPRITE_PENDING[key]
  }
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgString)
  return null
}

// Pure: cache key for diver options
function diverSpriteKey (opts) {
  var o = opts || {}
  return [
    'diver',
    Math.round((o.fit || 0) * 10),
    o.fins | 0, o.mask | 0, o.lens | 0,
    o.knifeDrawn ? 1 : 0,
    Math.round((o.kick || 0) * 3)
  ].join('_')
}

// Side effect: draw diver sprite at world screen pos, rotated by angle
function drawDiverSprite (ctx, x, y, dive, t) {
  var player = dive.player
  var gear = dive.gear || {}
  var st = dive.stats || {}
  var kick = Math.sin(player.kickPhase || t * 8)
  // knife pops out only when cutting kelp or fending off eels
  var knifeDrawn = !!(st.knife > 0 && (
    (player.knifeFlash && player.knifeFlash > 0) ||
    (dive.entangled > 0.05)
  ))
  var opts = {
    fit: st.fitness || 0,
    fins: gear.fins || 0,
    mask: gear.mask || 0,
    lens: gear.lens || 0,
    kick: kick,
    knifeDrawn: knifeDrawn
  }
  var key = diverSpriteKey(opts)
  var img = getSpriteImage(key, buildDiverSvg(opts))
  var scale = 1.15
  var w = 100 * scale
  var h = 56 * scale

  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(player.angle || 0)
  if (player.invuln > 0 && Math.floor(t * 12) % 2 === 0) {
    ctx.globalAlpha = 0.45
  }
  if (img) {
    // anchor near torso center of the SVG viewBox
    ctx.drawImage(img, -w * 0.42, -h / 2, w, h)
  } else {
    // fallback while loading: simple clean capsule
    drawDiverFallback(ctx, opts)
  }
  ctx.restore()
}

// Side effect: tiny fallback if SVG not ready
function drawDiverFallback (ctx, opts) {
  var c = spriteSkin(opts.fit || 0)
  ctx.fillStyle = c.skin
  ctx.beginPath()
  ctx.ellipse(0, 0, 14, 7, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(12, 0, 6, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = c.hair
  ctx.beginPath()
  ctx.ellipse(10, -3, 5, 4, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = c.cloth
  ctx.beginPath()
  ctx.ellipse(-6, 0, 5, 7, 0, 0, Math.PI * 2)
  ctx.fill()
}

// Side effect: draw Poseidon sprite
function drawPoseidonSprite (ctx, x, y, h, t) {
  var bob = Math.sin((h.phase || t) * 1.4) * 3
  var opts = {
    awake: h.awake,
    facing: h.facing || -1,
    thrust: h.thrust || 0,
    attack: h.attack || 'idle'
  }
  var key = 'poseidon_' + (opts.awake ? 1 : 0) + '_' + (opts.facing > 0 ? 1 : 0) + '_' +
    Math.round((opts.thrust || 0) / 10) + '_' + opts.attack
  var img = getSpriteImage(key, buildPoseidonSvg(opts))
  var w = 110
  var hgt = 130

  ctx.save()
  ctx.translate(x, y + bob)
  if (img) {
    ctx.drawImage(img, -w / 2, -hgt * 0.55, w, hgt)
  } else {
    ctx.fillStyle = '#d4a070'
    ctx.beginPath()
    ctx.arc(0, -20, 20, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#0d4f63'
    ctx.fillRect(-16, 0, 32, 30)
  }
  ctx.restore()
}

// Side effect: draw enemy from SVG sprite
function drawEnemySprite (ctx, x, y, h, t) {
  var kind = h.kind
  var variant = h.variant || ''
  var face = 1
  if (h.vx != null) face = h.vx >= 0 ? 1 : -1
  if (kind === 'jellyfish' || kind === 'urchin') face = 1

  var key = 'enemy_' + kind + '_' + variant
  var img = getSpriteImage(key, buildEnemySvg(kind, { variant: variant }))

  var sizes = {
    jellyfish: [40, 48],
    eel: [48, 20],
    moray: [56, 24],
    shark: [70, 42],
    squid: [50, 30],
    urchin: [32, 32],
    ketos: [100, 43]
  }
  var sz = sizes[kind] || [40, 40]
  if (variant === 'abyss') sz = [80, 48]
  if (kind === 'ketos' && h.r) {
    var kscale = h.r / 40
    sz = [100 * kscale, 43 * kscale]
  }

  ctx.save()
  ctx.translate(x, y)
  if (kind === 'jellyfish') {
    ctx.translate(0, Math.sin(t * 1.5 + (h.phase || 0)) * 3)
  }
  if (face < 0) ctx.scale(-1, 1)
  if (img) {
    ctx.drawImage(img, -sz[0] / 2, -sz[1] / 2, sz[0], sz[1])
  }
  ctx.restore()
}

// Side effect: warm the cache with common variants (call on dive start)
function preloadCommonSprites () {
  var fits = [0, 0.3, 0.6, 1]
  for (var i = 0; i < fits.length; i++) {
    getSpriteImage(diverSpriteKey({ fit: fits[i], kick: 0 }), buildDiverSvg({ fit: fits[i], kick: 0 }))
    getSpriteImage(diverSpriteKey({ fit: fits[i], fins: 2, mask: 1, kick: 0 }), buildDiverSvg({ fit: fits[i], fins: 2, mask: 1, kick: 0 }))
  }
  getSpriteImage('poseidon_0_-1_0_idle', buildPoseidonSvg({ awake: false, facing: -1 }))
  getSpriteImage('poseidon_1_-1_0_idle', buildPoseidonSvg({ awake: true, facing: -1 }))
  ;['jellyfish', 'eel', 'moray', 'shark', 'squid', 'urchin', 'ketos'].forEach(function (k) {
    getSpriteImage('enemyR_' + k, buildEnemySvg(k, {}))
  })
  getSpriteImage('enemyR_sharkabyss', buildEnemySvg('shark', { variant: 'abyss' }))
}
