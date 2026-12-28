// 選填的「把結果送給作者」。只有建置時設定了 VITE_REPORT_API 才會出現表單；
// 沒設定時 enabled 是 false，結果頁和現在一樣，也不會連到任何地方。
// VITE_TURNSTILE_SITE_KEY 也有設定的話，表單裡會放 Cloudflare Turnstile 驗證。
import { WHEEL } from './data/profiles.js'
import { ENERGIES } from './score.js'

export const QUIZ = 'genetest'

const BASE = (import.meta.env.VITE_REPORT_API ?? '').trim()
export const enabled = BASE !== ''
export const TURNSTILE_KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY ?? '').trim()

// 送出成功後記下暱稱和 Email，下次自動帶入；動物性格測驗也用同一個 key，所以兩個測驗互相帶得到。
export const CONTACT = 'quiz:contact'
// 送出過的答案（和分享網址的 ?a= 一樣），同一份答案再看結果時顯示「已送出」。
export const SENT = `${QUIZ}:sent`

export const NICKNAME_MAX = 30

// 完整版報告看不看得到。沒開送出功能時一律看得到（和原本一樣）；開了的話，別人分享的結果只看得到基礎報告，
// 自己的結果要這一份答案送出成功過（code 和 <quiz>:sent 一樣）才看得到。答案改了就要再送一次。
// 這只是在瀏覽器裡擋：內容都在公開的原始碼和打包好的 JS 裡，不是真的保密。
export function isUnlocked({ enabled, shared, sent, code }) {
  if (!enabled) return true
  if (shared) return false
  return typeof code === 'string' && code !== '' && sent === code
}

export const endpoint = (base) => `${base.trim().replace(/\/+$/, '')}/v1/reports/${QUIZ}`

// 送出的 result：四種能量各得幾票（tally() 的票數，不是百分比，加起來 25），和天賦類型（WHEEL 的 id）。
export function buildResult(votes, verdict) {
  return {
    votes: Object.fromEntries(ENERGIES.map((e) => [e, votes[e]])),
    profile: WHEEL[verdict.position].id,
  }
}

// 送出的內容。code 是答案（25 個 1–4，和分享網址的 ?a= 一樣），result 來自 buildResult()。
// website 是給機器人填的陷阱欄位，畫面上看不到，一律送出；turnstile 只有開了 Turnstile 才送。
export function buildBody(form, code, result) {
  const body = {
    nickname: (form.nickname ?? '').trim(),
    email: (form.email ?? '').trim(),
    consent: form.consent === true,
    answers: code,
    result,
    website: form.website ?? '',
  }
  if (form.turnstile) body.turnstile = form.turnstile
  return body
}

const EMAIL = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/

// 送出前先在瀏覽器檢查一次。回傳錯誤代碼（和後端的一樣，共用 MESSAGES），沒問題回傳 null。
// 暱稱的長度照 JavaScript 的 length 算（和 <input maxlength> 一樣），emoji 會算兩個字。
export function validate(form, { turnstile = false } = {}) {
  const nickname = (form.nickname ?? '').trim()
  const email = (form.email ?? '').trim()
  if (nickname.length < 1 || nickname.length > NICKNAME_MAX) return 'invalid_nickname'
  if (email.length > 254 || !EMAIL.test(email)) return 'invalid_email'
  if (form.consent !== true) return 'consent_required'
  if (turnstile && !form.turnstile) return 'turnstile_missing'
  return null
}

