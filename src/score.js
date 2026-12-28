// 計分：每題選一項，一項一票；四種能量各得幾票，換成百分比（25 題，一票 4%），再照下面的規則決定天賦類型。
//
// 四種能量照順時針排成一圈：發電機 → 火焰 → 節奏 → 鋼鐵 → 回到發電機。相鄰的兩種之間各有一種類型，
// 所以一圈共八種（見 data/profiles.js 的 WHEEL）；隔著一個的（發電機和節奏、火焰和鋼鐵）是對角，中間沒有類型。
//
// 規則照「天賦測驗對照表.xlsx」的「原始」表，表上的例子都寫在 score.test.js 裡：
//   1. 只有一種能量在 30% 以上，或都沒有：取最高的。
//   2. 最高的兩種相差 12%（含）以內，第三名比第二名少 8%（含）以上：取兩者中間。（28,32,20,20、28,40,20,12）
//   3. 對角的兩種都在 30% 以上：取高的。
//   4. 發電機和節奏同分 32%：取發電機。
//   5. 鋼鐵和火焰同分 32%：取火焰。
//   6. 三種在 30% 左右以上：取三者中間的那一種。（32,32,28,8）
// 表上沒寫到、這裡補的：
//   - 規則 2 的兩種如果是對角，中間沒有類型，改用後面的規則（通常取高的）。
//   - 規則 6 的「三種」：三種都在 30% 以上；或兩種在 30% 以上、彼此相鄰，第三名離第二名不到 8%（表上的例子 32,32,28,8）。
//     中間那一種就是最低那一種的對角。對角的兩種都在 30% 以上、第三名也接近時，照規則 3。
//   - 規則 4、5 不只 32%：對角同分都是發電機優先於節奏、火焰優先於鋼鐵。
//   - 規則 1 最高的有兩種同分：相鄰的取中間，對角的照規則 4、5；三種同分取三者中間。
//   - 兩種在 30% 以上、彼此相鄰，但第一名領先超過 12%：取最高的。

export const ENERGIES = ['dynamo', 'blaze', 'tempo', 'steel']

// 在八種類型那一圈上的位置：能量自己在偶數格，相鄰兩種的中間在奇數格。
const POSITION = { dynamo: 0, blaze: 2, tempo: 4, steel: 6 }

export const opposite = (e) => ENERGIES[(ENERGIES.indexOf(e) + 2) % 4]
export const adjacent = (x, y) => x !== y && opposite(x) !== y

// 對角同分時優先的那一個（規則 4、5）。
const preferred = (x, y) => (x === 'dynamo' || x === 'blaze' ? x : y)

// 相鄰兩種能量中間那一格。
function between(x, y) {
  const [a, b] = [POSITION[x], POSITION[y]].sort((m, n) => m - n)
  return b - a === 6 ? 7 : a + 1
}

// answers：每題選第幾個選項（0–3），沒答的是 null。
export function tally(questions, answers) {
  const votes = Object.fromEntries(ENERGIES.map((e) => [e, 0]))
  answers.forEach((choice, i) => {
    if (choice != null) votes[questions[i].options[choice].energy] += 1
  })
  return votes
}

export function percentages(votes) {
  const total = ENERGIES.reduce((sum, e) => sum + votes[e], 0)
  return Object.fromEntries(ENERGIES.map((e) => [e, total ? (votes[e] * 100) / total : 0]))
}

// 回傳 { position: 0–7（data/profiles.js 的 WHEEL）, rule, energies: 決定結果的能量, sorted: 由高到低 }
// rule：'two' 兩者中間、'three' 三者中間、'diagonal' 對角取高、'top' 取最高、'lead' 明顯領先。
export function classify(pct) {
  // 同分時照 ENERGIES 的順序排（sort 是穩定的）。
  const sorted = [...ENERGIES].sort((x, y) => pct[y] - pct[x])
  const [a, b, c] = sorted.map((e) => pct[e])
  const high = sorted.filter((e) => pct[e] >= 30)
  const result = (rule, energies, position) => ({ rule, energies, position, sorted })
  const pure = (rule, e, energies = [e]) => result(rule, energies, POSITION[e])

  // 規則 2：兩種明顯比其他高，取中間。
  if (a - b <= 12 && b - c >= 8 && adjacent(sorted[0], sorted[1])) {
    return result('two', sorted.slice(0, 2), between(sorted[0], sorted[1]))
  }

  // 規則 6：三種都高，取中間（最低那一種的對角）。
  if (high.length >= 3 || (high.length === 2 && adjacent(high[0], high[1]) && b - c < 8)) {
    return pure('three', opposite(sorted[3]), sorted.slice(0, 3))
  }

  // 規則 3、4、5：對角的兩種都在 30% 以上，取高的；同分照優先順序。
  if (high.length === 2 && !adjacent(high[0], high[1])) {
    return pure('diagonal', a > b ? sorted[0] : preferred(sorted[0], sorted[1]), sorted.slice(0, 2))
  }

  // 規則 1：只有一種在 30% 以上或都沒有，取最高的。
  if (high.length <= 1) {
    const best = sorted.filter((e) => pct[e] === a)
    if (best.length === 2) {
      return adjacent(best[0], best[1])
        ? result('top', best, between(best[0], best[1]))
        : pure('top', preferred(best[0], best[1]), best)
    }
    if (best.length === 3) return pure('top', opposite(sorted[3]), best)
    return pure('top', sorted[0])
  }

  // 兩種在 30% 以上、彼此相鄰，但第一名領先超過 12%。
  return pure('lead', sorted[0])
}
