<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { questions } from './data/questions.js'
import { ENERGY, WHEEL } from './data/profiles.js'
import { ENERGIES, classify, percentages, tally } from './score.js'
import { explain } from './explain.js'
import { buildResult, isUnlocked, loadSent, enabled as reportEnabled } from './report.js'
import Wheel from './components/Wheel.vue'
import ReportForm from './components/ReportForm.vue'

const N = questions.length
const STORE = 'genetest:answers'

// 結果的網址：?a= 後面是 25 個 1–4，依序是每題選第幾個。可以存起來或分享給別人。
const fromCode = (code) => (/^[1-4]{25}$/.test(code ?? '') ? [...code].map((c) => Number(c) - 1) : null)
const toCode = (list) => list.map((c) => c + 1).join('')

function loadSaved() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE))
    if (Array.isArray(saved) && saved.length === N && saved.every((c) => c === null || (c >= 0 && c <= 3))) return saved
  } catch {
    // 沒存過，或存的東西壞了
  }
  return Array(N).fill(null)
}

const saved = loadSaved()
const fromUrl = fromCode(new URLSearchParams(location.search).get('a'))
// 打開別人分享的結果：只看，不蓋掉自己作答的進度。
const viewingShared = ref(!!fromUrl && toCode(fromUrl) !== toCode(saved))
const answers = ref(fromUrl ?? saved)
const view = ref(fromUrl ? 'result' : 'intro')

const answered = computed(() => answers.value.filter((c) => c !== null).length)
const complete = computed(() => answered.value === N)

watch(
  answers,
  (list) => {
    if (!viewingShared.value) localStorage.setItem(STORE, JSON.stringify(list))
  },
  { deep: true },
)

function setUrl(code) {
  const url = new URL(location.href)
  if (code) url.searchParams.set('a', code)
  else url.searchParams.delete('a')
  history.replaceState(null, '', url)
}

// ---------- 作答 ----------
const current = ref(0)
const question = computed(() => questions[current.value])
let advance = 0

function firstUnanswered(from = 0) {
  const after = answers.value.findIndex((c, i) => i >= from && c === null)
  return after >= 0 ? after : answers.value.indexOf(null)
}

// 離開別人分享的結果，回到自己的答案。
function leaveShared() {
  if (!viewingShared.value) return
  viewingShared.value = false
  answers.value = loadSaved()
}

function home() {
  clearTimeout(advance)
  leaveShared()
  setUrl(null)
  view.value = 'intro'
}

function start({ fresh = false } = {}) {
  clearTimeout(advance)
  leaveShared()
  if (fresh) answers.value = Array(N).fill(null)
  confirmRetake.value = false
  setUrl(null)
  current.value = Math.max(0, firstUnanswered())
  view.value = 'quiz'
  window.scrollTo({ top: 0 })
}

function choose(i) {
  answers.value[current.value] = i
  clearTimeout(advance)
  // 讓選到的那一項亮一下再換題。
  advance = setTimeout(() => {
    const next = firstUnanswered(current.value + 1)
    if (next < 0) finish()
    else current.value = next
  }, 220)
}

function go(step) {
  clearTimeout(advance)
  const to = current.value + step
  if (to >= 0 && to < N) current.value = to
}

function finish() {
  if (!complete.value) return
  setUrl(toCode(answers.value))
  view.value = 'result'
  window.scrollTo({ top: 0 })
}

// 題目裡的「不」標出來，免得看漏。
const parts = computed(() =>
  question.value.text.split(/(「不」)/).map((t) => ({ text: t === '「不」' ? '不' : t, not: t === '「不」' })),
)
const negative = computed(() => parts.value.some((p) => p.not))

function onKey(e) {
  if (view.value !== 'quiz' || e.metaKey || e.ctrlKey || e.altKey) return
  if (/^[1-4]$/.test(e.key)) choose(Number(e.key) - 1)
  else if (e.key === 'ArrowLeft') go(-1)
  else if (e.key === 'ArrowRight' && answers.value[current.value] !== null) go(1)
  else return
  e.preventDefault()
}
onMounted(() => window.addEventListener('keydown', onKey))
onUnmounted(() => window.removeEventListener('keydown', onKey))

