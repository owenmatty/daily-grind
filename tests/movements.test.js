import { describe, it, expect } from 'vitest'
import { MOVEMENTS, FOCI, getMovement } from '../src/data/movements.js'
import { LEVELS } from '../src/lib/levels.js'
import { WORKOUT_NAMES } from '../src/data/names.js'

describe('movement library', () => {
  it('has six levels', () => expect(LEVELS).toHaveLength(6))
  it('ids are unique and lookup works', () => {
    const ids = MOVEMENTS.map((m) => m.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(getMovement('burpee').id).toBe('burpee')
  })
  it.each(MOVEMENTS.map((m) => [m.id, m]))('%s is well formed', (_, m) => {
    expect(m.levels).toHaveLength(6)
    for (const v of m.levels) {
      expect(v.name.length).toBeGreaterThan(0)
      expect(v.scale).toBeGreaterThan(0)
    }
    expect(['reps', 'cal', 'm', 's']).toContain(m.unit)
    expect(m.base).toBeGreaterThan(0)
    expect(m.sec).toBeGreaterThan(0)
    expect(m.roles.length).toBeGreaterThan(0)
  })
  it('never uses percentages (the gym app builds weight instead)', () => {
    for (const m of MOVEMENTS) for (const v of m.levels) expect(v.load, m.id).not.toMatch(/%/)
  })
  it('keeps muscle-ups to purple and brown', () => {
    for (const m of MOVEMENTS) m.levels.slice(0, 4).forEach((v, i) => expect(v.name, `${m.id} level ${i}`).not.toMatch(/muscle-up/i))
  })
  it('every focus has a main lift with a title', () => {
    for (const f of FOCI) {
      const mains = MOVEMENTS.filter((m) => m.roles.includes('main') && m.focus === f)
      expect(mains.length, f).toBeGreaterThan(0)
      mains.forEach((m) => expect(m.title).toBeTruthy())
    }
  })
  it('has accessories, conditioning movements and names', () => {
    expect(MOVEMENTS.filter((m) => m.roles.includes('acc')).length).toBeGreaterThanOrEqual(4)
    expect(MOVEMENTS.filter((m) => m.roles.includes('cond')).length).toBeGreaterThanOrEqual(12)
    expect(WORKOUT_NAMES.length).toBeGreaterThanOrEqual(30)
  })
})

describe('soft boxes only', () => {
  it('never asks for a distance (nothing to measure it with)', () => {
    for (const m of MOVEMENTS) expect(m.unit, m.id).not.toBe('m')
  })
  it('never needs a skipping rope', () => {
    for (const m of MOVEMENTS) m.levels.forEach((v, i) => expect(v.name, `${m.id} level ${i}`).not.toMatch(/unders|skipping|rope/i))
  })
  it('never jumps onto or over a box', () => {
    for (const m of MOVEMENTS) m.levels.forEach((v, i) => expect(v.name, `${m.id} level ${i}`).not.toMatch(/box jump/i))
  })
})

describe('dropped movements', () => {
  it('has no broad jumps, bear crawls, runs, hops or air squats', () => {
    for (const m of MOVEMENTS) m.levels.forEach((v, i) => expect(v.name, `${m.id} level ${i}`).not.toMatch(/broad jump|bear crawl|shuttle|\brun\b|hops|jumping jacks|air squat|jumping squat/i))
  })
})
