/**
 * Host half of the Wolfram notebook bundle.
 *
 * Keeps one persistent `math.exe` kernel per Session working directory, exposes
 * `wolfram_eval` and `wolfram_notebook` tools, and publishes every evaluation as
 * a JSON notebook document the Client panel renders.
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, basename, isAbsolute, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { resolveKernel } from './kernel-discovery.js'
import {
  initMathWorkspace,
  isInsideRepository,
  checkEnvironment,
  initGitRepository,
  gitSnapshot,
  gitState,
  normalizeDocumentLanguage,
  workspaceDocumentLanguage,
  DOCUMENT_LANGUAGE_LABELS,
  DEFAULT_DOCUMENT_LANGUAGE,
  WORKSPACE_SETTINGS_PATH,
} from './scaffold.js'

const HERE = dirname(fileURLToPath(import.meta.url))
const BRIDGE_PATH = join(HERE, 'bridge.wl')

/** Directory (inside the Session workspace) that carries the published document. */
const PUBLISH_DIR = '.dsh-wolfram'
const LATEST_NAME = 'latest.json'
/** Directory (inside the Session workspace) that receives exported `.nb` files. */
const EXPORT_DIR = 'wolfram-notebooks'

const BRIDGE_VERSION = '1.3.5'
/** The installed build, so a session can tell which version it is actually running. */
const PLUGIN_VERSION = (() => {
  try { return String(JSON.parse(readFileSync(join(HERE, 'package.json'), 'utf8')).version ?? 'n/a') } catch { return 'n/a' }
})()
const DEFAULT_TIMEOUT_MS = 180_000
const MAX_JOBS = 20

/**
 * Newest `.dsh-wolfram/state-<timestamp>.mx` in a workspace, or null.
 * Only the tool's own `state-YYYYMMDD-HHMMSS.mx` names count: a user-chosen
 * `state-test.mx` sorts after them and is not "the last save".
 */
function latestStateFile(cwd) {
  const dir = join(cwd, PUBLISH_DIR)
  try {
    const names = readdirSync(dir)
      .filter((name) => /^state-\d{8}-\d{6}\.mx$/.test(name))
      .sort()
    return names.length === 0 ? null : join(dir, names[names.length - 1])
  } catch {
    return null
  }
}
const DEFAULT_MAX_RUNNING_JOBS = 4
const DEFAULT_BATCH_PARALLEL = 4
const MAX_BATCH = 12
const JOB_TTL_MS = 60 * 60_000
const LIVE_KERNELS = new Set()
const DEFAULT_IDLE_MS = 30 * 60_000
const START_TIMEOUT_MS = 90_000


/**
 * `@deepseek-ai/schemastery` belongs to the Host, so it is loaded from the Host's
 * own installation. The bare specifier works only when this package sits inside
 * the profile's node_modules: the development install links the checkout, and
 * Node loads that module graph by real path, where no node_modules exists.
 *
 * The search therefore starts from the anchors a running Host can offer — the
 * bootstrap entry, the executable, the working directory, the DSH_* variables
 * and the desktop layout under \`resources/app/dsh\` — and walks upwards. Without
 * the schema the tools run unchanged and the settings page is not served.
 */
const SCHEMA_PACKAGE = '@deepseek-ai/schemastery'

/** Directories that anchor the search for the Host's node_modules. */
function schemaSearchRoots() {
  const roots = []
  const addDir = (value) => {
    if (typeof value !== 'string' || value.trim() === '') return
    roots.push(resolve(value))
  }
  const addFile = (value) => {
    if (typeof value !== 'string' || value.trim() === '') return
    roots.push(dirname(resolve(value)))
  }
  addFile(process.argv[1] ?? '')
  addFile(process.execPath)
  addFile(fileURLToPath(import.meta.url))
  for (const envName of ['DSH_INSTALL_DIR', 'DSH_RUNTIME']) addDir(process.env[envName] ?? '')
  addDir(process.cwd())
  // A desktop install keeps the Host below one of these directories.
  for (const base of [dirname(process.execPath), process.cwd()]) {
    for (const suffix of ['resources/app/dsh', 'resources/app', 'app/dsh', 'app']) {
      addDir(join(base, suffix))
    }
  }
  return roots
}

async function loadSchemaPackage() {
  try {
    const direct = await import(SCHEMA_PACKAGE)
    const schema = direct?.default ?? direct
    if (typeof schema?.object === 'function') return schema
  } catch {
    /* a linked checkout has no node_modules to resolve the specifier from */
  }
  const seen = new Set()
  for (const root of schemaSearchRoots()) {
    let dir = root
    for (let depth = 0; depth < 8; depth += 1) {
      const packageDir = join(dir, 'node_modules', ...SCHEMA_PACKAGE.split('/'))
      if (!seen.has(packageDir) && existsSync(join(packageDir, 'package.json'))) {
        seen.add(packageDir)
        for (const entry of ['lib/index.mjs', 'lib/index.cjs']) {
          const file = join(packageDir, entry)
          if (!existsSync(file)) continue
          try {
            const loaded = await import(pathToFileURL(file).href)
            const schema = loaded?.default ?? loaded
            if (typeof schema?.object === 'function') return schema
          } catch {
            /* try the other build of the same package */
          }
        }
      }
      const parent = dirname(dir)
      if (parent === dir) break
      dir = parent
    }
  }
  return null
}

/**
 * Live settings the configuration page edits. Every field is `.volatile()`, so
 * a write from the page reaches this module without remounting the plugin, and
 * `.default()` comes first: it fixes the value type before the wrapper is made
 * (`Volatile<number>`, not `Volatile<number | undefined>`).
 *
 * `Schema` comes from the Host installation, not from this package: a linked
 * checkout (the development install) has no node_modules of its own, and Node
 * resolves the module graph by real path. Without the schema the tools run
 * unchanged and the settings page is not served.
 */
const Schema = await loadSchemaPackage()

export const Config = Schema === null
  ? undefined
  : Schema.object({
    kernel: Schema.string().default('').volatile(),
    kernelArgs: Schema.array(Schema.string()).default([]).volatile(),
    timeoutMs: Schema.natural().default(DEFAULT_TIMEOUT_MS).volatile(),
    idleMs: Schema.natural().default(DEFAULT_IDLE_MS).volatile(),
    maxRunningJobs: Schema.natural().default(DEFAULT_MAX_RUNNING_JOBS).volatile(),
    initMath: Schema.boolean().default(true).volatile(),
    // Language of the plugin's Settings page: "auto" follows the DSH locale.
    uiLanguage: Schema.union(['auto', 'zh', 'en', 'ru']).default('auto').volatile(),
    // Language of the documents a prepared workspace produces.
    docLanguage: Schema.union(['zh', 'en', 'ru']).default(DEFAULT_DOCUMENT_LANGUAGE).volatile(),
  })

function asciiJson(value) {
  return JSON.stringify(value).replace(/[\u007f-\uffff]/g, code =>
    `\\u${code.charCodeAt(0).toString(16).padStart(4, '0')}`)
}

function truncate(text, max) {
  const value = String(text ?? '')
  return value.length > max ? `${value.slice(0, max)}…` : value
}

const ERROR_HINTS = [
  [/Power::infy|Divide::infy/, 'Division by zero or an infinite limit: guard the denominator or use Limit.'],
  [/Part::partw|Part::partd/, 'Part index or depth is wrong: check Length/Dimensions first, or use a default value.'],
  [/Syntax::sntxi|Syntax::bktmcp|Syntax::bktx/, 'Syntax error: check brackets and operators; SyntaxQ can validate an expression before evaluation.'],
  [/General::stop/, 'Further messages were suppressed: fix the first reported error.'],
  [/EntityValue::conopen|Quantity::conopen/, 'Wolfram data services need network access; EntityValue may download metadata on first use.'],
  [/URLRead::offline|Import::nfurl/, 'Internet access is disabled in this call: avoid network functions here or drop the wrapper.'],
  [/CountryData::/, 'CountryData goes through Entity downloads and can hang here; use EntityValue[Entity["Country", ...], ...] instead.'],
  [/Initializing WordData indices|Downloading metadata for type/, 'The kernel is downloading Wolfram data; that can stall for a long time. Postpone the call or widen the timeout.'],
]

function suggestFixes(text) {
  const source = String(text ?? '')
  const hints = []
  for (const [pattern, hint] of ERROR_HINTS) {
    if (pattern.test(source) && !hints.includes(hint)) hints.push(hint)
  }
  return hints
}

/** Heads whose unevaluated result usually means "try another method". */
const INERT_ADVICE = {
  Integrate: 'use NIntegrate for a numeric value, or add Assumptions',
  Solve: 'try Reduce, NSolve or FindInstance',
  Reduce: 'try Solve, FindInstance or numeric methods',
  DSolve: 'try NDSolve, or add Method/Assumptions',
  NDSolve: 'check the range and the initial conditions',
  Simplify: 'try Together/TrigExpand/PowerExpand, or add Assumptions',
  FullSimplify: 'try Simplify with Assumptions',
  Limit: 'check Direction and Assumptions',
  Sum: 'try NSum or a numeric evaluation',
  Series: 'check the expansion point and order',
}
const INERT_PATTERN = /^(Integrate|Solve|Reduce|DSolve|NDSolve|Simplify|FullSimplify|Limit|Sum|Series)\[/

/** Quote a Wolfram Language string literal. */
function wlString(value) {
  return `"${String(value ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, '\\n')}"`
}

/** The kernel writes `Print` output with string arguments in InputForm, so a line
 *  reads `"x = "5` instead of `x = 5`. Decode the quoted fragments of such lines
 *  (only when the line starts with a quote) so the console looks like a notebook. */
function unquoteConsoleLine(line) {
  if (typeof line !== 'string' || !line.startsWith('"')) return line
  return line.replace(/"((?:[^"\\]|\\.)*)"/g, (match, body) => {
    try { return JSON.parse(`"${body}"`) } catch { return match }
  })
}

/** Parse the JSON payload the kernel prints after a marker (e.g. @@WB_VERIFY@@). */
function parseMarker(console, marker) {
  for (const rawLine of String(console ?? '').split(/\r?\n/)) {
    let text = rawLine
    // Print may echo the string in InputForm (quoted, with escapes); decode it.
    if (text.trimStart().startsWith('"')) {
      try { text = JSON.parse(text.trim()) } catch { /* keep the raw line */ }
    }
    const at = text.indexOf(marker)
    if (at < 0) continue
    const payload = text.slice(at + marker.length).trim()
    // Since bridge 1.3.5 payloads are base64 of UTF-8 JSON: printing JSON raw mangled
    // any non-ASCII (ExportString maps UTF-8 bytes to Latin-1 characters). A raw payload
    // from an older kernel still starts with "{", so both forms are accepted.
    const jsonText = payload.startsWith('{') ? payload : Buffer.from(payload, 'base64').toString('utf8')
    try {
      return JSON.parse(jsonText)
    } catch {
      return null
    }
  }
  return null
}

/** Format a JS number as a Wolfram Language literal (WL uses *^, not e). */
function wlReal(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) return '0.'
  const text = String(number)
  if (!/[eE]/.test(text)) return text.includes('.') ? text : `${text}.`
  const [mantissa, exponent] = text.toLowerCase().split('e')
  return `${mantissa}*^${exponent}`
}

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value)
}

function timestamp() {
  const now = new Date()
  const pad = (value) => String(value).padStart(2, '0')
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
}

function slugify(title) {
  const ascii = String(title ?? '').trim().toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return ascii === '' ? 'notebook' : ascii.slice(0, 48)
}

function normalizeCells(args) {
  const cells = []
  if (Array.isArray(args?.cells)) {
    for (const cell of args.cells) {
      if (cell === null || typeof cell !== 'object') continue
      const type = ['input', 'code', 'text', 'title', 'section', 'subsection', 'chapter'].includes(cell.type)
        ? cell.type
        : 'input'
      if (type === 'input' || type === 'code') {
        cells.push({ type, code: String(cell.code ?? '') })
      } else {
        cells.push({ type, text: String(cell.text ?? '') })
      }
      if (cells.length >= 200) break
    }
  }
  if (cells.length === 0 && typeof args?.code === 'string' && args.code.trim() !== '') {
    cells.push({ type: 'input', code: args.code })
  }
  return cells
}

/** Console tail shown inline before the full log is referenced. */
const CONSOLE_LIMIT = 1500
/** Upper bound for a console echoed back in full; a runaway Print must not flood the answer. */
const CONSOLE_FULL_LIMIT = 100_000

/** Write UTF-8 text (no BOM) and return the absolute path; creates parent directories. */
function writeTextFile(file, text) {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, String(text ?? ''), 'utf8')
  return file
}

function readTextFile(file) {
  try { return readFileSync(file, 'utf8') } catch { return null }
}

/** Workspace-relative path for messages, so `.dsh-wolfram/jobs/j1.log` stays short. */
function displayPath(cwd, file) {
  const rel = relative(cwd, file)
  return rel === '' || rel.startsWith('..') ? file.replace(/\\/g, '/') : rel.replace(/\\/g, '/')
}

function describeDocument(document, extra) {
  const lines = []
  const inert = []
  const title = String(document?.title ?? '').trim()
  if (title !== '') lines.push(`# ${title}`)
  for (const cell of document?.cells ?? []) {
    const kind = cell?.kind
    const cellType = cell?.cellType
    if (kind === 'text') {
      const text = String(cell.text ?? '').trim()
      if (text !== '') {
        const prefix = cellType === 'title' ? '## ' : cellType === 'section' ? '### ' : ''
        lines.push(`${prefix}${truncate(text, 400)}`)
      }
      continue
    }
    if (cellType === 'input' || cell?.source) {
      const source = String(cell?.source ?? '').trim()
      if (source !== '') lines.push(`In: ${truncate(source, 400)}`)
    }
    if (kind === 'expression') {
      lines.push(`Out: ${truncate(cell.inputForm, 1200)}`)
      const source = String(cell?.source ?? '').trim().replace(/\s+/g, ' ')
      const form = String(cell?.inputForm ?? '').trim().replace(/\s+/g, ' ')
      const match = INERT_PATTERN.exec(form)
      if (match !== null && form === source) inert.push(match[1])
    } else if (kind === 'graphics') {
      lines.push(cell.graphicsFailed === true
        ? 'Out: [graphics could not be rasterized]'
        : 'Out: [graphics rendered in the notebook panel]')
    } else if (kind === 'image') {
      lines.push('Out: [image rendered in the notebook panel]')
    } else if (kind === 'parseError') {
      lines.push('Out: [syntax error: the cell could not be parsed]')
    } else if (kind === 'timedOut') {
      lines.push('Out: [evaluation timed out]')
    }
    if (Number.isFinite(cell?.timingMs) && cell.timingMs >= 1000) {
      lines.push(`(${cell.timingMs} ms)`)
    }
  }
  const console = String(extra?.console ?? '').trim()
  const consoleLimit = Number.isFinite(extra?.consoleLimit) ? Math.max(0, extra.consoleLimit) : CONSOLE_LIMIT
  if (inert.length > 0) {
    const heads = [...new Set(inert)]
    const advice = heads.map((head) => `${head}: ${INERT_ADVICE[head] ?? 'try another method'}`).join('; ')
    lines.push(`Hint: the symbolic call returned unevaluated — ${advice}.`)
  }
  if (console !== '') {
    const clipped = console.length > consoleLimit
    lines.push(`Console:\n${clipped ? console.slice(0, consoleLimit) : console}`)
    if (clipped) lines.push(`[console truncated: ${console.length} chars total]`)
  }
  if (extra?.consoleLogPath) lines.push(`Full log: ${extra.consoleLogPath}`)
  if (extra?.notebookPath) lines.push(`Notebook file: ${extra.notebookPath}`)
  if (extra?.panel === true) {
    lines.push('The rendered notebook is shown in the Wolfram panel beside the conversation.')
  }
  const text = lines.join('\n')
  return text === '' ? 'Wolfram Language evaluation finished without a visible result.' : truncate(text, 6000)
}