// ---------- 結果 ----------
const votes = computed(() => tally(questions, answers.value))
const pct = computed(() => percentages(votes.value))
const verdict = computed(() => classify(pct.value))
const profile = computed(() => WHEEL[verdict.value.position])
const reason = computed(() => explain(verdict.value, pct.value))
const ranked = computed(() => [...ENERGIES].sort((x, y) => votes.value[y] - votes.value[x]))

// ---------- 完整版報告（VITE_REPORT_API 有設定才有這一關） ----------
// 基礎報告：天賦類型、說明、那一圈、四種能量和怎麼判定的。完整版再加上強項、要注意、建議，和下面八種類型的完整說明。
// 自己的結果要這一份答案送出成功過才解鎖；別人分享的只看得到基礎報告。沒開送出功能時一律是完整版。
// 送給作者的結果是票數，不是百分比。
const reportResult = computed(() => buildResult(votes.value, verdict.value))
const sentCode = ref(loadSent())
const unlocked = computed(() =>
  isUnlocked({ enabled: reportEnabled, shared: viewingShared.value, sent: sentCode.value, code: toCode(answers.value) }),
)
const fullItems = ['你的強項', '要注意的地方', '給你的建議', '八種天賦類型的完整說明']

// 送出成功：馬上解鎖，捲到剛出現的強項、要注意、建議。
const fullEl = ref(null)
function onSent(code) {
  const was = unlocked.value
  sentCode.value = code
  if (was) return
  nextTick(() => {
    const el = fullEl.value
    if (!el) return
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' })
    // 鍵盤和螢幕閱讀器的焦點也跟過去（送出按鈕已經不見了）。
    el.setAttribute('tabindex', '-1')
    el.focus({ preventScroll: true })
  })
}

const toast = ref('')
let toastTimer = 0
function say(msg) {
  toast.value = msg
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (toast.value = ''), 2200)
}

async function share() {
  const url = location.href
  const text = `我的天賦類型是「${profile.value.name}」：${profile.value.tagline}`
  if (navigator.share) {
    try {
      await navigator.share({ title: '天賦測驗', text, url })
    } catch {
      // 取消分享
    }
    return
  }
  try {
    await navigator.clipboard.writeText(url)
    say('已複製結果的連結')
  } catch {
    say('複製失敗，請直接複製網址列')
  }
}

// 自己的結果按「重新測驗」要再按一次確認，免得不小心清掉答案。
const confirmRetake = ref(false)
function retake() {
  if (viewingShared.value) return home()
  if (!confirmRetake.value) {
    confirmRetake.value = true
    return
  }
  start({ fresh: true })
}
</script>

