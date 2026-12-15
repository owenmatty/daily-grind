// Variety rules. Every workout is full body; these keep the week from repeating itself.

// Limits over any 7 days in a row.
export const FAMILY_MAX_PER_WEEK = 2
export const FORMAT_MAX_PER_WEEK = 2
// Limits for some families that differ from the default. The machines carry the engine work, so they're free.
export const FAMILY_LIMITS = { row: Infinity, bike: Infinity, ski: Infinity }

// Barbell lifts in Block A and the lighter conditioning version Block B can build on.
// TIE_IN_CHANCE of barbell days do: e.g. heavy deadlifts, then deadlifts again in the workout.
export const TIE_IN_CHANCE = 0.4
export const TIE_INS = {
  back_squat: ['front_squat_c', 'thruster'],
  front_squat: ['front_squat_c', 'thruster'],
  strict_press: ['push_press_c'],
  push_press: ['push_press_c', 'thruster'],
  push_jerk: ['push_press_c'],
  power_clean: ['hang_power_clean'],
  clean_jerk: ['hang_power_clean', 'push_press_c'],
  deadlift: ['deadlift_c'],
  rdl: ['deadlift_c'],
  bent_row: ['sdhp'],
}

// Body areas a movement mainly works, from its movement pattern (so an overhead lunge is still legs).
// Every Block B covers all three: lower body, upper body and engine/core.
const PATTERN_AREAS = {
  squat: ['lower'], lunge: ['lower'], hinge: ['lower'], hip: ['lower'], jump: ['lower'],
  olympic: ['lower', 'upper'], press: ['upper'], pull: ['upper'],
  crawl: ['upper', 'engine'], carry: ['engine'], core: ['engine'], mono: ['engine'], bodyweight: ['engine', 'upper'],
}
export const areasOf = (m) => new Set(PATTERN_AREAS[m.pattern] ?? [])

// Workout length bands, so consecutive days don't feel the same length.
export function lengthBand(timer) {
  const secs = timer.duration ?? timer.cap ?? (timer.interval ? timer.interval * timer.rounds : (timer.work + timer.rest) * timer.rounds)
  return secs < 12 * 60 ? 'short' : secs < 20 * 60 ? 'medium' : 'long'
}
