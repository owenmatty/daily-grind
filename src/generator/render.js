import { getMovement } from '../data/movements.js'

export function amountText(movement, base, scale) {
  if (base == null) return ''
  const raw = base * scale
  switch (movement.unit) {
    case 'm':
      return raw < 200 ? `${Math.max(10, Math.round(raw / 10) * 10)}m` : `${Math.round(raw / 100) * 100}m`
    case 's':
      return `${Math.max(10, Math.round(raw / 5) * 5)}s`
    case 'cal':
      return `${Math.max(1, Math.round(raw))} Cal`
    default:
      return `${Math.max(1, Math.round(raw))}`
  }
}

// Rep multipliers per level for movements whose levels only change the load.
export const LOAD_ONLY_REP_STEP = [0.8, 0.9, 1, 1, 1.1, 1.2]
const loadOnly = (m) => m.unit === 'reps' && m.levels.every((v) => v.scale === 1 && v.load) && new Set(m.levels.map((v) => v.name)).size <= 2

export function renderLevel(block, level) {
  return {
    lines: block.lines.map(({ movementId, base, prefix = '', scheme }) => {
      const m = getMovement(movementId)
      const variant = m.levels[level]
      const name = variant.load ? `${variant.name} ${variant.load}` : variant.name
      const amount = amountText(m, base, variant.scale * (loadOnly(m) ? LOAD_ONLY_REP_STEP[level] : 1))
      if (scheme) {
        // Rep scheme line: the heading gives the numbers; a level that scales the movement shows its own, e.g. "24-16-8 Cal Bike".
        const unit = m.unit === 'cal' ? 'Cal ' : ''
        const nums = variant.scale === 1 ? '' : `${scheme.split('-').map((n) => Math.max(1, Math.round(n * variant.scale))).join('-')} `
        return { movementId, name, demo: variant.name, text: prefix + nums + unit + name }
      }
      return { movementId, name, demo: variant.name, text: prefix + (amount ? `${amount} ${name}` : name) }
    }),
  }
}
