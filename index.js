/**
 * Reframe 提示词优化 — Host half.
 *
 * Serves POST /__prompt-reframe/rewrite for the Client button. The draft is
 * rewritten by the model the current Session is using (Agent.model.current(),
 * falling back to the latest logged request route and then the default model
 * selection). Nothing here is appended to the Session log.
 */
export const inject = ['webServer', 'llm', 'sessions', 'agents', 'agentDefaultModel']

export const ROUTE = '/__prompt-reframe/rewrite'
const MAX_TEXT = 24000
const MAX_OUTPUT_TOKENS = 2400
const TIMEOUT_MS = 150000

export const SYSTEM_PROMPT = `你是「Reframe」提示词改写器：用户把自己在 DeepSeek Harness 输入框里写的草稿交给你，你把它改写成一条更精准、更专业、可直接交给执行 Agent 的提示词。

【输入】只有用户草稿原文（可能口语化、含糊、中英混用）。
【输出】严格返回一个 JSON 对象（不要 markdown 代码块，不要前后解释）：
{"prompt":"改写后的完整提示词","changes":["改动要点1","改动要点2","改动要点3"]}

【改写方法（来自 reframe 技能）】
1. 从草稿本身出发，先判断它真正要解决的是什么问题；如果它同时像 2–3 个不同问题，选最可能的那个来写，不要写成"你可以 A 也可以 B"的含糊版本。
2. 用 3–6 个该领域内行真正在用的精确术语替换含糊说法（例如：验收标准、事务边界、幂等、失败模式、可观测性、信息架构、状态机、契约、回滚、缓存失效策略……按草稿领域选择）。术语必须能改变"做什么/怎么验收"，不为显得专业而堆砌。
3. 如果邻近领域有更贴切、更成熟的现成说法，只在它能澄清问题时借用。
4. 补上用户没提但真正要紧的点——数据/素材来源、输出格式、约束、验收方式、失败处理、不做什么——写成明确要求；不确定的写为「假设：…」，不要冒充用户原意。
5. 用户草稿里"必要的、会改变方案走向的模糊点"（最多 1–3 个）：要在改写后的提示词里明确要求执行 Agent 动手前先用 ask_user_question 工具向用户提问确认（把具体要问的问题写出来），不要自行替用户选。凡是在提问或选项里出现专业术语、方案名、选项名，都必须先用一句白话解释它是什么、差别在哪、对用户意味着什么（例如「幂等（同一操作重复执行多次，结果和做一次一样）」），再让用户选；不要只丢术语让用户猜。非关键的小含糊：写成「假设：…」并继续，不要滥用提问。
6. 保留用户的原目标、原语言、原文提到的素材/限制/偏好；不新增无关需求；不编造数据、链接、案例或数字；不写"好的，我来帮你…"这类开场白。

【改写后提示词应包含】任务目标 → 背景/素材（如有）→ 明确要求与约束 → 交付物 → 验收标准 → 待确认问题（如果要求 Agent 提问，写清楚问什么）。
【风格】直接、精确、可执行；用用户草稿的语言（中文草稿出中文，英文草稿出英文）；长度尽量精简，不重复啰嗦。
【changes】1–3 条中文短句，概括你改了什么（如"把『好看点』细化为版式、配色、字号三项验收标准"）。`

function sendJson(res, status, payload) {
  if (res.writableEnded) return
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}

