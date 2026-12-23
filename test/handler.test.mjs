import { EventEmitter } from 'node:events'
import { Readable } from 'node:stream'
import { pathToFileURL } from 'node:url'
const mod = await import(pathToFileURL('E:/XJLC/AI/deepseek/5-heart/dsh-prompt-reframe/index.js').href)

function makeRes() {
  const res = new EventEmitter()
  res.statusCode = 0; res.headers = {}; res.body = ''; res.writableEnded = false
  res.setHeader = (k, v) => { res.headers[k.toLowerCase()] = v }
  res.end = (s) => { res.body = String(s ?? ''); res.writableEnded = true; res.emit('close') }
  return res
}
function makeReq(body) {
  const req = Readable.from([Buffer.from(JSON.stringify(body))])
  req.method = 'POST'; req.headers = { 'content-type': 'application/json' }
  return req
}
async function run(handler, body) {
  const res = makeRes()
  await handler(makeReq(body), res)
  return { status: res.statusCode, json: res.body ? JSON.parse(res.body) : null }
}

const calls = []
const fake = {
  webServer: { register(route) { fake.route = route; return () => {} } },
  effect(fn) { fn() },
  llm: {
    async prepareCall(cfg, signal) {
      calls.push(cfg)
      return { config: { ...cfg }, stream: async function* (options) {
        calls[calls.length - 1].options = options
        const reply = fake.reply
        yield { type: 'text-delta', text: reply }
        yield { type: 'finish', reason: { kind: 'stop' } }
      } }
    },
  },
  agents: { get(id) { return fake.agent } },
  sessions: { get(id) { return fake.session } },
  agentDefaultModel: { currentSelection() { return { provider: 'defaultp', model: 'defaultm' } } },
}
mod.apply(fake)
console.log('route registered:', fake.route.kind, fake.route.path)
const handler = fake.route.handler

// 1) agent.model.current() wins
fake.agent = { model: { current: () => ({ provider: 'deepseek', model: 'deepseek-v4.1-flash', reasoningEffort: 'high' }) } }
fake.session = null; fake.reply = JSON.stringify({ prompt: '改写后的提示词A', changes: ['要点1', '要点2'] })
let r = await run(handler, { sessionId: 'session-x', text: '帮我整理一下这个文件夹' })
console.log('T1', r.status, r.json.ok, r.json.prompt, r.json.changes, r.json.model, '| call cfg:', calls.at(-1).provider, calls.at(-1).model)
console.log('   system prompt has 提问 rule:', calls.at(-1).options.system.includes('ask_user_question'), '| messages:', JSON.stringify(calls.at(-1).options.messages))
// 2) fallback to session requestHeader
fake.agent = undefined; fake.session = { requestHeader: () => ({ config: { provider: 'p2', model: 'm2' } }) }
fake.reply = '```json\n{"prompt":"带围栏的B","changes":["x"]}\n```'
r = await run(handler, { sessionId: 'session-y', text: '写个爬虫' })
console.log('T2', r.status, r.json.prompt, r.json.changes, r.json.model)
// 3) fallback to default selection
fake.session = undefined
r = await run(handler, { sessionId: 'session-z', text: 'hello world' })
console.log('T3', r.status, r.json.prompt, r.json.model)
// 4) empty
r = await run(handler, { sessionId: 's', text: '   ' })
console.log('T4', r.status, r.json.error.code)
// 5) plain text fallback
fake.reply = '这是一段没有 JSON 的改写结果'
r = await run(handler, { sessionId: 's', text: 'x' })
console.log('T5', r.status, JSON.stringify(r.json.prompt), r.json.changes.length)
console.log('parse fences:', JSON.stringify(mod.parseRewrite('```json\n{"prompt":"P","changes":["c"]}\n```')))
console.log('parse preamble:', JSON.stringify(mod.parseRewrite('好的：\n{"prompt":"P2","changes":[]}')))