export const MESSAGES = {
  invalid_nickname: `暱稱請填 1 到 ${NICKNAME_MAX} 個字。`,
  invalid_email: 'Email 的格式不太對，請再檢查一下。',
  consent_required: '請先勾選同意，才能送出。',
  turnstile_missing: '驗證還沒完成，請等一下或完成驗證後再按送出。',
  turnstile_unavailable: '驗證載入失敗，請檢查網路後重新整理頁面再試。',
  invalid_answers: '答案的資料有問題，請重新整理頁面再試一次。',
  invalid_result: '結果的資料有問題，請重新整理頁面再試一次。',
  bad_request: '送出的資料格式不對，請重新整理頁面再試一次。',
  origin_not_allowed: '只能從測驗的正式網站送出。',
  turnstile_failed: '驗證沒有通過，請重新驗證後再送出一次。',
  unknown_quiz: '目前沒辦法收這個測驗的結果，請晚點再試。',
  too_large: '送出的資料太大了，請把暱稱或 Email 改短一點再試。',
  rate_limited: '送出太多次了，請過一會兒再試。',
  busy: '現在有點忙，請稍後再試一次。',
  network: '連不上伺服器，請檢查網路後再試一次。',
  timeout: '等太久沒有回應，請稍後再試一次。',
}

// 錯誤代碼換成給人看的訊息。傳 validate() 的代碼，或 sendReport() 失敗時回傳的整個物件都可以。
export function messageFor(failure) {
  const { error, status = 0, retryAfter = null } = typeof failure === 'string' ? { error: failure } : failure
  if (error === 'rate_limited' && retryAfter > 0) {
    const wait = retryAfter < 60 ? `${retryAfter} 秒` : `${Math.ceil(retryAfter / 60)} 分鐘`
    return `送出太多次了，請 ${wait}後再試。`
  }
  return MESSAGES[error] ?? (status ? `送出失敗（錯誤 ${status}），請稍後再試一次。` : '送出失敗，請稍後再試一次。')
}

// 後端沒給錯誤代碼時（例如中間的代理回了 HTML），只認得出這幾種狀態碼。
const BY_STATUS = { 413: 'too_large', 429: 'rate_limited', 503: 'busy' }

// 送出。成功回傳 { ok: true }；失敗回傳 { ok: false, error, status, retryAfter }，error 是錯誤代碼。
export async function sendReport(body, { url = endpoint(BASE), fetch: request = globalThis.fetch, timeout = 20000 } = {}) {
  let res
  try {
    res = await request(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout?.(timeout),
    })
  } catch (e) {
    return { ok: false, error: e?.name === 'TimeoutError' ? 'timeout' : 'network', status: 0, retryAfter: null }
  }

  let data = null
  try {
    data = await res.json()
  } catch {
    // 不是 JSON
  }
  // 只有照約定回 202 {"ok":true} 才算成功（才會解鎖完整版報告）。
  if (res.status === 202 && data?.ok === true) return { ok: true }

  const seconds = Number.parseInt(res.headers?.get('Retry-After') ?? '', 10)
  return {
    ok: false,
    error: (typeof data?.error === 'string' && data.error) || BY_STATUS[res.status] || 'unknown',
    status: res.status,
    retryAfter: seconds > 0 ? seconds : null,
  }
}

export function loadContact() {
  try {
    const saved = JSON.parse(localStorage.getItem(CONTACT))
    return {
      nickname: typeof saved?.nickname === 'string' ? saved.nickname : '',
      email: typeof saved?.email === 'string' ? saved.email : '',
    }
  } catch {
    return { nickname: '', email: '' }
  }
}

export function loadSent() {
  try {
    return localStorage.getItem(SENT)
  } catch {
    return null
  }
}

export function saveSent({ nickname, email }, code) {
  try {
    localStorage.setItem(CONTACT, JSON.stringify({ nickname, email }))
    localStorage.setItem(SENT, code)
  } catch {
    // 瀏覽器不讓存，只是下次不會自動帶入
  }
}

// Turnstile 的 script 只載入一次。
let script = null
export function loadTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  script ??= new Promise((resolve, reject) => {
    const el = document.createElement('script')
    el.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    el.async = true
    el.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('turnstile')))
    el.onerror = () => {
      // 載入失敗：拿掉，下次再試一次
      script = null
      el.remove()
      reject(new Error('turnstile'))
    }
    document.head.append(el)
  })
  return script
}
