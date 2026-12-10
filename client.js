/**
 * Client half of the Wolfram notebook bundle: a right Sidebar page that renders
 * the notebook document published by the Host tools.
 */
window.__ModuleLoader__.load({
  id: 'dsh-wolfram-nb',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'wolframNotebook'
    const TAB_ID = 'dsh-wolfram-nb#panel'
    const KIND = 'wolfram-notebook'
    const LATEST = '.dsh-wolfram/latest.json'
    const NOTEBOOK_DIR = 'wolfram-notebooks'
    const OPEN_COMMAND = '/wolfram-open'
    const INIT_COMMAND = '/initmath'
    const POLL_MS = 1500

    const en = {
      'tab.title': 'Wolfram notebook',
      'guide.title': 'Wolfram notebook',
      'guide.description': 'Live Mathematica notebook',
      'empty.title': 'No Wolfram notebook yet',
      'empty.body': 'Ask the agent to evaluate Wolfram Language code, or open an existing .nb file.',
      'state.loading': 'Loading…',
      'state.error': 'Cannot read the notebook document.',
      'state.waiting': 'Waiting for a notebook…',
      'action.refresh': 'Refresh',
      'action.open': 'Open…',
      'picker.path': 'Notebook path',
      'picker.placeholder': 'e.g. wolfram-notebooks/demo.nb',
      'picker.open': 'Open',
      'picker.loading': 'Reading notebooks…',
      'picker.empty': 'No .nb file found in this workspace.',
      'picker.refresh': 'Refresh list',
      'picker.opening': 'Opening',
      'picker.failed': 'Could not open the notebook.',
      'picker.noCommand': 'This build does not expose the /wolfram-open command channel.',
      'picker.close': 'Close',
      'meta.cells': 'cells',
      'meta.kernel': 'Kernel',
      'meta.updated': 'Updated',
      'meta.notebook': 'Notebook file',
      'meta.published': 'Published',
      'kind.graphics': 'Graphics',
      'kind.image': 'Image',
      'image.resize': 'Drag to resize the image (double-click to fit)',
      'image.hint': 'Drag the corner handle to resize; double-click to fit the panel',
      'kind.parse': 'This input could not be parsed.',
      'kind.timeout': 'Evaluation timed out.',
      'kind.fallback': 'Output could not be typeset.',
      'kind.opened': 'Opened notebook',
      'init.chip': 'Init Math',
      'init.title': 'Prepare this folder for calculations: AGENTS.md, tools/, tasks/ and data/',
      'init.busy': 'Preparing…',
      'init.done': 'Folder prepared',
      'init.failed': 'Could not prepare the folder.',
      'init.noCommand': 'This build does not expose the /initmath command channel.',
      'init.close': 'Close',
    }

    // meta.cells carries three plural forms separated by "|" for languages that
    // need them (see countLabel below); a single form works for the rest.
    const ru = {
      'tab.title': 'Ноутбук Wolfram',
      'guide.title': 'Ноутбук Wolfram',
      'guide.description': 'Живой ноутбук Mathematica',
      'empty.title': 'Ноутбука Wolfram пока нет',
      'empty.body': 'Попросите агента вычислить код Wolfram Language или откройте готовый файл .nb.',
      'state.loading': 'Загрузка…',
      'state.error': 'Не удалось прочитать документ ноутбука.',
      'state.waiting': 'Ожидание ноутбука…',
      'action.refresh': 'Обновить',
      'action.open': 'Открыть…',
      'picker.path': 'Путь к ноутбуку',
      'picker.placeholder': 'например, wolfram-notebooks/demo.nb',
      'picker.open': 'Открыть',
      'picker.loading': 'Читаю список ноутбуков…',
      'picker.empty': 'В этом рабочем каталоге нет файлов .nb.',
      'picker.refresh': 'Обновить список',
      'picker.opening': 'Открываю',
      'picker.failed': 'Не удалось открыть этот ноутбук.',
      'picker.noCommand': 'В этой сборке нет канала команды /wolfram-open.',
      'picker.close': 'Закрыть',
      'meta.cells': 'ячейка|ячейки|ячеек',
      'meta.kernel': 'Ядро',
      'meta.updated': 'обновлено',
      'meta.notebook': 'Файл ноутбука',
      'meta.published': 'Опубликовано',
      'kind.graphics': 'Графика',
      'kind.image': 'Изображение',
      'image.resize': 'Потяните, чтобы изменить размер (двойной щелчок — по ширине панели)',
      'image.hint': 'Тяните за угол, чтобы изменить размер; двойной щелчок — по ширине панели',
      'kind.parse': 'Этот ввод не удалось разобрать.',
      'kind.timeout': 'Вычисление не уложилось в таймаут.',
      'kind.fallback': 'Вывод не удалось отформатировать.',
      'kind.opened': 'Открытый ноутбук',
      'init.chip': 'Init Math',
      'init.title': 'Подготовить каталог к расчётам: AGENTS.md, tools/, tasks/ и data/',
      'init.busy': 'Подготовка…',
      'init.done': 'Каталог готов',
      'init.failed': 'Не удалось подготовить каталог.',
      'init.noCommand': 'В этой сборке нет канала команды /initmath.',
      'init.close': 'Закрыть',
    }

    const zh = {
      'tab.title': 'Wolfram 笔记本',
      'guide.title': 'Wolfram 笔记本',
      'guide.description': '实时 Mathematica 笔记本',
      'empty.title': '还没有 Wolfram 笔记本',
      'empty.body': '让智能体计算 Wolfram Language 代码，或打开一个已有的 .nb 文件。',
      'state.loading': '加载中…',
      'state.error': '无法读取笔记本文档。',
      'state.waiting': '等待笔记本…',
      'action.refresh': '刷新',
      'action.open': '打开…',
      'picker.path': '笔记本路径',
      'picker.placeholder': '例如 wolfram-notebooks/demo.nb',
      'picker.open': '打开',
      'picker.loading': '正在读取笔记本列表…',
      'picker.empty': '当前工作区没有找到 .nb 文件。',
      'picker.refresh': '刷新列表',
      'picker.opening': '正在打开',
      'picker.failed': '无法打开这个笔记本。',
      'picker.noCommand': '当前版本没有暴露 /wolfram-open 命令通道。',
      'picker.close': '关闭',
      'meta.cells': '个单元',
      'meta.kernel': '内核',
      'meta.updated': '更新于',
      'meta.notebook': '笔记本文件',
      'meta.published': '发布',
      'kind.graphics': '图形',
      'kind.image': '图像',
      'image.resize': '拖拽调整图片大小（双击恢复适应宽度）',
      'image.hint': '拖动右下角手柄调整大小；双击恢复为适应面板宽度',
      'kind.parse': '这个输入无法解析。',
      'kind.timeout': '计算超时。',
      'kind.fallback': '输出无法排版。',
      'kind.opened': '已打开的笔记本',
      'init.chip': 'Init Math',
      'init.title': '准备当前目录以便计算：AGENTS.md、tools、tasks 与 data',
      'init.busy': '准备中…',
      'init.done': '目录已准备好',
      'init.failed': '无法准备目录。',
      'init.noCommand': '当前版本没有暴露 /initmath 命令通道。',
      'init.close': '关闭',
    }

    const CSS = `
.dsw-wl-root{height:100%;min-height:0;overflow:auto;padding:14px 18px 32px;display:flex;flex-direction:column;gap:14px;color:var(--dsw-alias-label-primary);font:inherit;font-size:14px;line-height:1.65;box-sizing:border-box}
.dsw-wl-root *{box-sizing:border-box}
.dsw-wl-header{display:flex;flex-direction:column;gap:6px;padding-bottom:10px;border-bottom:.5px solid var(--dsw-alias-border-l1);position:sticky;top:0;background:var(--dsw-alias-bg-base);z-index:1;margin:-14px -18px 0;padding:12px 18px 10px}
.dsw-wl-headrow{display:flex;align-items:flex-start;gap:10px}
.dsw-wl-headtext{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}
.dsw-wl-title{margin:0;font-size:16px;font-weight:600;line-height:1.35;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsw-wl-sub{font-size:11px;line-height:1.5;color:var(--dsw-alias-label-secondary);display:flex;flex-wrap:wrap;gap:4px 10px}
.dsw-wl-sub code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:10.5px;background:var(--dsw-alias-bg-layer-2);border:.5px solid var(--dsw-alias-border-l1);border-radius:4px;padding:1px 5px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsw-wl-refresh{flex:none;appearance:none;border:.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);border-radius:8px;font:inherit;font-size:12px;line-height:1;padding:7px 10px;cursor:pointer}
.dsw-wl-refresh:hover{background:var(--dsw-alias-bg-layer-2)}
.dsw-wl-body{display:flex;flex-direction:column;gap:12px}
.dsw-wl-cell{display:flex;flex-direction:column;gap:6px}
.dsw-wl-code{margin:0;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12.5px;line-height:1.55;background:var(--dsw-alias-bg-layer-2);border:.5px solid var(--dsw-alias-border-l1);border-left:2px solid var(--dsw-alias-brand-primary);border-radius:8px;padding:8px 10px;white-space:pre-wrap;word-break:break-word;overflow-x:auto}
.dsw-wl-out{display:flex;flex-direction:column;gap:6px;min-width:0}
.dsw-wl-math{overflow-x:auto;overflow-y:hidden;padding:2px 0 4px;font-size:1.06em}
.dsw-wl-math math{font-size:1.06em}
.dsw-wl-plain{margin:0;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12.5px;white-space:pre-wrap;word-break:break-word;color:var(--dsw-alias-label-primary)}
.dsw-wl-image{max-width:100%;height:auto;border-radius:8px;background:#fff;padding:4px;display:block}
.dsw-wl-figure{position:relative;display:inline-block;max-width:100%;line-height:0}
.dsw-wl-figure--pinned{max-width:none;overflow-x:auto;overflow-y:hidden}
.dsw-wl-figure--pinned .dsw-wl-image{max-width:none}
.dsw-wl-resize{position:absolute;right:2px;bottom:2px;width:18px;height:18px;border-radius:5px;cursor:nwse-resize;touch-action:none;background:var(--dsw-alias-bg-overlay);border:.5px solid var(--dsw-alias-border-l2);opacity:0;transition:opacity .12s;display:flex;align-items:center;justify-content:center;line-height:0}
.dsw-wl-resize::after{content:"";width:7px;height:7px;border-right:1.5px solid var(--dsw-alias-label-secondary);border-bottom:1.5px solid var(--dsw-alias-label-secondary)}
.dsw-wl-figure:hover .dsw-wl-resize,.dsw-wl-resize:focus-visible{opacity:1}
.dsw-wl-resize:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.dsw-wl-note{font-size:12px;color:var(--dsw-alias-label-secondary)}
.dsw-wl-error{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;color:var(--dsw-alias-state-error-primary);white-space:pre-wrap;word-break:break-word}
.dsw-wl-text{margin:0;white-space:pre-wrap;word-break:break-word}
.dsw-wl-section{margin:6px 0 0;font-size:14px;font-weight:600;line-height:1.4}
.dsw-wl-chapter{margin:4px 0 0;font-size:15px;font-weight:600;line-height:1.4}
.dsw-wl-console{margin:0;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11.5px;line-height:1.5;color:var(--dsw-alias-label-secondary);white-space:pre-wrap;word-break:break-word;background:var(--dsw-alias-bg-layer-1);border:.5px solid var(--dsw-alias-border-l1);border-radius:8px;padding:7px 9px}
.dsw-wl-empty{margin:auto;text-align:center;display:flex;flex-direction:column;gap:6px;padding:40px 20px;max-width:340px}
.dsw-wl-empty-title{font-size:14px;font-weight:600}
.dsw-wl-empty-body{font-size:12.5px;color:var(--dsw-alias-label-secondary);line-height:1.6}
.dsw-wl-spinner{font-size:12px;color:var(--dsw-alias-label-secondary)}
.dsw-wl-timing{font-size:10.5px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.dsw-wl-headactions{display:flex;gap:6px;flex:0 0 auto;align-items:flex-start}
.dsw-wl-picker{display:flex;flex-direction:column;gap:8px;border:.5px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);border-radius:10px;padding:10px}
.dsw-wl-pickrow{display:flex;gap:6px;align-items:center}
.dsw-wl-input{flex:1;min-width:0;border:.5px solid var(--dsw-alias-border-l2);border-radius:7px;background:var(--dsw-alias-bg-base);color:inherit;font:inherit;font-size:12px;line-height:1.4;padding:6px 8px}
.dsw-wl-list{max-height:220px;overflow:auto;display:flex;flex-direction:column;gap:2px;border-top:.5px solid var(--dsw-alias-border-l1);padding-top:6px}
.dsw-wl-file{appearance:none;text-align:left;border:0;background:transparent;color:inherit;font:inherit;font-size:12.5px;padding:6px 8px;border-radius:6px;cursor:pointer;display:flex;flex-direction:column;gap:2px;min-width:0}
.dsw-wl-file:hover{background:var(--dsw-alias-bg-layer-2)}
.dsw-wl-filemeta{font-size:10.5px;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsw-wl-pickerror{font-size:11.5px;color:var(--dsw-alias-state-error-primary);white-space:pre-wrap;word-break:break-word}
`

    function unwrapRemote(result) {
      if (result !== null && typeof result === 'object' && 'ok' in result) {
        if (result.ok === false) {
          const reason = result.error?.message ?? result.error?.code ?? 'remote call failed'
          throw new Error(String(reason))
        }
        return result.value
      }
      return result
    }

    /** Resolves the host command channel; set by `apply` so the composer chip can use it. */
    let commandChannel = () => undefined

    const CHIP_CSS = `
.dsw-wl-chipwrap{position:relative;display:inline-flex;align-items:center;gap:6px;min-width:0}
.dsw-wl-chip{box-sizing:border-box;display:inline-flex;align-items:center;height:32px;padding:0 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:1;cursor:pointer;transition:background-color .12s cubic-bezier(.2,.8,.2,1),border-color .12s cubic-bezier(.2,.8,.2,1)}
.dsw-wl-chip:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
.dsw-wl-chip:disabled{opacity:.6;cursor:default}
.dsw-wl-pop{position:fixed;z-index:60;box-sizing:border-box;width:min(460px,calc(100vw - 24px));max-height:min(360px,60vh);overflow:auto;padding:10px 12px;display:flex;flex-direction:column;gap:8px;border:0;border-radius:var(--dsw-radius-lg,10px);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);box-shadow:var(--dsw-elevation-soft);font:inherit;font-size:12px}
.dsw-wl-pophead{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12.5px;font-weight:600}
.dsw-wl-popok{color:var(--dsw-alias-state-success-primary,#2e7d32)}
.dsw-wl-popfail{color:var(--dsw-alias-state-error-primary,#c62828)}
.dsw-wl-popclose{appearance:none;border:0;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;cursor:pointer;padding:2px 6px;border-radius:6px}
.dsw-wl-popclose:hover{background:var(--dsw-alias-interactive-bg-hover)}
.dsw-wl-popped{margin:0;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11.5px;line-height:1.5;white-space:pre-wrap;word-break:break-word;color:var(--dsw-alias-label-primary)}
`

    function installChipStyles() {
      const tag = document.createElement('style')
      tag.setAttribute('data-plugin-css', 'dsh-wolfram-nb')
      tag.textContent = CHIP_CSS
      document.head.appendChild(tag)
      return () => { tag.remove() }
    }

    /**
     * The report outlives the component: the input bar re-renders (and the slot is
     * re-injected) while the command runs, so component state alone lost the result.
     */
    let reportState = { sessionId: '', open: false, ok: false, text: '', anchor: null }
    const reportListeners = new Set()
    /** A click while a run is in flight is ignored, even after a re-render. */
    let initInFlight = false

    function publishReport(next) {
      reportState = { ...reportState, ...next }
      for (const listener of reportListeners) listener()
    }

    /**
     * Composer chip next to Compact: one click prepares the session folder
     * (AGENTS.md, tools/, tasks/, data/) and checks the environment by running
     * the host `/initmath` command, then shows the full report in a popover.
     */
    function InitMathChip(props) {
      const t = props.t ?? ((key) => key)
      const sessionId = String(props.sessionId ?? '')
      const [busy, setBusy] = React.useState(false)
      const [, setRevision] = React.useState(0)
      const buttonRef = React.useRef(null)
      React.useEffect(() => {
        const listener = () => setRevision((value) => value + 1)
        reportListeners.add(listener)
        return () => { reportListeners.delete(listener) }
      }, [])
      const mine = reportState.sessionId === sessionId
      const report = mine && reportState.open ? reportState : null
      const close = () => publishReport({ open: false })
      React.useEffect(() => {
        if (report === null) return undefined
        const onKey = (event) => { if (event.key === 'Escape') close() }
        document.addEventListener('keydown', onKey, true)
        return () => document.removeEventListener('keydown', onKey, true)
      }, [report === null])
      const run = async () => {
        if (busy || initInFlight) return
        initInFlight = true
        setBusy(true)
        try {
          const channel = commandChannel()
          if (channel?.execute === undefined) throw new Error(t('init.noCommand'))
          const executed = unwrapRemote(await channel.execute(
            sessionId,
            INIT_COMMAND,
            [],
            new AbortController().signal,
          ))
          const outcome = executed?.result ?? executed
          const ok = outcome?.kind !== 'error'
          const text = String(outcome?.text ?? (ok ? t('init.done') : t('init.failed')))
          const rect = buttonRef.current?.getBoundingClientRect?.() ?? null
          const anchor = rect === null
            ? null
            : { left: rect.left, bottom: Math.max(8, (window.innerHeight ?? 0) - rect.top + 8) }
          publishReport({ sessionId, open: true, ok, text, anchor })
        } catch (error) {
          publishReport({ sessionId, open: true, ok: false, text: String(error?.message ?? error), anchor: null })
        } finally {
          initInFlight = false
          setBusy(false)
        }
      }
      return h('div', { className: 'dsw-wl-chipwrap' },
        h('button', {
          type: 'button',
          className: 'dsw-wl-chip',
          disabled: busy,
          ref: buttonRef,
          title: t('init.title'),
          onClick: run,
        }, busy ? t('init.busy') : t('init.chip')),
        report === null ? null : h('div', {
          className: 'dsw-wl-pop',
          role: 'dialog',
          style: report.anchor === null
            ? { left: 16, bottom: 80 }
            : { left: Math.max(8, Math.min(report.anchor.left, (window.innerWidth ?? 1024) - 480)), bottom: report.anchor.bottom },
        },
          h('div', { className: 'dsw-wl-pophead' },
            h('span', { className: report.ok ? 'dsw-wl-popok' : 'dsw-wl-popfail' },
              report.ok ? t('init.done') : t('init.failed')),
            h('button', { type: 'button', className: 'dsw-wl-popclose', onClick: close }, t('init.close')),
          ),
          h('pre', { className: 'dsw-wl-popped' }, report.text),
        ),
      )
    }

    function decodeText(bytes) {
      return new TextDecoder('utf-8').decode(bytes)
    }

    function safeMathML(value) {
      if (typeof value !== 'string') return ''
      const text = value.trim()
      if (!text.startsWith('<math')) return ''
      if (/<script/i.test(text) || /\son[a-z]+\s*=/i.test(text) || /javascript:/i.test(text)) return ''
      return text
    }

    function formatTime(value) {
      if (typeof value !== 'string' || value === '') return ''
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return ''
      return date.toLocaleString()
    }

    function MathBlock({ mathml, plain }) {
      const safe = safeMathML(mathml)
      if (safe === '') {
        if (typeof plain === 'string' && plain.trim() !== '') {
          return h('pre', { className: 'dsw-wl-plain' }, plain)
        }
        return null
      }
      return h('div', { className: 'dsw-wl-math', dangerouslySetInnerHTML: { __html: safe } })
    }

    /**
     * One rendered picture with a drag handle in its bottom-right corner.
     *
     * Until the user drags, the image follows the panel width. The first drag
     * pins an explicit width, which keeps its aspect ratio and may exceed the
     * panel (the figure then scrolls). Double-clicking the handle or the image
     * clears the pinned width and returns to fitting the panel.
     */
    function ResizableImage({ cell, kind, t }) {
      const src = `data:image/png;base64,${cell.image}`
      const frame = React.useRef(null)
      const drag = React.useRef(null)
      const [size, setSize] = React.useState({ src, width: 0 })

      // A different picture in the same cell slot starts from the fitted size.
      React.useEffect(() => {
        setSize(previous => (previous.src === src ? previous : { src, width: 0 }))
      }, [src])

      const clear = React.useCallback(() => {
        drag.current = null
        setSize({ src, width: 0 })
      }, [src])

      const start = (event) => {
        if (event.button !== undefined && event.button !== 0) return
        const image = frame.current?.querySelector('img')
        if (image === null || image === undefined) return
        const rect = image.getBoundingClientRect()
        if (rect.width <= 0) return
        event.preventDefault()
        drag.current = {
          startX: event.clientX,
          startWidth: rect.width,
          ratio: rect.height / rect.width,
        }
        setSize({ src, width: Math.round(rect.width) })
        try {
          event.currentTarget.setPointerCapture(event.pointerId)
        } catch {
          /* capture is a refinement, not a requirement */
        }
      }

      const move = (event) => {
        const active = drag.current
        if (active === null) return
        event.preventDefault()
        const width = Math.max(64, Math.round(active.startWidth + (event.clientX - active.startX)))
        setSize({ src, width })
      }

      const end = (event) => {
        if (drag.current === null) return
        drag.current = null
        try {
          event.currentTarget.releasePointerCapture(event.pointerId)
        } catch {
          /* already released */
        }
      }

      const pinned = size.width > 0
      const image = h('img', {
        className: 'dsw-wl-image',
        src,
        alt: kind === 'graphics' ? t('kind.graphics') : t('kind.image'),
        loading: 'lazy',
        draggable: false,
        style: pinned ? { width: `${size.width}px` } : undefined,
        onDoubleClick: clear,
        title: t('image.hint'),
      })

      return h('div', {
        className: pinned ? 'dsw-wl-figure dsw-wl-figure--pinned' : 'dsw-wl-figure',
        ref: frame,
      },
        image,
        h('span', {
          className: 'dsw-wl-resize',
          role: 'separator',
          tabIndex: 0,
          'aria-label': t('image.resize'),
          title: t('image.resize'),
          onPointerDown: start,
          onPointerMove: move,
          onPointerUp: end,
          onPointerCancel: end,
          onDoubleClick: clear,
          onKeyDown: event => {
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
            event.preventDefault()
            const base = size.width > 0 ? size.width : 300
            setSize({ src, width: Math.max(64, base + (event.key === 'ArrowRight' ? 24 : -24)) })
          },
        }))
    }

    function OutputView({ cell, t }) {
      const kind = cell.kind
      if (kind === 'expression') {
        return h('div', { className: 'dsw-wl-out' },
          h(MathBlock, { mathml: cell.mathml, plain: cell.inputForm }))
      }
      if (kind === 'graphics' || kind === 'image') {
        if (typeof cell.image === 'string' && cell.image.length > 0) {
          return h(ResizableImage, { cell, kind, t })
        }
        return h('div', { className: 'dsw-wl-note' },
          kind === 'graphics' ? t('kind.fallback') : t('kind.fallback'))
      }
      if (kind === 'parseError') return h('div', { className: 'dsw-wl-error' }, t('kind.parse'))
      if (kind === 'timedOut') return h('div', { className: 'dsw-wl-error' }, t('kind.timeout'))
      return null
    }

    function CellView({ cell, t }) {
      const kind = cell.kind
      if (kind === 'text') {
        const text = String(cell.text ?? '')
        if (cell.cellType === 'title') return h('h2', { className: 'dsw-wl-title' }, text)
        if (cell.cellType === 'section') return h('h3', { className: 'dsw-wl-section' }, text)
        if (cell.cellType === 'chapter') return h('h3', { className: 'dsw-wl-chapter' }, text)
        return h('p', { className: 'dsw-wl-text' }, text)
      }
      const source = String(cell.source ?? '')
      return h('div', { className: 'dsw-wl-cell' },
        source.trim() === '' ? null : h('pre', { className: 'dsw-wl-code' }, source),
        h(OutputView, { cell, t }),
        Number.isFinite(cell.timingMs) && cell.timingMs >= 1000
          ? h('div', { className: 'dsw-wl-timing' }, `${cell.timingMs} ms`)
          : null)
    }

    /**
     * One identity for a notebook path. The picker can reach the same `.nb`
     * through a workspace-relative directory and through the absolute directory
     * the published document carries, so a file is deduplicated by its resolved
     * path, never by the raw string a listing produced.
     */
    function pathKey(value, workspace) {
      const raw = String(value ?? '').trim().replace(/\\/g, '/').replace(/\/{2,}/g, '/')
      const absolute = raw !== '' && /^([A-Za-z]:|\/)/.test(raw)
        ? raw
        : raw === '' || workspace === ''
          ? workspace
          : `${workspace}/${raw}`
      const parts = []
      for (const part of absolute.split('/')) {
        if (part === '' || part === '.') continue
        if (part === '..') { parts.pop(); continue }
        parts.push(part)
      }
      return parts.join('/').toLowerCase()
    }

    /** Test hook (test/paths.test.mjs): the picker's path identity is pure. */
    if (typeof window !== 'undefined') window.__dshWolframPaths = { pathKey }
    function NotebookPanel(props) {
      const { sessionId, remote, t, commands } = props
      const tabInfo = typeof props.useTabInfo === 'function' ? props.useTabInfo() : undefined
      const tab = tabInfo?.tab
      const visible = tab === undefined || tab.visible !== false
      const [state, setState] = React.useState({ status: 'loading', doc: null })
      const [refreshToken, setRefreshToken] = React.useState(0)
      const [pickerOpen, setPickerOpen] = React.useState(false)
      const [files, setFiles] = React.useState([])
      const [filesLoading, setFilesLoading] = React.useState(false)
      const [pickerError, setPickerError] = React.useState('')
      const [manualPath, setManualPath] = React.useState('')
      const [pendingPath, setPendingPath] = React.useState('')
      const stamp = React.useRef('')
      const session = String(sessionId ?? '')

      React.useEffect(() => {
        if (session === '' || remote === undefined || visible === false) {
          setState(previous => (previous.doc !== null ? previous : { status: 'empty', doc: null }))
          return undefined
        }
        let cancelled = false
        let timer = null
        const controller = new AbortController()
        stamp.current = ''

        const load = async () => {
          if (cancelled) return
          try {
            const headRead = unwrapRemote(await remote.readBytes(
              session,
              LATEST,
              { range: { offset: 0, length: 320 } },
              controller.signal,
            ))
            const head = decodeText(headRead.data)
            const match = /"publishedAt":"([^"]*)"/.exec(head)
            const nextStamp = match === null ? '' : match[1]
            if (nextStamp === '' || nextStamp !== stamp.current) {
              const read = unwrapRemote(await remote.readBytes(session, LATEST, {}, controller.signal))
              const doc = JSON.parse(decodeText(read.data))
              stamp.current = nextStamp === '' ? String(doc.publishedAt ?? '') : nextStamp
              if (!cancelled) {
                setState(previous => (
                  previous.doc !== null && previous.doc.publishedAt === doc.publishedAt
                    ? previous
                    : { status: 'ready', doc }
                ))
              }
            }
          } catch (error) {
            if (!cancelled) {
              setState(previous => (previous.doc !== null ? previous : { status: 'empty', doc: null }))
            }
          }
          if (!cancelled) timer = setTimeout(load, POLL_MS)
        }

        load()
        return () => {
          cancelled = true
          if (timer !== null) clearTimeout(timer)
          controller.abort()
        }
      }, [session, remote, refreshToken, visible])

      const doc = state.doc
      const cells = Array.isArray(doc?.cells) ? doc.cells : []
      const kernel = typeof doc?.kernelVersion === 'string' ? doc.kernelVersion.split(' for ')[0] : ''
      const notebookPath = typeof doc?.notebookPath === 'string' ? doc.notebookPath : ''
      const updated = formatTime(doc?.publishedAt)

      /** "3 ячейки" / "5 ячеек": the label may carry three forms separated by "|". */
      const countLabel = (count) => {
        const forms = String(t('meta.cells')).split('|')
        if (forms.length === 1) return `${count} ${forms[0]}`
        const last = count % 10
        const lastTwo = count % 100
        const index = Math.min(
          last === 1 && lastTwo !== 11
            ? 0
            : last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)
              ? 1
              : 2,
          forms.length - 1,
        )
        return `${count} ${forms[index]}`
      }

      const loadFiles = async () => {
        if (session === '' || remote === undefined) return
        setFilesLoading(true)
        setPickerError('')
        const controller = new AbortController()
        const workspace = typeof doc?.workspace === 'string' ? doc.workspace : ''
        const directories = ['', NOTEBOOK_DIR]
        if (notebookPath !== '') {
          const normalized = notebookPath.replace(/\\/g, '/')
          const slash = normalized.lastIndexOf('/')
          if (slash > 0) directories.push(normalized.slice(0, slash))
        }
        const collected = []
        const listed = new Set()
        const seen = new Set()
        for (const directory of directories) {
          const directoryKey = pathKey(directory, workspace)
          if (listed.has(directoryKey)) continue
          listed.add(directoryKey)
          try {
            const listing = unwrapRemote(await remote.list(session, directory, controller.signal))
            for (const entry of listing?.entries ?? []) {
              if (entry?.type !== 'file' || !/\.nb$/i.test(String(entry.name ?? ''))) continue
              const path = directory === '' ? String(entry.name) : `${directory}/${entry.name}`
              const key = pathKey(path, workspace)
              if (seen.has(key)) continue
              seen.add(key)
              collected.push({ path, name: String(entry.name), key })
            }
          } catch {
            /* a directory that does not exist is not an error here */
          }
        }
        collected.sort((left, right) => left.key.localeCompare(right.key) || left.path.localeCompare(right.path))
        setFiles(collected)
        setFilesLoading(false)
      }

      const openNotebook = async (rawPath) => {
        const path = String(rawPath ?? '').trim()
        if (path === '') return
        if (commands?.execute === undefined) {
          setPickerError(t('picker.noCommand'))
          return
        }
        setPendingPath(path)
        setPickerError('')
        try {
          const controller = new AbortController()
          const executed = unwrapRemote(await commands.execute(
            session,
            `${OPEN_COMMAND} "${path}"`,
            [],
            controller.signal,
          ))
          const outcome = executed?.result ?? executed
          if (outcome?.kind === 'error') throw new Error(outcome.text || t('picker.failed'))
          setPickerOpen(false)
          setManualPath('')
          setRefreshToken(value => value + 1)
        } catch (error) {
          setPickerError(String(error?.message ?? error))
        } finally {
          setPendingPath('')
        }
      }

      const togglePicker = () => {
        const next = !pickerOpen
        setPickerOpen(next)
        if (next) loadFiles()
      }

      const header = doc === null ? null : h('div', { className: 'dsw-wl-header' },
        h('div', { className: 'dsw-wl-headrow' },
          h('div', { className: 'dsw-wl-headtext' },
            h('h1', { className: 'dsw-wl-title' }, String(doc.title ?? '') || t('tab.title')),
            h('div', { className: 'dsw-wl-sub' },
              kernel === '' ? null : h('span', null, `${t('meta.kernel')} ${kernel}`),
              h('span', null, `${countLabel(cells.length)}`),
              updated === '' ? null : h('span', null, `${t('meta.updated')} ${updated}`),
              notebookPath === '' ? null : h('code', { title: notebookPath }, notebookPath))),
          h('div', { className: 'dsw-wl-headactions' },
            h('button', {
              type: 'button',
              className: 'dsw-wl-refresh',
              onClick: togglePicker,
            }, t('action.open')),
            h('button', {
              type: 'button',
              className: 'dsw-wl-refresh',
              onClick: () => setRefreshToken(value => value + 1),
            }, t('action.refresh')))))

      const picker = pickerOpen === false ? null : h('div', { className: 'dsw-wl-picker' },
        h('div', { className: 'dsw-wl-pickrow' },
          h('input', {
            className: 'dsw-wl-input',
            value: manualPath,
            placeholder: t('picker.placeholder'),
            'aria-label': t('picker.path'),
            onChange: event => setManualPath(event.target.value),
            onKeyDown: event => {
              if (event.key === 'Enter') openNotebook(manualPath)
            },
          }),
          h('button', { type: 'button', className: 'dsw-wl-refresh', onClick: () => openNotebook(manualPath) }, t('picker.open')),
          h('button', { type: 'button', className: 'dsw-wl-refresh', onClick: () => setPickerOpen(false) }, t('picker.close'))),
        pickerError === '' ? null : h('div', { className: 'dsw-wl-pickerror' }, pickerError),
        pendingPath === '' ? null : h('div', { className: 'dsw-wl-note' }, `${t('picker.opening')} ${pendingPath}`),
        h('div', { className: 'dsw-wl-list' },
          filesLoading
            ? h('div', { className: 'dsw-wl-note' }, t('picker.loading'))
            : files.length === 0
              ? h('div', { className: 'dsw-wl-note' }, t('picker.empty'))
              : files.map(file => h('button', {
                key: file.path,
                type: 'button',
                className: 'dsw-wl-file',
                title: file.path,
                onClick: () => openNotebook(file.path),
              }, h('span', null, file.name), h('span', { className: 'dsw-wl-filemeta' }, file.path)))),
        h('div', { className: 'dsw-wl-pickrow' },
          h('button', { type: 'button', className: 'dsw-wl-refresh', onClick: loadFiles }, t('picker.refresh'))))

      let body
      if (state.status === 'loading') {
        body = h('div', { className: 'dsw-wl-spinner' }, t('state.loading'))
      } else if (doc === null) {
        body = h('div', { className: 'dsw-wl-empty' },
          h('div', { className: 'dsw-wl-empty-title' }, state.status === 'waiting' ? t('state.waiting') : t('empty.title')),
          h('div', { className: 'dsw-wl-empty-body' }, t('empty.body')),
          h('button', { type: 'button', className: 'dsw-wl-refresh', onClick: togglePicker }, t('action.open')))
      } else {
        const consoleText = typeof doc.console === 'string' ? doc.console.trim() : ''
        body = h('div', { className: 'dsw-wl-body' },
          cells.map((cell, index) => h(CellView, {
            key: `${index}-${cell.index ?? index}`,
            cell,
            t,
          })),
          consoleText === '' ? null : h('pre', { className: 'dsw-wl-console' }, consoleText))
      }

      return h('div', { className: 'dsw-wl-root' },
        h('style', null, CSS),
        header,
        picker,
        body)
    }

    function autoOpen(ctx) {
      return () => {
        const sidebar = ctx.sidebarRight
        const mount = sidebar?.mounted
        if (mount === undefined) return undefined
        let stopped = false
        let timer = null
        let retry = null
        const seen = new Map()
        const controllers = new Set()

        const reveal = () => {
          try {
            sidebar.openTab(KIND)
            return
          } catch {
            /* the column has no mounted surface yet */
          }
          try {
            sidebar.toggleExpanded()
          } catch {
            return
          }
          retry = setTimeout(() => {
            try {
              sidebar.openTab(KIND)
            } catch {
              /* the surface still is not ready */
            }
          }, 400)
        }

        const poll = async () => {
          if (stopped) return
          const sessionId = mount.getSnapshot?.()
          if (sessionId !== undefined && sessionId !== null) {
            const key = String(sessionId)
            const controller = new AbortController()
            controllers.add(controller)
            try {
              const read = unwrapRemote(await ctx.remote.workspaceFiles.readBytes(
                key,
                LATEST,
                { range: { offset: 0, length: 320 } },
                controller.signal,
              ))
              const head = decodeText(read.data)
              const match = /"publishedAt":"([^"]*)"/.exec(head)
              const stamp = match === null ? '' : match[1]
              const previous = seen.get(key)
              seen.set(key, stamp)
              if (previous !== undefined && stamp !== '' && previous !== stamp) {
                reveal()
              }
            } catch {
              if (!seen.has(key)) seen.set(key, '')
            } finally {
              controllers.delete(controller)
            }
          }
          if (!stopped) timer = setTimeout(poll, 2000)
        }

        poll()
        return () => {
          stopped = true
          if (timer !== null) clearTimeout(timer)
          if (retry !== null) clearTimeout(retry)
          for (const controller of controllers) controller.abort()
        }
      }
    }

    return {
      inject: ['slots', 'locale', 'sidebarRight', 'sidebarRightTabs', 'remote', 'remote.workspaceFiles', 'remote.commands'],
      apply(ctx) {
        const t = ctx.locale.bind(NS)
        ctx.effect(() => ctx.locale.register(NS, { en, ru, zh }), 'wolfram notebook: dictionaries')
        ctx.effect(() => ctx.sidebarRightTabs.register({
          id: TAB_ID,
          kind: KIND,
          title: () => t('tab.title'),
          guide: [{
            id: 'panel',
            order: 10,
            title: () => t('guide.title'),
            description: () => t('guide.description'),
          }],
        }), 'wolfram notebook: tab type')
        ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
          name: 'sidebar.right.pane.tab',
          key: TAB_ID,
          locale: NS,
          inject: sessionId => ({
            sessionId,
            remote: ctx.remote.workspaceFiles,
            commands: (() => {
              try {
                return ctx.remote.commands
              } catch {
                return undefined
              }
            })(),
            t,
          }),
        }, NotebookPanel)), 'wolfram notebook: panel body')
        commandChannel = () => {
          try {
            return ctx.remote.commands
          } catch {
            return undefined
          }
        }
        ctx.effect(installChipStyles, 'wolfram notebook: chip styles')
        ctx.effect(() => ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
          name: 'conversation.input.left',
          id: 'dsh-wolfram-nb-initmath',
          order: 46,
          label: () => t('init.chip'),
          locale: NS,
        }, InitMathChip)), 'wolfram notebook: initmath chip')
        ctx.effect(autoOpen(ctx), 'wolfram notebook: auto open')
      },
    }
  },
})
