import { MOVEMENTS, familyOf, variesByName } from '../data/movements.js'

const HEAVY = 'Heavy Breathing – Vp(v)'
const BURN = 'Muscular Burn – Pp(p)'
const BREATHE_BURN = 'Breathe & Burn – Vp(p)'
const BRACE = 'Breathe & Brace – Vp(e)'
const ENDURE = 'Breathe & Endure – Vv(p)'

const SCHEMES = [
  '21-15-9', '30-20-10', '13-11-9-7-5', '10-8-6-4-2', '15-12-9-6-3', '20-15-10-5',
  '20-16-12-8-4', '24-16-8', '5-10-15-20-15-10-5', '21-18-15-9', '25-20-15-10-5', '3-6-9-12-15', '9-12-15-18-21',
  '10-9-8-7-6-5-4-3-2-1', '1-2-3-4-5-6-7-8-9-10',
]

const roundSeconds = (moves) => moves.reduce((t, m) => t + m.base * m.sec, 0)
const schemeTotal = (scheme) => scheme.split('-').map(Number).reduce((a, b) => a + b, 0)
const withBase = (moves) => moves.map((m) => ({ movementId: m.id, base: m.base }))
const noBase = (moves) => moves.map((m) => ({ movementId: m.id, base: null }))
const restLabel = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
const isEngine = (m) => m.pattern === 'mono' && m.unit !== 'reps'
const clockLabel = (sec) => (sec % 60 ? restLabel(sec) : `${sec / 60}:00`)

// Picks `count` conditioning movements, avoiding `excludePattern` and `usedIds`.
// Prefers one movement per pattern; only repeats a pattern if it has to. Never two from the same family.
export function takeMovements(rng, count, excludePattern, usedIds, filter = () => true) {
  const pool = rng.shuffle(
    MOVEMENTS.filter((m) => m.roles.includes('cond') && m.pattern !== excludePattern && !usedIds.has(m.id) && filter(m)),
  )
  const picked = []
  const patterns = new Set()
  const families = new Set()
  const add = (m) => {
    picked.push(m)
    patterns.add(m.pattern)
    families.add(familyOf(m.id))
  }
  for (const m of pool) {
    if (picked.length < count && !patterns.has(m.pattern) && !families.has(familyOf(m.id))) add(m)
  }
  for (const m of pool) {
    if (picked.length < count && !picked.includes(m) && !families.has(familyOf(m.id))) add(m)
  }
  if (picked.length < count) throw new Error(`Only ${picked.length} movements available, needed ${count}`)
  return picked
}

