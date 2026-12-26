// dsh-session-pages - browser half.
//
// Registers ONE conversation view tab (id 'windows', order 30) beside the chat
// view (0) and the trajectory views (10, 20). It draws the session as windows:
// the session origin opens window 1, every compaction checkpoint opens the next
// one, and each window is headed by the summary that replaced the older range.
//
// A window is shown in two layers, because it IS two layers:
//   frame - what every request in this window carries in front: system prompt,
//           tool declarations, checkpoint, retained tail;
//   rows  - the window's own timeline, fetched per window on expand.
//
// The tab is read-only: it GETs this plugin's own routes, on a timer while the
// tab is open and never otherwise. Nothing here can write a session event.
window.__ModuleLoader__.load({
  id: 'dsh-session-pages',
  factory: (require) => {
    var module = { exports: {} }
    var exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })

    const react = require('react')

    const NS = 'dsh-session-pages'
    const VERSION = '0.5.10'
    const ROUTE_PREFIX = '/dsh-session-pages'
    const VIEW_ID = 'windows'
    const VIEW_ORDER = 30
    const REFRESH_INTERVAL_MS = 10000

    const zh = {
      'view.windows': '窗口',
      'head.title': '{pages} 个窗口',
      'head.titleHistory': '共 {total} 窗（本日志 {pages} 窗）',
      'head.history': '已裁走 {n} 窗',
      'head.historyHint': '更早的 {n} 窗在历史切片里（dsh-log-trim 裁走，窗口号沿用原编号）',
      'history.load': '加载更早的历史窗（{n} 窗）',
      'history.loading': '正在读取历史窗…',
      'history.failed': '历史窗读取失败：{error}',
      'history.slice': '历史 · 切片 {slice}',
      'history.system': '系统提示词 {chars} 字符',
      'history.note': '以上窗口已被 dsh-log-trim 裁出当前日志，显示的是历史切片里的摘要。',
      'badge.labelTotal': '第 {n} 窗 / 共 {total} 窗',
      'badge.label': '第 {n} 窗',
      'badge.hint': '当前对话处在第 {n} 窗（按压缩切分）',
      'head.meta': '{turns} 轮 · {steps} 步 · {items} 条 · 峰值 {peak}',
      'head.trim': '累计裁掉 {windows} 窗 / {events} 条',
      'part.system': '系统提示',
      'part.tools': '工具声明',
      'part.reasoning': '思维链',
      'part.answer': '回答',
      'part.toolCall': '工具调用',
      'part.user': '用户消息',
      'part.toolResult': '工具结果',
      'part.checkpoint': '摘要',
      'head.trimNone': '未裁剪',
      'head.loading': '正在读取会话…',
      'head.failed': '读取失败：{error}',
      'head.empty': '这个会话还没有任何事件。',
      'page.title': '第 {n} 窗',
      'page.origin': '会话开头',
      'page.born': '始于 {time}',
      'page.compacted': '压缩于第 {turn} 轮',
      'page.jump': '跳转',
      'page.jumpHint': '把对话滚动到这一轮',
      'page.meta': '第 {from}–{to} 轮 · {steps} 次请求 · {messages} 条消息 · {tools} 次工具调用 · 峰值 {peak} token',
      'page.boundary': '本窗从这里开始 · 第 {from}–{to} 轮 · {steps} 次请求 · {messages} 条消息 · {tools} 次工具调用 · 峰值 {peak}',
      'frame.preset': '预设',
      'frame.system': '系统提示词',
      'frame.expand': '展开',
      'frame.collapse': '收起',
      'frame.loading': '读取中…',
      'frame.presetChanged': '（本窗内切换：{list}）',
      'frame.systemInherited': '沿用上一窗',
      'frame.systemAbsent': '无（预设未给提示词）',
      'frame.tools': '工具声明',
      'frame.toolsNone': '无工具',
      'frame.toolsInherited': '（沿用同一份请求头）',
      'frame.more': '等 {n} 个',
      'frame.checkpoint': '开窗摘要（{chars} 字符）',
      'frame.checkpointHint': '这一窗以 checkpoint 摘要开头，之前窗口的原文不再发送。',
      'frame.retained': '保留尾部',
      'frame.retainedRange': '替换 seq {from}–{to} · 尾部 {tail} 条对话消息（用户 {user} / 助手 {assistant} / 结果 {tool}）',
      'frame.retainedHint': '区间来自 checkpoint 的 surfaceOp 记录；实际发送集合未逐条记录，这里只报区间与条数。',
      'frame.noSummary': '这一窗从会话开头起算，没有前置摘要。',
      'rows.expand': '展开明细（{n} 块）',
      'rows.expandEmpty': '展开明细',
      'rows.collapse': '收起明细',
      'rows.loading': '正在读取明细…',
      'rows.failed': '明细读取失败：{error}',
      'rows.chunk': '第 {i} 块 · {n} 条',
      'rows.empty': '这一窗没有可列出的条目。',
      'row.injection': '注入',
      'row.reasoning': '思考',
      'row.user': '用户',
      'row.assistant': '助手',
      'row.toolCall': '工具',
      'row.toolResult': '结果',
      'turn.n': '第 {n} 轮',
      'turn.meta': '{steps} 次请求 · {messages} 条消息',
      'group.untagged': '未归入轮次',
      'turn.metaOnly': '{messages} 条',
      'footer.hint': '窗口按压缩分界切开；页首是这一窗每次请求都带在对话前面的东西。',
    }
    const en = {
      'view.windows': 'Windows',
      'head.title': '{pages} window(s)',
      'head.titleHistory': '{total} window(s) total ({pages} in this log)',
      'head.history': '{n} windows trimmed away',
      'head.historyHint': '{n} earlier windows sit in history slices cut away by dsh-log-trim (numbering follows the original)',
      'history.load': 'Load earlier windows ({n})',
      'history.loading': 'Reading history…',
      'history.failed': 'Could not read history: {error}',
      'history.slice': 'history · slice {slice}',
      'history.system': 'System prompt {chars} chars',
      'history.note': 'These windows were cut out of the current log by dsh-log-trim; only their archived summaries are shown.',
      'badge.labelTotal': 'Window {n} of {total}',
      'badge.label': 'Window {n}',
      'badge.hint': 'This chat is on window {n} (windows are cut at compactions)',
      'head.meta': '{turns} turns · {steps} steps · {items} items · peak {peak}',
      'head.trim': '{windows} windows / {events} events trimmed away',
      'part.system': 'System prompt',
      'part.tools': 'Tool schemas',
      'part.reasoning': 'Thinking',
      'part.answer': 'Answer',
      'part.toolCall': 'Tool calls',
      'part.user': 'User',
      'part.toolResult': 'Tool results',
      'part.checkpoint': 'Checkpoint',
      'head.trimNone': 'no trimming',
      'head.loading': 'Reading the session…',
      'head.failed': 'Read failed: {error}',
      'head.empty': 'This session has no events yet.',
      'page.title': 'Window {n}',
      'page.origin': 'session origin',
      'page.compacted': 'compacted at turn {turn}',
      'page.jump': 'Jump',
      'page.jumpHint': 'Scroll the chat to this turn',
      'page.meta': 'turns {from}–{to} · {steps} requests · {messages} messages · {tools} tool calls · peak {peak} tokens',
      'page.boundary': 'window starts here · turns {from}–{to} · {steps} requests · {messages} messages · {tools} tool calls · peak {peak}',
      'frame.preset': 'Preset',
      'frame.system': 'System prompt',
      'frame.expand': 'Show',
      'frame.collapse': 'Hide',
      'frame.loading': 'Loading…',
      'frame.presetChanged': ' (switched in this window: {list})',
      'frame.systemInherited': 'inherited',
      'frame.systemAbsent': 'none (the preset gives no prompt)',
      'frame.tools': 'Tool declarations',
      'frame.toolsNone': 'no tools',
      'frame.toolsInherited': '(same request header)',
      'frame.more': 'and {n} more',
      'frame.checkpoint': 'Opening summary ({chars} chars)',
      'frame.checkpointHint': 'This window opens with a checkpoint; the earlier windows are no longer sent.',
      'frame.retained': 'Retained tail',
      'frame.retainedRange': 'replaced seq {from}–{to} · tail {tail} messages (user {user} / assistant {assistant} / result {tool})',
      'frame.retainedHint': 'The interval comes from the checkpoint\'s surfaceOp record; the exact set re-sent is not logged, so only the range and counts are reported.',
      'frame.noSummary': 'This window starts at the session origin; it has no preceding summary.',
      'rows.expand': 'Show rows ({n} blocks)',
      'rows.expandEmpty': 'Show rows',
      'rows.collapse': 'Hide rows',
      'rows.loading': 'Reading rows…',
      'rows.failed': 'Rows failed: {error}',
      'rows.chunk': 'block {i} · {n} items',
      'rows.empty': 'No rows in this window.',
      'row.injection': 'Injected',
      'row.reasoning': 'Thinking',
      'row.user': 'User',
      'row.assistant': 'Assistant',
      'row.toolCall': 'Tool',
      'row.toolResult': 'Result',
      'turn.n': 'Turn {n}',
      'turn.meta': '{steps} requests · {messages} messages',
      'group.untagged': 'Not in a turn',
      'turn.metaOnly': '{messages} items',
      'footer.hint': 'Windows are cut at compactions; each page head is what every request in that window carries in front of the dialogue.',
    }

    function formatText(template, values) {
      return String(template).replace(/\{(\w+)\}/g, (match, key) =>
        values !== null && values !== undefined && Object.prototype.hasOwnProperty.call(values, key)
          ? String(values[key])
          : match,
      )
    }

    /** Local wall-clock stamp for a window's opening event. */

/**
 * Bring the chat to a turn.
 *
 * Each turn row carries `data-chat-turn`. When the turn is older than the loaded
 * page the row is absent and the only way back is the "load earlier" control at
 * the top of the message list, so click that until the row shows up.
 */
function jumpToChatTurn(turn, budgetMs = 30000) {
  if (Number.isSafeInteger(turn) === false || turn < 0) return
  // A hidden row (collapsed or virtualised away) cannot be scrolled to.
  const rowOf = () => [...document.querySelectorAll('[data-chat-turn="' + turn + '"]')]
    .find((row) => row.hidden === false && row.offsetParent !== null) || null
  const scrollerOf = () => document.querySelector('[data-conversation-scroll]')
  const land = (element) => {
    element.scrollIntoView({ block: 'center', behavior: 'smooth' })
    element.classList.add('dspsp-flash')
    setTimeout(() => element.classList.remove('dspsp-flash'), 1800)
  }
  const loaded = rowOf()
  if (loaded !== null) { land(loaded); return }

  const scroller = scrollerOf()
  if (scroller === null) return
  const earlier = () => {
    const buttons = [...scroller.querySelectorAll('button')].filter((b) => b.disabled === false)
    const top = scroller.getBoundingClientRect().top
    // The control sits at the head of the list; prefer one carrying its wording.
    const wording = /加载更早|load earlier|загрузить|carregar|加载历史|載入更早/i
    return buttons.find((b) => wording.test(b.textContent || '')) || null
  }
  const started = Date.now()
  const step = () => {
    const hit = rowOf()
    if (hit !== null) { land(hit); return }
    if (Date.now() - started > budgetMs) { scroller.scrollTo({ top: 0, behavior: 'smooth' }); return }
    const button = earlier()
    if (button !== null) button.click()
    else scroller.scrollTo({ top: 0 })
    setTimeout(step, 320)
  }
  step()
}


    const PART_KEYS = ['system', 'tools', 'reasoning', 'answer', 'toolCall', 'user', 'toolResult', 'checkpoint']
    const PART_COLORS = {
      system: '#6d7fd1',
      tools: '#c99a3c',
      reasoning: '#8a67c8',
      answer: '#4f9bd8',
      toolCall: '#33a58f',
      user: '#5cb35c',
      toolResult: '#8cb98a',
      checkpoint: '#9aa0a6',
    }

    /**
     * How one window's context splits.
     *
     * Same 4-characters-per-token rule as dsh-context; the total is the
     * provider-reported peak when there is one, so only the proportions are
     * estimated.
     */
    function TokenSplit(props) {
      const t = props.t
      const parts = props.parts
      const total = Number(parts.total) || 0
      if (total <= 0) return null
      const shown = PART_KEYS.filter((key) => (Number(parts[key]) || 0) > 0)
      // Every non-empty kind is listed, and the percentages are allocated by
      // largest remainder so they always add up to 100 instead of drifting.
      const exact = shown.map((key) => ({ key, share: ((Number(parts[key]) || 0) / total) * 100 }))
      const whole = exact.map((entry) => ({ ...entry, pct: Math.floor(entry.share) }))
      let left = 100 - whole.reduce((sum, entry) => sum + entry.pct, 0)
      const order = whole.slice().sort((a, b) => (b.share - b.pct) - (a.share - a.pct))
      for (let index = 0; left > 0 && order.length > 0; index += 1) {
        order[index % order.length].pct += 1
        left -= 1
      }
      const legend = whole.slice().sort((a, b) => (Number(parts[b.key]) || 0) - (Number(parts[a.key]) || 0))
      const tip = shown.map((key) => t('part.' + key) + ' ' + formatCount(parts[key])).join(' · ')
      return react.createElement('div', { className: 'dspsp-split' }, [
        react.createElement('div', {
          key: 'bar',
          className: 'dspsp-split-bar',
          title: tip,
        }, shown.map((key) => react.createElement('span', {
          key,
          className: 'dspsp-split-seg',
          style: { width: ((Number(parts[key]) || 0) / total) * 100 + '%', background: PART_COLORS[key] },
        }))),
        react.createElement('div', { key: 'legend', className: 'dspsp-split-legend' }, legend.map((entry) => (
          react.createElement('span', { key: entry.key, className: 'dspsp-split-item' }, [
            react.createElement('i', { key: 'c', className: 'dspsp-split-dot', style: { background: PART_COLORS[entry.key] } }),
            t('part.' + entry.key),
            react.createElement('b', { key: 'v' }, entry.pct + '%'),
          ])
        ))),
      ])
    }

    function formatTime(ms) {
      if (typeof ms !== 'number' || Number.isFinite(ms) === false) return null
      const date = new Date(ms)
      if (Number.isNaN(date.getTime())) return null
      const pad = (n) => String(n).padStart(2, '0')
      return String(date.getFullYear()) + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate())
        + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes())
    }

    function formatCount(value) {
      if (value === null || value === undefined) return '—'
      if (value >= 10000) return (value / 10000).toFixed(1) + '万'
      return String(value)
    }

    // Colours come from the platform's own design tokens (--dsw-alias-*), never
    // from hard-coded hex: this view has to read on the light theme and the dark
    // one. Every token has a neutral fallback so a renamed token degrades to
    // legible rather than to invisible.
    const CSS = `/* dsh-session-pages - window view styles.
   The scale is the host's: 14/22 for a window title, 13/20 body, 12/18 meta,
   11/16 micro; spacing in 4/8/12/16; every colour a --dsw-alias-* token so the
   theme switch is free. */
.dspsp-root{padding:16px 20px 24px;display:flex;flex-direction:column;gap:12px;font-size:13px;line-height:20px;color:var(--dsw-alias-label-primary,inherit)}
.dspsp-root *{box-sizing:border-box}

/* ---- page head ---------------------------------------------------------- */
.dspsp-head{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
.dspsp-head-title{font-size:14px;line-height:22px;font-weight:600}
.dspsp-head-meta{font-size:12px;line-height:18px;color:var(--dsw-alias-label-primary,inherit)}
.dspsp-head-trim{font-size:11px;line-height:16px;padding:0 6px;border-radius:4px;border:1px solid var(--dsw-alias-border-l3,rgba(127,127,127,.3));color:var(--dsw-alias-label-secondary,inherit);cursor:help}

/* ---- one window --------------------------------------------------------- */
.dspsp-page{border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.25));border-radius:10px;background:var(--dsw-alias-bg-layer-1,transparent);overflow:hidden}
.dspsp-badge{display:inline-flex;align-items:center;margin-left:6px}
.dspsp-badge-text{font-size:11px;line-height:16px;padding:0 6px;border-radius:4px;background:var(--dsw-alias-bg-layer-3,rgba(127,127,127,.14));color:var(--dsw-alias-label-primary,inherit);font-variant-numeric:tabular-nums;white-space:nowrap}
.dspsp-split{padding:2px 14px 6px}
.dspsp-split-bar{display:flex;height:5px;border-radius:3px;overflow:hidden;background:var(--dsw-alias-bg-layer-3,rgba(127,127,127,.16))}
.dspsp-split-seg{display:block;height:100%}
.dspsp-split-legend{display:flex;flex-wrap:wrap;gap:10px;margin-top:5px;font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary,rgba(60,60,60,.9))}
.dspsp-split-item{display:inline-flex;align-items:center;gap:4px}
.dspsp-split-dot{width:7px;height:7px;border-radius:2px;display:inline-block}
.dspsp-split-item b{font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary,inherit)}
.dspsp-page.is-history{border-left:2px dashed var(--dsw-alias-border-l3,rgba(127,127,127,.45));padding-left:10px}
.dspsp-page.is-current{border-color:var(--dsw-alias-border-l3,rgba(127,127,127,.4))}
.dspsp-page-head{display:flex;align-items:baseline;gap:8px;padding:10px 14px 8px;flex-wrap:wrap}
.dspsp-page-title{font-size:14px;line-height:22px;font-weight:600}
.dspsp-page-born{font-size:11px;line-height:16px;color:var(--dsw-alias-label-primary,inherit);font-variant-numeric:tabular-nums}
.dspsp-jump{margin-left:2px;font-size:11px;line-height:16px;padding:0 6px;border-radius:4px;border:1px solid var(--dsw-alias-border-l3,rgba(127,127,127,.32));background:transparent;color:var(--dsw-alias-label-secondary,rgba(80,80,80,.9));cursor:pointer}
.dspsp-jump:hover{background:var(--dsw-alias-bg-layer-3,rgba(127,127,127,.14))}
.dspsp-flash{animation:dspsp-flash 1.6s ease-out}
@keyframes dspsp-flash{0%{box-shadow:0 0 0 3px var(--dsw-alias-brand-primary,rgba(64,120,255,.55))}100%{box-shadow:0 0 0 0 transparent}}
.dspsp-tag{font-size:11px;line-height:16px;padding:0 6px;border-radius:4px;background:var(--dsw-alias-bg-layer-3,rgba(127,127,127,.14));color:var(--dsw-alias-state-warn-label,#8a5a00);border:1px solid var(--dsw-alias-border-l3,rgba(127,127,127,.32))}
.dspsp-page-origin{font-size:11px;line-height:16px;color:var(--dsw-alias-label-primary,inherit)}
.dspsp-page-meta{padding:2px 14px 6px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-primary,inherit)}

/* ---- the frame: what every request carries in front --------------------- */
.dspsp-frame{margin:8px 14px 10px;padding:8px 10px;border:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.18));border-radius:8px;background:var(--dsw-alias-bg-layer-2,rgba(127,127,127,.05));display:flex;flex-direction:column;gap:6px}
.dspsp-frame-row{display:flex;align-items:baseline;gap:8px;font-size:12px;line-height:18px}
.dspsp-frame-row.is-clickable{cursor:pointer;border-radius:4px;padding:1px 4px;margin:-1px -4px}
.dspsp-frame-row.is-clickable:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.08))}
.dspsp-frame-key{flex:0 0 76px;color:var(--dsw-alias-label-tertiary,rgba(127,127,127,.95))}
.dspsp-frame-val{flex:1 1 auto;min-width:0;color:var(--dsw-alias-label-secondary,inherit);word-break:break-word}
.dspsp-frame-val.is-absent{color:var(--dsw-alias-label-tertiary,rgba(127,127,127,.8))}
.dspsp-frame-pre{margin:2px 0 6px 84px;padding:6px 8px;border-radius:6px;background:var(--dsw-alias-bg-layer-1,transparent);white-space:pre-wrap;word-break:break-word;font-size:11px;line-height:17px;max-height:320px;overflow:auto;font-family:var(--dsh-font-family-code-default,ui-monospace,Menlo,monospace);color:var(--dsw-alias-label-secondary,inherit)}
.dspsp-chip{display:inline-block;font-size:11px;line-height:16px;padding:0 5px;margin:0 4px 2px 0;border-radius:4px;background:var(--dsw-alias-bg-layer-3,rgba(127,127,127,.12));color:var(--dsw-alias-label-secondary,inherit);font-family:var(--dsh-font-family-code-default,ui-monospace,Menlo,monospace)}
.dspsp-fold-btn{flex:0 0 auto;min-width:38px;text-align:center;font-size:11px;line-height:16px;padding:0 6px;border-radius:4px;border:1px solid var(--dsw-alias-border-l3,rgba(127,127,127,.35));color:var(--dsw-alias-label-secondary,inherit);background:transparent}
.dspsp-fold-btn.is-empty{border:0;padding:0;width:0;min-width:0;overflow:hidden}
.dspsp-fold-head{display:flex;gap:8px;align-items:baseline;cursor:pointer;padding:2px 4px;margin:0 -4px;border-radius:4px}
.dspsp-fold-head:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.08))}
.dspsp-fold-body{margin:2px 0 6px 20px;white-space:pre-wrap;word-break:break-word;font-size:12px;line-height:19px;color:var(--dsw-alias-label-secondary,inherit);font-family:var(--dsh-font-family-code-default,ui-monospace,Menlo,monospace);max-height:280px;overflow:auto}
.dspsp-full{margin:0;white-space:pre-wrap;word-break:break-word;font-size:12px;line-height:19px;color:var(--dsw-alias-label-primary,inherit)}

/* ---- tool declarations -------------------------------------------------- */
.dspsp-tools{margin:2px 0 4px 84px;display:flex;flex-direction:column;gap:8px;max-height:420px;overflow:auto}
.dspsp-tool{padding-left:8px;border-left:2px solid var(--dsw-alias-border-l2,rgba(127,127,127,.25))}
.dspsp-tool-name{font-size:12px;line-height:18px;font-weight:600;font-family:var(--dsh-font-family-code-default,ui-monospace,Menlo,monospace)}
.dspsp-tool-desc{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary,inherit)}
.dspsp-tool-params{margin-top:2px;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary,rgba(127,127,127,.9));font-family:var(--dsh-font-family-code-default,ui-monospace,Menlo,monospace)}

/* ---- checkpoint summary ------------------------------------------------- */
.dspsp-summary{margin:8px 14px 4px;border:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.18));border-radius:8px;background:var(--dsw-alias-bg-layer-2,rgba(127,127,127,.05))}
.dspsp-summary>summary{padding:6px 10px;font-size:12px;line-height:18px;cursor:pointer;color:var(--dsw-alias-label-secondary,inherit);list-style:none}
.dspsp-summary>summary::-webkit-details-marker{display:none}
.dspsp-summary>summary::before{content:"▸ ";color:var(--dsw-alias-label-tertiary,rgba(127,127,127,.9))}
.dspsp-summary[open]>summary::before{content:"▾ "}
.dspsp-summary pre{margin:0;padding:0 10px 8px;white-space:pre-wrap;word-break:break-word;font-size:12px;line-height:19px;max-height:340px;overflow:auto;color:var(--dsw-alias-label-secondary,inherit)}

/* ---- the window-start boundary ------------------------------------------ */
.dspsp-boundary{display:flex;align-items:center;gap:8px;margin:12px 14px 8px}
.dspsp-boundary-line{flex:1 1 auto;height:1px;background:var(--dsw-alias-border-l2,rgba(127,127,127,.28))}
.dspsp-boundary-text{flex:0 1 auto;font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary,inherit);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}

/* ---- toggle ------------------------------------------------------------- */
.dspsp-toggle{margin:0 14px 12px;align-self:flex-start;padding:3px 10px;border-radius:6px;border:1px solid var(--dsw-alias-border-l3,rgba(127,127,127,.35));background:transparent;color:var(--dsw-alias-label-secondary,inherit);font-size:12px;line-height:18px;cursor:pointer}
.dspsp-toggle:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1))}

/* ---- one 100-row block -------------------------------------------------- */
.dspsp-chunk{margin:8px 14px 4px;border:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.16));border-radius:8px;padding:6px 8px 8px}
.dspsp-chunk-label{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary,inherit)}
.dspsp-rows{display:flex;flex-direction:column;gap:2px;padding-top:4px}

/* ---- one turn ----------------------------------------------------------- */
.dspsp-turn-block{margin:10px 0 0}
.dspsp-turn-block:first-child{margin-top:2px}
.dspsp-turn-head{display:flex;align-items:baseline;gap:8px;padding:0 4px 3px;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.16));margin-bottom:4px}
.dspsp-turn-n{font-size:12px;line-height:18px;font-weight:600;color:var(--dsw-alias-label-primary,inherit)}
.dspsp-turn-meta{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary,rgba(127,127,127,.9))}
.dspsp-turn-body{display:flex;flex-direction:column;gap:1px}

/* ---- one row ------------------------------------------------------------ */
.dspsp-item{display:flex;align-items:flex-start;gap:8px;padding:2px 4px;border-radius:4px}
.dspsp-item.is-fold{cursor:default}
.dspsp-item.is-fold:has(.dspsp-fold-btn:not(.is-empty)){cursor:pointer}
.dspsp-item.is-fold:has(.dspsp-fold-btn:not(.is-empty)):hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.07))}
.dspsp-item-kind{flex:0 0 48px;font-size:11px;line-height:20px;color:var(--dsw-alias-label-tertiary,rgba(127,127,127,.95));white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dspsp-item-text{flex:1 1 auto;min-width:0;font-size:13px;line-height:20px;white-space:pre-wrap;word-break:break-word;color:var(--dsw-alias-label-primary,inherit)}
.dspsp-item.is-error .dspsp-item-text{color:var(--dsw-alias-state-error-primary,#c0392b)}
.dspsp-item[data-kind="tool-call"],.dspsp-item[data-kind="tool-result"]{margin-left:56px;padding-left:8px;border-left:2px solid var(--dsw-alias-border-l1,rgba(127,127,127,.2))}
.dspsp-item[data-kind="tool-call"] .dspsp-item-text,.dspsp-item[data-kind="tool-result"] .dspsp-item-text{font-size:12px;line-height:19px;font-family:var(--dsh-font-family-code-default,ui-monospace,Menlo,monospace);color:var(--dsw-alias-label-secondary,inherit)}
.dspsp-item[data-kind="injection"],.dspsp-reasoning{font-size:12px}
.dspsp-injection-preview,.dspsp-reasoning-preview{flex:1 1 auto;min-width:0;font-style:italic;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary,rgba(127,127,127,.95));overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dspsp-expand{flex:0 0 auto;align-self:flex-start;margin-left:8px;padding:0 6px;border-radius:4px;border:1px solid var(--dsw-alias-border-l3,rgba(127,127,127,.3));background:transparent;color:var(--dsw-alias-label-secondary,inherit);font-size:11px;line-height:16px;cursor:pointer}

/* ---- misc --------------------------------------------------------------- */
.dspsp-empty{padding:8px 14px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary,rgba(127,127,127,.9))}
.dspsp-foot{padding:4px 2px 0;font-size:11px;line-height:16px;color:var(--dsw-alias-label-primary,inherit)}
`

    if (typeof document !== 'undefined' && document !== null) {
      // A hot reload re-runs this module: drop the previous sheet instead of
      // stacking a second copy of the same rules.
      const stale = document.querySelector('style[data-dsh-session-pages]')
      if (stale !== null && stale !== undefined) stale.remove()
      const tag = document.createElement('style')
      tag.setAttribute('data-dsh-session-pages', VERSION)
      tag.textContent = CSS
      document.head.appendChild(tag)
    }

    // --- controller ------------------------------------------------------------

    class PagesController {
      constructor(sessionId) {
        this.sessionId = sessionId
        this.listeners = new Set()
        this.timer = null
        this.inFlight = false
        this.state = { summary: null, failure: null, loading: true, rows: new Map(), historyPages: null, historyLoading: false, historyError: null }
      }

      getSnapshot() {
        return this.state
      }

      subscribe(listener) {
        this.listeners.add(listener)
        return () => {
          this.listeners.delete(listener)
        }
      }

      publish(patch) {
        this.state = { ...this.state, ...patch }
        for (const listener of this.listeners) listener()
      }

      rowsFor(pageIndex) {
        const entry = this.state.rows.get(pageIndex)
        return entry === undefined
          ? { status: 'idle', itemCount: null, chunkSize: 100, chunkCount: null, chunks: new Map(), error: null }
          : entry
      }

      async refresh() {
        if (this.inFlight === true) return
        this.inFlight = true
        try {
          const response = await fetch(
            ROUTE_PREFIX + '/state?sessionId=' + encodeURIComponent(this.sessionId),
            { headers: { accept: 'application/json' } },
          )
          const body = await response.json()
          if (response.ok === false || body.ok === false) {
            this.publish({ failure: String(body.error || response.status), loading: false })
            return
          }
          this.publish({ summary: body, failure: null, loading: false })
        } catch (error) {
          this.publish({ failure: String((error && error.message) || error), loading: false })
        } finally {
          this.inFlight = false
        }
      }

      async loadHistory() {
        if (this.historyLoading === true) return
        this.historyLoading = true
        this.publish({ historyLoading: true, historyError: null })
        try {
          const response = await fetch(
            ROUTE_PREFIX + '/history?sessionId=' + encodeURIComponent(this.sessionId),
            { headers: { accept: 'application/json' } },
          )
          const body = await response.json()
          if (response.ok === false || body.ok === false) {
            this.historyLoading = false
            this.publish({ historyLoading: false, historyError: String(body.error || response.status) })
            return
          }
          this.historyLoading = false
          this.publish({
            historyLoading: false,
            historyError: null,
            historyPages: Array.isArray(body.pages) ? body.pages : [],
          })
        } catch (error) {
          this.historyLoading = false
          this.publish({ historyLoading: false, historyError: String((error && error.message) || error) })
        }
      }

      async loadChunk(pageIndex, chunkIndex) {
        const entry = this.rowsFor(pageIndex)
        const existing = entry.chunks.get(chunkIndex)
        if (existing !== undefined && (existing.status === 'loading' || existing.status === 'ready')) return
        const pending = new Map(entry.chunks)
        pending.set(chunkIndex, { status: 'loading', items: [], error: null })
        this.state.rows.set(pageIndex, { ...entry, status: 'loading', chunks: pending })
        this.publish({ rows: this.state.rows })
        try {
          const url = ROUTE_PREFIX + '/items?sessionId=' + encodeURIComponent(this.sessionId)
            + '&page=' + String(pageIndex) + '&chunk=' + String(chunkIndex)
          const response = await fetch(url, { headers: { accept: 'application/json' } })
          const body = await response.json()
          const fresh = this.rowsFor(pageIndex)
          const next = new Map(fresh.chunks)
          if (response.ok === false || body.ok === false) {
            const message = String(body.error || response.status)
            next.set(chunkIndex, { status: 'error', items: [], error: message })
            this.state.rows.set(pageIndex, { ...fresh, status: 'error', error: message, chunks: next })
          } else {
            next.set(chunkIndex, { status: 'ready', items: Array.isArray(body.items) ? body.items : [], error: null })
            this.state.rows.set(pageIndex, {
              ...fresh,
              status: 'ready',
              error: null,
              itemCount: body.page === undefined ? fresh.itemCount : body.page.itemCount,
              chunkSize: body.chunk === undefined ? fresh.chunkSize : body.chunk.size,
              chunkCount: body.chunk === undefined ? fresh.chunkCount : body.chunk.chunks,
              chunks: next,
            })
          }
          this.publish({ rows: this.state.rows })
        } catch (error) {
          const fresh = this.rowsFor(pageIndex)
          const next = new Map(fresh.chunks)
          const message = String((error && error.message) || error)
          next.set(chunkIndex, { status: 'error', items: [], error: message })
          this.state.rows.set(pageIndex, { ...fresh, status: 'error', error: message, chunks: next })
          this.publish({ rows: this.state.rows })
        }
      }

      /**
       * Fetch only the block map for one window. Expanding the window must NOT
       * pull a block: the reader chooses which 100-item block to open.
       */
      async loadRows(pageIndex) {
        const entry = this.rowsFor(pageIndex)
        if (entry.chunkCount !== null) return
        this.state.rows.set(pageIndex, { ...entry, status: 'loading' })
        this.publish({ rows: this.state.rows })
        try {
          const url = ROUTE_PREFIX + '/items?sessionId=' + encodeURIComponent(this.sessionId)
            + '&page=' + String(pageIndex) + '&meta=1'
          const response = await fetch(url, { headers: { accept: 'application/json' } })
          const body = await response.json()
          const fresh = this.rowsFor(pageIndex)
          if (response.ok === false || body.ok === false) {
            const message = String(body.error || response.status)
            this.state.rows.set(pageIndex, { ...fresh, status: 'error', error: message })
          } else {
            this.state.rows.set(pageIndex, {
              ...fresh,
              status: 'ready',
              error: null,
              itemCount: body.page === undefined ? fresh.itemCount : body.page.itemCount,
              chunkSize: body.chunk === undefined ? fresh.chunkSize : body.chunk.size,
              chunkCount: body.chunk === undefined ? fresh.chunkCount : body.chunk.chunks,
            })
          }
          this.publish({ rows: this.state.rows })
        } catch (error) {
          const fresh = this.rowsFor(pageIndex)
          const message = String((error && error.message) || error)
          this.state.rows.set(pageIndex, { ...fresh, status: 'error', error: message })
          this.publish({ rows: this.state.rows })
        }
      }

      // Two components may watch one session (the page and the tab badge), so
      // the timer is reference-counted: the first watcher starts it, the last
      // one stops it, and neither tears the other down.
      attach() {
        this.watchers = (this.watchers || 0) + 1
        if (this.timer === null) {
          this.refresh()
          this.timer = setInterval(() => this.refresh(), REFRESH_INTERVAL_MS)
        }
        return () => {
          this.watchers = Math.max(0, (this.watchers || 1) - 1)
          if (this.watchers === 0) this.detach()
        }
      }

      detach() {
        if (this.timer !== null) clearInterval(this.timer)
        this.timer = null
      }
    }


    // --- header badge -----------------------------------------------------------

    /**
     * The session this header belongs to.
     *
     * `conversation.session.header.views.actions` is a root-scope slot, so the
     * host hands it no session id. The conversation body carries
     * `data-conversation-session`; read the nearest visible one and re-read it
     * when the layout changes (switching sessions replaces that node).
     */
    function readHeaderSessionId(element) {
      let node = element === null || element === undefined ? null : element
      while (node !== null && node !== undefined) {
        if (node.getAttribute !== undefined && node.getAttribute('data-conversation-session') !== null) {
          return node.getAttribute('data-conversation-session')
        }
        node = node.parentElement
      }
      const panels = [...document.querySelectorAll('[data-conversation-session]')]
        .filter((panel) => panel.offsetParent !== null)
      return panels.length === 0 ? null : panels[0].getAttribute('data-conversation-session')
    }

    /** Live "which window am I in" label shown beside the view tabs. */
    function WindowBadge(props) {
      const t = props.t
      const controllerFor = props.controllerFor
      // The utilities slot is registered per session, so the host hands us the
      // id; fall back to the DOM only when an older host passes nothing.
      const sessionId = props.sessionId === undefined
        ? readHeaderSessionId(document.querySelector('[data-conversation-session]'))
        : props.sessionId
      const controller = sessionId === null ? null : controllerFor(sessionId)
      const empty = { summary: null, failure: null, loading: true, rows: new Map() }
      const state = react.useSyncExternalStore(
        (listener) => (controller === null ? () => {} : controller.subscribe(listener)),
        () => (controller === null ? empty : controller.getSnapshot()),
        () => (controller === null ? empty : controller.getSnapshot()),
      )
      react.useEffect(() => (controller === null ? undefined : controller.attach()), [controller])

      const summary = state.summary
      const totals = summary === null ? null : summary.totals
      const total = totals === null || totals === undefined
        ? null
        : (totals.totalWindows === undefined ? totals.pages : totals.totalWindows)
      const cutAway = totals === null || totals === undefined || totals.historyWindows === undefined ? 0 : totals.historyWindows
      return react.createElement('span', { className: 'dspsp-badge' },
        total === null || total === undefined
          ? null
          : react.createElement('span', {
              className: 'dspsp-badge-text',
              title: formatText(t('badge.hint'), { n: total }),
            }, cutAway > 0
              ? formatText(t('badge.labelTotal'), { n: total, total })
              : formatText(t('badge.label'), { n: total })),
      )
    }

    // --- view ------------------------------------------------------------------

    function PagesView(props) {
      const t = props.t
      const controller = props.controller
      const state = react.useSyncExternalStore(
        (listener) => controller.subscribe(listener),
        () => controller.getSnapshot(),
        () => controller.getSnapshot(),
      )
      react.useEffect(() => controller.attach(), [controller])

      const summary = state.summary
      // Optional: how much of this log dsh-log-trim already rewrote. Absent when
      // the package is not installed, the session has no record, or nothing was
      // removed - in every case the header simply does not mention it.
      const trim = summary === null || summary.trim === undefined ? null : summary.trim
      const trimNote = trim === null
        ? null
        : (trim.windowsRemoved > 0 || trim.eventsRemoved > 0)
            ? {
                text: formatText(t('head.trim'), {
                  windows: formatCount(trim.windowsRemoved),
                  events: formatCount(trim.eventsRemoved),
                }),
                title: trimTooltip(trim),
              }
            : null
      const head = react.createElement(
        'div',
        { className: 'dspsp-head' },
        react.createElement('span', { className: 'dspsp-head-title' },
          summary === null
            ? t('view.windows')
            : (summary.totals.historyWindows > 0
                ? formatText(t('head.titleHistory'), { total: summary.totals.totalWindows, pages: summary.totals.pages })
                : formatText(t('head.title'), { pages: summary.totals.pages }))),
        summary === null || summary.totals.historyWindows === undefined || summary.totals.historyWindows === 0
          ? null
          : react.createElement('span', {
              key: 'history',
              className: 'dspsp-head-trim',
              title: formatText(t('head.historyHint'), { n: summary.totals.historyWindows }),
            }, formatText(t('head.history'), { n: summary.totals.historyWindows })),
        summary === null
          ? null
          : react.createElement('span', { className: 'dspsp-head-meta' },
              formatText(t('head.meta'), {
                turns: summary.totals.turns,
                steps: summary.totals.steps,
                items: summary.totals.items,
                peak: formatCount(summary.totals.peakTokens),
              })),
        trimNote === null
          ? null
          : react.createElement('span', {
              className: 'dspsp-head-trim',
              title: trimNote.title,
            }, trimNote.text),
      )

      const children = [head]
      if (state.failure !== null) {
        children.push(react.createElement('div', { key: 'fail', className: 'dspsp-note' },
          formatText(t('head.failed'), { error: state.failure })))
      }
      if (summary === null) {
        if (state.failure === null) {
          children.push(react.createElement('div', { key: 'loading', className: 'dspsp-note' }, t('head.loading')))
        }
      } else if (summary.pages.length === 0) {
        children.push(react.createElement('div', { key: 'empty', className: 'dspsp-note' }, t('head.empty')))
      } else {
        const historyWindows = summary.totals.historyWindows || 0
        if (historyWindows > 0) {
          if (state.historyPages === null || state.historyPages === undefined) {
            children.push(react.createElement('button', {
              key: 'history-load',
              className: 'dspsp-toggle',
              onClick: () => controller.loadHistory(),
              disabled: state.historyLoading === true,
            }, state.historyLoading === true
              ? t('history.loading')
              : formatText(t('history.load'), { n: historyWindows })))
            if (state.historyError)
              children.push(react.createElement('div', { key: 'history-error', className: 'dspsp-note' },
                formatText(t('history.failed'), { error: state.historyError })))
          } else if (state.historyPages.length > 0) {
            for (const page of state.historyPages) {
              children.push(react.createElement(HistoryPage, {
                key: 'hist-' + page.number + '-' + page.slice,
                page,
                t,
              }))
            }
            children.push(react.createElement('div', { key: 'history-note', className: 'dspsp-note' }, t('history.note')))
          }
        }
        summary.pages.forEach((page, index) => {
          children.push(react.createElement(PageCard, {
            key: 'p' + page.index,
            page,
            rows: controller.rowsFor(page.index),
            controller,
            onLoadRows: () => controller.loadRows(page.index),
            t,
            isLast: index === summary.pages.length - 1,
          }))
        })
        children.push(react.createElement('div', { key: 'foot', className: 'dspsp-foot' }, t('footer.hint') + ' · v' + VERSION))
      }

      return react.createElement('div', { className: 'dspsp-root', 'data-dspsp-view': VIEW_ID }, children)
    }

    /** A window cut out of the current log by dsh-log-trim: its archived summary only. */
    function HistoryPage(props) {
      const page = props.page
      const t = props.t
      const context = page.context || {}
      const system = context.system || {}
      const meta = formatText(t('page.meta'), {
        from: page.turnFrom === null ? '—' : page.turnFrom,
        to: page.turnTo === null ? '—' : page.turnTo,
        steps: page.steps,
        messages: page.messages,
        tools: page.toolCalls,
        peak: formatCount(page.peakTokens),
      })
      return react.createElement('section', {
        className: 'dspsp-page is-history',
        'data-dspsp-history': page.number,
      }, [
        react.createElement('div', { key: 'h', className: 'dspsp-page-head' }, [
          react.createElement('span', { key: 't', className: 'dspsp-page-title' },
            formatText(t('page.title'), { n: page.number })),
          react.createElement('span', { key: 'slice', className: 'dspsp-tag' },
            formatText(t('history.slice'), { slice: page.slice })),
          typeof page.startTime === 'number'
            ? react.createElement('span', { key: 'b', className: 'dspsp-page-born' },
                formatText(t('page.born'), { time: formatTime(page.startTime) }))
            : null,
        ]),
        react.createElement('div', { key: 'm', className: 'dspsp-page-meta' }, meta),
        system.present === true
          ? react.createElement('div', { key: 'sys', className: 'dspsp-page-meta' },
              formatText(t('history.system'), { chars: formatCount(system.chars) }))
          : null,
        page.summaryChars > 0
          ? react.createElement('details', { key: 'sum', className: 'dspsp-summary' },
              react.createElement('summary', null, formatText(t('frame.checkpoint'), { chars: page.summaryChars })),
              react.createElement('pre', null, page.summary))
          : null,
      ])
    }

    function FrameBlock(props) {
      const page = props.page
      const controller = props.controller
      const t = props.t
      const context = page.context || {}
      const system = context.system || {}
      const tools = context.tools || {}
      const preset = context.preset || {}
      const [sysOpen, setSysOpen] = react.useState(false)
      const [toolOpen, setToolOpen] = react.useState(false)
      const [toolDetail, setToolDetail] = react.useState(null)
      const rows = []

      const loadTools = () => {
        if (toolDetail !== null || controller === undefined) return
        fetch(ROUTE_PREFIX + '/tools?sessionId=' + encodeURIComponent(controller.sessionId) + '&page=' + String(page.index), { headers: { accept: 'application/json' } })
          .then((response) => response.json())
          .then((body) => setToolDetail(Array.isArray(body.tools) ? body.tools : []))
          .catch(() => setToolDetail([]))
      }

      // Same fold affordance as the 注入 / 思考 rows: the control sits on the
      // LEFT and the whole line is the hit area.
      const foldRow = (key, label, value, open, toggle) =>
        react.createElement('div', {
          key,
          className: 'dspsp-frame-row is-clickable',
          onClick: toggle,
        }, [
          react.createElement('span', { key: 'b', className: 'dspsp-fold-btn' }, open === true ? t('frame.collapse') : t('frame.expand')),
          react.createElement('span', { key: 'k', className: 'dspsp-frame-key' }, label),
          react.createElement('span', { key: 'v', className: 'dspsp-frame-val' }, value),
        ])

      rows.push(react.createElement('div', { key: 'preset', className: 'dspsp-frame-row' }, [
        react.createElement('span', { key: 'k', className: 'dspsp-frame-key' }, t('frame.preset')),
        react.createElement('span', { key: 'v', className: 'dspsp-frame-val' },
          (preset.id || '—') + (Array.isArray(preset.switches) && preset.switches.length > 0
            ? formatText(t('frame.presetChanged'), { list: preset.switches.join(' → ') })
            : '')),
      ]))

      const sysValue = system.present === true
        ? formatCount(system.chars) + ' 字符' + (system.inherited === true ? ' · ' + t('frame.systemInherited') : '')
        : t('frame.systemAbsent')
      rows.push(foldRow('sys', t('frame.system'), sysValue, sysOpen, () => {
        if (system.present === true) setSysOpen(sysOpen === false)
      }))
      if (sysOpen === true && typeof system.full === 'string') {
        rows.push(react.createElement('pre', { key: 'sysfull', className: 'dspsp-frame-pre' }, system.full))
      }

      const names = Array.isArray(tools.names) ? tools.names : []
      const shown = names.slice(0, 14)
      const toolsValue = names.length === 0
        ? t('frame.toolsNone')
        : react.createElement('span', null, [
            shown.map((name) => react.createElement('span', { key: name, className: 'dspsp-chip' }, name)),
            names.length > shown.length
              ? react.createElement('span', { key: 'more', className: 'dspsp-page-origin' },
                  ' ' + formatText(t('frame.more'), { n: names.length - shown.length }))
              : null,
            tools.inherited === true
              ? react.createElement('span', { key: 'inh', className: 'dspsp-page-origin' }, ' ' + t('frame.toolsInherited'))
              : null,
          ])
      rows.push(foldRow('tools', t('frame.tools'), toolsValue, toolOpen, () => {
        const next = toolOpen === false
        setToolOpen(next)
        if (next === true) loadTools()
      }))
      if (toolOpen === true) {
        rows.push(react.createElement('div', { key: 'toolfull', className: 'dspsp-tools' },
          toolDetail === null
            ? [react.createElement('div', { key: 'l', className: 'dspsp-empty' }, t('frame.loading'))]
            : toolDetail.map((tool) => react.createElement('div', { key: tool.name, className: 'dspsp-tool' }, [
                react.createElement('div', { key: 'n', className: 'dspsp-tool-name' }, tool.name),
                react.createElement('div', { key: 'd', className: 'dspsp-tool-desc' }, tool.description),
                react.createElement('div', { key: 'p', className: 'dspsp-tool-params' },
                  tool.params.length === 0 ? '（无参数）' : tool.params.join(' · ')),
              ]))))
      }

      if (page.summaryChars > 0) {
        rows.push(react.createElement('details', { key: 'sum', className: 'dspsp-summary' },
          react.createElement('summary', null, formatText(t('frame.checkpoint'), { chars: page.summaryChars })),
          react.createElement('pre', null, page.summary)))
      }
      const tail = context.retainedTail
      if (tail !== null && tail !== undefined && tail !== false) {
        if (typeof tail === 'object') {
          rows.push(react.createElement('div', { key: 'ret', className: 'dspsp-frame-row' }, [
            react.createElement('span', { key: 'k', className: 'dspsp-frame-key' }, t('frame.retained')),
            react.createElement('span', { key: 'v', className: 'dspsp-frame-val' },
              formatText(t('frame.retainedRange'), {
                from: tail.replacedFrom,
                to: tail.replacedTo,
                tail: tail.messages,
                user: tail.byKind.user,
                assistant: tail.byKind.assistant,
                tool: tail.byKind.toolResult,
              })),
          ]))
          rows.push(react.createElement('div', { key: 'reth', className: 'dspsp-frame-row' }, [
            react.createElement('span', { key: 'k', className: 'dspsp-frame-key' }, ''),
            react.createElement('span', { key: 'v', className: 'dspsp-frame-val is-absent' }, t('frame.retainedHint')),
          ]))
        } else {
          rows.push(react.createElement('div', { key: 'ret', className: 'dspsp-frame-row' }, [
            react.createElement('span', { key: 'k', className: 'dspsp-frame-key' }, t('frame.retained')),
            react.createElement('span', { key: 'v', className: 'dspsp-frame-val' }, t('frame.retainedHint')),
          ]))
        }
      }
      return react.createElement('div', { className: 'dspsp-frame' }, rows)
    }

    function ItemRow(props) {
      const item = props.item
      const controller = props.controller
      const t = props.t
      const [full, setFull] = react.useState(null)
      const [busy, setBusy] = react.useState(false)
      const [open, setOpen] = react.useState(false)
      const expand = () => {
        if (busy === true || full !== null || controller === undefined) return
        setBusy(true)
        const url = ROUTE_PREFIX + '/item?sessionId=' + encodeURIComponent(controller.sessionId)
          + '&seq=' + String(item.seq)
        fetch(url, { headers: { accept: 'application/json' } })
          .then((response) => response.json())
          .then((body) => { setFull(typeof body.text === 'string' ? body.text : '') })
          .catch(() => { setFull('') })
          .finally(() => { setBusy(false) })
      }
      const kindKey = {
        'injection': 'row.injection',
        'user': 'row.user',
        'assistant': 'row.assistant',
        'tool-call': 'row.toolCall',
        'tool-result': 'row.toolResult',
      }[item.kind] || 'row.assistant'
      const label = item.kind === 'tool-call'
        ? formatText('{k} · {name}', { k: t(kindKey), name: item.label })
        : t(kindKey)
      if (item.kind === 'reasoning') {
        const preview = String(item.text || '').replace(/\s+/g, ' ').slice(0, 60)
        const expandReasoning = () => {
          if (busy === true || full !== null || controller === undefined) return
          setBusy(true)
          const url = ROUTE_PREFIX + '/item?sessionId=' + encodeURIComponent(controller.sessionId)
            + '&seq=' + String(item.seq) + '&kind=reasoning'
          fetch(url, { headers: { accept: 'application/json' } })
            .then((response) => response.json())
            .then((body) => { setFull(typeof body.text === 'string' ? body.text : '') })
            .catch(() => { setFull('') })
            .finally(() => { setBusy(false) })
        }
        return react.createElement('div', { className: 'dspsp-reasoning', 'data-kind': 'reasoning' }, [
          react.createElement('div', {
            key: 'h',
            className: 'dspsp-fold-head',
            onClick: () => setOpen(open === false),
          }, [
            react.createElement('span', { key: 'a', className: 'dspsp-fold-btn' }, open === true ? '收起' : '展开'),
            react.createElement('span', { key: 'k', className: 'dspsp-item-kind' }, t('row.reasoning')),
            react.createElement('span', { key: 't', className: 'dspsp-reasoning-preview' },
              preview + (item.truncated === true ? '… （' + item.chars + ' 字符）' : '')),
          ]),
          open === true
            ? react.createElement('pre', { key: 'b', className: 'dspsp-fold-body', onClick: expandReasoning },
                full !== null ? full : String(item.text || ''))
            : null,
        ])
      }
      if (item.kind === 'injection') {
        const preview = String(item.text || '').replace(/\s+/g, ' ').slice(0, 60)
        return react.createElement('div', { className: 'dspsp-injection', 'data-kind': 'injection' }, [
          react.createElement('div', { key: 'h', className: 'dspsp-fold-head', onClick: () => setOpen(open === false) }, [
            react.createElement('span', { key: 'a', className: 'dspsp-fold-btn' }, open === true ? '收起' : '展开'),
            react.createElement('span', { key: 'k', className: 'dspsp-item-kind' }, label),
            react.createElement('span', { key: 't', className: 'dspsp-injection-preview' }, preview),
          ]),
          open === true
            ? react.createElement('pre', { key: 'b', className: 'dspsp-fold-body' }, item.text === '' || item.text === undefined ? '—' : item.text)
            : null,
        ])
      }
      const empty = item.text === '' || item.text === undefined
      const calls = Number.isFinite(item.toolCalls) ? item.toolCalls : 0
      const text = empty
        ? (item.kind === 'assistant' && calls > 0 ? '（工具调用 ×' + calls + '）' : '—')
        : item.text
      // Same fold pattern as the other rows: the control sits on the LEFT and
      // the whole line is the hit area. A right-hand button was pushed out of
      // view by long unbroken text.
      const canExpand = item.truncated === true
      const body = open === true && full !== null
        ? react.createElement('pre', { key: 'f', className: 'dspsp-fold-body' }, full)
        : react.createElement('span', { key: 't', className: 'dspsp-item-text' }, text)
      return react.createElement('div', {
        className: 'dspsp-item is-fold' + (item.isError === true ? ' is-error' : ''),
        'data-kind': item.kind,
        onClick: canExpand === true
          ? () => {
              const next = open === false
              setOpen(next)
              if (next === true && full === null) expand()
            }
          : undefined,
      }, [
        react.createElement('span', {
          key: 'x',
          className: 'dspsp-fold-btn' + (canExpand === true ? '' : ' is-empty'),
        }, canExpand === true ? (open === true ? t('frame.collapse') : t('frame.expand')) : ''),
        react.createElement('span', { key: 'k', className: 'dspsp-item-kind' }, label),
        body,
      ])
    }

    /** Group one chunk's items by turn and draw them. */
    function renderItems(items, controller, t) {
      const groups = []
      let current = null
      for (const item of items) {
        const key = item.turn === null || item.turn === undefined ? 'none' : 't' + item.turn
        if (current === null || current.key !== key) {
          current = { key, turn: item.turn, items: [] }
          groups.push(current)
        }
        current.items.push(item)
      }
      return groups.map((group) => {
        const steps = group.items.filter((item) => item.kind === 'assistant').length
        // A tool-call is a block inside the assistant message, not a message of
        // its own; the tool RESULT is. Counting both double-counted every call.
        const messages = group.items.filter((item) =>
          item.kind === 'user' || item.kind === 'assistant' || item.kind === 'tool-result').length
        const untagged = group.turn === null || group.turn === undefined
        return react.createElement('div', { key: 'g' + group.key, className: 'dspsp-turn-block' }, [
          react.createElement('div', { key: 'h', className: 'dspsp-turn-head' }, [
            react.createElement('span', { key: 'n', className: 'dspsp-turn-n' },
              untagged ? t('group.untagged') : formatText(t('turn.n'), { n: group.turn })),
            react.createElement('span', { key: 'm', className: 'dspsp-turn-meta' },
              untagged
                ? formatText(t('turn.metaOnly'), { messages })
                : formatText(t('turn.meta'), { steps, messages })),
          ]),
          react.createElement('div', { key: 'l', className: 'dspsp-turn-body' },
            group.items.map((item) => react.createElement(ItemRow, {
              key: 'i' + item.seq + '-' + item.kind, item, controller, t,
            }))),
        ])
      })
    }

    /** One 200-item block of a window: its own fold, its own fetch. */
    function ChunkBlock(props) {
      const rows = props.rows
      const index = props.index
      const t = props.t
      const chunk = rows.chunks.get(index)
      const size = rows.chunkSize || 100
      const total = rows.itemCount || 0
      const expected = Math.max(0, Math.min(size, total - (index - 1) * size))
      const [open, setOpen] = react.useState(false)
      const count = chunk !== undefined && chunk.status === 'ready' ? chunk.items.length : expected
      const head = react.createElement('div', {
        className: 'dspsp-fold-head',
        onClick: () => {
          const next = open === false
          setOpen(next)
          if (next === true && (chunk === undefined || chunk.status === 'idle' || chunk.status === 'error')) {
            props.controller.loadChunk(props.pageIndex, index)
          }
        },
      }, [
        react.createElement('span', { key: 'b', className: 'dspsp-fold-btn' },
          open === true ? t('rows.collapse') : t('rows.expand')),
        react.createElement('span', { key: 'l', className: 'dspsp-chunk-label' },
          formatText(t('rows.chunk'), { i: index, n: count })),
      ])
      const body = []
      if (open === true) {
        if (chunk === undefined || chunk.status === 'loading') {
          body.push(react.createElement('div', { key: 'l', className: 'dspsp-empty' }, t('rows.loading')))
        } else if (chunk.status === 'error') {
          body.push(react.createElement('div', { key: 'e', className: 'dspsp-empty' },
            formatText(t('rows.failed'), { error: chunk.error })))
        } else {
          body.push(react.createElement('div', { key: 'b', className: 'dspsp-rows' },
            renderItems(chunk.items, props.controller, t)))
        }
      }
      return react.createElement('div', { className: 'dspsp-chunk' }, [head].concat(body))
    }

    function RowsBlock(props) {
      const rows = props.rows
      const count = rows.chunkCount === null ? 1 : rows.chunkCount
      const out = []
      for (let i = 1; i <= count; i += 1) {
        out.push(react.createElement(ChunkBlock, {
          key: 'c' + i, pageIndex: props.page.index, index: i, rows, controller: props.controller, t: props.t,
        }))
      }
      return react.createElement('div', null, out)
    }

    function PageCard(props) {
      const page = props.page
      const rows = props.rows
      const t = props.t
      const meta = formatText(t('page.meta'), {
        from: page.turnFrom === null ? '—' : page.turnFrom,
        to: page.turnTo === null ? '—' : page.turnTo,
        steps: page.steps,
        messages: page.messages,
        tools: page.toolCalls,
        peak: formatCount(page.peakTokens),
      })
      const tag = page.compactionId === null
        ? react.createElement('span', { className: 'dspsp-page-origin' }, t('page.origin'))
        : react.createElement('span', { className: 'dspsp-tag' },
            formatText(t('page.compacted'), {
              turn: page.compactedAtTurn === undefined || page.compactedAtTurn === null
                ? (page.turnFrom === null ? '—' : page.turnFrom)
                : page.compactedAtTurn,
            }))

      // Open/closed is local UI state; what was fetched lives in the controller,
      // so collapsing and re-opening never refetches.
      const [open, setOpen] = react.useState(false)
      const loaded = rows.chunkCount !== null
      const expanded = open === true && loaded === true
      // The window-level label counts BLOCKS: the item count lives on each block.
      const blockSize = rows.chunkSize || 100
      const blocks = page.itemCount === null || page.itemCount === undefined
        ? 0
        : Math.ceil(page.itemCount / blockSize)
      const toggle = react.createElement('button', {
        className: 'dspsp-toggle',
        onClick: () => {
          const next = expanded === false
          setOpen(next)
          if (next === true && loaded === false) props.onLoadRows()
        },
      }, expanded
        ? t('rows.collapse')
        : blocks === 0 ? t('rows.expandEmpty') : formatText(t('rows.expand'), { n: blocks }))

      const body = []
      if (expanded === false) {
        // collapsed: nothing else to draw
      } else if (rows.chunkCount === null) {
        body.push(react.createElement('div', { key: 'l', className: 'dspsp-empty' }, t('rows.loading')))
      } else {
        body.push(react.createElement(RowsBlock, { key: 'r', rows, page, controller: props.controller, t }))
      }

      return react.createElement('section', {
        className: 'dspsp-page' + (props.isLast ? ' is-current' : ''),
        'data-dspsp-page': page.index,
      }, [
        page.parts === undefined || page.parts === null
          ? null
          : react.createElement(TokenSplit, { key: 'split', t, parts: page.parts }),
        react.createElement('div', { key: 'h', className: 'dspsp-page-head' }, [
          react.createElement('span', { key: 't', className: 'dspsp-page-title' },
            formatText(t('page.title'), { n: page.number === undefined ? page.index : page.number })),
          tag,
          page.compactionId === null
            || (page.compactedAtTurn === undefined ? page.turnFrom : page.compactedAtTurn) === null
            ? null
            : react.createElement('button', {
                key: 'jump',
                className: 'dspsp-jump',
                title: t('page.jumpHint'),
                onClick: () => jumpToChatTurn(page.compactedAtTurn === undefined || page.compactedAtTurn === null
                  ? page.turnFrom
                  : page.compactedAtTurn),
              }, t('page.jump')),
          typeof page.startTime === 'number'
            ? react.createElement('span', {
                key: 'b',
                className: 'dspsp-page-born',
                title: new Date(page.startTime).toLocaleString(),
              }, formatText(t('page.born'), { time: formatTime(page.startTime) }))
            : null,
        ]),
        react.createElement(FrameBlock, { key: 'f', page, controller: props.controller, t }),
        page.summaryChars > 0
          ? react.createElement('div', { key: 'hint', className: 'dspsp-page-meta' }, t('frame.checkpointHint'))
          : react.createElement('div', { key: 'hint', className: 'dspsp-page-meta' }, t('frame.noSummary')),
        react.createElement('div', { key: 'b', className: 'dspsp-boundary' }, [
          react.createElement('span', { key: 'l1', className: 'dspsp-boundary-line' }),
          react.createElement('span', { key: 't', className: 'dspsp-boundary-text' },
            formatText(t('page.boundary'), {
              from: page.turnFrom === null ? '—' : page.turnFrom,
              to: page.turnTo === null ? '—' : page.turnTo,
              steps: page.steps,
              messages: page.messages,
              tools: page.toolCalls,
              peak: formatCount(page.peakTokens),
            })),
          react.createElement('span', { key: 'l2', className: 'dspsp-boundary-line' }),
        ]),
        toggle,
      ].concat(body))
    }

    // --- plugin ----------------------------------------------------------------

    const TRIM_MODES = {
      window: '裁窗口',
      flatten: '折叠痕迹',
      stream: '清流式回放',
      lossless: '清理已遮蔽事件',
      rebuild: '按表面重建',
    }

    /** "最近一次 2026-11-04 12:57（裁窗口，3→2 窗）" */
    function trimTooltip(trim) {
      const last = Array.isArray(trim.trims) && trim.trims.length > 0 ? trim.trims[trim.trims.length - 1] : null
      const parts = []
      if (last !== null && typeof last.at === 'string') {
        const when = formatTime(Date.parse(last.at))
        if (when !== null) parts.push('最近一次 ' + when)
        const mode = TRIM_MODES[last.mode] || last.mode
        const span = last.windowsBefore !== undefined && last.windowsAfter !== undefined
          ? '，' + String(last.windowsBefore) + '→' + String(last.windowsAfter) + ' 窗'
          : ''
        if (typeof mode === 'string' && mode.length > 0) parts.push('（' + mode + span + '）')
      }
      if (Number.isFinite(trim.bytesSaved) && trim.bytesSaved > 0) {
        parts.push('已省 ' + formatCount(trim.bytesSaved) + ' 字节')
      }
      return parts.filter((part) => part.length > 0).join(' · ')
    }

    function registerHeaderBadge(slots, controllerFor, t) {
      slots.inject('conversation.session.header.utilities', () =>
        slots.register(
          {
            name: 'conversation.session.header.utilities',
            id: 'session-pages-badge',
            // -10 is taken by the built-in session-panel toggle; a tie would be
            // broken by registration order, so keep a strictly smaller value.
            order: -20,
            locale: NS,
            inject: (sessionId) => ({ controllerFor, sessionId }),
          },
          WindowBadge,
        ),
      )
    }

    function registerView(slots, controllerFor, t) {
      slots.inject('conversation.view', () =>
        slots.register(
          {
            name: 'conversation.view',
            id: VIEW_ID,
            order: VIEW_ORDER,
            locale: NS,
            label: () => t('view.windows'),
            inject: (sessionId) => ({ controller: controllerFor(sessionId) }),
          },
          PagesView,
        ),
      )
    }

    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), NS + ': dictionaries')
      const t = ctx.locale.bind(NS)

      const controllers = new Map()
      const controllerFor = (sessionId) => {
        let controller = controllers.get(sessionId)
        if (controller === undefined) {
          controller = new PagesController(sessionId)
          controllers.set(sessionId, controller)
        }
        return controller
      }
      ctx.effect(
        () => () => {
          for (const controller of controllers.values()) controller.detach()
          controllers.clear()
        },
        NS + ': per-session controllers',
      )

      if (ctx.slots !== undefined && ctx.slots !== null) {
        registerView(ctx.slots, controllerFor, t)
        registerHeaderBadge(ctx.slots, controllerFor, t)
      } else if (typeof ctx.inject === 'function') {
        ctx.inject(['slots'], (scope) => {
          registerView(scope.slots, controllerFor, t)
          registerHeaderBadge(scope.slots, controllerFor, t)
        })
      }
    }

    exports.apply = apply
    exports.inject = ['slots', 'locale']
    exports.version = VERSION
    exports.__test = {
      NS, VERSION, ROUTE_PREFIX, VIEW_ID, VIEW_ORDER,
      formatText, formatCount, zh, en, PagesController, PagesView, PageCard, FrameBlock, ItemRow, RowsBlock, registerView, TokenSplit,
      WindowBadge, registerHeaderBadge, readHeaderSessionId, HistoryPage,
    }
    return module.exports
  },
})