const WOLFRAM_KERNEL_KEY = Symbol.for('dsh.wolfram.kernels')
const WOLFRAM_EXIT_KEY = Symbol.for('dsh.wolfram.exitHook')

class WolframKernel {
  constructor(options) {
    this.kernelPath = options.kernelPath
    this.kernelArgs = Array.isArray(options.kernelArgs) ? options.kernelArgs : []
    LIVE_KERNELS.add(this)
    this.cwd = options.cwd
    this.tmpDir = options.tmpDir
    this.timeoutMs = options.timeoutMs
    this.proc = null
    this.buffer = ''
    this.readyPromise = null
    this.startPromise = null
    this.waiters = new Map()
    this.activeId = null
    this.seq = 0
    this.queue = Promise.resolve()
    this.lastUsed = Date.now()
    this.stderr = ''
  }

  get pid() {
    return this.proc?.pid
  }

  async start() {
    mkdirSync(this.tmpDir, { recursive: true })
    const child = spawn(this.kernelPath, ['-noprompt', ...this.kernelArgs], {
      cwd: this.cwd,
      env: process.env,
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
    })
    this.proc = child
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdin.on('error', () => { /* the kernel may already be gone */ })
    child.stdout.on('data', chunk => this.onData(chunk))
    child.stderr.on('data', chunk => { this.stderr = `${this.stderr}${chunk}`.slice(-4000) })
    // A replaced kernel exits ~400 ms after dispose(), by which time a new process
    // may already be starting; its exit must not fail the new kernel's waiters.
    child.on('error', error => { if (this.proc === child) this.failAll(error) })
    child.on('exit', (code) => {
      if (this.proc !== child) return
      this.failAll(new Error(`Wolfram kernel exited (code ${code}). ${this.stderr.slice(-800)}`))
    })

    this.readyPromise = new Promise((resolveReady, rejectReady) => {
      this.resolveReady = resolveReady
      this.rejectReady = rejectReady
    })
    const timer = setTimeout(() => {
      this.rejectReady?.(new Error('Wolfram kernel did not start within 90 seconds.'))
      this.dispose()
    }, START_TIMEOUT_MS)
    this.readyTimer = timer

    child.stdin.write(`Get["${BRIDGE_PATH.replace(/\\/g, '/')}"];\n`)
    child.stdin.write('WolframBridge`Ready[]\n')
    return this.readyPromise
  }

  async ensureStarted() {
    if (this.readyPromise !== null && this.proc !== null) return this.readyPromise
    if (this.startPromise === null) {
      this.startPromise = this.start().finally(() => { this.startPromise = null })
    }
    return this.startPromise
  }

  onData(chunk) {
    this.buffer += chunk
    let index
    while ((index = this.buffer.indexOf('\n')) >= 0) {
      const raw = this.buffer.slice(0, index)
      this.buffer = this.buffer.slice(index + 1)
      this.onLine(raw.endsWith('\r') ? raw.slice(0, -1) : raw)
    }
  }

  onLine(line) {
    if (line.startsWith('@@WB_READY@@')) {
      clearTimeout(this.readyTimer)
      const payload = line.slice('@@WB_READY@@'.length).trim()
      const [bridgeVersion = '', kernelVersion = ''] = payload.split('|')
      this.bridgeVersion = bridgeVersion
      this.kernelVersion = kernelVersion
      if (bridgeVersion !== BRIDGE_VERSION) {
        // While developing the plugin, index.js and bridge.wl are installed in
        // separate steps and the running host can be one version ahead. Setting
        // DSH_WOLFRAM_ALLOW_BRIDGE_MISMATCH=1 keeps such a kernel usable.
        if (process.env.DSH_WOLFRAM_ALLOW_BRIDGE_MISMATCH === '1') {
          this.bridgeMismatch = `host expects ${BRIDGE_VERSION}, bridge.wl reports ${bridgeVersion === '' ? 'none' : bridgeVersion}`
          this.resolveReady?.(payload)
          return
        }
        this.rejectReady?.(new Error(
          `Wolfram bridge version mismatch: host expects ${BRIDGE_VERSION}, bridge.wl reports ${bridgeVersion === '' ? 'none' : bridgeVersion}. Update bridge.wl and index.js together, or set DSH_WOLFRAM_ALLOW_BRIDGE_MISMATCH=1 to keep the kernel.`))
        this.dispose()
        return
      }
      this.resolveReady?.(payload)
      return
    }
    if (line.startsWith('@@WB_BEGIN@@')) {
      const id = line.slice('@@WB_BEGIN@@'.length).trim()
      this.activeId = id
      const waiter = this.waiters.get(id)
      if (waiter !== undefined) {
        clearTimeout(waiter.startTimer)
        waiter.console = []
      }
      return
    }
    if (line.startsWith('@@WB_DOC@@')) {
      const rest = line.slice('@@WB_DOC@@'.length)
      const split = rest.indexOf('@@')
      const id = rest.slice(0, split)
      const payload = rest.slice(split + 2)
      const waiter = this.waiters.get(id)
      if (waiter === undefined) return
      this.waiters.delete(id)
      clearTimeout(waiter.timer)
      clearTimeout(waiter.startTimer)
      if (this.activeId === id) this.activeId = null
      try {
        let jsonText
        if (/^[A-Za-z]:[\\/]/.test(payload) || payload.startsWith('/')) {
          jsonText = readFileSync(payload, 'utf8').trim()
        } else {
          jsonText = payload
        }
        if (!jsonText.startsWith('{')) jsonText = Buffer.from(jsonText, 'base64').toString('utf8')
        const document = JSON.parse(jsonText)
        try { unlinkSync(waiter.requestPath) } catch { /* ignore */ }
        try { unlinkSync(waiter.responsePath) } catch { /* ignore */ }
        waiter.resolve({ document, console: waiter.console.join('\n') })
      } catch (error) {
        waiter.reject(error)
      }
      return
    }
    const waiter = this.activeId === null ? undefined : this.waiters.get(this.activeId)
    if (waiter !== undefined && line.trim() !== '' && !line.startsWith('@@WB_')) {
      if (!/^Connecting\.\.\./.test(line) && !/^Elapsed time\b/.test(line)) {
        waiter.console.push(unquoteConsoleLine(line))
        waiter.onOutput?.(line)
      }
    }
  }

  failAll(error) {
    LIVE_KERNELS.delete(this)
    clearTimeout(this.readyTimer)
    this.rejectReady?.(error)
    for (const [id, waiter] of this.waiters) {
      clearTimeout(waiter.timer)
      waiter.reject(error)
      this.waiters.delete(id)
    }
    this.proc = null
    this.readyPromise = null
    this.activeId = null
    this.buffer = ''
  }

  evaluate(request, options = {}) {
    const run = () => this.send(request, options)
    const next = this.queue.then(run, run)
    this.queue = next.catch(() => {})
    return next
  }

  async send(request, options) {
    const signal = options.signal
    if (signal?.aborted) throw new Error('Wolfram evaluation was cancelled.')
    await this.ensureStarted()
    this.lastUsed = Date.now()
    const id = `r${++this.seq}x${Date.now()}`
    const requestPath = join(this.tmpDir, `req-${id}.json`)
    const responsePath = join(this.tmpDir, `resp-${id}.b64`)
    mkdirSync(this.tmpDir, { recursive: true })
    const payload = {
      ...request,
      id,
      respPath: responsePath.replace(/\\/g, '/'),
    }
    writeFileSync(requestPath, asciiJson(payload), 'ascii')
    const timeoutMs = Number.isFinite(options.timeoutMs) && options.timeoutMs > 0
      ? options.timeoutMs
      : this.timeoutMs
    // The kernel prints @@WB_BEGIN@@ before it evaluates anything, so the marker
    // must arrive almost immediately. If it does not, the kernel never read the
    // request — it is stuck, or its bridge was wiped (ClearAll["*"] drops the
    // WolframBridge` definitions). Waiting the full evaluation timeout for that
    // case used to cost minutes; fail fast and let the next call restart.
    const startTimeoutMs = Math.max(5_000, Math.min(timeoutMs, 20_000))
    const pending = new Promise((resolvePromise, rejectPromise) => {
      const startTimer = setTimeout(() => {
        clearTimeout(timer)
        this.waiters.delete(id)
        rejectPromise(new Error(
          `The kernel did not start the evaluation within ${Math.round(startTimeoutMs / 1000)} s. ` +
          'It is stuck outside the evaluator, or the process no longer reads its input. ' +
          'The kernel was restarted; earlier definitions are gone.'))
        this.dispose()
      }, startTimeoutMs)
      const timer = setTimeout(() => {
        clearTimeout(startTimer)
        const waiter = this.waiters.get(id)
        const consoleTail = (waiter?.console ?? []).slice(-8).join('\n').trim()
        this.waiters.delete(id)
        const suffix = consoleTail === '' ? '' : `\nLast kernel output:\n${consoleTail}`
        const stuck = /Loading from Wolfram Research server|Downloading metadata for type|Initializing WordData indices/.test(consoleTail)
        const hint = stuck ? '\nHint: the kernel is stuck on a Wolfram network download; pass kernelArgs: ["-pacletreadonly"] or disable "Automatically check for data updates".' : ''
        rejectPromise(new Error(`Wolfram evaluation timed out after ${Math.round(timeoutMs / 1000)} s.${suffix}${hint}`))
        this.dispose()
      }, timeoutMs)
      this.waiters.set(id, {
        console: [],
        onOutput: options.onOutput,
        requestPath,
        responsePath,
        timer,
        startTimer,
        resolve: resolvePromise,
        reject: rejectPromise,
      })
      try {
        this.proc.stdin.write(`WolframBridge\`EvalFile["${requestPath.replace(/\\/g, '/')}"];\n`)
      } catch (error) {
        clearTimeout(timer)
        clearTimeout(startTimer)
        this.waiters.delete(id)
        rejectPromise(error)
      }
    })
    // A timeout, a kernel restart or a failed write never reaches the @@WB_DOC@@
    // branch, which is the only place that deleted these two files; without this
    // .dsh-wolfram/tmp collected a request file per failed call.
    return pending.finally(() => {
      try { unlinkSync(requestPath) } catch { /* already gone */ }
      try { unlinkSync(responsePath) } catch { /* already gone */ }
    })
  }

  killSync() {
    try { this.proc?.kill() } catch { /* ignore */ }
  }

  dispose() {
    LIVE_KERNELS.delete(this)
    clearTimeout(this.readyTimer)
    const child = this.proc
    this.proc = null
    this.readyPromise = null
    try { child?.stdin.write('Exit[0]\n') } catch { /* ignore */ }
    setTimeout(() => {
      try { child?.kill() } catch { /* ignore */ }
    }, 400)
  }
}

export const inject = ['tools', 'workingDirectory']

