<script setup>
// 結果頁的「🔒 完整版報告」：送出暱稱、Email 和結果，送出成功就解鎖完整版報告。
// App.vue 只在 VITE_REPORT_API 有設定、看的是自己的結果時才放這個元件；解鎖了沒由 App.vue 決定（isUnlocked()）。
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import {
  NICKNAME_MAX,
  TURNSTILE_KEY,
  buildBody,
  loadContact,
  loadTurnstile,
  messageFor,
  saveSent,
  sendReport,
  validate,
} from '../report.js'

const props = defineProps({
  // 答案，和分享網址的 ?a= 一樣
  code: { type: String, required: true },
  // buildResult() 的結果
  result: { type: Object, required: true },
  // 完整版報告多了哪些，列在表單上面
  items: { type: Array, required: true },
  // 這份答案已經送出成功過，完整版報告解鎖了
  unlocked: { type: Boolean, default: false },
})
// 送出成功，參數是送出的答案
const emit = defineEmits(['sent'])

// 上次送出時填的（兩個測驗共用），自動帶入；同意每次都要重新勾。
const contact = loadContact()
const nickname = ref(contact.nickname)
const email = ref(contact.email)
const consent = ref(false)
const website = ref('')
const token = ref('')

// 解鎖了就只剩一行「已解鎖」；按「再送一次」才再出現表單。
const again = ref(false)
const done = computed(() => props.unlocked && !again.value)

const sending = ref(false)
const failure = ref(null)
const message = computed(() => (failure.value ? messageFor(failure.value) : ''))

const FIELD = { invalid_nickname: 'nickname', invalid_email: 'email', consent_required: 'consent' }
const bad = computed(() => FIELD[failure.value?.error] ?? null)
const nicknameEl = ref(null)
const emailEl = ref(null)
const consentEl = ref(null)
const fieldEl = { nickname: nicknameEl, email: emailEl, consent: consentEl }

// 改了有問題的那一格，就先把錯誤訊息拿掉。
watch([nickname, email, consent], () => {
  if (bad.value) failure.value = null
})

function fail(f) {
  failure.value = f
  const el = fieldEl[FIELD[f.error]]
  if (el) nextTick(() => el.value?.focus())
}

// ---------- Turnstile（VITE_TURNSTILE_SITE_KEY 有設定才有） ----------
const box = ref(null)
const turnstileDown = ref(false)
let widget = null

function dropWidget() {
  if (widget !== null) window.turnstile?.remove(widget)
  widget = null
  token.value = ''
}

function resetWidget() {
  if (widget !== null) window.turnstile?.reset(widget)
  token.value = ''
}

// 表單出現時放上驗證，表單收起來（已解鎖）時拿掉。
watch(
  box,
  async (el) => {
    dropWidget()
    if (!el) return
    try {
      const turnstile = await loadTurnstile()
      if (box.value !== el) return
      turnstileDown.value = false
      widget = turnstile.render(el, {
        sitekey: TURNSTILE_KEY,
        language: 'zh-tw',
        size: 'flexible',
        callback: (t) => {
          token.value = t
          if (failure.value?.error === 'turnstile_missing') failure.value = null
        },
        'expired-callback': () => (token.value = ''),
        'error-callback': () => {
          token.value = ''
        },
      })
    } catch {
      turnstileDown.value = true
      failure.value = { error: 'turnstile_unavailable' }
    }
  },
  { flush: 'post' },
)
onUnmounted(dropWidget)

// ---------- 送出 ----------
async function submit() {
  if (sending.value) return
  const form = { nickname: nickname.value, email: email.value, consent: consent.value, website: website.value, turnstile: token.value }
  const invalid = validate(form, { turnstile: TURNSTILE_KEY !== '' })
  if (invalid) return fail({ error: invalid === 'turnstile_missing' && turnstileDown.value ? 'turnstile_unavailable' : invalid })

  failure.value = null
  sending.value = true
  const body = buildBody(form, props.code, props.result)
  const res = await sendReport(body)
  sending.value = false

  if (!res.ok) {
    resetWidget()
    return fail(res)
  }
  saveSent({ nickname: body.nickname, email: body.email }, body.answers)
  nickname.value = body.nickname
  email.value = body.email
  consent.value = false
  again.value = false
  emit('sent', body.answers)
}
</script>

<template>
  <section v-if="done" class="report panel compact">
    <p class="report-line">
      <strong>✓ 已解鎖完整版報告</strong><button type="button" class="link again" @click="again = true">再送一次</button>
    </p>
  </section>

  <section v-else class="report panel" aria-labelledby="report-title">
    <!-- 已經解鎖、按了「再送一次」：不用再講解鎖 -->
    <h2 v-if="unlocked" id="report-title">再送一次</h2>
    <template v-else>
      <h2 id="report-title">🔒 完整版報告</h2>
      <p class="report-lead">填寫暱稱和 Email 送出後，就能看到完整版報告：</p>
      <ul class="report-items">
        <li v-for="item in items" :key="item">{{ item }}</li>
      </ul>
    </template>
    <p class="report-text">暱稱、Email 和這次的結果（每題選的答案和四種能量的票數）會送給網站作者保存，不會公開。</p>

    <form class="report-form" novalidate @submit.prevent="submit()">
      <div class="fields">
        <label class="field">
          <span>暱稱</span>
          <input
            ref="nicknameEl"
            v-model="nickname"
            type="text"
            name="nickname"
            autocomplete="nickname"
            :maxlength="NICKNAME_MAX"
            :placeholder="`${NICKNAME_MAX} 個字以內`"
            required
            :aria-invalid="bad === 'nickname'"
            aria-describedby="report-msg"
          >
        </label>
        <label class="field">
          <span>Email</span>
          <input
            ref="emailEl"
            v-model="email"
            type="email"
            name="email"
            autocomplete="email"
            inputmode="email"
            autocapitalize="off"
            spellcheck="false"
            maxlength="254"
            placeholder="name@example.com"
            required
            :aria-invalid="bad === 'email'"
            aria-describedby="report-msg"
          >
        </label>
      </div>

      <label class="check">
        <input
          ref="consentEl"
          v-model="consent"
          type="checkbox"
          name="consent"
          required
          :aria-invalid="bad === 'consent'"
          aria-describedby="report-msg"
        >
        <span>我同意把暱稱、Email 和這次的結果送給網站作者保存</span>
      </label>

      <!-- 給機器人填的陷阱欄位：人看不到也按不到，有填的就是機器人。 -->
      <div class="hp" aria-hidden="true">
        <label>網站（請留空）<input v-model="website" type="text" name="website" tabindex="-1" autocomplete="off"></label>
      </div>

      <div v-if="TURNSTILE_KEY" ref="box" class="turnstile"></div>

      <div class="send">
        <button class="btn primary" type="submit" :disabled="sending">
          {{ sending ? '送出中…' : unlocked ? '送出' : '送出，看完整版報告' }}
        </button>
        <p id="report-msg" class="report-msg" role="alert">{{ message }}</p>
      </div>
    </form>
  </section>
</template>
