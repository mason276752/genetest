<script setup>
// 結果頁選填的「把結果送給作者」。App.vue 只在 VITE_REPORT_API 有設定、看的是自己的結果時才放這個元件。
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import {
  NICKNAME_MAX,
  TURNSTILE_KEY,
  buildBody,
  loadContact,
  loadSent,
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
})

// 上次送出時填的（兩個測驗共用），自動帶入；同意每次都要重新勾。
const contact = loadContact()
const nickname = ref(contact.nickname)
const email = ref(contact.email)
const consent = ref(false)
const website = ref('')
const token = ref('')

// 這份答案送過了就顯示「已送出」；按「再送一次」才再出現表單。
const sentCode = ref(loadSent())
const again = ref(false)
const sent = computed(() => sentCode.value === props.code && !again.value)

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

// 表單出現時放上驗證，表單收起來（已送出）時拿掉。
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
  sentCode.value = body.answers
  again.value = false
}
</script>

<template>
  <section class="report panel" aria-labelledby="report-title">
    <template v-if="sent">
      <h2 id="report-title">✓ 已送出</h2>
      <p class="report-text">
        這次的結果已經送給網站作者保存，謝謝你！<button type="button" class="link again" @click="again = true">再送一次</button>
      </p>
    </template>

    <template v-else>
      <h2 id="report-title">把結果送給作者（選填）</h2>
      <p class="report-text">
        填好暱稱和 Email、按「送出」，會把暱稱、Email 和這次的結果（每題選的答案和四種能量的票數）送給網站作者保存，不會公開。不送出的話，答案只留在你的瀏覽器裡。
      </p>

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
          <button class="btn primary" type="submit" :disabled="sending">{{ sending ? '送出中…' : '送出' }}</button>
          <p id="report-msg" class="report-msg" role="alert">{{ message }}</p>
        </div>
      </form>
    </template>
  </section>
</template>
