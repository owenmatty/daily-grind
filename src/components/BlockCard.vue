<script setup>
import { computed, nextTick, ref } from 'vue'
import LevelPicker from './LevelPicker.vue'
import { LEVELS } from '../lib/levels.js'
import TimerDock from './TimerDock.vue'
import { activeTimer } from '../lib/activeTimer.js'
import ScoreModal from './ScoreModal.vue'
import DemoModal from './DemoModal.vue'

const props = defineProps({ block: Object, date: String, initialLevel: Number })
const emit = defineEmits(['level'])

const level = ref(props.initialLevel)
const view = computed(() => props.block.levels[level.value])
// Demo links include any equipment swaps.
const demoLines = computed(() => view.value.lines.flatMap((l) => (l.alt ? [l, { movementId: `${l.movementId}-alt`, demo: l.alt.demo }] : [l])))
const open = ref(null) // 'score' | 'demo' | null
const card = ref(null)
const timerKey = computed(() => props.date + '-' + props.block.id)

// Open the docked timer and lift this card to the top so the workout stays in view above it.
async function openTimer() {
  activeTimer.value = timerKey.value
  await nextTick() // dock is mounted and has reserved its space at the bottom of the page
  card.value.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function setLevel(i) {
  level.value = i
  emit('level', i)
}
</script>

<template>
  <article ref="card" class="card" :style="{ '--level': LEVELS[level].color }">
    <div class="body">
      <header>
        <h2>{{ block.title }}</h2>
        <div class="meta">
          <span class="time">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
            {{ block.window }}
          </span>
          <span v-if="block.goal">Goal: {{ block.goal }}</span>
        </div>
      </header>
      <p v-if="block.energy" class="energy">Energy System: {{ block.energy }}</p>

      <LevelPicker :model-value="level" @update:model-value="setLevel" />

      <div class="workout">
        <p class="heading">{{ block.heading[0] }}</p>
        <p v-for="h in block.heading.slice(1)" :key="h" class="sub">{{ h }}</p>
        <template v-if="block.kind === 'strength'">
          <template v-for="(line, i) in view.lines" :key="line.movementId">
            <p v-if="i > 0 && !block.alt" class="plus">+</p>
            <p>{{ line.text }}</p>
            <p v-if="line.alt" class="alt">{{ line.alt.label }}? {{ line.alt.text }}</p>
            <p v-if="i === 0 && block.building" class="building">Building</p>
          </template>
        </template>
        <template v-else v-for="line in view.lines" :key="line.movementId">
          <p>• {{ line.text }}</p>
          <p v-if="line.alt" class="alt">{{ line.alt.label }}? {{ line.alt.text }}</p>
        </template>
        <p v-if="block.note" class="note">{{ block.note }}</p>
      </div>

      <div v-if="block.tags.length" class="tags">
        <span v-for="t in block.tags" :key="t">{{ t }}</span>
      </div>
    </div>

    <footer>
      <button class="icon-btn" aria-label="Movement demos" @click="open = 'demo'">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="6" width="14" height="12" rx="2" /><path d="M16 10l6-3v10l-6-3z" /></svg>
      </button>
      <button class="icon-btn" aria-label="Timer" @click="openTimer">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
      </button>
      <span class="spacer" />
      <button class="btn" @click="open = 'score'">✎ Chalk It!</button>
    </footer>

    <TimerDock v-if="activeTimer === timerKey" :key="timerKey" :title="block.title" :timer="block.timer" @close="activeTimer = null" />
    <ScoreModal v-if="open === 'score'" :block="block" :date="date" :level="level" @close="open = null" />
    <DemoModal v-if="open === 'demo'" :title="block.title" :lines="demoLines" @close="open = null" />
  </article>
</template>

<style scoped>
.card { background: var(--card); border: 1px solid var(--line); border-top: 4px solid var(--level); border-radius: 14px; margin-bottom: 16px; overflow: hidden; transition: border-color 0.2s; }
.body { padding: 18px 18px 14px; }
header { display: flex; justify-content: space-between; gap: 12px; align-items: flex-start; }
h2 { margin: 0; font-size: 20px; }
.meta { display: flex; flex-direction: column; align-items: flex-end; color: var(--muted); font-size: 14px; gap: 6px; white-space: nowrap; }
.time { display: inline-flex; align-items: center; gap: 6px; }
.time svg { width: 20px; height: 20px; }
.energy { color: var(--muted); margin: 10px 0 0; }
.workout { text-align: center; font-size: 19px; line-height: 1.35; margin-top: 18px; }
.workout p { margin: 2px 0; }
.heading { font-weight: 800; font-style: italic; text-decoration: underline; }
.sub { font-weight: 800; font-style: italic; }
.plus { font-weight: 700; }
.building { font-style: italic; color: var(--muted); }
.alt { color: var(--muted); font-size: 14px; font-style: italic; }
.note { font-style: italic; margin-top: 12px !important; }
.tags { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 14px; }
.tags span { border: 1px solid var(--line); color: var(--muted); border-radius: 999px; padding: 2px 10px; font-size: 12px; }
footer { display: flex; align-items: center; gap: 8px; padding: 12px 18px; border-top: 1px solid var(--line); }
.spacer { flex: 1; }
</style>
