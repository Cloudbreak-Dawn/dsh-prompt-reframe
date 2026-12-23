# dsh-prompt-reframe

DSH 插件：在输入框工具栏（模型选择器左侧）加一个 **Reframe** 按钮，用当前会话的模型按 `reframe` 方法重写草稿；先预览，再由你决定是否替换。

- Host：`index.js` 注册 `POST /__prompt-reframe/rewrite`（同源、默认登录态校验），读当前会话模型并调用 `ctx.llm` 做一次性重写（不写会话历史）。
- Client：`client.js` 通过 `ctx.slots.inject('conversation.input.right', ...)` 注册按钮；预览里显示改写结果 + 改动要点；「替换到输入框」调用 `inputActions.setDraft()`，不会发送。
- 模型：优先 `agent.model.current()`，其次会话最近一次 `request/header`，最后 `agentDefaultModel.currentSelection()`（即当前会话在用的模型）。
- 模糊点：改写提示词要求把**会改变方案走向的必要模糊点**写成「动手前先用 `ask_user_question` 问用户」的具体问题；提问/选项里出现专业术语时，必须先用一句白话解释它是什么、差别在哪，再让用户选。

## 安装 / 更新

- 在 DSH 的 **插件 → 添加插件** 里填本仓库地址 `https://github.com/Cloudbreak-Dawn/dsh-prompt-reframe`（或 npm 包名 `dsh-prompt-reframe`）。
- 命令行：`dsh plugin --profile <profile> add github:Cloudbreak-Dawn/dsh-prompt-reframe`

升级时重新安装同一来源即可。

## 开发

本地调试时，在 DSH 的 **插件 → 添加插件** 里填源码目录的绝对路径；也可以在 `plugin_manager` 里用 `install_bundle`，target 填该目录的绝对路径。

修改 `client.js` 后由 DSH 的 Client HMR 热重载；如未刷新，可在 `plugin_manager` 里对该行 `set_plugin enabled=true` 触发重新组合。

## 测试

```powershell
node test\handler.test.mjs   # 用假 ctx 验证路由逻辑：模型选择、围栏 JSON 解析、空输入、回退
```

## 已知限制（v1）

- 「替换到输入框」是整段替换纯文本；草稿含引用 chip/引用块时会禁用替换（只能复制）。
- 不保留历史版本；想对比请先「复制」。
- 输出上限 2400 tokens，达到上限会提示可能截断。
