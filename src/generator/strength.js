import { MOVEMENTS } from '../data/movements.js'

// acc = number of accessories paired with the main lift; alt = alternate main/accessory each minute.
export const STRENGTH_TEMPLATES = [
  { interval: 180, rounds: 5, mainReps: [5, 6, 8], acc: 1 },
  { interval: 180, rounds: 5, mainReps: [5, 8], acc: 2 },
  { interval: 150, rounds: 5, mainReps: [5], acc: 1 },
  { interval: 120, rounds: 5, mainReps: [5], acc: 1 },
  { interval: 240, rounds: 4, mainReps: [12], acc: 1 },
  { interval: 90, rounds: 5, mainReps: [5], acc: 1 },
  { interval: 60, rounds: 10, mainReps: [5], acc: 1, alt: true },
  // Low-rep EMOMs are only used for the Olympic lifts, as in the gym app.
  { interval: 60, rounds: 10, mainReps: [2, 3], acc: 0, olympic: true },
]

export function intervalHeading(interval, rounds, alt = false) {
  if (interval === 60) return `${alt ? 'ALT EMOM' : 'EMOM'} x ${rounds}`
  const m = Math.floor(interval / 60)
  const s = String(interval % 60).padStart(2, '0')
  return `Every ${m}:${s} Minutes x ${rounds}`
}

// allow(movement) lets the caller rule out movements that hit their weekly limit.
export function buildStrength(rng, focus, allow = () => true) {
  const mains = MOVEMENTS.filter((m) => m.roles.includes('main') && m.focus === focus && allow(m))
  if (!mains.length) throw new Error(`No main lift available for ${focus}`)
  const main = rng.pick(mains)
  const t = rng.pick(STRENGTH_TEMPLATES.filter((x) => Boolean(x.olympic) === (focus === 'olympic')))
  const lines = [{ movementId: main.id, base: Math.min(rng.pick(t.mainReps), main.repCap ?? 99) }]
  const patterns = new Set([main.pattern])
  for (const acc of rng.shuffle(MOVEMENTS.filter((m) => m.roles.includes('acc')))) {
    if (lines.length > t.acc) break
    if (patterns.has(acc.pattern) || !allow(acc)) continue
    patterns.add(acc.pattern)
    lines.push({ movementId: acc.id, base: acc.base })
  }
  if (main.id === 'power_clean' && allow({ id: 'clean_overhead' }) && rng.next() < 0.6) lines.push({ movementId: 'clean_overhead', base: 2 })
  if (t.alt) lines.forEach((l, i) => (l.prefix = i === 0 ? 'Odd: ' : 'Even: '))
  return {
    id: 'A',
    kind: 'strength',
    title: main.title,
    window: '10:00 - 30:00',
    goal: null,
    energy: null,
    tags: [],
    heading: [intervalHeading(t.interval, t.rounds, t.alt)],
    note: null,
    alt: Boolean(t.alt),
    building: Boolean(main.building),
    weighted: Boolean(main.weighted),
    lines,
    timer: { mode: 'interval', interval: t.interval, rounds: t.rounds },
  }
}

// Sunday's Block A: a core and carry circuit instead of a heavy lift.
export function buildCoreCircuit(rng, allow = () => true) {
  const pool = rng.shuffle(MOVEMENTS.filter((m) => m.roles.includes('acc') && allow(m)))
  const lines = []
  const patterns = new Set()
  // One core piece first, then two from different patterns (carry, hinge, pull, hip…).
  for (const m of [...pool.filter((m) => m.pattern === 'core'), ...pool.filter((m) => m.pattern !== 'core')]) {
    if (lines.length === 3) break
    if (patterns.has(m.pattern)) continue
    patterns.add(m.pattern)
    lines.push({ movementId: m.id, base: m.base })
  }
  if (lines.length < 3) throw new Error('Not enough accessories for the core circuit')
  const rounds = rng.int(3, 4)
  return {
    id: 'A',
    kind: 'strength',
    title: 'Core & Carry',
    window: '10:00 - 30:00',
    goal: null,
    energy: null,
    tags: [],
    heading: [intervalHeading(240, rounds)],
    note: 'Steady and controlled – quality over speed',
    alt: false,
    building: false,
    weighted: false,
    lines,
    timer: { mode: 'interval', interval: 240, rounds },
  }
}
