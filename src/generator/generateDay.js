import { createRng } from '../lib/rng.js'
import { addDays, dayNumber } from '../lib/dates.js'
import { LEVELS } from '../lib/levels.js'
import { FOCI, MOVEMENTS, familyOf, getMovement } from '../data/movements.js'
import { WORKOUT_NAMES } from '../data/names.js'
import { FAMILY_LIMITS, FAMILY_MAX_PER_WEEK, FORMAT_MAX_PER_WEEK, areasOf, lengthBand, TIE_INS, TIE_IN_CHANCE } from '../data/rules.js'
import { buildStrength } from './strength.js'
import { CONDITIONING_BUILDERS, takeMovements } from './conditioning.js'
import { renderLevel } from './render.js'

// Days are built in order from here, so each day can see the six days before it.
// Days before the anchor are built on their own.
export const ANCHOR = '2025-01-06'

const withLevels = (block) => ({ ...block, levels: LEVELS.map((_, i) => renderLevel(block, i)) })
// Block A's lift rotates one step a day, so consecutive days never share a focus.
const focusOf = (iso) => FOCI[((dayNumber(iso) % FOCI.length) + FOCI.length) % FOCI.length]

// Strictness steps: the first attempts apply every rule; if a day can't be built, later attempts drop the softer ones.
// Full body is never dropped.
const STEPS = [
  { attempts: 40, caps: true, nextDay: true, soft: true },
  { attempts: 300, caps: true, nextDay: true, soft: false },
  { attempts: 20, caps: false, nextDay: false, soft: false },
]

// Families of each focus's main lifts, kept free the day before so tomorrow's lift is never blocked.
const MAIN_FAMILIES = new Map(
  FOCI.map((focus) => [focus, new Set(MOVEMENTS.filter((m) => m.roles.includes('main') && m.focus === focus).map((m) => familyOf(m.id)))]),
)

// Any family a main lift belongs to. Outside Block A's main lift these appear at most once a week,
// so the lift days always have a lift left.
const LIFT_FAMILIES = new Set([...MAIN_FAMILIES.values()].flatMap((s) => [...s]))

// Every conditioning piece has at least three movements covering lower body, upper body and engine/core.
export function isFullBody(lines) {
  if (lines.length < 3) return false
  const areas = new Set(lines.flatMap((l) => [...areasOf(getMovement(l.movementId))]))
  return ['lower', 'upper', 'engine'].every((a) => areas.has(a))
}

function buildDay(iso, history) {
  const focus = focusOf(iso)
  const tomorrowsLifts = MAIN_FAMILIES.get(focusOf(addDays(iso, 1)))
  const yesterday = history.at(-1)
  const familyCount = new Map()
  const formatCount = new Map()
  for (const h of history) {
    h.families.forEach((f) => familyCount.set(f, (familyCount.get(f) ?? 0) + 1))
    formatCount.set(h.format, (formatCount.get(h.format) ?? 0) + 1)
  }

  let attempt = 0
  for (const step of STEPS) {
    for (let i = 0; i < step.attempts; i++, attempt++) {
      const rng = createRng(attempt === 0 ? `daily-grind:${iso}` : `daily-grind:${iso}:${attempt}`)
      const dayFamilies = new Set()
      const allowFamily = (m, role) => {
        const f = familyOf(m.id)
        if (dayFamilies.has(f)) return false
        if (step.nextDay && (yesterday?.families.has(f) || tomorrowsLifts.has(f))) return false
        if (!step.caps) return true
        const limit = role !== 'main' && LIFT_FAMILIES.has(f) ? 1 : (FAMILY_LIMITS[f] ?? FAMILY_MAX_PER_WEEK)
        return (familyCount.get(f) ?? 0) < limit
      }
      try {
        const a = buildStrength(rng, focus, allowFamily)
        a.lines.forEach((l) => dayFamilies.add(familyOf(l.movementId)))

        const mainPattern = getMovement(a.lines[0].movementId).pattern
        const used = new Set(a.lines.map((l) => l.movementId))
        const covered = new Set()
        // Sometimes Block B builds on Block A's barbell lift with a lighter version of it.
        const ties = TIE_INS[a.lines[0].movementId]
        const tieCandidate = ties && rng.next() < TIE_IN_CHANCE ? getMovement(rng.pick(ties)) : null
        // Same family as the main lift is the point of a tie-in; any other family follows the usual limits.
        const tieIn = tieCandidate && (familyOf(tieCandidate.id) === familyOf(a.lines[0].movementId) || allowFamily(tieCandidate)) ? tieCandidate : null
        let tiePlaced = false
        const pick = (count, filter = () => true) => {
          const placeTie = tieIn && !tiePlaced && filter(tieIn)
          if (placeTie) tiePlaced = true
          const rest = count - (placeTie ? 1 : 0)
          const picked = rest ? takeMovements(rng, rest, mainPattern, used, (m) => allowFamily(m) && filter(m), covered) : []
          if (placeTie) picked.splice(rng.int(0, picked.length), 0, tieIn)
          picked.forEach((m) => {
            used.add(m.id)
            dayFamilies.add(familyOf(m.id))
            areasOf(m).forEach((x) => covered.add(x))
          })
          return picked
        }

        const formats = CONDITIONING_BUILDERS.filter((b) => {
          if (!step.caps) return true
          return b.name !== yesterday?.format && (formatCount.get(b.name) ?? 0) < FORMAT_MAX_PER_WEEK
        })
        const builder = rng.pick(formats.length ? formats : CONDITIONING_BUILDERS)
        const cond = builder(rng, pick)
        if (tieIn && !tiePlaced) continue
        if (!isFullBody(cond.lines)) continue
        if (tiePlaced) cond.note = cond.note ?? `Builds on part A – lighter and faster ${a.title.toLowerCase()}`
        // Softer rule: a different length of workout from yesterday.
        if (step.soft && yesterday && lengthBand(cond.timer) === yesterday.band) continue
        const tags = [...new Set(cond.lines.flatMap((l) => getMovement(l.movementId).tags))]
        const b = { id: 'B', kind: 'conditioning', title: rng.pick(WORKOUT_NAMES), window: '30:00 - 60:00', tags, ...cond }

        const day = {
          date: iso,
          focus,
          blocks: [withLevels(a), withLevels(b)],
        }
        const usage = {
          families: dayFamilies,
          format: builder.name,
          band: lengthBand(cond.timer),
        }
        return { day, usage }
      } catch {
        // Not enough movements left under this step's rules: try again.
      }
    }
  }
  throw new Error(`Could not build a workout for ${iso}`)
}

const cache = new Map()

export function generateDay(iso) {
  if (cache.has(iso)) return cache.get(iso).day
  const anchor = dayNumber(ANCHOR)
  if (dayNumber(iso) < anchor) {
    cache.set(iso, buildDay(iso, []))
    return cache.get(iso).day
  }
  // Walk back to the last day already built (or the anchor), then build forwards.
  const todo = []
  for (let d = iso; !cache.has(d) && dayNumber(d) >= anchor; d = addDays(d, -1)) todo.push(d)
  for (const d of todo.reverse()) {
    const history = []
    for (let i = 6; i >= 1; i--) {
      const prev = addDays(d, -i)
      if (dayNumber(prev) >= anchor) history.push(cache.get(prev).usage)
    }
    cache.set(d, buildDay(d, history))
  }
  return cache.get(iso).day
}