export const CONDITIONING_BUILDERS = [
  function amrap(rng, pick) {
    const minutes = rng.int(10, 20)
    const moves = pick(3)
    const lines = withBase(moves)
    // Sometimes an interruption: "Every 4:00 starting at 0:00 → 12 KB Swings"
    if (rng.next() < 0.35) {
      const every = rng.pick([3, 4, 5])
      const [extra] = pick(1, (m) => m.unit === 'reps')
      lines.push({ movementId: extra.id, base: extra.base, prefix: `Every ${every}:00 from 0:00 → ` })
    }
    return {
      heading: ['AMRAP', `${minutes} minutes`],
      lines,
      note: null,
      goal: `${Math.max(1, Math.floor((minutes * 60) / roundSeconds(moves)))}+ Rounds`,
      energy: rng.pick([HEAVY, BREATHE_BURN]),
      timer: { mode: 'amrap', duration: minutes * 60 },
    }
  },
  function roundsForTime(rng, pick) {
    const rounds = rng.int(3, 6)
    const moves = pick(3)
    const est = rounds * roundSeconds(moves)
    const cap = Math.max(10, Math.ceil((est * 1.5) / 60))
    return {
      heading: [`For Time – ${cap} min CAP`, `${rounds} Rounds`],
      lines: withBase(moves),
      note: rng.next() < 0.3 ? 'Each break = 3 Burpees' : null,
      goal: `<${Math.ceil(est / 60)}:00`,
      energy: rng.pick([HEAVY, BREATHE_BURN]),
      timer: { mode: 'fortime', cap: cap * 60 },
    }
  },
  function repScheme(rng, pick) {
    const scheme = rng.pick(SCHEMES)
    const sets = scheme.split('-').length
    const hiRep = Number(scheme.split('-')[0]) >= 25
    const tail = rng.next() < 0.35
    const base = (m) => (hiRep ? m.hiRep : m.schemes !== false) && (!tail || m.pattern !== 'mono')
    const [first] = pick(1, base)
    const moves = [first, ...pick((hiRep ? 2 : rng.int(2, 3)) - 1, (m) => base(m) && (first.pattern !== 'mono' || m.pattern !== 'mono'))]
    const lines = moves.map((m) => ({ movementId: m.id, base: null, scheme }))
    let est = schemeTotal(scheme) * moves.reduce((t, m) => t + m.sec, 0)
    // Sometimes a fixed piece after every set: "After each round: 200m Run"
    if (tail) {
      const [engine] = pick(1, isEngine)
      const amount = Math.round(engine.base * 0.5)
      lines.push({ movementId: engine.id, base: amount, prefix: 'After each round: ' })
      est += sets * amount * engine.sec
    }
    const cap = Math.max(8, Math.ceil((est * 1.5) / 60))
    return {
      heading: [`For Time – ${cap} min CAP`, scheme],
      lines,
      note: null,
      goal: `<${Math.ceil(est / 60)}:00`,
      energy: est <= 540 ? BURN : BREATHE_BURN,
      timer: { mode: 'fortime', cap: cap * 60 },
    }
  },
  function ladder(rng, pick) {
    const minutes = rng.int(10, 15)
    const step = rng.pick([2, 3, 5])
    const moves = pick(2, (m) => m.schemes !== false && m.unit === 'reps' && variesByName(m))
    const perRep = moves.reduce((t, m) => t + m.sec, 0)
    let rounds = 0
    let time = 0
    while (time + step * (rounds + 1) * perRep <= minutes * 60) {
      rounds += 1
      time += step * rounds * perRep
    }
    return {
      heading: ['AMRAP', `${minutes} minutes`, `${step}-${step * 2}-${step * 3}-${step * 4}…etc.`],
      lines: noBase(moves),
      note: null,
      goal: `${Math.max(1, rounds)}+ Rounds`,
      energy: HEAVY,
      timer: { mode: 'amrap', duration: minutes * 60 },
    }
  },
  function altEmom(rng, pick) {
    const count = rng.int(3, 4)
    const minutes = count * rng.int(4, 6)
    const moves = pick(count)
    return {
      heading: [`${minutes} min EMOM Alt.`],
      lines: moves.map((m) => ({ movementId: m.id, base: Math.round(40 / m.sec) })),
      note: 'Drop reps to maintain EMOM',
      goal: null,
      energy: HEAVY,
      timer: { mode: 'interval', interval: 60, rounds: minutes },
    }
  },
  function roundsWithRest(rng, pick) {
    const rounds = rng.int(4, 8)
    const rest = rng.pick([60, 90, 120])
    const moves = pick(rng.int(2, 3))
    const est = rounds * (roundSeconds(moves) + rest)
    return {
      heading: [`${rounds} Rounds`],
      lines: withBase(moves),
      note: `Rest ${restLabel(rest)} between rounds`,
      goal: null,
      energy: BURN,
      timer: { mode: 'fortime', cap: Math.ceil(est / 60 + 2) * 60 },
    }
  },
  function chipper(rng, pick) {
    // As in the gym app: an AMRAP worked down a descending list, finishing on AMRAP of the last movement.
    const minutes = rng.int(18, 22)
    const moves = pick(rng.int(4, 5))
    const [finisher] = pick(1, (m) => m.unit === 'reps')
    // Counts step down the list; slow movements (devils press, wall walks) get fewer, calories and distances keep their own scale.
    const targets = [50, 40, 30, 25, 20]
    const roundTo = (n) => (n >= 20 ? Math.round(n / 5) * 5 : Math.round(n))
    const amount = (m, i) => {
      if (m.unit === 'm' || m.unit === 's') return m.base * (1.5 - i * 0.2)
      if (m.unit === 'cal') return roundTo(targets[i])
      return roundTo(targets[i] * Math.min(1, Math.max(0.15, 2.5 / m.sec)))
    }
    // Quick movements first so the counts step down the list.
    const ordered = [...moves].sort((a, b) => a.sec - b.sec)
    return {
      heading: ['AMRAP', `${minutes} minutes`, 'Chipper'],
      lines: [
        ...ordered.map((m, i) => ({ movementId: m.id, base: amount(m, i) })),
        { movementId: finisher.id, base: null, prefix: 'AMRAP ' },
      ],
      note: 'Work down the list – score is where you finish',
      goal: 'Reach the AMRAP',
      energy: HEAVY,
      timer: { mode: 'amrap', duration: minutes * 60 },
    }
  },
  function buyInRounds(rng, pick) {
    const buyOut = rng.next() < 0.5
    const engines = pick(buyOut ? 2 : 1, isEngine)
    const rounds = rng.int(3, 5)
    const moves = pick(3, (m) => m.pattern !== 'mono')
    const lines = [
      { movementId: engines[0].id, base: engines[0].base * 2, prefix: 'Buy-in: ' },
      ...withBase(moves),
      ...(buyOut ? [{ movementId: engines[1].id, base: engines[1].base * 2, prefix: 'Buy-out: ' }] : []),
    ]
    const est = engines.reduce((t, m) => t + m.base * 2 * m.sec, 0) + rounds * roundSeconds(moves)
    const cap = Math.max(15, Math.ceil((est * 1.4) / 60))
    return {
      heading: [`For Time – ${cap} min CAP`, `Buy-in → ${rounds} Rounds${buyOut ? ' → Buy-out' : ''}`],
      lines,
      note: null,
      goal: `<${Math.ceil(est / 60)}:00`,
      energy: BRACE,
      timer: { mode: 'fortime', cap: cap * 60 },
    }
  },
  function workRest(rng, pick) {
    const rounds = rng.int(3, 6)
    const work = rng.pick([120, 180])
    const rest = rng.pick([60, 120])
    const [engine] = pick(1, (m) => m.unit === 'cal')
    const moves = pick(rng.int(1, 2), (m) => m.pattern !== 'mono' && m.unit === 'reps')
    const amrapMove = moves[moves.length - 1]
    const fixed = withBase([engine, ...moves.slice(0, -1)])
    const used = engine.base * engine.sec + moves.slice(0, -1).reduce((t, m) => t + m.base * m.sec, 0)
    const reps = Math.max(1, Math.floor((work - used) / amrapMove.sec))
    return {
      heading: ['For Total Reps', `${work / 60} minutes`],
      lines: [...fixed, { movementId: amrapMove.id, base: null, prefix: 'AMRAP ' }],
      note: `Rest ${restLabel(rest)} · x ${rounds}`,
      goal: `${rounds * reps}+ Reps`,
      energy: BREATHE_BURN,
      timer: { mode: 'workrest', work, rest, rounds },
    }
  },
  function tabata(rng, pick) {
    const sets = 8
    const moves = pick(3, (m) => m.unit === 'reps' && variesByName(m))
    return {
      heading: ['For Total Reps', '20s on / 10s off alt.', `x ${sets}`],
      lines: noBase(moves),
      note: null,
      goal: `${Math.round(sets * moves.reduce((t, m) => t + 20 / m.sec, 0) * 0.8)}+ Reps`,
      energy: BREATHE_BURN,
      timer: { mode: 'workrest', work: 20, rest: 10, rounds: sets * moves.length },
    }
  },
  // ---- New formats (not from the gym album) ----
  function engineIntervals(rng, pick) {
    // Alternating machines with a calorie target per interval; the target scales with the level.
    const sets = rng.int(4, 6)
    const work = rng.pick([60, 90, 120])
    const rest = rng.pick([60, 90])
    const ergs = pick(2, (m) => m.unit === 'cal')
    return {
      heading: ['Intervals', `${clockLabel(work)} on / ${restLabel(rest)} off`, `x ${sets * 2}`],
      lines: ergs.map((m, i) => ({ movementId: m.id, base: (work / m.sec) * 0.75, prefix: i === 0 ? 'Odd: ' : 'Even: ' })),
      note: 'Hit the target inside each interval, then rest',
      goal: 'Every target, every round',
      energy: ENDURE,
      timer: { mode: 'workrest', work, rest, rounds: sets * 2 },
    }
  },
  function everyX(rng, pick) {
    // A set piece every few minutes, resting whatever is left: quality over grind.
    const every = rng.pick([3, 4])
    const rounds = rng.int(4, 6)
    const moves = pick(rng.int(2, 3))
    const scale = Math.min(1.5, (every * 60 * 0.6) / roundSeconds(moves))
    return {
      heading: [`Every ${every}:00 Minutes x ${rounds}`],
      lines: moves.map((m) => ({ movementId: m.id, base: m.base * scale })),
      note: 'Rest whatever is left of each interval',
      goal: `Every round under ${every - 1}:00`,
      energy: BREATHE_BURN,
      timer: { mode: 'interval', interval: every * 60, rounds },
    }
  },
  function deathBy(rng, pick) {
    const step = rng.pick([1, 2])
    const moves = pick(2, (m) => m.unit === 'reps' && m.schemes !== false && m.sec <= 3 && variesByName(m))
    const perRep = moves.reduce((t, m) => t + m.sec, 0)
    const cap = 20
    return {
      heading: ['Death By', `+${step} each minute`, `${cap} min CAP`],
      lines: noBase(moves),
      note: `Minute 1: ${step} of each, minute 2: ${step * 2} of each… until you can't finish inside the minute`,
      goal: `${Math.min(cap, Math.max(3, Math.floor(50 / (step * perRep))))}+ Minutes`,
      energy: BURN,
      timer: { mode: 'interval', interval: 60, rounds: cap },
    }
  },
  function stations(rng, pick) {
    // Rotate through stations, max effort at each.
    const moves = pick(3, (m) => m.unit === 'reps' && variesByName(m))
    const work = rng.pick([60, 120])
    const rounds = rng.int(2, 3)
    const perRound = moves.reduce((t, m) => t + work / m.sec, 0)
    return {
      heading: ['For Total Reps', `${clockLabel(work)} per station`, `${rounds} Rounds`],
      lines: moves.map((m, i) => ({ movementId: m.id, base: null, prefix: `Station ${i + 1}: Max ` })),
      note: 'Rest 1:00 between stations',
      goal: `${Math.round(rounds * perRound * 0.75)}+ Reps`,
      energy: HEAVY,
      timer: { mode: 'workrest', work, rest: 60, rounds: rounds * moves.length },
    }
  },
]
