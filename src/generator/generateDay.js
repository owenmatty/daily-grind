import { createRng } from '../lib/rng.js'
import { addDays, dayNumber } from '../lib/dates.js'
import { LEVELS } from '../lib/levels.js'
import { MOVEMENTS, familyOf, getMovement } from '../data/movements.js'
import { WORKOUT_NAMES } from '../data/names.js'
import { WEEK, FAMILY_LIMITS, FAMILY_MAX_PER_WEEK, FORMAT_MAX_PER_WEEK } from '../data/week.js'
import { buildStrength, buildCoreCircuit } from './strength.js'
import { CONDITIONING_BUILDERS, takeMovements } from './conditioning.js'
import { renderLevel } from './render.js'

// Days are built in order from here, so each day can see the six days before it.
// Days before the anchor are built on their own.
export const ANCHOR = '2025-01-06'

const withLevels = (block) => ({ ...block, levels: LEVELS.map((_, i) => renderLevel(block, i)) })
const weekday = (iso) => (((dayNumber(iso) + 4) % 7) + 7) % 7 // 1970-01-01 was a Thursday

// Strictness steps: the first attempts apply every rule; if a day can't be built, later attempts drop the softer ones.
const STEPS = [
  { attempts: 12, caps: true, nextDay: true, plan: true, yesterday: true },
  { attempts: 6, caps: true, nextDay: true, plan: true, yesterday: false },
  { attempts: 6, caps: true, nextDay: true, plan: false, yesterday: false },
  { attempts: 6, caps: false, nextDay: false, plan: false, yesterday: false },
]

// Families of each focus's main lifts, kept free the day before so tomorrow's lift is never blocked.
const MAIN_FAMILIES = new Map(
  WEEK.map(({ focus }) => [focus, new Set(MOVEMENTS.filter((m) => m.roles.includes('main') && m.focus === focus).map((m) => familyOf(m.id)))]),
)

function buildDay(iso, history) {
  const plan = WEEK[weekday(iso)]
  const tomorrowsLifts = MAIN_FAMILIES.get(WEEK[(weekday(iso) + 1) % 7].focus)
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
      const allowFamily = (m) => {
        const f = familyOf(m.id)
        if (dayFamilies.has(f)) return false
        if (step.nextDay && (yesterday?.families.has(f) || tomorrowsLifts.has(f))) return false
        return !step.caps || (familyCount.get(f) ?? 0) < (FAMILY_LIMITS[f] ?? FAMILY_MAX_PER_WEEK)
      }
      try {
        const a = plan.focus === 'engine' ? buildCoreCircuit(rng, allowFamily) : buildStrength(rng, plan.focus, allowFamily)
        a.lines.forEach((l) => dayFamilies.add(familyOf(l.movementId)))

        const mainPattern = getMovement(a.lines[0].movementId).pattern
        const avoid = new Set([
          ...(step.plan ? plan.avoid ?? [] : []),
          ...(step.yesterday && yesterday ? yesterday.condPatterns : []),
        ])
        const used = new Set(a.lines.map((l) => l.movementId))
        const pick = (count, filter = () => true) => {
          const picked = takeMovements(rng, count, mainPattern, used, (m) => !avoid.has(m.pattern) && allowFamily(m) && filter(m))
          picked.forEach((m) => {
            used.add(m.id)
            dayFamilies.add(familyOf(m.id))
          })
          return picked
        }

        const formats = CONDITIONING_BUILDERS.filter((b) => {
          if (step.plan && plan.formats && !plan.formats.includes(b.name)) return false
          if (!step.caps) return true
          return b.name !== yesterday?.format && (formatCount.get(b.name) ?? 0) < FORMAT_MAX_PER_WEEK
        })
        const builder = rng.pick(formats.length ? formats : CONDITIONING_BUILDERS)
        const cond = builder(rng, pick)
        const tags = [...new Set(cond.lines.flatMap((l) => getMovement(l.movementId).tags))]
        const b = { id: 'B', kind: 'conditioning', title: rng.pick(WORKOUT_NAMES), window: '30:00 - 60:00', tags, ...cond }

        const day = {
          date: iso,
          focus: plan.focus,
          theme: plan.theme,
          blurb: plan.blurb,
          blocks: [withLevels(a), withLevels(b)],
        }
        const usage = {
          families: dayFamilies,
          format: builder.name,
          condPatterns: cond.lines.map((l) => getMovement(l.movementId).pattern),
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