<template>
  <div class="app">
    <header class="top">
      <a class="brand" href="./" @click.prevent="home()">
        <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
          <defs><clipPath id="r"><rect width="32" height="32" rx="8" /></clipPath></defs>
          <g clip-path="url(#r)">
            <path d="M0 0h32L16 16z" fill="#d97706" />
            <path d="M32 0v32L16 16z" fill="#dc2626" />
            <path d="M32 32H0l16-16z" fill="#16a34a" />
            <path d="M0 32V0l16 16z" fill="#2563eb" />
          </g>
          <circle cx="16" cy="16" r="5" fill="#fff" />
        </svg>
        <span>天賦測驗</span>
      </a>
      <span v-if="view === 'quiz'" class="count">{{ current + 1 }} / {{ N }}</span>
    </header>

    <!-- ---------- 開始 ---------- -->
    <main v-if="view === 'intro'" class="intro">
      <h1>找出你的天賦類型</h1>
      <p class="lead">
        25 題、約 5 分鐘。每題選一個最像你的答案，看你身上「發電機、火焰、節奏、鋼鐵」四種能量各占多少，再對應到八種天賦類型。
      </p>

      <div class="energies">
        <div v-for="e in ENERGIES" :key="e" class="energy panel" :style="{ '--c': ENERGY[e].color }">
          <h3><span class="dot" aria-hidden="true"></span>{{ ENERGY[e].name }} <small>{{ ENERGY[e].en }}</small></h3>
          <p class="ask etext">{{ ENERGY[e].question }}</p>
          <p>{{ ENERGY[e].text }}</p>
        </div>
      </div>

      <div class="actions">
        <template v-if="answered === 0">
          <button class="btn primary big" @click="start()">開始測驗 →</button>
        </template>
        <template v-else-if="complete">
          <button class="btn primary big" @click="finish()">看上次的結果 →</button>
          <button class="btn big" @click="start({ fresh: true })">重新測驗</button>
        </template>
        <template v-else>
          <button class="btn primary big" @click="start()">繼續作答（已答 {{ answered }} 題）→</button>
          <button class="btn big" @click="start({ fresh: true })">從頭開始</button>
        </template>
      </div>
      <p class="note">憑第一直覺選就好，沒有對錯。<template v-if="reportEnabled">答案在你的瀏覽器裡計算，不用填資料就能看基礎報告；想看完整版報告，再到結果頁填暱稱和 Email 送出。</template><template v-else>答案只在你的瀏覽器裡計算，不會上傳。</template></p>
    </main>

    <!-- ---------- 作答 ---------- -->
    <main v-else-if="view === 'quiz'" class="quiz">
      <div class="progress" role="progressbar" :aria-valuenow="answered" aria-valuemin="0" :aria-valuemax="N" aria-label="已作答">
        <span :style="{ width: `${(answered / N) * 100}%` }"></span>
      </div>

      <section class="card panel" :key="current">
        <p class="qnum">第 {{ current + 1 }} 題</p>
        <h2 class="qtext">
          <template v-for="(p, i) in parts" :key="i"><strong v-if="p.not" class="not">「不」</strong><template v-else>{{ p.text }}</template></template>
        </h2>
        <p v-if="negative" class="hint">這題反過來問：選最<strong>不</strong>符合的那一項。</p>

        <div class="options" role="group" :aria-label="question.text">
          <button
            v-for="(o, i) in question.options"
            :key="i"
            class="option"
            :aria-pressed="answers[current] === i"
            @click="choose(i)"
          >
            <span class="key" aria-hidden="true">{{ i + 1 }}</span>
            <span>{{ o.text }}</span>
          </button>
        </div>
      </section>

      <nav class="steps">
        <button class="btn" :disabled="current === 0" @click="go(-1)">← 上一題</button>
        <button v-if="complete" class="btn primary" @click="finish()">看結果 →</button>
        <button v-else class="btn" :disabled="answers[current] === null || current === N - 1" @click="go(1)">下一題 →</button>
      </nav>
      <p class="note keys">鍵盤：按 1–4 選答案，← → 換題。</p>
    </main>

    <!-- ---------- 結果 ---------- -->
    <main v-else class="result">
      <p v-if="viewingShared" class="shared panel">
        這是別人分享的測驗結果。<button class="link" @click="home()">我也來測 →</button>
      </p>

      <section class="hero panel">
        <div class="hero-text">
          <p class="kicker">{{ viewingShared ? '這位朋友' : '你' }}的天賦類型</p>
          <h1>{{ profile.name }} <small>{{ profile.en }}</small></h1>
          <p class="combo">
            <span v-for="(e, i) in profile.energies" :key="e" class="etext" :style="{ color: ENERGY[e].color }">{{ i ? ' × ' : '' }}{{ ENERGY[e].name }}</span>
          </p>
          <p class="tagline">{{ profile.tagline }}</p>
          <p class="desc">{{ profile.text }}</p>
        </div>
        <Wheel :selected="verdict.position" :pct="pct" />
      </section>

      <section class="grid">
        <div class="panel block">
          <h2>四種能量</h2>
          <ul class="bars">
            <li v-for="e in ranked" :key="e" :style="{ '--c': ENERGY[e].color }">
              <span class="label">{{ ENERGY[e].name }}</span>
              <span class="track"><span :style="{ width: `${pct[e]}%` }"></span></span>
              <span class="value">{{ pct[e] }}%<small> · {{ votes[e] }} 票</small></span>
            </li>
          </ul>
          <details class="why">
            <summary>怎麼判定的</summary>
            <p>{{ reason }}</p>
          </details>
        </div>

        <div v-if="unlocked" ref="fullEl" class="panel block">
          <h2>強項</h2>
          <ul class="list">
            <li v-for="s in profile.strengths" :key="s">{{ s }}</li>
          </ul>
          <h2>要注意</h2>
          <ul class="list">
            <li v-for="s in profile.watch" :key="s">{{ s }}</li>
          </ul>
          <h2>建議</h2>
          <ul class="list">
            <li v-for="s in profile.tips" :key="s">{{ s }}</li>
          </ul>
        </div>
      </section>

      <ReportForm
        v-if="reportEnabled && !viewingShared"
        :code="toCode(answers)"
        :result="reportResult"
        :items="fullItems"
        :unlocked="unlocked"
        @sent="onSent"
      />
      <section v-else-if="reportEnabled" class="report panel compact">
        <p class="report-line">🔒 完整版報告只有做測驗的本人看得到。<button class="link" @click="home()">我也來測 →</button></p>
      </section>

      <div class="actions">
        <button v-if="!viewingShared" class="btn primary" @click="share()">分享結果</button>
        <button v-if="!viewingShared" class="btn" @click="start()">檢查我的答案</button>
        <button class="btn" @click="retake()">{{ viewingShared ? '我也來測' : confirmRetake ? '確定要清掉答案重測？' : '重新測驗' }}</button>
      </div>

      <section class="others">
        <h2>八種天賦類型</h2>
        <p class="lead">每個人身上四種能量都有，只是比例不同。看看其他類型，也能知道該找哪種夥伴互補。</p>
        <div class="types">
          <template v-for="(p, i) in WHEEL" :key="p.id">
            <details v-if="unlocked" class="type panel" :class="{ mine: i === verdict.position }">
              <summary>
                <span class="tname">{{ p.name }} <small>{{ p.en }}</small></span>
                <span class="tcombo">
                  <span v-for="(e, k) in p.energies" :key="e" class="etext" :style="{ color: ENERGY[e].color }">{{ k ? ' × ' : '' }}{{ ENERGY[e].name }}</span>
                </span>
                <span class="ttag">{{ p.tagline }}</span>
              </summary>
              <p>{{ p.text }}</p>
              <p><strong>強項：</strong>{{ p.strengths.join('、') }}</p>
              <p><strong>要注意：</strong>{{ p.watch.join('、') }}</p>
            </details>
            <!-- 還沒解鎖：只有一行摘要，不能點開 -->
            <div v-else class="type panel" :class="{ mine: i === verdict.position }">
              <div class="tsum">
                <span class="tname">{{ p.name }} <small>{{ p.en }}</small></span>
                <span class="tcombo">
                  <span v-for="(e, k) in p.energies" :key="e" class="etext" :style="{ color: ENERGY[e].color }">{{ k ? ' × ' : '' }}{{ ENERGY[e].name }}</span>
                </span>
                <span class="ttag">{{ p.tagline }}</span>
              </div>
            </div>
          </template>
        </div>
      </section>
    </main>

    <footer>
      天賦測驗 · 以財富原動力（Wealth Dynamics）的四種能量、八種類型為架構的簡易版，不是官方測驗，結果僅供參考 ·
      <a href="../">更多工具</a> ·
      <a href="https://github.com/mason276752/genetest">GitHub 原始碼</a>
    </footer>

    <div class="toast" :class="{ show: toast }" role="status" aria-live="polite">{{ toast }}</div>
  </div>
</template>
