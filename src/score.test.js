import { describe, expect, it } from 'vitest'
import { ENERGIES, adjacent, classify, opposite, percentages, tally } from './score.js'
import { questions } from './data/questions.js'
import { WHEEL } from './data/profiles.js'

// 「天賦測驗對照表.xlsx」的例子照「結果」表的欄位順序寫：火焰、節奏、鋼鐵、發電機。
const pct = (blaze, tempo, steel, dynamo) => ({ dynamo, blaze, tempo, steel })
const profile = (p) => WHEEL[classify(p).position].id

describe('題目', () => {
  it('25 題，每題四個選項剛好各給一種能量', () => {
    expect(questions).toHaveLength(25)
    for (const q of questions) {
      expect(q.options.map((o) => o.energy).sort()).toEqual([...ENERGIES].sort())
    }
  })

  it('問「不」的題目，同一個選項給的是相對的能量', () => {
    // 第 4 題問最喜歡的任務，第 11 題問最不喜歡的。
    const like = Object.fromEntries(questions[3].options.map((o) => [o.text, o.energy]))
    for (const o of questions[10].options) expect(o.energy).toBe(opposite(like[o.text]))
    // 第 21 題問別人最常怎麼形容你，第 22 題問最不會。
    const often = Object.fromEntries(questions[20].options.map((o) => [o.text, o.energy]))
    for (const o of questions[21].options) expect(o.energy).toBe(opposite(often[o.text]))
  })
})

describe('計票', () => {
  it('結果表的例子：14、6、4、1 票是 56%、24%、16%、4%', () => {
    expect(percentages({ blaze: 14, tempo: 6, steel: 4, dynamo: 1 })).toEqual(pct(56, 24, 16, 4))
  })

  it('每題選第一個選項', () => {
    const votes = tally(questions, questions.map(() => 0))
    expect(ENERGIES.reduce((s, e) => s + votes[e], 0)).toBe(25)
    expect(votes.dynamo).toBe(questions.filter((q) => q.options[0].energy === 'dynamo').length)
  })
})

describe('判定規則（對照表上的例子）', () => {
  it('能量的位置', () => {
    expect(adjacent('dynamo', 'blaze')).toBe(true)
    expect(adjacent('steel', 'dynamo')).toBe(true)
    expect(adjacent('dynamo', 'tempo')).toBe(false)
    expect(adjacent('blaze', 'steel')).toBe(false)
  })

  it('規則 1：只有一個 30% 以上，取最高', () => {
    expect(classify(pct(56, 24, 16, 4)).rule).toBe('top')
    expect(profile(pct(56, 24, 16, 4))).toBe('supporter')
  })

  it('規則 1：沒有 30% 以上，取最高', () => {
    expect(profile(pct(24, 24, 24, 28))).toBe('creator')
  })

  it('規則 2：28,32,20,20 取兩者中間', () => {
    expect(classify(pct(28, 32, 20, 20)).rule).toBe('two')
    expect(profile(pct(28, 32, 20, 20))).toBe('dealmaker')
  })

  it('規則 2：28,40,20,12 取兩者中間（差 12%、8% 都算）', () => {
    expect(profile(pct(28, 40, 20, 12))).toBe('dealmaker')
  })

  it('規則 2：其他相鄰的兩種', () => {
    expect(profile({ dynamo: 36, blaze: 32, tempo: 16, steel: 16 })).toBe('star')
    expect(profile({ tempo: 36, steel: 32, dynamo: 16, blaze: 16 })).toBe('accumulator')
    expect(profile({ steel: 36, dynamo: 32, blaze: 16, tempo: 16 })).toBe('mechanic')
  })

  it('規則 2 的差距超過就不算：相差 16% 取最高', () => {
    expect(profile({ dynamo: 44, blaze: 28, tempo: 16, steel: 12 })).toBe('creator')
  })

  it('規則 3：對角都在 30% 以上，取高的', () => {
    const r = classify({ dynamo: 40, tempo: 32, blaze: 16, steel: 12 })
    expect(r.rule).toBe('diagonal')
    expect(WHEEL[r.position].id).toBe('creator')
    expect(profile({ steel: 36, blaze: 32, dynamo: 16, tempo: 16 })).toBe('lord')
  })

  it('規則 4：發電機和節奏同為 32%，取發電機', () => {
    expect(profile({ dynamo: 32, tempo: 32, blaze: 20, steel: 16 })).toBe('creator')
  })

  it('規則 5：鋼鐵和火焰同為 32%，取火焰', () => {
    expect(profile({ steel: 32, blaze: 32, dynamo: 20, tempo: 16 })).toBe('supporter')
  })

  it('規則 6：32,32,28,8 取三者中間', () => {
    const r = classify(pct(32, 32, 28, 8))
    expect(r.rule).toBe('three')
    // 火焰、節奏、鋼鐵三種高，中間是節奏。
    expect(WHEEL[r.position].id).toBe('trader')
  })

  it('規則 6：三種都在 30% 以上', () => {
    expect(profile({ dynamo: 32, blaze: 32, tempo: 32, steel: 4 })).toBe('supporter')
  })
})

describe('每一種票數分布', () => {
  // 25 票分給四種能量的所有分法。
  const all = []
  for (let d = 0; d <= 25; d++)
    for (let b = 0; d + b <= 25; b++)
      for (let t = 0; d + b + t <= 25; t++) all.push({ dynamo: d, blaze: b, tempo: t, steel: 25 - d - b - t })

  it('都有結果，八種類型都會出現', () => {
    const seen = new Set()
    for (const votes of all) {
      const r = classify(percentages(votes))
      expect(WHEEL[r.position]).toBeDefined()
      seen.add(WHEEL[r.position].id)
    }
    expect(seen.size).toBe(8)
  })

  it('結果一定落在得票最高的能量上或它旁邊', () => {
    for (const votes of all) {
      const p = percentages(votes)
      const max = Math.max(...ENERGIES.map((e) => p[e]))
      const { energies } = WHEEL[classify(p).position]
      expect(energies.some((e) => p[e] === max || adjacent(e, ENERGIES.find((x) => p[x] === max)))).toBe(true)
    }
  })
})
