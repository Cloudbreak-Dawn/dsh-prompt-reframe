window.__ModuleLoader__.load({
  id: 'dsh-prompt-reframe',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useRef, useEffect, useCallback } = React

    const CSS = `
.prf-anchor { display: inline-flex; align-items: center; }
.prf-btn { display: inline-flex; align-items: center; gap: 4px; height: 26px; padding: 0 9px; border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l1); background: transparent; color: var(--dsw-alias-label-secondary);
  font-size: 12px; line-height: 1; cursor: pointer; white-space: nowrap; font-family: inherit; box-sizing: border-box; }
.prf-btn:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.prf-btn:disabled { opacity: .45; cursor: default; }
.prf-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.prf-spinner { width: 12px; height: 12px; border-radius: 50%; border: 1.5px solid currentColor; border-top-color: transparent;
  animation: prf-spin .8s linear infinite; box-sizing: border-box; }
@keyframes prf-spin { to { transform: rotate(360deg); } }
.prf-panel { position: absolute; right: 12px; bottom: calc(100% + 10px); width: min(620px, 84vw); max-height: min(62vh, 540px);
  overflow: auto; z-index: 90; box-sizing: border-box; padding: 14px 16px 12px; border-radius: 14px;
  border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-overlay, var(--dsw-alias-bg-layer-1));
  box-shadow: 0 14px 44px rgba(0, 0, 0, .32); color: var(--dsw-alias-label-primary);
  font-family: inherit; font-size: 13px; line-height: 1.55; text-align: left; }
.prf-panel:focus { outline: none; }
.prf-head { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.prf-title { font-weight: 600; font-size: 13px; }
.prf-model { font-size: 11px; color: var(--dsw-alias-label-tertiary); margin-right: auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.prf-x { border: 0; background: transparent; color: var(--dsw-alias-label-secondary); font-size: 18px; line-height: 1; cursor: pointer;
  width: 24px; height: 24px; border-radius: 6px; padding: 0; }
.prf-x:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.prf-note { font-size: 12px; line-height: 1.5; padding: 6px 8px; border-radius: 8px; margin: 0 0 8px;
  background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-secondary); }
.prf-note-warn { color: var(--dsw-alias-state-error-primary, var(--dsw-alias-label-primary)); }
.prf-prompt { white-space: pre-wrap; overflow-wrap: anywhere; user-select: text; font-size: 13px; line-height: 1.6;
  padding: 10px 12px; border-radius: 10px; border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1); max-height: 30vh; overflow-y: auto; }
.prf-sub { font-size: 12px; font-weight: 600; margin: 10px 0 4px; color: var(--dsw-alias-label-secondary); }
.prf-changes { margin: 0; padding-left: 18px; font-size: 12px; line-height: 1.6; color: var(--dsw-alias-label-secondary); }
.prf-changes li { margin-bottom: 2px; }
.prf-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 12px; }
.prf-act { height: 28px; padding: 0 12px; border-radius: 8px; font-size: 12px; cursor: pointer; font-family: inherit;
  border: 1px solid var(--dsw-alias-border-l2); background: transparent; color: var(--dsw-alias-label-primary); box-sizing: border-box; }
.prf-act:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
.prf-act:disabled { opacity: .45; cursor: default; }
.prf-act:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.prf-primary { border-color: transparent; background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary)); color: var(--dsw-alias-label-primary-inverted, #fff); }
.prf-primary:hover:not(:disabled) { background: var(--dsw-alias-button-primary-hover, var(--dsw-alias-brand-primary)); }
.prf-ghost { border-color: transparent; color: var(--dsw-alias-label-secondary); }
.prf-loading { display: flex; align-items: center; gap: 8px; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.prf-error { color: var(--dsw-alias-state-error-primary, var(--dsw-alias-label-primary)); font-size: 13px; }
.prf-copied { font-size: 12px; color: var(--dsw-alias-label-secondary); margin-left: auto; }
`

    function Sparkle() {
      return h('svg', { width: 13, height: 13, viewBox: '0 0 24 24', 'aria-hidden': true, style: { display: 'block', flex: 'none' } },
        h('path', { d: 'M12 2.5l1.9 5.7 5.6 1.8-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.8L12 2.5z', fill: 'currentColor' }),
        h('path', { d: 'M19 15l.8 2.2 2.2.8-2.2.8L19 21l-.8-2.2-2.2-.8 2.2-.8L19 15z', fill: 'currentColor' }))
    }

    function ReframeButton(props) {
      const { useInput, inputActions, sessionId } = props
      const input = typeof useInput === 'function' ? useInput(function (s) { return s }) : undefined
      const [state, setState] = useState({ status: 'idle' })
      const [copied, setCopied] = useState(0)
      const seqRef = useRef(0)
      const abortRef = useRef(null)
      const panelRef = useRef(null)
      const buttonRef = useRef(null)

      useEffect(function () {
        return function () {
          seqRef.current += 1
          if (abortRef.current) abortRef.current.abort()
        }
      }, [])

      useEffect(function () {
        seqRef.current += 1
        if (abortRef.current) { abortRef.current.abort(); abortRef.current = null }
        setState({ status: 'idle' })
        setCopied(0)
      }, [sessionId])

      useEffect(function () {
        if ((state.status === 'result' || state.status === 'error') && panelRef.current) {
          try { panelRef.current.focus() } catch (e) { /* ignore */ }
        }
      }, [state.status])

      const draft = input && typeof input.draft === 'string' ? input.draft : ''
      const phase = input && input.phase ? input.phase : 'inert'
      const refCount = input && input.occurrences && input.occurrences.length ? input.occurrences.length : 0
      const draftRev = input ? input.draftRev : -1
      const loading = state.status === 'loading'
      const hasResult = state.status === 'result'
      const canStart = draft.trim().length > 0 && phase === 'plain'

      const start = useCallback(function (text, baseRev, baseText) {
        const seq = ++seqRef.current
        if (abortRef.current) abortRef.current.abort()
        const ac = new AbortController()
        abortRef.current = ac
        setCopied(0)
        setState({ status: 'loading' })
        fetch('/__prompt-reframe/rewrite', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ sessionId: sessionId, text: text }),
          signal: ac.signal,
        }).then(function (res) {
          return res.text().then(function (t) {
            let data = null
            try { data = JSON.parse(t) } catch (e) { data = null }
            return { res: res, data: data }
          })
        }).then(function (x) {
          if (seq !== seqRef.current) return
          const res = x.res, data = x.data
          if (!res.ok || !data || !data.ok) {
            const msg = data && data.error && data.error.message ? data.error.message : ('重写失败（HTTP ' + res.status + '）')
            setState({ status: 'error', message: msg, baseRev: baseRev, baseText: baseText })
            return
          }
          if (typeof data.prompt !== 'string' || !data.prompt.trim()) {
            setState({ status: 'error', message: '模型返回了空内容', baseRev: baseRev, baseText: baseText })
            return
          }
          setState({
            status: 'result', prompt: data.prompt,
            changes: Array.isArray(data.changes) ? data.changes : [],
            model: data.model || null, truncated: !!data.truncated,
            baseRev: baseRev, baseText: baseText,
          })
        }).catch(function (err) {
          if (seq !== seqRef.current) return
          if (ac.signal.aborted) { setState({ status: 'idle' }); return }
          setState({ status: 'error', message: err && err.message ? err.message : '网络错误', baseRev: baseRev, baseText: baseText })
        })
      }, [sessionId])

      const cancel = function () {
        seqRef.current += 1
        if (abortRef.current) { abortRef.current.abort(); abortRef.current = null }
        setState({ status: 'idle' })
        if (buttonRef.current) { try { buttonRef.current.focus() } catch (e) { /* ignore */ } }
      }

      const close = function () {
        setState({ status: 'idle' })
        if (buttonRef.current) { try { buttonRef.current.focus() } catch (e) { /* ignore */ } }
      }

      const onButton = function () {
        if (loading) { cancel(); return }
        if (state.status === 'result' || state.status === 'error') { close(); return }
        if (!canStart) return
        start(draft, draftRev, draft)
      }

      const onApply = function () {
        if (state.status !== 'result') return
        if (!inputActions || !input || input.phase !== 'plain' || refCount > 0) return
        try {
          inputActions.setDraft(state.prompt)
        } catch (err) {
          setState({ status: 'error', message: '写入输入框失败：' + (err && err.message ? err.message : String(err)) })
          return
        }
        setState({ status: 'idle' })
        if (buttonRef.current) { try { buttonRef.current.focus() } catch (e) { /* ignore */ } }
      }

      const onCopy = function () {
        if (state.status !== 'result') return
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(state.prompt).then(function () {
            setCopied(1); setTimeout(function () { setCopied(0) }, 1500)
          }, function () {
            setCopied(2); setTimeout(function () { setCopied(0) }, 2000)
          })
        } else { setCopied(2); setTimeout(function () { setCopied(0) }, 2000) }
      }

      const onRegenerate = function () {
        if (state.status !== 'result' && state.status !== 'error') return
        start(state.baseText, state.baseRev, state.baseText)
      }

      const title = loading ? '正在重写…（点击取消）'
        : state.status === 'result' || state.status === 'error' ? '关闭 Reframe 预览'
        : phase !== 'plain' ? '当前输入框不可编辑（正在提交/运行命令）'
        : !draft.trim() ? '先在输入框写点草稿，再用 Reframe 重写'
        : '用当前会话模型，按 reframe 方法重写当前草稿'

      const button = h('button', {
        ref: buttonRef, type: 'button', className: 'prf-btn', disabled: !loading && (state.status === 'result' || state.status === 'error' ? false : !canStart),
        title: title, 'aria-label': 'Reframe：用当前模型重写当前草稿', 'aria-busy': loading || undefined,
        onMouseDown: function (e) { e.preventDefault() },
        onClick: onButton,
      }, loading ? h('span', { className: 'prf-spinner' }) : h(Sparkle), loading ? '重写中…' : 'Reframe')

      let panel = null
      if (loading) {
        panel = h('div', { className: 'prf-panel', role: 'status', 'aria-live': 'polite' },
          h('div', { className: 'prf-loading' }, h('span', { className: 'prf-spinner' }),
            h('span', null, '正在用当前会话模型重写…'),
            h('button', { type: 'button', className: 'prf-act prf-ghost', style: { marginLeft: 'auto' }, onClick: cancel }, '取消')))
      } else if (state.status === 'error') {
        panel = h('div', { className: 'prf-panel', role: 'dialog', 'aria-label': 'Reframe 出错', tabIndex: -1, ref: panelRef,
          onKeyDown: function (e) { if (e.key === 'Escape') close() } },
          h('div', { className: 'prf-head' }, h('span', { className: 'prf-title' }, 'Reframe 失败'),
            h('button', { type: 'button', className: 'prf-x', 'aria-label': '关闭', onClick: close }, '×')),
          h('div', { className: 'prf-error' }, state.message || '未知错误'),
          h('div', { className: 'prf-note', style: { marginTop: '8px' } }, '原草稿没有被改动。'),
          h('div', { className: 'prf-actions' },
            h('button', { type: 'button', className: 'prf-act', onClick: onRegenerate }, '重试'),
            h('button', { type: 'button', className: 'prf-act prf-ghost', onClick: close }, '关闭')))
      } else if (state.status === 'result') {
        const stale = state.baseRev !== draftRev
        const blocked = refCount > 0 || phase !== 'plain'
        const changes = state.changes || []
        panel = h('div', { className: 'prf-panel', role: 'dialog', 'aria-label': 'Reframe 提示词预览', tabIndex: -1, ref: panelRef,
          onKeyDown: function (e) { if (e.key === 'Escape') close() } },
          h('div', { className: 'prf-head' },
            h('span', { className: 'prf-title' }, 'Reframe 结果'),
            h('span', { className: 'prf-model' }, state.model ? ('模型：' + state.model.model) : '当前会话模型'),
            h('button', { type: 'button', className: 'prf-x', 'aria-label': '关闭预览', onClick: close }, '×')),
          stale ? h('div', { className: 'prf-note prf-note-warn' }, '草稿在重写期间有改动：替换会用重写结果覆盖你现在的输入。') : null,
          refCount > 0 ? h('div', { className: 'prf-note prf-note-warn' }, '草稿里有引用块/引用（' + refCount + ' 处）：整体替换会清掉它们，建议只用“复制”。') : null,
          phase !== 'plain' ? h('div', { className: 'prf-note prf-note-warn' }, '输入框正在提交/执行命令，暂时不能替换。') : null,
          state.truncated ? h('div', { className: 'prf-note prf-note-warn' }, '输出达到长度上限，结尾可能被截断，可点“重新生成”。') : null,
          h('div', { className: 'prf-prompt' }, state.prompt),
          changes.length > 0 ? h('div', null,
            h('div', { className: 'prf-sub' }, '改动要点'),
            h('ul', { className: 'prf-changes' }, changes.map(function (c, i) { return h('li', { key: i }, c) }))) : null,
          h('div', { className: 'prf-actions' },
            h('button', { type: 'button', className: 'prf-act prf-primary', disabled: blocked, onClick: onApply,
              title: blocked ? '草稿含引用或正在提交，无法整体替换' : '用重写结果替换输入框里的草稿（不会发送）' }, '替换到输入框'),
            h('button', { type: 'button', className: 'prf-act', onClick: onCopy }, copied === 1 ? '已复制' : '复制'),
            h('button', { type: 'button', className: 'prf-act prf-ghost', onClick: onRegenerate }, '重新生成'),
            h('button', { type: 'button', className: 'prf-act prf-ghost', onClick: close }, '保留原稿'),
            copied === 2 ? h('span', { className: 'prf-copied' }, '复制失败，请手动选择文本') : null))
      }

      return h(React.Fragment, null,
        h('style', null, CSS),
        h('span', { className: 'prf-anchor' }, button),
        panel)
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('conversation.input.right', () => ctx.slots.register({
          name: 'conversation.input.right', id: 'prompt-reframe', order: 5,
        }, ReframeButton))
      },
    }
  },
})
