<script setup>
// 八種類型排成一圈：正上方是創造者（發電機），順時針依序是明星、支持者（火焰）……。
// 四種能量的百分比標在外圈的上、右、下、左；selected 那一格塗滿。
import { ENERGY, WHEEL } from '../data/profiles.js'

const props = defineProps({
  selected: { type: Number, default: -1 },
  pct: { type: Object, default: null },
})

const R = 112
const LABEL_R = 76
const point = (deg, r) => {
  const rad = ((deg - 90) * Math.PI) / 180
  return [Math.cos(rad) * r, Math.sin(rad) * r]
}
const f = (n) => n.toFixed(2)

// 兩種能量的組合用兩種顏色各半混合。
function mix(colors) {
  const rgb = colors.map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)))
  return `rgb(${[0, 1, 2].map((k) => Math.round(rgb.reduce((s, x) => s + x[k], 0) / rgb.length)).join(' ')})`
}

const wedges = WHEEL.map((p, i) => {
  const [x1, y1] = point(i * 45 - 22.5, R)
  const [x2, y2] = point(i * 45 + 22.5, R)
  const [lx, ly] = point(i * 45, LABEL_R)
  return {
    ...p,
    d: `M0 0L${f(x1)} ${f(y1)}A${R} ${R} 0 0 1 ${f(x2)} ${f(y2)}Z`,
    color: mix(p.energies.map((e) => ENERGY[e].color)),
    lx,
    ly,
  }
})

const compass = [
  { e: 'dynamo', x: 0, y: -R - 14, anchor: 'middle' },
  { e: 'blaze', x: R + 12, y: 5, anchor: 'start' },
  { e: 'tempo', x: 0, y: R + 26, anchor: 'middle' },
  { e: 'steel', x: -R - 12, y: 5, anchor: 'end' },
]
</script>

<template>
  <svg class="wheel" viewBox="-200 -150 400 300" role="img" :aria-label="selected >= 0 ? `八種天賦類型，你是${WHEEL[selected].name}` : '八種天賦類型'">
    <g v-for="(w, i) in wedges" :key="w.id" :class="{ on: i === props.selected }">
      <path :d="w.d" :fill="w.color" :fill-opacity="i === props.selected ? 1 : 0.16" />
      <text :x="w.lx" :y="w.ly - 2" text-anchor="middle" class="name">{{ w.name }}</text>
      <text :x="w.lx" :y="w.ly + 13" text-anchor="middle" class="en">{{ w.en }}</text>
    </g>
    <circle r="22" class="hub" />
    <text
      v-for="c in compass"
      :key="c.e"
      :x="c.x"
      :y="c.y"
      :text-anchor="c.anchor"
      class="energy"
      :fill="ENERGY[c.e].color"
    >
      {{ ENERGY[c.e].name }}<tspan v-if="props.pct" class="pct">{{ `\u00a0${props.pct[c.e]}%` }}</tspan>
    </text>
  </svg>
</template>

<style scoped>
.wheel { display: block; width: 100%; max-width: 440px; height: auto; margin: 0 auto; }
path { stroke: var(--panel); stroke-width: 2; }
.name { fill: var(--text); font-size: 13px; font-weight: 600; }
.en { fill: var(--muted); font-size: 9.5px; letter-spacing: .02em; }
.on .name { fill: #fff; font-size: 14px; }
.on .en { fill: rgb(255 255 255 / .85); }
.hub { fill: var(--panel); stroke: var(--line); }
.energy { font-size: 13px; font-weight: 700; }
/* 能量的顏色在深色背景上太暗，提亮一點（app 的 .etext 同一個做法）。 */
@media (prefers-color-scheme: dark) { .energy { filter: brightness(1.45); } }
.pct { font-weight: 600; }
</style>
