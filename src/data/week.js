// The week has a shape: each day trains one area in Block A, and Block B works the areas that day left alone.
// Indexed by weekday, 0 = Sunday. `avoid` = movement patterns Block B stays away from (today's area and
// tomorrow's lift, so tomorrow's main lift is always free); `formats` = Block B builders
// the day may use (all of them when absent).
export const WEEK = [
  { focus: 'engine', theme: 'Engine & Core', blurb: 'Core and carries, then a steady engine piece',
    avoid: ['squat'], formats: ['engineIntervals', 'stations', 'altEmom', 'roundsWithRest', 'amrap'] },
  { focus: 'squat', theme: 'Legs', blurb: 'Squat strength, upper-body conditioning', avoid: ['squat', 'lunge'] },
  { focus: 'press', theme: 'Push', blurb: 'Pressing strength, legs and pulling in the conditioning', avoid: ['press', 'olympic'] },
  { focus: 'olympic', theme: 'Barbell', blurb: 'Olympic lifting, bodyweight and engine conditioning', avoid: ['olympic', 'hinge', 'pull'] },
  { focus: 'pull', theme: 'Pull', blurb: 'Pulling strength, legs and pushing in the conditioning', avoid: ['pull', 'hinge'] },
  { focus: 'hinge', theme: 'Posterior Chain', blurb: 'Deadlift day, upper body and engine in the conditioning', avoid: ['hinge', 'olympic'] },
  { focus: 'gymnastics', theme: 'Skills & Long Grind', blurb: 'Gymnastics skill, then a longer piece',
    formats: ['chipper', 'buyInRounds', 'amrap', 'roundsForTime', 'stations'] },
]

// Limits over any 7 days in a row.
export const FAMILY_MAX_PER_WEEK = 2
export const FORMAT_MAX_PER_WEEK = 2
// Tighter limits for some families. The gym has few skipping ropes.
export const FAMILY_LIMITS = { jump_rope: 1 }
