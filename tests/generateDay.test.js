import { describe, it, expect } from 'vitest'
import { generateDay } from '../src/generator/generateDay.js'
import { addDays } from '../src/lib/dates.js'
import { MOVEMENTS, familyOf, getMovement } from '../src/data/movements.js'
import { WEEK } from '../src/data/week.js'
import { parseISODate } from '../src/lib/dates.js'

const DAYS = Array.from({ length: 730 }, (_, i) => addDays('2026-01-01', i))

describe('generateDay', () => {
  it('is deterministic for a date', () => {
    expect(generateDay('2026-10-21')).toEqual(generateDay('2026-10-21'))
  })
  it('differs between days', () => {
    expect(JSON.stringify(generateDay('2026-10-21'))).not.toBe(JSON.stringify(generateDay('2026-10-22')))
  })
  it('produces a valid day for two years of dates', () => {
    for (const iso of DAYS) {
      const day = generateDay(iso)
      expect(day.blocks.map((b) => b.id)).toEqual(['A', 'B'])
      const ids = day.blocks.flatMap((b) => b.lines.map((l) => l.movementId))
      expect(new Set(ids).size, iso).toBe(ids.length)
      const mainPattern = getMovement(day.blocks[0].lines[0].movementId).pattern
      day.blocks[1].lines.forEach((l) => expect(getMovement(l.movementId).pattern, iso).not.toBe(mainPattern))
      for (const b of day.blocks) {
        expect(b.levels).toHaveLength(6)
        b.levels.forEach((lvl) => expect(lvl.lines.map((l) => l.movementId)).toEqual(b.lines.map((l) => l.movementId)))
      }
      expect(day.blocks[1].title).toBeTruthy()
      // Solo site: no partner workouts
      expect(JSON.stringify(day), iso).not.toMatch(/partner|pairs|synch/i)
      expect(day.blocks[1].tags.length).toBeGreaterThan(0)
    }
  })
  it('never repeats the strength focus on consecutive days', () => {
    for (let i = 1; i < DAYS.length; i++) {
      expect(generateDay(DAYS[i]).focus).not.toBe(generateDay(DAYS[i - 1]).focus)
    }
  })
})

describe('weekly variety', () => {
  const families = DAYS.map((d) => new Set(generateDay(d).blocks.flatMap((b) => b.lines.map((l) => familyOf(l.movementId)))))
  it('never repeats an exercise family on consecutive days', () => {
    for (let i = 1; i < DAYS.length; i++) {
      for (const f of families[i]) expect(families[i - 1].has(f), `${DAYS[i]} ${f}`).toBe(false)
    }
  })
  it('uses an exercise family at most twice in any 7 days', () => {
    for (let i = 6; i < DAYS.length; i++) {
      const count = new Map()
      for (let j = i - 6; j <= i; j++) families[j].forEach((f) => count.set(f, (count.get(f) ?? 0) + 1))
      for (const [f, n] of count) expect(n, `${DAYS[i]} ${f}`).toBeLessThanOrEqual(2)
    }
  })
  it('uses skipping at most once in any 7 days (few ropes at the gym)', () => {
    for (let i = 6; i < DAYS.length; i++) {
      const n = families.slice(i - 6, i + 1).filter((f) => f.has('jump_rope')).length
      expect(n, DAYS[i]).toBeLessThanOrEqual(1)
    }
  })
  it('never shows two levels that read the same', () => {
    for (const iso of DAYS) {
      for (const b of generateDay(iso).blocks) {
        const texts = b.levels.map((l) => l.lines.map((x) => x.text).join(' / '))
        for (let i = 1; i < texts.length; i++) expect(texts[i], `${iso} ${b.title} level ${i}`).not.toBe(texts[i - 1])
      }
    }
  })
  it('follows the weekly plan', () => {
    for (const iso of DAYS) {
      const day = generateDay(iso)
      const plan = WEEK[parseISODate(iso).getDay()]
      expect(day.focus, iso).toBe(plan.focus)
      expect(day.theme).toBe(plan.theme)
      for (const l of day.blocks[1].lines) expect(plan.avoid ?? [], `${iso} ${l.movementId}`).not.toContain(getMovement(l.movementId).pattern)
    }
  })
  it('gives the same workout whether built in order or jumped to', async () => {
    const { vi } = await import('vitest')
    vi.resetModules()
    const fresh = await import('../src/generator/generateDay.js')
    expect(fresh.generateDay('2027-06-30')).toEqual(generateDay('2027-06-30'))
  })
})

describe('barbell lifts', () => {
  it('never swap to dumbbells at easier levels', () => {
    for (const m of MOVEMENTS.filter((m) => (m.weighted && m.id !== 'split_squat') || ['thruster', 'front_squat_c', 'deadlift_c', 'push_press_c', 'hang_power_clean', 'clean_overhead'].includes(m.id))) {
      m.levels.forEach((v, i) => expect(v.name, `${m.id} level ${i}`).not.toMatch(/^(DB|KB)\b|Goblet/))
    }
  })
})
