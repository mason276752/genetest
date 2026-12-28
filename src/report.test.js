import { describe, expect, it } from 'vitest'
import { questions } from './data/questions.js'
import { WHEEL } from './data/profiles.js'
import { classify, percentages, tally } from './score.js'
import { MESSAGES, QUIZ, buildBody, buildResult, endpoint, isUnlocked, messageFor, sendReport, validate } from './report.js'

const form = (more = {}) => ({ nickname: '小明', email: 'me@example.com', consent: true, website: '', turnstile: '', ...more })
const votesOf = (code) => tally(questions, [...code].map((c) => Number(c) - 1))
const resultOf = (code) => {
  const votes = votesOf(code)
  return buildResult(votes, classify(percentages(votes)))
}

describe('送出的內容', () => {
  const code = '1234123412341234123412341'

  it('照後端的格式：暱稱和 Email 去掉前後空白，answers 和分享網址的一樣', () => {
    const body = buildBody(form({ nickname: '  小明 ', email: ' me@example.com  ' }), code, resultOf(code))
    expect(body).toEqual({
      nickname: '小明',
      email: 'me@example.com',
      consent: true,
      answers: code,
      result: { votes: { dynamo: 5, blaze: 7, tempo: 8, steel: 5 }, profile: 'dealmaker' },
      website: '',
    })
    expect(JSON.parse(JSON.stringify(body))).toEqual(body)
  })

  it('votes 是 tally() 的票數，不是百分比，加起來 25', () => {
    const votes = votesOf(code)
    const result = buildResult(votes, classify(percentages(votes)))
    expect(result.votes).toEqual(votes)
    expect(result.votes).not.toBe(votes)
    expect(Object.values(result.votes).reduce((a, b) => a + b, 0)).toBe(25)
    expect(Object.values(result.votes).every(Number.isInteger)).toBe(true)
  })

  it('profile 是 WHEEL 上那一格的 id', () => {
    expect(resultOf('1111111111111111111111111').profile).toBe('mechanic')
    expect(resultOf('2222222222222222222222222').profile).toBe('creator')
    for (let position = 0; position < 8; position++) {
      const { profile } = buildResult({ dynamo: 7, blaze: 6, tempo: 6, steel: 6 }, { position })
      expect(profile).toBe(WHEEL[position].id)
    }
  })

  it('陷阱欄位一律送出，有填也照送', () => {
    expect(buildBody(form({ website: 'http://spam' }), code, resultOf(code)).website).toBe('http://spam')
    expect(buildBody(form({ website: undefined }), code, resultOf(code)).website).toBe('')
  })

  it('turnstile 只有拿到 token 才送', () => {
    expect(buildBody(form(), code, resultOf(code))).not.toHaveProperty('turnstile')
    expect(buildBody(form({ turnstile: 'tok' }), code, resultOf(code)).turnstile).toBe('tok')
  })

  it('consent 只有勾了才是 true', () => {
    expect(buildBody(form({ consent: false }), code, resultOf(code)).consent).toBe(false)
    expect(buildBody(form({ consent: 'on' }), code, resultOf(code)).consent).toBe(false)
  })
})

describe('完整版報告解鎖了沒', () => {
  const code = '1234123412341234123412341'

  it('沒開送出功能：一律是完整版，別人分享的也是', () => {
    expect(isUnlocked({ enabled: false, shared: false, sent: null, code })).toBe(true)
    expect(isUnlocked({ enabled: false, shared: true, sent: null, code })).toBe(true)
  })

  it('自己的結果：這一份答案送出成功過才解鎖', () => {
    expect(isUnlocked({ enabled: true, shared: false, sent: code, code })).toBe(true)
    expect(isUnlocked({ enabled: true, shared: false, sent: null, code })).toBe(false)
  })

  it('答案改了（送過的是另一份）：要再送一次', () => {
    expect(isUnlocked({ enabled: true, shared: false, sent: '2234123412341234123412341', code })).toBe(false)
  })

  it('別人分享的結果：只有基礎報告，就算答案和自己送過的一樣', () => {
    expect(isUnlocked({ enabled: true, shared: true, sent: code, code })).toBe(false)
    expect(isUnlocked({ enabled: true, shared: true, sent: null, code })).toBe(false)
  })

  it('沒有答案時不會因為兩邊都是空的就解鎖', () => {
    expect(isUnlocked({ enabled: true, shared: false, sent: '', code: '' })).toBe(false)
    expect(isUnlocked({ enabled: true, shared: false, sent: undefined, code: undefined })).toBe(false)
  })
})

describe('網址', () => {
  it('去掉結尾的 /，接上 /v1/reports/genetest', () => {
    expect(QUIZ).toBe('genetest')
    expect(endpoint('https://r.example.dev')).toBe('https://r.example.dev/v1/reports/genetest')
    expect(endpoint('https://r.example.dev/')).toBe('https://r.example.dev/v1/reports/genetest')
    expect(endpoint(' https://r.example.dev/api/ ')).toBe('https://r.example.dev/api/v1/reports/genetest')
  })
})