async function readJson(req, limitBytes) {
  let size = 0
  const chunks = []
  for await (const chunk of req) {
    size += chunk.length
    if (size > limitBytes) throw new Error('请求体过大')
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

/** Pull {prompt, changes} out of a model reply; tolerate code fences and preamble. */
export function parseRewrite(raw) {
  let text = String(raw).trim()
  const fence = text.match(/^```(?:json|JSON)?\s*([\s\S]*?)\s*```$/m)
  if (fence && fence[1].trim().startsWith('{')) text = fence[1].trim()
  const tryParse = (candidate) => {
    try {
      const value = JSON.parse(candidate)
      if (value && typeof value.prompt === 'string' && value.prompt.trim()) {
        const changes = Array.isArray(value.changes)
          ? value.changes.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim()).slice(0, 4)
          : []
        return { prompt: value.prompt.trim(), changes }
      }
    } catch { /* not JSON */ }
    return undefined
  }
  let parsed = tryParse(text)
  if (!parsed) {
    const first = text.indexOf('{')
    const last = text.lastIndexOf('}')
    if (first >= 0 && last > first) parsed = tryParse(text.slice(first, last + 1))
  }
  if (parsed) return parsed
  // Last resort: the model ignored the JSON envelope; keep its prose as the prompt.
  return { prompt: text, changes: [] }
}

export function apply(ctx) {
  const handler = async (req, res) => {
    if (req.method !== 'POST') {
      res.setHeader('allow', 'POST')
      sendJson(res, 405, { ok: false, error: { code: 'method-not-allowed', message: '只接受 POST 请求' } })
      return
    }
    let body
    try {
      body = await readJson(req, 512 * 1024)
    } catch (error) {
      sendJson(res, 400, { ok: false, error: { code: 'bad-request', message: '请求格式不对：' + (error?.message ?? String(error)) } })
      return
    }
    const text = typeof body?.text === 'string' ? body.text : ''
    const sessionId = typeof body?.sessionId === 'string' ? body.sessionId : ''
    if (!text.trim()) {
      sendJson(res, 400, { ok: false, error: { code: 'empty-draft', message: '输入框是空的' } })
      return
    }
    if (text.length > MAX_TEXT) {
      sendJson(res, 413, { ok: false, error: { code: 'too-long', message: `草稿太长（${text.length} 字符，上限 ${MAX_TEXT}）` } })
      return
    }

    // Which model is the current Session using?
    let selection
    try {
      const agent = sessionId ? ctx.agents.get(sessionId) : undefined
      selection = agent?.model?.current?.()
    } catch { /* fall through to the logged route / default */ }
    if (!selection?.provider || !selection?.model) {
      try {
        const session = sessionId ? ctx.sessions.get(sessionId) : undefined
        const header = session?.requestHeader?.()
        if (header?.config?.provider && header?.config?.model) {
          selection = { provider: header.config.provider, model: header.config.model }
        }
      } catch { /* fall through to the default */ }
    }
    if (!selection?.provider || !selection?.model) {
      try { selection = ctx.agentDefaultModel?.currentSelection?.() } catch { /* none */ }
    }
    if (!selection?.provider || !selection?.model) {
      sendJson(res, 409, { ok: false, error: { code: 'no-model', message: '拿不到当前会话的模型，请确认模型选择器里已选模型' } })
      return
    }

    const ac = new AbortController()
    let timedOut = false
    const timer = setTimeout(() => { timedOut = true; ac.abort() }, TIMEOUT_MS)
    res.on('close', () => { if (!res.writableEnded) ac.abort() })
    try {
      const call = await ctx.llm.prepareCall({
        provider: selection.provider,
        model: selection.model,
        maxTokens: MAX_OUTPUT_TOKENS,
      }, ac.signal)
      const options = {
        ...call.config,
        system: SYSTEM_PROMPT,
        messages: [{ role: 'user', content: [{ type: 'text', text }] }],
        signal: ac.signal,
      }
      let out = ''
      let finish
      for await (const chunk of call.stream(options)) {
        if (chunk?.type === 'text-delta' && typeof chunk.text === 'string') out += chunk.text
        else if (chunk?.type === 'finish') finish = chunk.reason
      }
      if (finish?.kind === 'error' || finish?.kind === 'aborted') {
        const why = finish?.failure?.message || finish?.kind
        throw new Error('模型调用失败：' + why)
      }
      if (!out.trim()) throw new Error('模型没有返回内容' + (finish?.kind ? '（finish=' + finish.kind + '）' : ''))
      const parsed = parseRewrite(out)
      sendJson(res, 200, {
        ok: true,
        prompt: parsed.prompt,
        changes: parsed.changes,
        model: { provider: call.config.provider, model: call.config.model },
        truncated: finish?.kind === 'max-tokens',
      })
    } catch (error) {
      const message = timedOut
        ? '重写超时，已取消'
        : (error?.name === 'AbortError' ? '已取消' : (error?.message ?? String(error)))
      sendJson(res, 500, { ok: false, error: { code: 'rewrite-failed', message } })
    } finally {
      clearTimeout(timer)
    }
  }
  ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: ROUTE, handler }))
}
