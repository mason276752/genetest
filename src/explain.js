// 用一句話說明 classify() 是照哪條規則判定的，顯示在結果頁的「怎麼判定的」。
import { ENERGY } from './data/profiles.js'
import { opposite } from './score.js'

const name = (e) => ENERGY[e].name
const join = (list) => list.join('、')

export function explain(verdict, pct) {
  const { rule, energies, sorted } = verdict
  const label = (e) => `${name(e)} ${pct[e]}%`
  const [a, b, c] = sorted.map((e) => pct[e])

  switch (rule) {
    case 'two':
      return `${label(sorted[0])}、${label(sorted[1])} 相差 ${a - b}%（12% 以內），第三名 ${label(sorted[2])} 少了 ${b - c}%（8% 以上）。兩種能量都很明顯，結果落在兩者中間。`
    case 'three':
      return `${join(energies.map(label))} 三種都偏高，取三者中間的${name(opposite(sorted[3]))}。`
    case 'diagonal':
      return a > b
        ? `${label(sorted[0])}、${label(sorted[1])} 是一圈上相對的能量，都在 30% 以上：取高的${name(sorted[0])}。`
        : `${name(sorted[0])}和${name(sorted[1])}都是 ${a}%，是一圈上相對的能量：同分時發電機優先於節奏、火焰優先於鋼鐵。`
    case 'top':
      if (energies.length === 2 && pct[energies[0]] === pct[energies[1]]) {
        return verdict.position % 2
          ? `最高的${name(energies[0])}和${name(energies[1])}同為 ${a}%，取兩者中間。`
          : `最高的${name(energies[0])}和${name(energies[1])}同為 ${a}%，是一圈上相對的能量：發電機優先於節奏、火焰優先於鋼鐵。`
      }
      if (energies.length === 3) {
        return `${join(energies.map(name))}同為 ${a}%，取三者中間的${name(opposite(sorted[3]))}。`
      }
      return a >= 30
        ? `只有${label(sorted[0])} 在 30% 以上：取最高的${name(sorted[0])}。`
        : `沒有能量到 30%：取最高的${label(sorted[0])}。`
    case 'lead':
      return `${label(sorted[0])} 比第二名多 ${a - b}%，明顯領先：取最高的${name(sorted[0])}。`
  }
  return ''
}