describe('送出前的檢查', () => {
  it('都填好了：沒問題', () => {
    expect(validate(form())).toBe(null)
    expect(validate(form({ nickname: ' 小明 ', email: ' me@example.com ' }))).toBe(null)
  })

  it('暱稱 1 到 30 個字，前後的空白不算', () => {
    expect(validate(form({ nickname: '' }))).toBe('invalid_nickname')
    expect(validate(form({ nickname: '   ' }))).toBe('invalid_nickname')
    expect(validate(form({ nickname: undefined }))).toBe('invalid_nickname')
    expect(validate(form({ nickname: '字' }))).toBe(null)
    expect(validate(form({ nickname: '字'.repeat(30) }))).toBe(null)
    expect(validate(form({ nickname: ` ${'字'.repeat(30)} ` }))).toBe(null)
    expect(validate(form({ nickname: '字'.repeat(31) }))).toBe('invalid_nickname')
  })

  it('Email 的格式', () => {
    for (const email of ['me@example.com', 'a.b+tag@mail.example.com.tw', 'ME@EXAMPLE.COM']) {
      expect(validate(form({ email }))).toBe(null)
    }
    for (const email of ['', 'me', 'me@', '@example.com', 'me@example', 'me@@example.com', 'me @example.com',
      'me@exa mple.com', 'me@example..com', 'me@.example.com', 'me@example.com.', `${'a'.repeat(250)}@example.com`]) {
      expect(validate(form({ email })), email).toBe('invalid_email')
    }
  })

  it('一定要勾同意', () => {
    expect(validate(form({ consent: false }))).toBe('consent_required')
    expect(validate(form({ consent: undefined }))).toBe('consent_required')
  })

  it('有開 Turnstile 時要先拿到 token', () => {
    expect(validate(form(), { turnstile: true })).toBe('turnstile_missing')
    expect(validate(form({ turnstile: 'tok' }), { turnstile: true })).toBe(null)
    expect(validate(form())).toBe(null)
  })

  it('一次只回報第一個問題：暱稱、Email、同意', () => {
    expect(validate({ nickname: '', email: 'x', consent: false })).toBe('invalid_nickname')
    expect(validate({ nickname: '小明', email: 'x', consent: false })).toBe('invalid_email')
  })
})

describe('錯誤訊息', () => {
  it('後端的每個錯誤代碼都有中文訊息', () => {
    const codes = ['invalid_email', 'invalid_nickname', 'consent_required', 'invalid_answers', 'invalid_result', 'bad_request',
      'origin_not_allowed', 'turnstile_failed', 'unknown_quiz', 'too_large', 'rate_limited', 'busy']
    for (const code of codes) expect(MESSAGES[code], code).toMatch(/[\u4e00-\u9fff]/)
  })

  it('太多次：有 Retry-After 就說要等多久', () => {
    expect(messageFor({ error: 'rate_limited', retryAfter: 30 })).toBe('送出太多次了，請 30 秒後再試。')
    expect(messageFor({ error: 'rate_limited', retryAfter: 90 })).toBe('送出太多次了，請 2 分鐘後再試。')
    expect(messageFor({ error: 'rate_limited', retryAfter: null })).toBe(MESSAGES.rate_limited)
  })

  it('不認得的錯誤', () => {
    expect(messageFor({ error: 'unknown', status: 502 })).toBe('送出失敗（錯誤 502），請稍後再試一次。')
    expect(messageFor('whatever')).toBe('送出失敗，請稍後再試一次。')
    expect(messageFor('invalid_email')).toBe(MESSAGES.invalid_email)
  })
})

describe('送出', () => {
  const url = 'https://r.example.dev/v1/reports/genetest'
  const reply = (status, body, headers = {}) => async () =>
    new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers })

  it('POST JSON 到後端，202 是成功', async () => {
    const calls = []
    const fetch = async (...args) => {
      calls.push(args)
      return new Response('{"ok":true}', { status: 202, headers: { 'Content-Type': 'application/json' } })
    }
    const body = { nickname: '小明' }
    expect(await sendReport(body, { url, fetch })).toEqual({ ok: true })
    expect(calls).toHaveLength(1)
    const [to, init] = calls[0]
    expect(to).toBe(url)
    expect(init.method).toBe('POST')
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' })
    expect(JSON.parse(init.body)).toEqual(body)
  })

  it('後端回錯誤代碼', async () => {
    expect(await sendReport({}, { url, fetch: reply(400, { ok: false, error: 'invalid_email' }) }))
      .toEqual({ ok: false, error: 'invalid_email', status: 400, retryAfter: null })
    expect((await sendReport({}, { url, fetch: reply(403, { ok: false, error: 'turnstile_failed' }) })).error).toBe('turnstile_failed')
  })

  it('429 帶 Retry-After', async () => {
    const res = await sendReport({}, { url, fetch: reply(429, { ok: false, error: 'rate_limited' }, { 'Retry-After': '45' }) })
    expect(res).toEqual({ ok: false, error: 'rate_limited', status: 429, retryAfter: 45 })
  })

  it('不是 JSON 的回應：照狀態碼猜，猜不到就是 unknown', async () => {
    expect((await sendReport({}, { url, fetch: reply(503, '<html>') })).error).toBe('busy')
    expect(await sendReport({}, { url, fetch: reply(502, '<html>') })).toEqual({ ok: false, error: 'unknown', status: 502, retryAfter: null })
    expect((await sendReport({}, { url, fetch: reply(202, '') })).ok).toBe(false)
  })

  it('只有 202 {"ok":true} 算成功：200、ok:false 都不算', async () => {
    expect(await sendReport({}, { url, fetch: reply(202, { ok: true }) })).toEqual({ ok: true })
    expect((await sendReport({}, { url, fetch: reply(200, { ok: true }) })).ok).toBe(false)
    expect((await sendReport({}, { url, fetch: reply(202, { ok: false, error: 'busy' }) })).error).toBe('busy')
  })

  it('連不上、等太久', async () => {
    const offline = async () => {
      throw new TypeError('Failed to fetch')
    }
    expect((await sendReport({}, { url, fetch: offline })).error).toBe('network')
    const slow = async () => {
      throw new DOMException('timed out', 'TimeoutError')
    }
    expect((await sendReport({}, { url, fetch: slow })).error).toBe('timeout')
  })
})