export function apply(ctx, config = {}) {
  const registry = (globalThis[WOLFRAM_KERNEL_KEY] instanceof Map)
    ? globalThis[WOLFRAM_KERNEL_KEY]
    : new Map()
  globalThis[WOLFRAM_KERNEL_KEY] = registry

  const stats = { evaluations: 0, timeouts: 0, restarts: 0 }
  const jobs = new Map()
  let jobSeq = 0
  let runningJobs = 0
  if (globalThis[WOLFRAM_EXIT_KEY] !== true) {
    globalThis[WOLFRAM_EXIT_KEY] = true
    process.once('exit', () => {
      for (const kernel of LIVE_KERNELS) kernel.killSync()
    })
  }

  /**
   * A field declared `.volatile()` in `Config` reaches `apply` as a live
   * wrapper, so every read below happens at use time: the Settings card can
   * change it without remounting the plugin. A plain value (repository tests,
   * a Host without the settings service) is read as it is.
   */
  const settingValue = (field) => (
    field !== null && typeof field === 'object' && typeof field.get === 'function' ? field.get() : field
  )
  const settingText = (field, fallback) => {
    const value = settingValue(field)
    return typeof value === 'string' && value.trim() !== '' ? value.trim() : fallback
  }
  const settingNumber = (field, fallback) => {
    const value = Number(settingValue(field))
    return Number.isFinite(value) && value > 0 ? value : fallback
  }
  const settingList = (field) => {
    const value = settingValue(field)
    return Array.isArray(value)
      ? value.filter((item) => typeof item === 'string' && item.trim() !== '')
      : []
  }

  const configuredKernel = () => settingText(config?.kernel, '')
  const kernelArgs = () => settingList(config?.kernelArgs)
  const maxRunningJobs = () => Math.floor(settingNumber(config?.maxRunningJobs, DEFAULT_MAX_RUNNING_JOBS))
  const timeoutMs = () => settingNumber(config?.timeoutMs, DEFAULT_TIMEOUT_MS)
  const idleMs = () => settingNumber(config?.idleMs, DEFAULT_IDLE_MS)
  const initMathEnabled = () => settingValue(config?.initMath) !== false
  const docLanguage = () => normalizeDocumentLanguage(settingValue(config?.docLanguage))

  const disposeKernel = (key) => {
    const kernel = registry.get(key)
    if (kernel === undefined) return
    registry.delete(key)
    kernel.dispose()
  }

  const kernelFor = (key, options) => {
    let kernel = registry.get(key)
    if (kernel === undefined) {
      kernel = new WolframKernel({ ...options, timeoutMs: timeoutMs() })
      registry.set(key, kernel)
    }
    return kernel
  }

  let resolvedKernel
  const kernelInfo = () => {
    if (resolvedKernel === undefined) {
      resolvedKernel = resolveKernel({ configured: configuredKernel() })
    }
    return resolvedKernel
  }

  /**
   * The Settings card edits `kernel` and `kernelArgs` live, but a running
   * `math.exe` keeps the executable and arguments it was started with, so a
   * change strands every live kernel on the old ones: drop them and let the
   * next evaluation start a kernel from the new values.
   */
  if (typeof ctx.on === 'function') {
    ctx.on('loader/volatile-update', (paths) => {
      const changed = new Set(
        (Array.isArray(paths) ? paths : [])
          .map((path) => (Array.isArray(path) ? path.join('.') : String(path))),
      )
      if (!changed.has('kernel') && !changed.has('kernelArgs')) return
      resolvedKernel = undefined
      for (const key of [...registry.keys()]) disposeKernel(key)
    })
  }

  const kernelContext = async (exec) => {
    const agent = exec?.agent
    const signal = exec?.signal
    let cwd = process.cwd()
    if (agent !== undefined) {
      try {
        cwd = await ctx.workingDirectory.ensure(agent, signal)
      } catch {
        cwd = agent?.session?.header?.cwd ?? cwd
      }
    }
    const session = agent?.session
    const sessionId = String(session?.header?.id ?? session?.id ?? cwd)
    const tmpDir = join(cwd, PUBLISH_DIR, 'tmp')
    return { cwd, sessionId, tmpDir, signal }
  }

  const publish = (cwd, sessionId, document, extra = {}) => {
    const dir = join(cwd, PUBLISH_DIR)
    mkdirSync(dir, { recursive: true })
    const record = {
      publishedAt: new Date().toISOString(),
      sessionId,
      workspace: cwd,
      ...document,
      ...extra,
    }
    writeFileSync(join(dir, LATEST_NAME), JSON.stringify(record), 'utf8')
    return join(dir, LATEST_NAME)
  }

  const evaluateRequest = async (context, request, options = {}) => {
    const kernel = kernelFor(context.sessionId, {
      kernelPath: kernelInfo().path,
      kernelArgs: kernelArgs(),
      cwd: context.cwd,
      tmpDir: context.tmpDir,
    })
    const perCallTimeout = Number(options.timeoutMs)
    const effectiveTimeout = Number.isFinite(perCallTimeout) && perCallTimeout > 0
      ? perCallTimeout
      : timeoutMs()
    try {
      return await kernel.evaluate(request, { signal: context.signal, timeoutMs: effectiveTimeout })
    } catch (error) {
      if (/timed out/i.test(String(error?.message ?? ''))) stats.timeouts += 1
      throw error
    }
  }

  /** Read a .nb through the kernel and publish its document to the panel. */
  const renderNotebookFile = async (context, requestedPath) => {
    const requested = String(requestedPath ?? '').trim().replace(/^["']+|["']+$/g, '')
    if (requested === '') throw new Error('A notebook path is required.')
    const sourcePath = isAbsolute(requested) ? requested : resolve(context.cwd, requested)
    if (!existsSync(sourcePath)) throw new Error(`Notebook not found: ${sourcePath}`)
    if (!/\.nb$/i.test(sourcePath)) throw new Error(`Not a Mathematica notebook (.nb): ${sourcePath}`)
    const response = await evaluateRequest(context, {
      id: `open-${Date.now()}`,
      action: 'open',
      srcPath: sourcePath.replace(/\\/g, '/'),
    })
    const document = response.document
    if (document?.error) throw new Error(`Could not read ${sourcePath}: ${document.error}`)
    publish(context.cwd, context.sessionId, document, { notebookPath: sourcePath, opened: true })
    return { sourcePath, document }
  }

  /** Resolve an optional path argument against the session workspace. */
  const resolveWorkspacePath = (cwd, requested, fallback) => {
    const value = typeof requested === 'string' && requested.trim() !== '' ? requested.trim() : fallback
    return isAbsolute(value) ? value : resolve(cwd, value)
  }

  /**
   * `code`, `cells` or `path` — exactly one. With `path`, the kernel runs
   * `Get["<file>"]` (UTF-8 bridge), so callers need no manual escaping or file reading;
   * the path is validated here, before a kernel is started.
   */
  const cellsFromArgs = (args, context, label) => {
    const code = typeof args?.code === 'string' ? args.code : ''
    const requestedPath = typeof args?.path === 'string' ? args.path.trim() : ''
    const hasCells = Array.isArray(args?.cells) && args.cells.length > 0
    const hasCode = code.trim() !== ''
    const sources = [hasCode, hasCells, requestedPath !== ''].filter(Boolean).length
    if (sources > 1) throw new Error(`${label}: pass exactly one of \`code\`, \`cells\` or \`path\`.`)
    if (requestedPath !== '') {
      const file = resolveWorkspacePath(context.cwd, requestedPath, requestedPath)
      if (!/\.wl$/i.test(file)) throw new Error(`${label}: \`path\` must point to a .wl file: ${file}`)
      if (!existsSync(file)) throw new Error(`${label}: no such file: ${file}`)
      return [{ type: 'input', code: `Get[${wlString(file)}]` }]
    }
    if (!hasCode && !hasCells) throw new Error(`${label} needs \`code\`, \`cells\` or \`path\`.`)
    return normalizeCells(args)
  }

  /**
   * Run one input cell and read the JSON payload it prints after `marker`.
   * Used by wolfram_verify / wolfram_state / wolfram_render so their results do
   * not have to be reverse-engineered from the rendered notebook document.
   *
   * The marker can go missing when the kernel is restarted mid-request or when a
   * response is lost, so one immediate retry is attempted before failing: the
   * marked calls are idempotent (they report or overwrite a file).
   */
  const evaluateMarked = async (context, code, marker, prelude = '') => {
    const cells = prelude === ''
      ? [{ type: 'input', code }]
      : [{ type: 'input', code: prelude }, { type: 'input', code }]
    const attempt = async () => {
      const response = await evaluateRequest(context, {
        id: `marked-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        cells,
      })
      const document = response.document
      if (document?.error) throw new Error(String(document.error))
      return { payload: parseMarker(response.console, marker), response }
    }
    let { payload, response } = await attempt()
    if (payload === null) {
      await new Promise((resolve) => setTimeout(resolve, 250))
      const retried = await attempt()
      payload = retried.payload
      response = retried.response
    }
    if (payload === null || typeof payload !== 'object') {
      throw new Error(`The kernel produced no structured result after a retry. Console:\n${truncate(response.console, 1200)}`)
    }
    return payload
  }

  /** The context a Host command handler runs in (same kernel as the tools). */
  const commandContext = async (agent) => {
    let cwd = process.cwd()
    try {
      cwd = await ctx.workingDirectory.ensure(agent, undefined)
    } catch {
      cwd = agent?.session?.header?.cwd ?? cwd
    }
    const session = agent?.session
    const sessionId = String(session?.header?.id ?? session?.id ?? cwd)
    return { cwd, sessionId, tmpDir: join(cwd, PUBLISH_DIR, 'tmp') }
  }

  const wolframEval = {
    name: 'wolfram_eval',
    description: [
      'Evaluate Wolfram Language (Mathematica) source in a persistent local kernel.',
      'Use it for symbolic algebra, calculus, equation solving, simplifications, matrices, special functions, units, data and any other Wolfram Language work.',
      'Send one or more cells: input cells are evaluated in order and share definitions with earlier calls in the same session; text/title/section cells are display-only.',
      'Every call publishes a notebook document that the Wolfram panel renders beside the conversation; a .nb file is written to the workspace only when exportNotebook is true.',
      'The tool result is a compact text summary; use the panel to read the typeset formulas.',
    ].join(' '),
    parameters: {
      type: 'object',
      properties: {
        code: {
          type: 'string',
          description: 'Wolfram Language source for a single input cell. Use this or `cells` or `path`.',
        },
        path: {
          type: 'string',
          description: 'Path to a .wl file (absolute or relative to the workspace); the kernel runs Get[<path>] as one input cell. Use it instead of `code`/`cells`.',
        },
        cells: {
          type: 'array',
          description: 'Ordered notebook cells.',
          items: {
            type: 'object',
            properties: {
              type: {
                type: 'string',
                enum: ['input', 'code', 'text', 'title', 'section', 'subsection', 'chapter'],
                description: 'input/code cells evaluate; text/title/section cells only display.',
              },
              code: { type: 'string', description: 'Source for input cells.' },
              text: { type: 'string', description: 'Text for display cells.' },
            },
            required: ['type'],
          },
        },
        title: { type: 'string', description: 'Notebook title.' },
        exportNotebook: {
          type: 'boolean',
          description: 'Write a .nb file into the workspace (default false; the panel notebook is always published).',
        },
        reset: {
          type: 'boolean',
          description: 'Restart the kernel before evaluating this call (drops earlier definitions).',
        },
        fullConsole: {
          type: 'boolean',
          description: 'Return the whole console instead of the first 1500 characters (the full text is also written to .dsh-wolfram/tmp/last-console.log when it is long).',
        },
        timeoutMs: {
          type: 'number',
          description: 'Per-call timeout in milliseconds; overrides the configured default and restarts the kernel when it elapses.',
        },
      },
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          ok: { type: 'boolean' },
          summary: { type: 'string' },
          cells: { type: 'integer' },
          notebookPath: { type: 'string' },
          message: { type: 'string' },
        },
      },
      render: (_args, value) => [{ type: 'text', text: String(value?.summary ?? '') }],
    },
    async execute(args, exec) {
      stats.evaluations += 1
      const context = await kernelContext(exec)
      const cells = cellsFromArgs(args, context, 'wolfram_eval')
      if (args?.reset === true) disposeKernel(context.sessionId)
      const title = typeof args?.title === 'string' ? args.title : ''
      const exportNotebook = args?.exportNotebook === true
      let nbPath
      if (exportNotebook) {
        const dir = join(context.cwd, EXPORT_DIR)
        mkdirSync(dir, { recursive: true })
        nbPath = join(dir, `${slugify(title)}-${timestamp()}.nb`).replace(/\\/g, '/')
      }
      const requestedTimeout = Number(args?.timeoutMs)
      const callTimeout = Number.isFinite(requestedTimeout) && requestedTimeout > 0
        ? requestedTimeout
        : undefined
      const response = await evaluateRequest(context, {
        id: `eval-${Date.now()}`,
        title,
        cells,
        nbPath: nbPath ?? null,
      }, { timeoutMs: callTimeout })
      const document = response.document
      if (document?.error) {
        return {
          ok: false,
          summary: `Wolfram evaluation failed: ${document.error} ${document.detail ?? ''}`.trim(),
          cells: 0,
          message: String(document.error),
        }
      }
      document.console = typeof response.console === 'string' ? response.console : ''
      const latestPath = publish(context.cwd, context.sessionId, document, {
        notebookPath: nbPath ?? '',
        prompt: typeof args?.title === 'string' ? args.title : '',
      })
      const hints = suggestFixes(response.console)
      const consoleText = String(response.console ?? '')
      const fullConsole = args?.fullConsole === true
      const consoleLimit = fullConsole ? CONSOLE_FULL_LIMIT : CONSOLE_LIMIT
      let consoleLogPath
      if (consoleText.length > consoleLimit) {
        consoleLogPath = writeTextFile(join(context.cwd, PUBLISH_DIR, 'tmp', 'last-console.log'), consoleText)
      }
      const summary = describeDocument(document, {
        console: consoleText,
        consoleLimit,
        consoleLogPath: consoleLogPath === undefined ? undefined : displayPath(context.cwd, consoleLogPath),
        notebookPath: nbPath ? nbPath.replace(/\//g, '\\') : undefined,
        panel: true,
      }) + (hints.length === 0 ? '' : `\nSuggested fix: ${hints.join(' ')}`)
        + (document?.coerced === true
          ? '\nNote: a cell returned a value that is not valid JSON, so the notebook payload was coerced to text.'
          : '')
      // describeDocument already prints the single `Full log:` line with the path.
      return {
        ok: true,
        summary,
        cells: Array.isArray(document?.cells) ? document.cells.length : cells.length,
        notebookPath: nbPath ? nbPath.replace(/\//g, '\\') : '',
        message: latestPath,
      }
    },
  }

  const wolframNotebook = {
    name: 'wolfram_notebook',
    description: [
      'Work with Wolfram notebooks in the Wolfram panel beside the conversation.',
      'action=open renders an existing .nb file; action=reset restarts the kernel; action=status reports the kernel.',
      'Relative paths resolve against the session workspace.',
    ].join(' '),
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['open', 'reset', 'status'],
          description: 'open a notebook file, reset the kernel, or report status.',
        },
        path: { type: 'string', description: 'Notebook path for action=open.' },
      },
      required: ['action'],
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          ok: { type: 'boolean' },
          summary: { type: 'string' },
          notebookPath: { type: 'string' },
        },
      },
      render: (_args, value) => [{ type: 'text', text: String(value?.summary ?? '') }],
    },
    async execute(args, exec) {
      const context = await kernelContext(exec)
      const action = String(args?.action ?? '')
      if (action === 'reset') {
        stats.restarts += 1
        disposeKernel(context.sessionId)
        return { ok: true, summary: 'Wolfram kernel restarted; earlier definitions are gone.', notebookPath: '' }
      }
      if (action === 'status') {
        const kernel = registry.get(context.sessionId)
        let discovery
        try {
          const info = kernelInfo()
          discovery = `Kernel: ${info.path} (found via ${info.source}).`
        } catch (error) {
          discovery = `Kernel discovery failed: ${error.message ?? error}`
        }
        const runtime = kernel === undefined
          ? ''
          : ` Args: ${kernel.kernelArgs.length === 0 ? 'none' : kernel.kernelArgs.join(' ')}. Timeout: ${Math.round(kernel.timeoutMs / 1000)} s.`
        const mismatch = kernel?.bridgeMismatch ? ` (version mismatch allowed: ${kernel.bridgeMismatch})` : ''
        const bridge = ` Plugin ${PLUGIN_VERSION}, bridge: ${kernel?.bridgeVersion ?? 'n/a'}${mismatch} (Mathematica ${kernel?.kernelVersion ?? 'n/a'}). Evaluations: ${stats.evaluations}, timeouts: ${stats.timeouts}, restarts: ${stats.restarts}.`
        // Live values, so the answer shows what the configuration card last wrote.
        const settings = ` Settings: timeout ${Math.round(timeoutMs() / 1000)} s, idle ${Math.round(idleMs() / 60_000)} min, jobs ${maxRunningJobs()}, Init Math ${initMathEnabled() ? 'on' : 'off'}, documents ${DOCUMENT_LANGUAGE_LABELS[docLanguage()]}.`
        const summary = kernel === undefined
          ? `No kernel is running for this session (${context.cwd}). ${discovery}${bridge}${settings}`
          : `Wolfram kernel pid ${kernel.pid ?? 'n/a'} in ${context.cwd}. ${discovery}${runtime}${bridge}${settings} Notebook documents go to ${join(context.cwd, PUBLISH_DIR, LATEST_NAME)}.`
        return { ok: true, summary, notebookPath: '' }
      }
      const requested = String(args?.path ?? '').trim()
      if (requested === '') throw new Error('wolfram_notebook needs `path` for action=open.')
      try {
        const { sourcePath, document } = await renderNotebookFile(context, requested)
        return {
          ok: true,
          summary: `Rendered ${Array.isArray(document?.cells) ? document.cells.length : 0} cells from ${sourcePath} in the Wolfram panel.`,
          notebookPath: sourcePath,
        }
      } catch (error) {
        return {
          ok: false,
          summary: `Could not open the notebook: ${error?.message ?? error}`,
          notebookPath: requested,
        }
      }
    },
  }

  const startJob = (job) => {
    runningJobs += 1
    job.status = 'running'
    job.startedAt = Date.now()
    const kernel = new WolframKernel({
      kernelPath: kernelInfo().path,
      kernelArgs: kernelArgs(),
      cwd: job.cwd,
      tmpDir: join(job.tmpDir, 'jobs', job.id),
      timeoutMs: job.timeoutMs,
    })
    job.kernel = kernel
    job.promise = (async () => {
      try {
        const response = await kernel.evaluate(
          { id: job.id, title: job.title, cells: job.cells, nbPath: job.nbPath },
          {
            timeoutMs: job.timeoutMs,
            signal: job.controller.signal,
            onOutput: (line) => {
              if (job.progress[job.progress.length - 1] !== line) job.progress.push(line)
              if (job.progress.length > 20) job.progress.shift()
            },
          },
        )
        const document = response.document
        if (document?.error) {
          job.status = 'failed'
          job.error = String(document.error)
        } else {
          const hints = suggestFixes(response.console)
          const consoleText = String(response.console ?? '')
          // The truncation marker comes from describeDocument; the log file is written
          // below, in `finally`, and its path is appended after the summary cap so that
          // "Log: ..." survives even when the text is clipped.
          job.summary = describeDocument(document, { console: consoleText, panel: false })
            + (hints.length === 0 ? '' : `\nSuggested fix: ${hints.join(' ')}`)
          const hasGraphics = Array.isArray(document?.cells)
            && document.cells.some((cell) => cell.kind === 'graphics' || cell.kind === 'image')
          if (hasGraphics) {
            publish(job.cwd, job.sessionId, document, {
              notebookPath: job.nbPath ?? '',
              prompt: job.title,
            })
            job.published = true
            job.summary += '\nGraphics published to the Wolfram panel.'
          }
          job.console = consoleText
          job.status = 'done'
        }
      } catch (error) {
        job.status = job.cancelled === true ? 'cancelled' : 'failed'
        if (job.cancelled !== true) job.error = String(error?.message ?? error)
      } finally {
        // Every finished job keeps its complete console, whatever the outcome: a
        // truncated summary used to hide the end of the log with no way to get it.
        const consoleText = job.console !== '' ? job.console : job.progress.join('\n')
        try {
          job.logPath = writeTextFile(join(job.cwd, PUBLISH_DIR, 'jobs', `${job.id}.log`), consoleText)
          const logLine = `Log: ${displayPath(job.cwd, job.logPath)}`
          job.summary = job.summary === '' ? logLine : `${job.summary}\n${logLine}`
        } catch (error) {
          job.logError = String(error?.message ?? error)
        }
        job.finishedAt = job.finishedAt ?? Date.now()
        kernel.dispose()
        runningJobs -= 1
        pumpJobs()
      }
    })()
  }

  const pumpJobs = () => {
    while (runningJobs < maxRunningJobs()) {
      const next = [...jobs.values()].find((job) => job.status === 'queued')
      if (next === undefined) return
      startJob(next)
    }
  }

  const wolframJob = {
    name: 'wolfram_job',
    description: [
      'Run a Wolfram Language evaluation as a background job in its own kernel.',
      'action=submit starts a job and returns its id; status/result/cancel/log/list manage it.',
      'action=result takes `wait` (seconds, up to 300) and blocks until the job finishes instead of reporting "still running"; `full: true` appends the complete console.',
      'Every finished job writes its whole console to .dsh-wolfram/jobs/<id>.log; action="log" returns that text (or `tail` lines).',
      'Use it for long computations that would otherwise hit the 180 s per-call timeout.',
    ].join(' '),
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['submit', 'status', 'result', 'cancel', 'log', 'list'] },
        id: { type: 'string', description: 'Job id for status/result/cancel/log.' },
        code: { type: 'string', description: 'Wolfram Language source for a submit.' },
        path: {
          type: 'string',
          description: 'Path to a .wl file for a submit (absolute or relative to the workspace); runs Get[<path>]. Use it instead of `code`/`cells`.',
        },
        cells: {
          type: 'array',
          description: 'Ordered cells for a submit (same shape as wolfram_eval).',
          items: {
            type: 'object',
            properties: {
              type: { type: 'string', enum: ['input', 'code', 'text', 'title', 'section', 'subsection', 'chapter'] },
              code: { type: 'string' },
              text: { type: 'string' },
            },
            required: ['type'],
          },
        },
        title: { type: 'string', description: 'Job title / notebook title.' },
        timeoutMs: { type: 'number', description: 'Job timeout in milliseconds (default 30 min).' },
        exportNotebook: { type: 'boolean', description: 'Write a .nb file for the job result (default false).' },
        wait: { type: 'number', description: 'action="result": seconds to wait for a running job (max 300, default 0).' },
        full: { type: 'boolean', description: 'action="result": append the complete console from the job log (default false).' },
        maxChars: { type: 'number', description: 'action="log": characters to return from the end of the log (default 20000, max 200000).' },
        tail: { type: 'number', description: 'action="log": return only the last N lines instead of maxChars.' },
        verbose: {
          type: 'boolean',
          description: 'action="status": show the full progress list (default false: short summary with the last few lines).',
        },
      },
      required: ['action'],
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          ok: { type: 'boolean' },
          summary: { type: 'string' },
          jobId: { type: 'string' },
        },
      },
      render: (_args, value) => [{ type: 'text', text: String(value?.summary ?? '') }],
    },
    async execute(args, exec) {
      const context = await kernelContext(exec)
      const action = String(args?.action ?? '')
      const prune = () => {
        const now = Date.now()
        for (const [id, job] of jobs) {
          if (job.status !== 'running' && job.status !== 'queued'
            && now - (job.finishedAt ?? now) > JOB_TTL_MS) jobs.delete(id)
        }
        while (jobs.size > MAX_JOBS) {
          const finished = [...jobs.entries()]
            .find(([, job]) => job.status !== 'running' && job.status !== 'queued')
          if (finished === undefined) break
          jobs.delete(finished[0])
        }
      }
      if (action === 'submit') {
        const cells = cellsFromArgs(args, context, 'wolfram_job submit')
        prune()
        if (jobs.size >= MAX_JOBS) throw new Error(`Too many jobs (max ${MAX_JOBS}); wait for finished jobs to expire.`)
        const requested = Number(args?.timeoutMs)
        const jobTimeout = Number.isFinite(requested) && requested > 0 ? requested : Math.max(timeoutMs(), 30 * 60_000)
        const id = `j${++jobSeq}x${Date.now().toString(36)}`
        const pathArg = typeof args?.path === 'string' ? args.path.trim() : ''
        const titleArg = typeof args?.title === 'string' ? args.title.trim() : ''
        // With `path` the file name is the natural default title.
        const title = titleArg !== ''
          ? titleArg
          : pathArg !== ''
            ? basename(resolveWorkspacePath(context.cwd, pathArg, pathArg))
            : ''
        let nbPath = null
        if (args?.exportNotebook === true) {
          const dir = join(context.cwd, EXPORT_DIR)
          mkdirSync(dir, { recursive: true })
          nbPath = join(dir, `job-${slugify(title)}-${timestamp()}.nb`).replace(/\\/g, '/')
        }
        const job = {
          id,
          name: (title || String(args?.code ?? '')).slice(0, 80),
          status: 'queued',
          submittedAt: Date.now(),
          startedAt: null,
          finishedAt: null,
          kernel: null,
          timeoutMs: jobTimeout,
          summary: '',
          console: '',
          logPath: null,
          progress: [],
          error: null,
          cancelled: false,
          published: false,
          controller: new AbortController(),
          cwd: context.cwd,
          sessionId: context.sessionId,
          tmpDir: context.tmpDir,
          title,
          cells,
          nbPath,
        }
        jobs.set(id, job)
        pumpJobs()
        const state = job.status === 'queued' ? 'queued' : 'submitted'
        return {
          ok: true,
          summary: `Job ${id} ${state} (timeout ${Math.round(jobTimeout / 60_000)} min). Poll with wolfram_job action="status" id="${id}".`,
          jobId: id,
        }
      }
      if (action === 'list') {
        prune()
        const lines = [...jobs.values()]
          .sort((a, b) => a.submittedAt - b.submittedAt)
          .map((job) => {
            const elapsed = Math.round(((job.finishedAt ?? Date.now()) - job.submittedAt) / 1000)
            return `${job.id}\t${job.status}\t${elapsed} s\t${job.name}`
          })
        return { ok: true, summary: lines.length === 0 ? 'No jobs.' : lines.join('\n'), jobId: '' }
      }
      const id = String(args?.id ?? '')
      const job = jobs.get(id)
      if (job === undefined) {
        return { ok: false, summary: `No job with id "${id}". Use action="list" to see known jobs.`, jobId: id }
      }
      const elapsed = Math.round(((job.finishedAt ?? Date.now()) - job.submittedAt) / 1000)
      if (action === 'status') {
        const verbose = args?.verbose === true
        const suffix = job.status === 'failed' && job.error !== null ? ` Error: ${job.error}` : ''
        let extra = ''
        if (job.status === 'queued') {
          const position = [...jobs.values()]
            .filter((item) => item.status === 'queued')
            .findIndex((item) => item.id === job.id) + 1
          extra = `\nPosition in queue: ${position}.`
        } else if (job.status === 'running' && job.progress.length > 0) {
          // Short by default: the log file has the rest. verbose restores the old list.
          const lines = verbose ? 10 : 4
          const label = verbose ? 'Progress' : 'Recent output'
          const shown = job.progress.slice(-lines).map((line) => (
            verbose || line.length <= 160 ? line : `${line.slice(0, 157)}...`))
          extra = `\n${label}:\n${shown.join('\n')}`
        }
        if (job.logPath !== null) extra += `\nLog: ${displayPath(job.cwd, job.logPath)}`
        return { ok: true, summary: `Job ${job.id}: ${job.status} (${elapsed} s).${suffix}${extra}`, jobId: job.id }
      }
      if (action === 'cancel') {
        if (job.status === 'running' || job.status === 'queued') {
          job.cancelled = true
          job.status = 'cancelled'
          job.finishedAt = Date.now()
          job.controller.abort()
          if (job.kernel !== null) job.kernel.killSync()
        }
        return { ok: true, summary: `Job ${job.id}: ${job.status}.`, jobId: job.id }
      }
      if (action === 'log') {
        if (job.logPath === null || !existsSync(job.logPath)) {
          return {
            ok: false,
            summary: `Job ${job.id}: no log file yet (status ${job.status}). A finished job always writes one.`,
            jobId: job.id,
          }
        }
        const text = readTextFile(job.logPath)
        if (text === null) {
          return { ok: false, summary: `Job ${job.id}: the log file could not be read: ${displayPath(job.cwd, job.logPath)}`, jobId: job.id }
        }
        const requestedLines = Math.floor(Number(args?.tail) || 0)
        let body = text
        let note = ''
        if (requestedLines > 0) {
          const all = text.split('\n')
          body = all.slice(Math.max(0, all.length - requestedLines)).join('\n')
          note = `, last ${requestedLines} line(s)`
        } else {
          const maxChars = Math.max(500, Math.min(200_000, Math.floor(Number(args?.maxChars) || 20_000)))
          if (body.length > maxChars) {
            body = body.slice(body.length - maxChars)
            note = `, last ${maxChars} chars`
          }
        }
        return {
          ok: true,
          summary: `Log ${displayPath(job.cwd, job.logPath)} (${text.length} chars${note}):\n${body}`,
          jobId: job.id,
        }
      }
      if (action === 'result') {
        const waitSeconds = Math.max(0, Math.min(300, Number(args?.wait) || 0))
        if (waitSeconds > 0 && (job.status === 'running' || job.status === 'queued')) {
          // One turn instead of a poll loop: wait for the kernel to finish, then
          // report the same way as an immediate call.
          const deadline = Date.now() + waitSeconds * 1000
          while (Date.now() < deadline && (job.status === 'running' || job.status === 'queued')) {
            await new Promise((resolve) => setTimeout(resolve, 500))
          }
        }
        const waited = Math.round(((job.finishedAt ?? Date.now()) - job.submittedAt) / 1000)
        if (job.status === 'queued') return { ok: false, summary: `Job ${job.id} is queued and has not started yet.`, jobId: job.id }
        if (job.status === 'running') return { ok: false, summary: `Job ${job.id} is still running (${waited} s).`, jobId: job.id }
        if (job.status === 'failed') {
          const log = job.logPath === null ? '' : `\nLog: ${displayPath(job.cwd, job.logPath)}`
          return { ok: false, summary: `Job ${job.id} failed: ${job.error}${log}`, jobId: job.id }
        }
        if (job.status === 'cancelled') return { ok: false, summary: `Job ${job.id} was cancelled.`, jobId: job.id }
        let summary = job.summary === '' ? '(no output)' : job.summary
        if (args?.full === true && job.logPath !== null) {
          const consoleText = readTextFile(job.logPath) ?? ''
          const clipped = consoleText.length > CONSOLE_FULL_LIMIT
          summary += `\n\nFull console (${job.logPath === null ? '' : displayPath(job.cwd, job.logPath)}):\n${clipped
            ? `${consoleText.slice(0, CONSOLE_FULL_LIMIT)}\n[console truncated at ${CONSOLE_FULL_LIMIT} of ${consoleText.length} chars]`
            : consoleText}`
        }
        return { ok: true, summary, jobId: job.id }
      }
      throw new Error(`Unknown wolfram_job action: ${action}`)
    },
  }

  const VERIFY_MARKER = '@@WB_VERIFY@@'
  const STATE_MARKER = '@@WB_STATE@@'
  const RENDER_MARKER = '@@WB_RENDER@@'
  const ALPHA_MARKER = '@@WB_ALPHA@@'

  /** A simple Wolfram symbol name from an optional user value. */
  const symbolName = (value, fallback) => {
    const name = String(value ?? '').replace(/[^A-Za-z0-9]/g, '')
    return name === '' ? fallback : name
  }

  /** Run one input cell in a throwaway kernel: session definitions cannot leak into a check. */
  const evaluateMarkedIsolated = async (context, code, marker) => {
    const kernel = new WolframKernel({
      kernelPath: kernelInfo().path,
      kernelArgs: kernelArgs(),
      cwd: context.cwd,
      tmpDir: join(context.tmpDir, 'verify', `run-${Date.now()}`),
      timeoutMs: timeoutMs(),
    })
    try {
      const response = await kernel.evaluate(
        { id: `verify-${Date.now()}`, cells: [{ type: 'input', code }] },
        { timeoutMs: timeoutMs() },
      )
      const document = response.document
      if (document?.error) throw new Error(String(document.error))
      const payload = parseMarker(response.console, marker)
      if (payload === null || typeof payload !== 'object') {
        throw new Error(`The verification kernel produced no structured result. Console:\n${truncate(response.console, 1200)}`)
      }
      return payload
    } finally {
      kernel.dispose()
    }
  }

  const wolframVerify = {
    name: 'wolfram_verify',
    description: [
      'Check a result independently instead of trusting it; every check runs in a throwaway kernel, so definitions left in the session cannot skew it.',
      'action=identity proves lhs == rhs symbolically for the listed variables, and falls back to sampling.',
      'action=ode substitutes a candidate solution into an ODE, simplifies the residual, and checks optional initial/boundary conditions.',
      'action=integral compares a definite integral with the claimed closed form, symbolically first.',
      'action=antiderivative differentiates the claimed antiderivative and compares it with the integrand.',
      'status reports verified_symbolic, numerically_consistent (evidence, not proof), falsified, or inconclusive.',
      'Use it after Integrate/DSolve to catch sign, branch and algebra mistakes.',
    ].join(' '),
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['identity', 'ode', 'integral', 'antiderivative'] },
        lhs: { type: 'string', description: 'Left-hand side for action=identity.' },
        rhs: { type: 'string', description: 'Right-hand side for action=identity.' },
        variables: {
          type: 'array',
          items: { type: 'string' },
          description: 'Variables to sample for action=identity (default ["x"]).',
        },
        range: {
          type: 'array',
          items: { type: 'number' },
          description: 'Sample interval [lo, hi]: identity [-5, 5], ODE [0, 1], antiderivative [-5, 5].',
        },
        samples: { type: 'number', description: 'Number of random samples or evaluation points (default 8).' },
        tolerance: { type: 'number', description: 'Absolute tolerance (default 1e-9).' },
        assumptions: {
          type: 'string',
          description: 'Assumptions for the symbolic check of every action, e.g. "x >= 0" or "a > 0".',
        },
        ode: { type: 'string', description: 'ODE as an equation, e.g. "y\'[x] == y[x]".' },
        solution: { type: 'string', description: 'Candidate solution expression for action=ode.' },
        conditions: {
          type: 'array',
          items: { type: 'string' },
          description: 'Initial/boundary conditions checked with action=ode, e.g. ["y[0] == 1"].',
        },
        function: { type: 'string', description: 'Dependent function symbol (default "y").' },
        variable: { type: 'string', description: 'Independent variable (default "x").' },
        integral: { type: 'string', description: 'Definite integral expression, e.g. "Integrate[Exp[-x^2], {x, 0, 1}]".' },
        integrand: { type: 'string', description: 'Integrand expression for action=antiderivative, e.g. "Sin[x]".' },
        result: { type: 'string', description: 'Claimed closed form for action=integral, or claimed antiderivative for action=antiderivative.' },
      },
      required: ['action'],
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          ok: { type: 'boolean' },
          status: { type: 'string' },
          summary: { type: 'string' },
        },
      },
      render: (_args, value) => [{ type: 'text', text: String(value?.summary ?? '') }],
    },
    async execute(args, exec) {
      const context = await kernelContext(exec)
      const action = String(args?.action ?? '')
      const samples = Math.max(2, Math.min(200, Math.floor(Number(args?.samples) || 8)))
      const tolerance = Number.isFinite(Number(args?.tolerance)) && Number(args.tolerance) > 0
        ? Number(args.tolerance)
        : 1e-9
      const range = Array.isArray(args?.range) && args.range.length === 2 && args.range.every(isFiniteNumber)
        ? args.range
        : null
      const assumptions = typeof args?.assumptions === 'string' && args.assumptions.trim() !== ''
        ? args.assumptions.trim()
        : 'True'
      const sym = symbolName(args?.variable, 'x')
      const fun = symbolName(args?.function, 'y')
      /** Turn a structured kernel verdict into the tool result. */
      const verdict = (payload, { ok, symbolic, numeric, bad, inconclusive, note }) => {
        const status = String(payload.status ?? (payload.ok === true ? 'verified_symbolic' : 'falsified'))
        if (status === 'verified_symbolic') {
          return { ok: true, status, summary: `OK: ${symbolic}${note === '' ? '' : ` ${note}`}` }
        }
        if (status === 'numerically_consistent') {
          return { ok: true, status, summary: `OK (numerical check only, not a proof): ${numeric(payload)}${note === '' ? '' : ` ${note}`}` }
        }
        if (status === 'inconclusive') {
          return { ok: false, status, summary: `INCONCLUSIVE: ${inconclusive}${note === '' ? '' : ` ${note}`}` }
        }
        return { ok: false, status: 'falsified', summary: `FAILED: ${bad(payload)}${note === '' ? '' : ` ${note}`}` }
      }
      if (action === 'identity') {
        const lhs = String(args?.lhs ?? '').trim()
        const rhs = String(args?.rhs ?? '').trim()
        if (lhs === '' || rhs === '') throw new Error('wolfram_verify identity needs `lhs` and `rhs`.')
        const variables = Array.isArray(args?.variables) && args.variables.length > 0
          ? args.variables.map((name) => String(name))
          : ['x']
        const vars = variables.map((name) => `Symbol[${wlString(name)}]`).join(', ')
        const lo = range ? range[0] : -5
        const hi = range ? range[1] : 5
        const code = `Module[{lhs = ${lhs}, rhs = ${rhs}, vars = {${vars}}, lo = ${lo}, hi = ${hi}, n = ${samples}, tol = ${wlReal(tolerance)}, ass = ${assumptions}, simplified, diffs, finite, maxErr},
  simplified = TimeConstrained[Quiet@Check[FullSimplify[lhs - rhs, ass], $Failed], 30, $Failed];
  If[simplified === 0,
    Print["${VERIFY_MARKER}" <> "{\\"status\\":\\"verified_symbolic\\",\\"ok\\":true,\\"maxError\\":0}"],
    diffs = Table[With[{v = Table[RandomReal[{lo, hi}], {Length[vars]}]}, Quiet@Check[N[(lhs - rhs) /. Thread[vars -> v]], Indeterminate]], {n}];
    finite = Select[diffs, NumericQ[#] && NumberQ[#] &];
    If[finite === {},
      Print["${VERIFY_MARKER}" <> "{\\"status\\":\\"inconclusive\\",\\"ok\\":false}"],
      maxErr = Max[Abs[finite]];
      Print["${VERIFY_MARKER}" <> WolframBridge\`jsonPayload[<|"status" -> If[maxErr < tol, "numerically_consistent", "falsified"], "ok" -> maxErr < tol, "maxError" -> maxErr, "samples" -> Length[finite]|>]]
    ]
  ];
];`
        const payload = await evaluateMarkedIsolated(context, code, VERIFY_MARKER)
        return verdict(payload, {
          symbolic: `identity proved symbolically (FullSimplify[lhs - rhs] == 0${assumptions === 'True' ? '' : ` under assumptions ${assumptions}`}).`,
          numeric: (value) => `max error ${value.maxError} over ${value.samples} samples.`,
          bad: (value) => `max error ${value.maxError} exceeds tolerance ${tolerance} over ${value.samples} samples.`,
          inconclusive: 'symbolic simplification and every sampled point were inconclusive.',
          note: '',
        })
      }
      if (action === 'ode') {
        const ode = String(args?.ode ?? '').trim()
        const solution = String(args?.solution ?? '').trim()
        if (ode === '' || solution === '') throw new Error('wolfram_verify ode needs `ode` and `solution`.')
        const conditions = Array.isArray(args?.conditions)
          ? args.conditions.map((item) => String(item).trim()).filter((item) => item !== '')
          : []
        const conditionList = conditions.length === 0 ? '{}' : `{${conditions.join(', ')}}`
        const conditionNote = conditions.length === 0 ? '' : `; checked ${conditions.length} initial/boundary condition(s).`
        const lo = range ? range[0] : 0
        const hi = range ? range[1] : 1
        const code = `Module[{odeExpr = ${ode}, solExpr = ${solution}, conds = ${conditionList}, ass = ${assumptions}, fun = Symbol[${wlString(fun)}], var = Symbol[${wlString(sym)}], lo = ${lo}, hi = ${hi}, n = ${samples}, tol = ${wlReal(tolerance)}, rules, residual, condResiduals, vals, finite, condValues, maxErr, symbolic},
  rules = {Derivative[k_Integer][fun][arg_] :> (D[solExpr, {var, k}] /. var -> arg), fun[arg_] :> (solExpr /. var -> arg)};
  residual = Quiet@Check[FullSimplify[odeExpr /. Equal -> Subtract /. rules, ass], $Failed];
  condResiduals = Quiet@Check[FullSimplify[# /. Equal -> Subtract /. rules, ass] & /@ conds, $Failed];
  symbolic = residual === 0 && (condResiduals === {} || (ListQ[condResiduals] && AllTrue[condResiduals, # === 0 &]));
  If[symbolic,
    Print["${VERIFY_MARKER}" <> WolframBridge\`jsonPayload[<|"status" -> "verified_symbolic", "ok" -> True, "maxError" -> 0, "conditions" -> Length[conds]|>]],
    If[condResiduals === $Failed,
      Print["${VERIFY_MARKER}" <> WolframBridge\`jsonPayload[<|"status" -> "inconclusive", "ok" -> False, "reason" -> "conditions"|>]],
      vals = Table[Quiet@Check[N[residual /. var -> (lo + (hi - lo) i/n)], Indeterminate], {i, 0, n}];
      finite = Select[vals, NumericQ[#] && NumberQ[#] &];
      condValues = Quiet@Check[N[condResiduals], {}];
      If[finite === {} || (conds =!= {} && ! AllTrue[condValues, NumericQ[#] && NumberQ[#] &]),
        Print["${VERIFY_MARKER}" <> WolframBridge\`jsonPayload[<|"status" -> "inconclusive", "ok" -> False|>]],
        maxErr = Max[Abs[finite]];
        Print["${VERIFY_MARKER}" <> WolframBridge\`jsonPayload[<|"status" -> If[maxErr < tol && AllTrue[condValues, TrueQ[Abs[#] < tol] &], "numerically_consistent", "falsified"], "ok" -> maxErr < tol && AllTrue[condValues, TrueQ[Abs[#] < tol] &], "maxError" -> maxErr, "samples" -> Length[finite], "conditions" -> Length[conds]|>]]
      ]
    ]
  ];
];`
        const payload = await evaluateMarkedIsolated(context, code, VERIFY_MARKER)
        return verdict(payload, {
          symbolic: `the solution satisfies the ODE on [${lo}, ${hi}]${assumptions === 'True' ? '' : ` under assumptions ${assumptions}`}${conditionNote}`,
          numeric: (value) => `residual ≤ ${value.maxError} over ${value.samples} points on [${lo}, ${hi}]${conditionNote}`,
          bad: (value) => `residual ${value.maxError === undefined ? 'or a condition residual' : value.maxError} exceeds tolerance ${tolerance} on [${lo}, ${hi}]${conditionNote}`,
          inconclusive: 'the residual or a condition could not be evaluated on the requested range.',
          note: `Checked in a fresh kernel on [${lo}, ${hi}].`,
        })
      }
      if (action === 'integral') {
        const integral = String(args?.integral ?? '').trim()
        const result = String(args?.result ?? '').trim()
        if (integral === '' || result === '') throw new Error('wolfram_verify integral needs `integral` and `result`.')
        const code = `Module[{integral = ${integral}, claimed = ${result}, ass = ${assumptions}, tol = ${wlReal(tolerance)}, diff, numericDiff},
  diff = TimeConstrained[Quiet@Check[FullSimplify[integral - claimed, ass], $Failed], 30, $Failed];
  If[diff === 0,
    Print["${VERIFY_MARKER}" <> WolframBridge\`jsonPayload[<|"status" -> "verified_symbolic", "ok" -> True|>]],
    numericDiff = Quiet@Check[N[Abs[integral - claimed]], Indeterminate];
    Which[
      NumberQ[numericDiff] && TrueQ[numericDiff < tol],
        Print["${VERIFY_MARKER}" <> WolframBridge\`jsonPayload[<|"status" -> "numerically_consistent", "ok" -> True, "difference" -> numericDiff|>]],
      NumberQ[numericDiff],
        Print["${VERIFY_MARKER}" <> WolframBridge\`jsonPayload[<|"status" -> "falsified", "ok" -> False, "difference" -> numericDiff|>]],
      True,
        Print["${VERIFY_MARKER}" <> WolframBridge\`jsonPayload[<|"status" -> "inconclusive", "ok" -> False|>]]
    ]
  ];
];`
        const payload = await evaluateMarkedIsolated(context, code, VERIFY_MARKER)
        return verdict(payload, {
          symbolic: `the claimed value matches the integral symbolically (difference 0${assumptions === 'True' ? '' : ` under assumptions ${assumptions}`}).`,
          numeric: (value) => `the difference is ${value.difference} (symbolic simplification did not settle it).`,
          bad: (value) => `the closed form differs from the integral (difference ${value.difference}).`,
          inconclusive: 'Mathematica could not reduce the difference to zero or evaluate it numerically; add `assumptions` for a symbolic check.',
          note: '',
        })
      }
      if (action === 'antiderivative') {
        const integrand = String(args?.integrand ?? '').trim()
        const result = String(args?.result ?? '').trim()
        if (integrand === '' || result === '') throw new Error('wolfram_verify antiderivative needs `integrand` and `result`.')
        const lo = range ? range[0] : -5
        const hi = range ? range[1] : 5
        const code = `Module[{integrand = ${integrand}, candidate = ${result}, ass = ${assumptions}, var = Symbol[${wlString(sym)}], lo = ${lo}, hi = ${hi}, n = ${samples}, tol = ${wlReal(tolerance)}, diff, values, finite, maxErr},
  diff = TimeConstrained[Quiet@Check[FullSimplify[D[candidate, var] - integrand, ass], $Failed], 30, $Failed];
  If[diff === 0,
    Print["${VERIFY_MARKER}" <> WolframBridge\`jsonPayload[<|"status" -> "verified_symbolic", "ok" -> True, "maxError" -> 0|>]],
    values = Table[Quiet@Check[N[diff /. var -> (lo + (hi - lo) i/n)], Indeterminate], {i, 0, n}];
    finite = Select[values, NumericQ[#] && NumberQ[#] &];
    If[finite === {},
      Print["${VERIFY_MARKER}" <> WolframBridge\`jsonPayload[<|"status" -> "inconclusive", "ok" -> False|>]],
      maxErr = Max[Abs[finite]];
      Print["${VERIFY_MARKER}" <> WolframBridge\`jsonPayload[<|"status" -> If[maxErr < tol, "numerically_consistent", "falsified"], "ok" -> maxErr < tol, "maxError" -> maxErr, "samples" -> Length[finite]|>]]
    ]
  ];
];`
        const payload = await evaluateMarkedIsolated(context, code, VERIFY_MARKER)
        return verdict(payload, {
          symbolic: `the derivative of the candidate matches the integrand symbolically (difference 0${assumptions === 'True' ? '' : ` under assumptions ${assumptions}`}).`,
          numeric: (value) => `derivative residual ≤ ${value.maxError} over ${value.samples} points on [${lo}, ${hi}]; a constant of integration is not checked.`,
          bad: (value) => `derivative of the candidate differs from the integrand (residual ${value.maxError}) on [${lo}, ${hi}].`,
          inconclusive: 'the derivative residual could not be simplified or sampled.',
          note: '',
        })
      }
      throw new Error(`Unknown wolfram_verify action: ${action}`)
    },
  }

  const wolframAlpha = {
    name: 'wolfram_alpha',
    description: [
      'Ask Wolfram|Alpha a natural-language query and return its answer.',
      'With steps=true (default) it requests the step-by-step solution when Wolfram|Alpha offers one, and falls back to the plain answer otherwise.',
      'Requires internet access; the answer and the availability of steps depend on the query.',
      'Use it for worked solutions and quick facts; use wolfram_eval for precise Wolfram Language control.',
    ].join(' '),
    parameters: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Natural-language query, e.g. "solve 2 x + 3 = 7" or "integrate x^2".',
        },
        steps: {
          type: 'boolean',
          description: 'Request the step-by-step solution when Wolfram|Alpha offers it (default true).',
        },
        maxChars: {
          type: 'number',
          description: 'Maximum characters of the answer (default 4000, max 20000).',
        },
      },
      required: ['query'],
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          ok: { type: 'boolean' },
          status: { type: 'string' },
          steps: { type: 'boolean' },
          summary: { type: 'string' },
        },
      },
      render: (_args, value) => [{ type: 'text', text: String(value?.summary ?? '') }],
    },
    async execute(args, exec) {
      const query = String(args?.query ?? '').trim()
      if (query === '') throw new Error('wolfram_alpha needs `query`.')
      const steps = args?.steps !== false
      const maxChars = Math.max(500, Math.min(20_000, Math.floor(Number(args?.maxChars) || 4000)))
      const context = await kernelContext(exec)
      // $AllowInternet is off by default in a fresh kernel; Block enables it only for
      // this query. The step state is discovered first because Wolfram|Alpha exposes
      // "Show all steps" as a pod state of the same pod.
      const code = `Module[{q = ${wlString(query)}, available, states, pod, all, result, rendered, hasSteps = False},
  result = Block[{$AllowInternet = True},
    If[${steps ? 'True' : 'False'},
      available = Quiet@Check[WolframAlpha[q, "PodStates"], $Failed];
      states = Cases[available, s_String /; StringEndsQ[s, "__Step-by-step solution"], Infinity];
      If[ListQ[states] && states =!= {},
        hasSteps = True;
        pod = StringDrop[First[states], -StringLength["__Step-by-step solution"]];
        all = pod <> "__Show all steps";
        Quiet@Check[WolframAlpha[q, "PodPlaintext", PodStates -> {First[states], all}], $Failed],
        Quiet@Check[WolframAlpha[q, "PodPlaintext"], $Failed]],
      Quiet@Check[WolframAlpha[q, "PodPlaintext"], $Failed]]];
  rendered = If[ListQ[result], StringRiffle[Flatten[Map[If[StringQ[#], #, ToString[#, InputForm]] &, result]], "\\n\\n"], ToString[result, InputForm]];
  If[result === $Failed || rendered === "$Failed",
    Print["${ALPHA_MARKER}" <> WolframBridge\`jsonPayload[<|"status" -> "error", "steps" -> hasSteps, "message" -> "Wolfram|Alpha could not answer. Check internet access and the query."|>]],
    Print["${ALPHA_MARKER}" <> WolframBridge\`jsonPayload[<|"status" -> "ok", "steps" -> hasSteps, "codes" -> ToCharacterCode[rendered]|>]]
  ]
]`
      const payload = await evaluateMarked(context, code, ALPHA_MARKER)
      if (payload.status !== 'ok') {
        return {
          ok: false,
          status: 'error',
          steps: false,
          summary: `Wolfram|Alpha: ${payload.message ?? 'no answer'}`,
        }
      }
      const stepsOffered = payload.steps === true
      const note = steps && !stepsOffered ? ' (step-by-step was requested but not offered; plain answer shown)' : ''
      // The kernel sends character codes: JSON cannot carry Wolfram's \[...] escapes.
      const codes = Array.isArray(payload.codes) ? payload.codes : []
      let text = ''
      for (let i = 0; i < codes.length; i += 2048) {
        text += String.fromCodePoint.apply(null, codes.slice(i, i + 2048))
      }
      const originalLength = text.length
      text = truncate(text, maxChars)
      const clipped = originalLength > maxChars
        ? ` (truncated to ${maxChars} of ${originalLength} chars; raise maxChars for the rest)`
        : ''
      return {
        ok: true,
        status: 'ok',
        steps: stepsOffered,
        summary: `Wolfram|Alpha${note}${clipped}:\n${text}`,
      }
    },
  }

  const wolframState = {
    name: 'wolfram_state',
    description: [
      'Inspect or persist the state of the persistent kernel.',
      'action=status reports Global symbol count, memory, assumptions and packages.',
      'action=symbols lists definitions matching a name pattern.',
      'action=save writes the Global context with DumpSave into `.dsh-wolfram/state-<timestamp>.mx`; action=load restores the newest such file unless `path` names one.',
    ].join(' '),
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['status', 'symbols', 'save', 'load', 'clear'] },
        path: { type: 'string', description: 'State file for save/load; save defaults to .dsh-wolfram/state-<timestamp>.mx, load to the newest saved state.' },
        pattern: { type: 'string', description: 'Name pattern for action=symbols (default "Global`*").' },
        limit: { type: 'number', description: 'Maximum number of names to list (default 100).' },
      },
      required: ['action'],
    },
    output: {
      schema: {
        type: 'object',
        properties: { ok: { type: 'boolean' }, summary: { type: 'string' }, path: { type: 'string' } },
      },
      render: (_args, value) => [{ type: 'text', text: String(value?.summary ?? '') }],
    },
    async execute(args, exec) {
      const context = await kernelContext(exec)
      const action = String(args?.action ?? '')
      if (action === 'status') {
        const code = `Module[{},
  Print["${STATE_MARKER}" <> WolframBridge\`jsonPayload[<|"ok" -> True,
    "symbols" -> Length[Names["Global\`*"]],
    "memoryMB" -> N[MemoryInUse[]/1048576.],
    "assumptions" -> ToString[$Assumptions, InputForm],
    "packages" -> Length[$Packages]|>]];
];`
        const payload = await evaluateMarked(context, code, STATE_MARKER)
        const assumptions = payload.assumptions === 'True' ? 'none' : String(payload.assumptions)
        return {
          ok: true,
          summary: `Global symbols: ${payload.symbols}. Memory: ${Number(payload.memoryMB).toFixed(1)} MB. Assumptions: ${assumptions}. Packages: ${payload.packages}.`,
        }
      }
      if (action === 'symbols') {
        const pattern = String(args?.pattern ?? 'Global`*')
        const limit = Math.max(1, Math.min(500, Math.floor(Number(args?.limit) || 100)))
        const code = `Module[{names = Select[Names[${wlString(pattern)}],
    StringFreeQ[#, "$"] && (ToExpression[#, InputForm, Hold] /. Hold[s_] :>
      (Length[OwnValues[s]] + Length[DownValues[s]] + Length[UpValues[s]] + Length[SubValues[s]] > 0)) &]},
  Print["${STATE_MARKER}" <> WolframBridge\`jsonPayload[<|"ok" -> True, "count" -> Length[names],
    "names" -> Take[names, UpTo[${limit}]]|>]];
];`
        const payload = await evaluateMarked(context, code, STATE_MARKER)
        const names = Array.isArray(payload.names) ? payload.names : []
        const regexHint = names.length === 0 && /[[\]()|+\\]/.test(pattern)
          ? '\nHint: Names[] takes Wolfram string patterns (* matches any sequence), not regular expressions.'
          : ''
        return {
          ok: true,
          summary: `${payload.count} name(s) matching ${pattern}:\n${names.join('\n')}${regexHint}`,
        }
      }
      const saveFile = () => resolveWorkspacePath(context.cwd, args?.path, join(PUBLISH_DIR, `state-${timestamp()}.mx`))
      if (action === 'save') {
        const file = saveFile()
        mkdirSync(dirname(file), { recursive: true })
        const wlPath = wlString(file.replace(/\\/g, '/'))
        const code = `Module[{file = ${wlPath}, ok = False, bytes = 0},
  Quiet@Check[DumpSave[file, "Global\`"]; ok = FileExistsQ[file], ok = False];
  bytes = If[ok, FileByteCount[file], 0];
  Print["${STATE_MARKER}" <> WolframBridge\`jsonPayload[<|"ok" -> ok, "path" -> file, "bytes" -> bytes|>]];
];`
        const payload = await evaluateMarked(context, code, STATE_MARKER)
        const ok = payload.ok === true
        return {
          ok,
          summary: ok
            ? `Saved the Global context to ${file} (${payload.bytes} bytes).`
            : `Could not save the kernel state to ${file}.`,
          path: file,
        }
      }
      if (action === 'load') {
        // `load` without a path means "the last save", not "a file stamped now":
        // a fresh timestamp could never exist.
        const requested = String(args?.path ?? '').trim()
        const file = requested === '' ? latestStateFile(context.cwd) : saveFile()
        if (file === null) {
          return {
            ok: false,
            summary: 'No saved kernel state in .dsh-wolfram — run wolfram_state action="save" first, or pass path.',
            path: '',
          }
        }
        const wlPath = wlString(file.replace(/\\/g, '/'))
        const code = `Module[{file = ${wlPath}, exists, res = $Failed},
  exists = FileExistsQ[file];
  If[exists, res = Quiet@Get[file]];
  Print["${STATE_MARKER}" <> WolframBridge\`jsonPayload[<|"ok" -> (exists && res =!= $Failed), "exists" -> exists, "path" -> file, "result" -> ToString[InputForm[res]]|>]];
];`
        const payload = await evaluateMarked(context, code, STATE_MARKER)
        const ok = payload.ok === true
        return {
          ok,
          summary: ok
            ? `Loaded kernel state from ${file}.`
            : `Could not load kernel state from ${file} (exists: ${payload.exists}, path: ${payload.path}, result: ${payload.result}).`,
          path: file,
        }
      }
      if (action === 'clear') {
        const code = `Module[{names},
  names = Select[Names["Global\`*"], StringFreeQ[#, "$"] &];
  Quiet@(ClearAll /@ names);
  Print["${STATE_MARKER}" <> WolframBridge\`jsonPayload[<|"ok" -> True, "cleared" -> Length[names]|>]];
];`
        const payload = await evaluateMarked(context, code, STATE_MARKER)
        return { ok: payload.ok === true, summary: `Cleared ${payload.cleared} Global symbol(s) (names without "$").` }
      }
      throw new Error(`Unknown wolfram_state action: ${action}`)
    },
  }

  const wolframRender = {
    name: 'wolfram_render',
    description: [
      'Render a Wolfram Language graphics expression to an image file (PNG/SVG/PDF/JPG) with publication defaults.',
      'Use it instead of hand-writing Export: it creates the target directory, sets ImageResolution and reports the file size.',
      'The expression is evaluated in the session kernel, so it may use symbols defined by an earlier wolfram_eval call (for example expr="fig" after fig = Plot[...]).',
      'Example: expr="Plot[Sin[x], {x, 0, 2 Pi}]", format="png".',
    ].join(' '),
    parameters: {
      type: 'object',
      properties: {
        expr: { type: 'string', description: 'Graphics expression, e.g. "Plot[...]" or "Graphics[...]".' },
        format: { type: 'string', enum: ['png', 'svg', 'pdf', 'jpg'], description: 'Output format (default png).' },
        path: { type: 'string', description: 'Output path; defaults to wolfram-plots/render-<timestamp>.<format>.' },
        imageResolution: { type: 'number', description: 'ImageResolution in dpi (default 200).' },
      },
      required: ['expr'],
    },
    output: {
      schema: {
        type: 'object',
        properties: { ok: { type: 'boolean' }, summary: { type: 'string' }, path: { type: 'string' } },
      },
      render: (_args, value) => [{ type: 'text', text: String(value?.summary ?? '') }],
    },
    async execute(args, exec) {
      const context = await kernelContext(exec)
      const expr = String(args?.expr ?? '').trim()
      if (expr === '') throw new Error('wolfram_render needs `expr`.')
      const format = ['png', 'svg', 'pdf', 'jpg'].includes(String(args?.format))
        ? String(args.format)
        : 'png'
      const resolution = Number.isFinite(Number(args?.imageResolution))
        ? Math.max(48, Math.min(2400, Number(args.imageResolution)))
        : 200
      const file = resolveWorkspacePath(context.cwd, args?.path, join('wolfram-plots', `render-${timestamp()}.${format}`))
      mkdirSync(dirname(file), { recursive: true })
      const maTeXPrelude = /MaTeX\s*\[/.test(expr) ? 'Needs["MaTeX`"];' : ''
      const code = `Module[{img = ${expr}, file = ${wlString(file.replace(/\\/g, '/'))}, res = ${resolution}, ok = False, bytes = 0},
  Quiet@Check[Export[file, img, ImageResolution -> res], Null];
  bytes = If[FileExistsQ[file], FileByteCount[file], 0];
  ok = bytes > 0;
  Print["${RENDER_MARKER}" <> WolframBridge\`jsonPayload[<|"ok" -> ok, "path" -> file, "bytes" -> bytes|>]];
];`
      const payload = await evaluateMarked(context, code, RENDER_MARKER, maTeXPrelude)
      const ok = payload.ok === true
      return {
        ok,
        summary: ok
          ? `Rendered ${format.toUpperCase()} to ${file} (${payload.bytes} bytes).`
          : `Could not render ${format.toUpperCase()} to ${file}.`,
        path: file,
      }
    },
  }

  const wolframBatch = {
    name: 'wolfram_batch',
    description: [
      'Run several independent Wolfram Language snippets, each in its own kernel, and collect the results.',
      'Use it for parameter sweeps where every item is independent; `maxParallel` kernels run at once.',
      'Each item is evaluated from scratch, so definitions from wolfram_eval are not visible.',
    ].join(' '),
    parameters: {
      type: 'object',
      properties: {
        codes: {
          type: 'array',
          items: { type: 'string' },
          description: 'Wolfram Language snippets, one per kernel.',
        },
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              code: { type: 'string' },
              title: { type: 'string' },
            },
            required: ['code'],
          },
          description: 'Richer form of `codes`: each item may carry a title.',
        },
        maxParallel: { type: 'number', description: 'Concurrent kernels (default 4).' },
        timeoutMs: { type: 'number', description: 'Per-item timeout in milliseconds (default: configured).' },
      },
    },
    output: {
      schema: {
        type: 'object',
        properties: { ok: { type: 'boolean' }, summary: { type: 'string' }, items: { type: 'integer' } },
      },
      render: (_args, value) => [{ type: 'text', text: String(value?.summary ?? '') }],
    },
    async execute(args, exec) {
      const context = await kernelContext(exec)
      const raw = Array.isArray(args?.items)
        ? args.items
        : Array.isArray(args?.codes) ? args.codes.map((code) => ({ code })) : []
      const items = raw
        .slice(0, MAX_BATCH)
        .map((item) => ({ code: String(item?.code ?? ''), title: String(item?.title ?? '') }))
        .filter((item) => item.code.trim() !== '')
      if (items.length === 0) throw new Error('wolfram_batch needs `codes` or `items` with a `code`.')
      const parallel = Math.max(1, Math.min(items.length, Math.floor(Number(args?.maxParallel) || DEFAULT_BATCH_PARALLEL)))
      const perItemTimeout = Number.isFinite(Number(args?.timeoutMs)) && Number(args.timeoutMs) > 0
        ? Number(args.timeoutMs)
        : timeoutMs()
      const results = new Array(items.length)
      const runId = `batch-${Date.now().toString(36)}`
      let cursor = 0
      const worker = async () => {
        while (cursor < items.length) {
          const index = cursor
          cursor += 1
          const item = items[index]
          const kernel = new WolframKernel({
            kernelPath: kernelInfo().path,
            kernelArgs: kernelArgs(),
            cwd: context.cwd,
            tmpDir: join(context.tmpDir, 'batch', `item-${index + 1}`),
            timeoutMs: perItemTimeout,
          })
          try {
            const response = await kernel.evaluate({
              id: `batch-${index + 1}`,
              title: item.title,
              cells: [{ type: 'input', code: item.code }],
            }, { timeoutMs: perItemTimeout })
            const document = response.document
            const consoleText = String(response.console ?? '')
            // Each item keeps its console on disk: the answer truncates every item
            // to 800 chars, which used to hide the end of a long run.
            const logPath = writeTextFile(
              join(context.cwd, PUBLISH_DIR, 'batch', runId, `item-${index + 1}.log`),
              consoleText,
            )
            const logLabel = displayPath(context.cwd, logPath)
            if (document?.error) {
              results[index] = { ok: false, summary: String(document.error), logPath: logLabel }
            } else {
              const hints = suggestFixes(response.console)
              results[index] = {
                ok: true,
                logPath: logLabel,
                summary: describeDocument(document, { console: consoleText })
                  + (hints.length === 0 ? '' : `\nSuggested fix: ${hints.join(' ')}`),
              }
            }
          } catch (error) {
            results[index] = { ok: false, summary: String(error?.message ?? error) }
          } finally {
            kernel.dispose()
          }
        }
      }
      const started = Date.now()
      await Promise.all(Array.from({ length: parallel }, worker))
      const okCount = results.filter((result) => result.ok).length
      const seconds = ((Date.now() - started) / 1000).toFixed(1)
      const lines = [`Batch: ${items.length} item(s), ${okCount} ok, ${items.length - okCount} failed in ${seconds} s (parallel ${parallel}).`]
      results.forEach((result, index) => {
        const log = result.logPath ? ` (log ${result.logPath})` : ''
        lines.push(`[${index + 1}] ${result.ok ? 'OK' : 'FAILED'}${log}: ${truncate(result.summary, 800)}`)
      })
      return { ok: okCount === items.length, summary: lines.join('\n'), items: items.length }
    },
  }

  const CHECK_MARKER = '@@WB_CHECK@@'
  const wolframCheck = {
    name: 'wolfram_check',
    description: [
      'Statically inspect Wolfram Language code with CodeInspector before running it: syntax errors,',
      'suspicious constructs, unknown symbols. Never evaluates the code, so it is cheap and safe.',
      'Pass `code`, or `path` to inspect a file (for example a task\'s code.wl).',
      'In script mode it hides SuspiciousSessionSymbol noise (Print/Set in a standalone script is normal);',
      '`strict: true` shows everything, and `limit` applies after that filtering.',
      'Use it on a non-trivial snippet before wolfram_eval when the syntax is uncertain.',
    ].join(' '),
    parameters: {
      type: 'object',
      properties: {
        code: { type: 'string', description: 'Wolfram Language source to inspect (not evaluated).' },
        path: { type: 'string', description: 'File to inspect instead of `code`, relative to the workspace.' },
        limit: { type: 'number', description: 'Maximum findings to return after filtering (default 20).' },
        strict: { type: 'boolean', description: 'Show every finding, including SuspiciousSessionSymbol (default false).' },
      },
    },
    output: {
      schema: {
        type: 'object',
        properties: { ok: { type: 'boolean' }, count: { type: 'integer' }, summary: { type: 'string' } },
      },
      render: (_args, value) => [{ type: 'text', text: String(value?.summary ?? '') }],
    },
    async execute(args, exec) {
      const context = await kernelContext(exec)
      const requestedPath = String(args?.path ?? '').trim()
      let code = String(args?.code ?? '')
      let inspected = 'code'
      if (code.trim() === '' && requestedPath !== '') {
        const file = resolveWorkspacePath(context.cwd, requestedPath, requestedPath)
        if (!existsSync(file)) throw new Error(`wolfram_check: no such file: ${file}`)
        code = readFileSync(file, 'utf8')
        inspected = requestedPath
      }
      if (code.trim() === '') throw new Error('wolfram_check needs `code` or `path`.')
      const limit = Math.max(1, Math.min(100, Math.floor(Number(args?.limit) || 20)))
      const strict = args?.strict === true
      const cell = `Module[{res, findings, tags},
  res = Quiet@Check[CodeInspector\`CodeInspect[${wlString(code)}], $Failed];
  If[res === $Failed,
    Print["${CHECK_MARKER}" <> "{\\"ok\\":false,\\"error\\":\\"the code could not be parsed\\"}"],
    findings = Map[Function[o, With[{src = Cases[o[[4]], {a_Integer, b_Integer}, Infinity]},
        <|"tag" -> o[[1]], "severity" -> o[[3]], "message" -> o[[2]],
          "line" -> If[src === {}, 0, First[First[src]]]|>]], Take[res, UpTo[2000]]];
    tags = Map[{#[[1]], #[[2]]} &, Tally[Map[#[[1]] &, res]]];
    Print["${CHECK_MARKER}" <> WolframBridge\`jsonPayload[
      <|"ok" -> True, "count" -> Length[res], "findings" -> findings, "tags" -> tags|>]]]
  ]`
      const payload = await evaluateMarked(context, cell, CHECK_MARKER, 'Needs["CodeInspector`"];')
      if (payload.ok !== true) {
        return { ok: false, count: 0, summary: `CodeInspector: ${payload.error ?? 'failed'}` }
      }
      const total = Number(payload.count) || 0
      const findings = Array.isArray(payload.findings) ? payload.findings : []
      const tags = Array.isArray(payload.tags) ? payload.tags : []
      // A standalone script legitimately uses Print/Set/Clear, Cyrillic strings and a
      // top-level CompoundExpression; CodeInspector reports them as noise, which buried
      // the real errors (2102 findings on a task probe). strict: true keeps everything.
      const SCRIPT_NOISE = new Set(['SuspiciousSessionSymbol', 'NonASCIICharacter', 'TopLevelCompoundExpression'])
      const noiseTags = [...SCRIPT_NOISE]
      // Campaign counts add up because they come from the full tag tally, not from the
      // bounded findings array: "Hidden 500" was wrong when the code had 807 findings.
      const countOf = (tag) => {
        const entry = tags.find((pair) => String(pair?.[0] ?? '') === tag)
        return Number(entry?.[1]) || 0
      }
      const hiddenTotal = noiseTags.reduce((sum, tag) => sum + countOf(tag), 0)
      const visibleTotal = strict ? total : total - hiddenTotal
      const visible = strict
        ? findings
        : findings.filter((finding) => !SCRIPT_NOISE.has(String(finding?.tag ?? '')))
      const shown = visible.slice(0, limit)
      const label = inspected === 'code' ? 'CodeInspector' : `CodeInspector (${inspected})`
      const hiddenNote = !strict && hiddenTotal > 0 ? ` (${hiddenTotal} script-mode finding(s) hidden)` : ''
      const lines = [visibleTotal === 0
        ? `${label}: no issues${hiddenNote}.`
        : `${label}: ${visibleTotal} issue(s)${hiddenNote}.`]
      for (const finding of shown) {
        const where = finding.line > 0 ? `line ${finding.line}` : 'code'
        lines.push(`  ${where}  ${String(finding.severity ?? '?').padEnd(8)} ${String(finding.message ?? '').trim()} [${finding.tag ?? '?'}]`)
      }
      if (visibleTotal > shown.length) {
        lines.push(`  … ${visibleTotal - shown.length} more (showing ${shown.length} of ${visibleTotal}; raise limit)`)
      }
      if (tags.length > 0) {
        lines.push(`Tags: ${tags.map(([tag, count]) => `${tag} ×${count}`).join(', ')}`)
      }
      if (hiddenNote !== '') {
        lines.push(`Hidden ${hiddenTotal} script-mode finding(s) (SuspiciousSessionSymbol, NonASCIICharacter, TopLevelCompoundExpression): Print/Set/Clear, Cyrillic text and a top-level CompoundExpression in a standalone script are expected; pass strict: true to see them.`)
      }
      return { ok: visibleTotal === 0, count: visibleTotal, summary: lines.join('\n') }
    },
  }

  const HELP_MARKER = '@@WB_HELP@@'
  const wolframHelp = {
    name: 'wolfram_help',
    description: [
      'Look up Wolfram Language symbols by name and report their options and attributes.',
      'Use it instead of guessing an option name or a function name; it answers from the running kernel.',
    ].join(' '),
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Symbol name or fragment, e.g. "PlotRange" or "Solver".' },
        limit: { type: 'number', description: 'Maximum symbols to describe (default 5).' },
        options: { type: 'boolean', description: 'List option names and defaults of the exact match (default true).' },
      },
      required: ['query'],
    },
    output: {
      schema: {
        type: 'object',
        properties: { ok: { type: 'boolean' }, total: { type: 'integer' }, summary: { type: 'string' } },
      },
      render: (_args, value) => [{ type: 'text', text: String(value?.summary ?? '') }],
    },
    async execute(args, exec) {
      const context = await kernelContext(exec)
      const query = String(args?.query ?? '').trim()
      if (query === '') throw new Error('wolfram_help needs `query`.')
      const limit = Math.max(1, Math.min(12, Math.floor(Number(args?.limit) || 5)))
      const cell = `Module[{q = ${wlString(query)}, names, pick, sorted},
  names = Select[Names["*" <> q <> "*"], StringLength[#] < 48 &];
  sorted = SortBy[names, {StringLength[#], #} &];
  If[MemberQ[sorted, q], sorted = Prepend[DeleteCases[sorted, q], q]];
  pick = Take[sorted, UpTo[${limit}]];
  Print["${HELP_MARKER}" <> WolframBridge\`jsonPayload[<|
    "ok" -> True, "total" -> Length[names],
    "items" -> Map[Function[n,
      Module[{sym = Quiet@Check[ToExpression[n], $Failed], u},
        u = If[Head[sym] === Symbol, wuUsgText[sym], <|"text" -> "", "degraded" -> True|>];
        <|"name" -> n,
          "usage" -> If[StringQ[u["text"]], u["text"], ""],
          "degraded" -> TrueQ[u["degraded"]],
          "syntax" -> If[Head[sym] === Symbol, ToString[SyntaxInformation[Evaluate[sym]]], ""],
          "attributes" -> If[sym === $Failed, {}, Map[ToString, Attributes[Evaluate[sym]]]],
          "options" -> If[sym === $Failed, {},
            Map[ToString[#[[1]]] <> " -> " <> StringTake[ToString[#[[2]], InputForm], UpTo[60]] &,
              Take[Options[Evaluate[sym]], UpTo[12]]]]|>]],
      pick]|>]]
  ]`
      const usagePrelude = `Get[${wlString(join(HERE, 'usage.wl').replace(/\\/g, '/'))}];`
      const payload = await evaluateMarked(context, cell, HELP_MARKER, usagePrelude)
      if (payload.ok !== true) return { ok: false, total: 0, summary: 'wolfram_help failed.' }
      const items = Array.isArray(payload.items) ? payload.items : []
      const listOptions = args?.options !== false
      /** First sentence of a usage message, on one line. */
      const firstSentence = (usage) => {
        const text = String(usage ?? '').trim().replace(/\s+/g, ' ')
        const stop = text.indexOf('. ')
        return truncate(stop > 20 ? text.slice(0, stop + 1) : text, 140)
      }
      const lines = [`Symbols matching "${query}": ${payload.total}${payload.total > items.length ? ` (showing ${items.length})` : ''}`]
      if (items.length === 0) {
        lines.push('No kernel symbol matches. File formats, guide pages and messages are not symbols — try wolfram_doc (for example "CSV"), or a shorter name.')
      }
      // The exact match carries the detail; neighbours are one-liners, otherwise a
      // broad query ("Plot") floods the answer with 5 × 12 options.
      const ordered = [...items].sort((a, b) => Number(b?.name === query) - Number(a?.name === query))
      for (const item of ordered) {
        const isExact = item.name === query
        const attributes = Array.isArray(item.attributes) && item.attributes.length > 0 ? ` [${item.attributes.join(', ')}]` : ''
        const options = Array.isArray(item.options) ? item.options : []
        const degraded = item.degraded === true ? (isExact ? ' (usage: degraded)' : ' (usage degraded)') : ''
        lines.push(`${item.name}${attributes}${options.length === 0 ? '' : ` — ${options.length} option(s)`}${degraded}`)
        const usage = String(item.usage ?? '').trim()
        if (!isExact) {
          if (usage !== '') lines.push(`  ${firstSentence(usage)}`)
          continue
        }
        if (usage !== '') lines.push(`  ${truncate(usage, 600)}`)
        const syntax = String(item.syntax ?? '').trim()
        if (syntax !== '') lines.push(`  syntax: ${truncate(syntax, 160)}`)
        if (listOptions) for (const option of options) lines.push(`    ${option}`)
      }
      return { ok: items.length > 0, total: Number(payload.total) || 0, summary: lines.join('\n') }
    },
  }

  /** Local per-user Mathematica documentation: ...\Documentation.en-us\<version>\Documentation\English */
  const documentationRoots = () => {
    const roots = []
    const local = process.env.LOCALAPPDATA
    if (typeof local === 'string' && local !== '') {
      const base = join(local, 'Programs', 'Common', 'Wolfram Research', 'Documentation.en-us')
      try {
        for (const version of readdirSync(base)) {
          roots.push(join(base, version, 'Documentation', 'English'))
        }
      } catch { /* documentation is not installed per user */ }
    }
    return roots
  }

  const referencePagePath = (symbol) => {
    for (const root of documentationRoots()) {
      const pages = join(root, 'System', 'ReferencePages')
      const direct = join(pages, 'Symbols', `${symbol}.nb`)
      if (existsSync(direct)) return direct
      // Not every page is a symbol page: Formats/, Messages/ etc. share the layout.
      try {
        for (const section of readdirSync(pages)) {
          const candidate = join(pages, section, `${symbol}.nb`)
          if (existsSync(candidate)) return candidate
        }
      } catch { /* no ReferencePages section: keep looking */ }
    }
    return null
  }

  /** Flattened reference-page text per symbol; pages are 10 MB, the text is small. */
  const docCache = new Map()
  const DOC_CACHE_LIMIT = 64
  const DOC_TEXT_LIMIT = 6000

  const DOC_MARKER = '@@WB_DOCPAGE@@'
  const wolframDoc = {
    name: 'wolfram_doc',
    description: [
      'Read the local Mathematica reference page of a symbol (the "Details" notes, not just the usage line).',
      'Everything comes from the installed documentation on disk, so it works offline and matches this version.',
    ].join(' '),
    parameters: {
      type: 'object',
      properties: {
        symbol: { type: 'string', description: 'Exact symbol name, e.g. "Plot" or "Dataset".' },
        maxChars: { type: 'number', description: 'Maximum characters of text to return (default 1200).' },
      },
      required: ['symbol'],
    },
    output: {
      schema: {
        type: 'object',
        properties: { ok: { type: 'boolean' }, symbol: { type: 'string' }, summary: { type: 'string' } },
      },
      render: (_args, value) => [{ type: 'text', text: String(value?.summary ?? '') }],
    },
    async execute(args, exec) {
      const context = await kernelContext(exec)
      const symbol = String(args?.symbol ?? '').trim()
      if (symbol === '') throw new Error('wolfram_doc needs `symbol`.')
      const maxChars = Math.max(200, Math.min(6000, Math.floor(Number(args?.maxChars) || 1200)))
      const docNote = (failed) => failed > 0
        ? `\n(${failed} detail cell(s) could not be flattened)`
        : ''
      const cached = docCache.get(symbol)
      if (cached !== undefined) {
        return {
          ok: cached.text !== '',
          symbol,
          summary: cached.text === ''
            ? `${symbol}: the reference page has no details section.`
            : `${symbol} — details (${Math.min(cached.text.length, maxChars)} chars):\n${cached.text.slice(0, maxChars)}${docNote(cached.failed)}`,
        }
      }
      const page = referencePagePath(symbol)
      if (page === null) {
        return {
          ok: false,
          symbol,
          summary: `${symbol}: no reference page found under ${join('%LOCALAPPDATA%', 'Programs', 'Common', 'Wolfram Research', 'Documentation.en-us')}`,
        }
      }
      // The cache keeps up to DOC_TEXT_LIMIT characters; maxChars only slices the reply.
      const cell = `Module[{nb = Quiet@Check[Import[${wlString(page.replace(/\\/g, '/'))}], $Failed], raw, cells, failed = 0, text},
  raw = If[Head[nb] === Notebook,
    Cases[nb, Cell[bd_, s_String, ___] /; MemberQ[{"Notes", "2ColumnTableMod",
      "3ColumnTableMod", "3ColumnIllustratedTableMod"}, s] :> bd, Infinity],
    {}];
  cells = Map[Quiet@Check[Catch[wuFlat[#], "usage"], $Failed] &, raw];
  failed = Count[cells, Fail[_] | $Failed];
  cells = Select[cells, StringQ[#] && StringTrim[#] =!= "" &];
  text = wuAscii[StringJoin[Riffle[cells, " "]]];
  Print["${DOC_MARKER}" <> WolframBridge\`jsonPayload[<|"ok" -> True, "symbol" -> ${wlString(symbol)},
    "cells" -> Length[cells], "failed" -> failed,
    "text" -> StringTake[text, UpTo[${DOC_TEXT_LIMIT}]]|>]]
  ]`
      const usagePrelude = `Get[${wlString(join(HERE, 'usage.wl').replace(/\\/g, '/'))}];`
      const payload = await evaluateMarked(context, cell, DOC_MARKER, usagePrelude)
      if (payload.ok !== true) {
        return { ok: false, symbol, summary: `${symbol}: ${payload.error ?? 'no documentation'}` }
      }
      const text = String(payload.text ?? '').trim()
      const failed = Number(payload.failed ?? 0)
      docCache.set(symbol, { text, failed })
      if (docCache.size > DOC_CACHE_LIMIT) docCache.delete(docCache.keys().next().value)
      return {
        ok: text !== '',
        symbol,
        summary: text === ''
          ? `${symbol}: the reference page has no details section.`
          : `${symbol} — details (${Math.min(text.length, maxChars)} chars):\n${text.slice(0, maxChars)}${docNote(failed)}`,
      }
    },
  }

  const wolframReady = {
    name: 'wolfram_ready',
    description: [
      'Report whether the current folder is ready for calculations: the workspace files (AGENTS.md, tools/),',
      'the local git repository, the document language and the toolchain (Mathematica, PDFConv, Python, MiKTeX, Git, Node).',
      'Call it at the start of a session in a prepared folder, or right after /initmath, and confirm the result to the user.',
    ].join(' '),
    parameters: {
      type: 'object',
      properties: {
        deep: {
          type: 'boolean',
          description: 'Also check the Python package set (numpy/scipy/mpmath/sympy/pymupdf/python-docx) and installed Mathematica packages (MaTeX, FeynCalc, FeynArts, xAct); default false.',
        },
      },
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          ok: { type: 'boolean' },
          prepared: { type: 'boolean' },
          envOk: { type: 'integer' },
          envTotal: { type: 'integer' },
          documentLanguage: { type: 'string', enum: ['zh', 'en', 'ru'] },
          summary: { type: 'string' },
        },
      },
      render: (_args, value) => [{ type: 'text', text: String(value?.summary ?? '') }],
    },
    async execute(args, exec) {
      const context = await kernelContext(exec)
      const cwd = context.cwd
      const hasAgents = existsSync(join(cwd, 'AGENTS.md'))
      const hasTools = existsSync(join(cwd, 'tools'))
      const prepared = hasAgents && hasTools
      const workspaceLine = prepared
        ? 'Workspace: AGENTS.md and tools/ present'
        : isInsideRepository(cwd)
          // The repository carries both files for its own sessions; that does not
          // make it a place for calculations.
          ? 'Workspace: this is the plugin repository — run /initmath in a separate folder for calculations'
          : `Workspace: missing ${[hasAgents ? '' : 'AGENTS.md', hasTools ? '' : 'tools/'].filter(Boolean).join(' and ')} — run /initmath to prepare this folder`
      const deep = args?.deep === true
      const env = checkEnvironment({ deep })
      const found = env.filter((item) => item.ok).length
      const missing = env.filter((item) => !item.ok).map((item) => item.name)
      const gitInfo = gitState(cwd)
      const recordedLanguage = workspaceDocumentLanguage(cwd)
      const documentLanguage = recordedLanguage ?? docLanguage()
      const languageLine = recordedLanguage === null
        ? `Documents: ${DOCUMENT_LANGUAGE_LABELS[documentLanguage]} (default; /initmath records the choice in ${WORKSPACE_SETTINGS_PATH})`
        : `Documents: ${DOCUMENT_LANGUAGE_LABELS[documentLanguage]} (${WORKSPACE_SETTINGS_PATH})`
      const lines = [
        `${prepared ? 'Ready' : 'Not prepared'}: ${cwd}`,
        workspaceLine,
        languageLine,
        `Environment: ${found}/${env.length} OK${missing.length === 0 ? '' : ` (missing: ${missing.join(', ')})`}`,
      ]
      if (deep) {
        for (const name of ['Python packages', 'Mathematica packages']) {
          const item = env.find((entry) => entry.name === name)
          if (item !== undefined) lines.push(`${item.ok ? 'OK' : 'Missing'}: ${name} — ${item.detail}`)
        }
      }
      lines.push(
        gitInfo.repo
          ? `Git: ${gitInfo.branch}, ${gitInfo.commits} commit(s), ${gitInfo.dirty ? 'uncommitted changes' : 'clean'}`
          : 'Git: no repository — /initmath creates one, or run git init',
        prepared && found === env.length
          ? 'All good — ready for a task.'
          : 'Not everything is in place; see the lines above.',
      )
      return {
        ok: prepared && found === env.length,
        prepared,
        envOk: found,
        envTotal: env.length,
        documentLanguage,
        summary: lines.join('\n'),
      }
    },
  }

  ctx.effect(() => ctx.tools.register(wolframEval), 'wolfram notebook: wolfram_eval tool')
  ctx.effect(() => ctx.tools.register(wolframNotebook), 'wolfram notebook: wolfram_notebook tool')
  ctx.effect(() => ctx.tools.register(wolframJob), 'wolfram notebook: wolfram_job tool')
  ctx.effect(() => ctx.tools.register(wolframVerify), 'wolfram notebook: wolfram_verify tool')
  ctx.effect(() => ctx.tools.register(wolframAlpha), 'wolfram notebook: wolfram_alpha tool')
  ctx.effect(() => ctx.tools.register(wolframState), 'wolfram notebook: wolfram_state tool')
  ctx.effect(() => ctx.tools.register(wolframRender), 'wolfram notebook: wolfram_render tool')
  ctx.effect(() => ctx.tools.register(wolframBatch), 'wolfram notebook: wolfram_batch tool')
  ctx.effect(() => ctx.tools.register(wolframReady), 'wolfram notebook: wolfram_ready tool')
  ctx.effect(() => ctx.tools.register(wolframCheck), 'wolfram notebook: wolfram_check tool')
  ctx.effect(() => ctx.tools.register(wolframHelp), 'wolfram notebook: wolfram_help tool')
  ctx.effect(() => ctx.tools.register(wolframDoc), 'wolfram notebook: wolfram_doc tool')

  ctx.effect(() => () => {
    for (const job of jobs.values()) {
      job.cancelled = true
      job.controller.abort()
      job.kernel.killSync()
    }
    jobs.clear()
  }, 'wolfram notebook: job kernels')

  const commands = typeof ctx.get === 'function' ? ctx.get('commands') : undefined
  if (commands !== undefined) {
    /** Folders with an /initmath run in flight, so a double click cannot race itself. */
    const initInFlight = new Set()

    ctx.effect(() => commands.register({
      name: 'wolfram-open',
      description: 'Open a Wolfram notebook (.nb) in the Wolfram panel',
      input: { hint: '<path to .nb>' },
      handler: async ({ agent, rawInput }) => {
        try {
          const context = await commandContext(agent)
          const { sourcePath, document } = await renderNotebookFile(context, rawInput)
          const cells = Array.isArray(document?.cells) ? document.cells.length : 0
          return { kind: 'success', text: `Opened ${sourcePath} (${cells} cells) in the Wolfram panel.` }
        } catch (error) {
          return { kind: 'error', text: String(error?.message ?? error) }
        }
      },
    }), 'wolfram notebook: wolfram-open command')

    ctx.effect(() => commands.register({
      name: 'initmath',
      description: 'Prepare a folder for Wolfram calculations (AGENTS.md, tools, NOTES, local git) in the configured document language',
      input: { hint: '[target folder] [--no-git]' },
      handler: async ({ agent, rawInput }) => {
        let lockKey = null
        try {
          const context = await commandContext(agent)
          const raw = String(rawInput ?? '').trim()
          const noGit = /(^|\s)--no-git(\s|$)/.test(raw)
          const requested = raw.replace(/(^|\s)--no-git(\s|$)/g, ' ').trim().replace(/^"(.*)"$/, '$1')
          const target = requested === '' ? context.cwd : resolve(context.cwd, requested)
          if (isInsideRepository(target)) {
            return {
              kind: 'error',
              text: `${target} is the plugin repository; pass a folder outside it, e.g. /initmath "D:\\Projects\\my-math"`,
            }
          }
          lockKey = resolve(target).toLowerCase()
          if (initInFlight.has(lockKey)) {
            return { kind: 'success', text: `${target} is already being prepared; this click was ignored.` }
          }
          initInFlight.add(lockKey)

          const result = initMathWorkspace(target, { language: docLanguage() })
          const env = checkEnvironment()
          const found = env.filter((item) => item.ok).length
          const lines = [
            `Prepared ${result.target} (${result.created.length} new, ${result.skipped.length} kept) · env ${found}/${env.length} OK`,
            `  Documents     ${DOCUMENT_LANGUAGE_LABELS[result.language]} (${result.language}, ${WORKSPACE_SETTINGS_PATH})`,
            ...env.map((item) => `  ${item.ok ? 'OK  ' : 'MISS'}  ${item.name.padEnd(12)}  ${item.detail}`),
          ]
          if (result.relocalized.length > 0) {
            lines.push(`  Switched      ${result.relocalized.join(', ')}`)
          }
          if (result.keptModified.length > 0) {
            lines.push(`  Kept edited   ${result.keptModified.join(', ')}`)
          }
          if (found < env.length) {
            lines.push(`Missing: ${env.filter((item) => !item.ok).map((item) => item.name).join(', ')}`)
          }
          if (!noGit) {
            const snapshot = initGitRepository(target)
            lines.push(`  ${snapshot.ok ? 'OK  ' : 'MISS'}  Git repo      ${snapshot.detail}`)
          }
          lines.push('Next: node tools/new-task.mjs <task-name>')
          if (found === env.length) lines.push('All good — ready for a task.')
          return { kind: found === env.length ? 'success' : 'error', text: lines.join('\n') }
        } catch (error) {
          return { kind: 'error', text: String(error?.message ?? error) }
        } finally {
          if (lockKey !== null) initInFlight.delete(lockKey)
        }
      },
    }), 'wolfram notebook: initmath command')

    ctx.effect(() => commands.register({
      name: 'mathsave',
      description: 'Commit the current folder to its local git repository',
      input: { hint: '[commit message]' },
      handler: async ({ agent, rawInput }) => {
        try {
          const context = await commandContext(agent)
          const message = String(rawInput ?? '').trim() || `snapshot ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`
          const result = gitSnapshot(context.cwd, message)
          return { kind: result.ok ? 'success' : 'error', text: result.detail }
        } catch (error) {
          return { kind: 'error', text: String(error?.message ?? error) }
        }
      },
    }), 'wolfram notebook: mathsave command')

    ctx.effect(() => commands.register({
      name: 'mathcheck',
      description: 'Check that Mathematica, PDFConv, Python and MiKTeX are available',
      input: { hint: '(no arguments)' },
      handler: async () => {
        try {
          const env = checkEnvironment()
          const found = env.filter((item) => item.ok).length
          const lines = [
            `Environment ${found}/${env.length} OK`,
            ...env.map((item) => `  ${item.ok ? 'OK  ' : 'MISS'}  ${item.name.padEnd(12)}  ${item.detail}`),
          ]
          if (found < env.length) {
            lines.push(`Missing: ${env.filter((item) => !item.ok).map((item) => item.name).join(', ')}`)
          }
          return { kind: found === env.length ? 'success' : 'error', text: lines.join('\n') }
        } catch (error) {
          return { kind: 'error', text: String(error?.message ?? error) }
        }
      },
    }), 'wolfram notebook: mathcheck command')
  }

  ctx.effect(() => {
    const timer = setInterval(() => {
      const now = Date.now()
      for (const [key, kernel] of registry) {
        if (now - kernel.lastUsed > idleMs() && kernel.waiters.size === 0) {
          registry.delete(key)
          kernel.dispose()
        }
      }
    }, 60_000)
    return () => {
      clearInterval(timer)
      for (const [key, kernel] of registry) {
        registry.delete(key)
        kernel.dispose()
      }
    }
  }, 'wolfram notebook: kernel lifecycle')
}
