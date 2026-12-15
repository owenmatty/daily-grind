import { describe, it, expect } from 'vitest'
import { generateDay } from '../src/generator/generateDay.js'
import { addDays } from '../src/lib/dates.js'
import { MOVEMENTS, familyOf, getMovement } from '../src/data/movements.js'
import { areasOf, FAMILY_LIMITS, TIE_INS } from '../src/data/rules.js'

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
      const ties = TIE_INS[day.blocks[0].lines[0].movementId] ?? []
      day.blocks[1].lines.forEach((l) => {
        if (!ties.includes(l.movementId)) expect(getMovement(l.movementId).pattern, iso).not.toBe(mainPattern)
      })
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
      for (const [f, n] of count) if (!(f in FAMILY_LIMITS)) expect(n, `${DAYS[i]} ${f}`).toBeLessThanOrEqual(2)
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
  it('makes every conditioning piece full body', () => {
    for (const iso of DAYS) {
      const lines = generateDay(iso).blocks[1].lines
      const areas = new Set(lines.flatMap((l) => [...areasOf(getMovement(l.movementId))]))
      expect(lines.length, iso).toBeGreaterThanOrEqual(3)
      expect([...areas].sort(), iso).toEqual(['engine', 'lower', 'upper'])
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

describe('session structure', () => {
  it('keeps pistols in Block A, never in the conditioning', () => {
    for (const iso of DAYS) {
      for (const lvl of generateDay(iso).blocks[1].levels) for (const l of lvl.lines) expect(l.text, iso).not.toMatch(/pistol/i)
    }
  })
  it('does rows and RDLs for 8 reps or more at the base level', () => {
    for (const iso of DAYS) {
      const main = generateDay(iso).blocks[0].lines[0]
      if (['bent_row', 'rdl'].includes(main.movementId)) expect(main.base, iso).toBeGreaterThanOrEqual(8)
    }
  })
})

describe('part A and part B link up', () => {
  it('sometimes builds part B on part A\'s barbell lift', () => {
    const barbellDays = DAYS.filter((iso) => TIE_INS[generateDay(iso).blocks[0].lines[0].movementId])
    const tied = barbellDays.filter((iso) => {
      const day = generateDay(iso)
      return day.blocks[1].lines.some((l) => TIE_INS[day.blocks[0].lines[0].movementId].includes(l.movementId))
    })
    expect(tied.length / barbellDays.length).toBeGreaterThan(0.2)
    expect(tied.length / barbellDays.length).toBeLessThan(0.6)
  })
})
