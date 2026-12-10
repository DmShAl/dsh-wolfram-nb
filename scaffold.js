#!/usr/bin/env node
// Prepare a folder for Wolfram calculations: copy the workspace template
// (AGENTS.md, NOTES.md, README.md, .gitignore, tools/) and create the folders
// the instructions mention.
//
//     node scaffold.js "D:\work\my-task"
//     node scaffold.js "D:\work\my-task" --force     (overwrite template files)
//
// Also used by the `/initmath` DSH command, so the same code runs both from the
// command line and from inside a session.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { resolveKernel } from './kernel-discovery.js'

const HERE = dirname(fileURLToPath(import.meta.url))
export const TEMPLATE_DIR = join(HERE, 'workspace')

/**
 * Languages in which the workspace documents ship. Chinese is the base copy
 * (`AGENTS.md`); English and Russian live next to it as `AGENTS.en.md` and
 * `AGENTS.ru.md` and are copied under the canonical name.
 */
export const DOCUMENT_LANGUAGES = ['zh', 'en', 'ru']
export const DEFAULT_DOCUMENT_LANGUAGE = 'zh'
/** Where a prepared workspace keeps its own choice, so the choice travels with the folder. */
export const WORKSPACE_SETTINGS_PATH = '.dsh-wolfram/settings.json'
/** Documents that have one copy per language (everything else is copied verbatim). */
export const LOCALIZED_DOCUMENTS = [
  'AGENTS.md',
  'NOTES.md',
  'README.md',
  'tools/README.md',
  'tools/stable-params.md',
  'tools/task-template.md',
  'tools/report-template.md',
]

/** English names for reports; the UI translates its own labels. */
export const DOCUMENT_LANGUAGE_LABELS = { zh: 'Chinese', en: 'English', ru: 'Russian' }

const LANGUAGE_CODES = new Set(DOCUMENT_LANGUAGES)

/** A known document language, or `fallback` for anything else. */
export function normalizeDocumentLanguage(value, fallback = DEFAULT_DOCUMENT_LANGUAGE) {
  const id = typeof value === 'string' ? value.trim().toLowerCase().replace(/_/g, '-') : ''
  if (LANGUAGE_CODES.has(id)) return id
  if (id === 'zh-cn' || id === 'zh-hans' || id === 'zh-hant') return 'zh'
  if (id === 'en-us' || id === 'en-gb') return 'en'
  if (id === 'ru-ru') return 'ru'
  return fallback
}

/** `tools/README.md` + `en` → `tools/README.en.md`; Chinese is the unsuffixed base. */
function variantPath(relativePath, language) {
  if (language === DEFAULT_DOCUMENT_LANGUAGE) return relativePath
  const slash = relativePath.lastIndexOf('/')
  const dot = relativePath.lastIndexOf('.')
  const suffix = `.${language}`
  if (dot <= slash) return `${relativePath}${suffix}`
  return `${relativePath.slice(0, dot)}${suffix}${relativePath.slice(dot)}`
}

/** `AGENTS.en.md` is a language variant and must not be copied as a file of its own. */
function isLanguageVariant(relativePath) {
  return /\.(?:zh|en|ru)\.[^./]+$/.test(relativePath)
}

function fileOnDisk(root, relativePath) {
  return join(root, ...relativePath.split('/'))
}

/** A directory is the plugin repository if it is this package, or if any parent
    carries this package's manifest — an installed copy lives in node_modules, so
    comparing paths alone missed the source checkout. */
export function isInsideRepository(path) {
  const target = resolve(path)
  const root = resolve(HERE)
  if (target === root || target.startsWith(root + sep)) return true
  for (let dir = target; ; dir = dirname(dir)) {
    try {
      const manifest = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
      if (manifest?.name === 'dsh-wolfram-nb') return true
    } catch { /* no readable manifest here */ }
    const parent = dirname(dir)
    if (parent === dir) return false
  }
}

function listFiles(dir, base = dir) {
  const out = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) out.push(...listFiles(full, base))
    else out.push(relative(base, full).split(sep).join('/'))
  }
  return out
}

/** Read the workspace's own settings, or an empty object when there is none. */
export function readWorkspaceSettings(dir) {
  try {
    const parsed = JSON.parse(readFileSync(join(dir, WORKSPACE_SETTINGS_PATH), 'utf8'))
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

/** The language recorded in a workspace, or null when the folder has no choice yet. */
export function workspaceDocumentLanguage(dir) {
  const settings = readWorkspaceSettings(dir)
  return typeof settings.docLanguage === 'string'
    ? normalizeDocumentLanguage(settings.docLanguage, null)
    : null
}

/**
 * Merge `patch` into `.dsh-wolfram/settings.json` inside `dir`.
 * Unknown keys are preserved: the file belongs to the folder, and another tool
 * may keep its own values there.
 */
export function writeWorkspaceSettings(dir, patch) {
  const file = join(dir, WORKSPACE_SETTINGS_PATH)
  const current = readWorkspaceSettings(dir)
  const next = { version: 1, ...current, ...patch }
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`, 'utf8')
  return file
}

/** Whether `destination` still is one of the shipped copies of `relativePath`. */
function isShippedDocumentCopy(destination, templateDir, relativePath) {
  let text
  try {
    text = readFileSync(destination, 'utf8').replace(/\r\n/g, '\n')
  } catch {
    return false
  }
  for (const language of DOCUMENT_LANGUAGES) {
    const source = fileOnDisk(templateDir, variantPath(relativePath, language))
    try {
      if (readFileSync(source, 'utf8').replace(/\r\n/g, '\n') === text) return true
    } catch {
      /* a language variant may be absent; the next one still counts */
    }
  }
  return false
}

/**
 * Copy the template into `target`. Existing files are kept unless `force`.
 *
 * `options.language` picks the document language (`zh` | `en` | `ru`). Without
 * it the language already recorded in the folder wins, then Chinese. When an
 * explicit language differs from the recorded one, documents that are still
 * shipped copies are rewritten in the new language; a document the user edited
 * is kept and listed in `keptModified` instead of being clobbered.
 *
 * Returns { target, language, created, skipped, relocalized, keptModified,
 * settingsPath } with paths relative to `target`.
 */
export function initMathWorkspace(target, options = {}) {
  const force = options.force === true
  const templateDir = options.templateDir ?? TEMPLATE_DIR
  const root = resolve(target)

  if (!existsSync(templateDir)) {
    throw new Error(`workspace template is missing: ${templateDir}`)
  }
  if (isInsideRepository(root)) {
    throw new Error(
      `${root} is the plugin repository — calculations must not live there. ` +
        'Pass a folder outside it, for example "D:\\Projects\\my-math".')
  }

  mkdirSync(root, { recursive: true })
  const recorded = workspaceDocumentLanguage(root)
  const requested = options.language === undefined || options.language === null || options.language === ''
    ? null
    : normalizeDocumentLanguage(options.language, null)
  const language = requested ?? recorded ?? DEFAULT_DOCUMENT_LANGUAGE
  // An explicit request relocalizes the template documents when the folder has
  // no recorded choice yet (an older workspace) or the choice differs. A plain
  // re-run without `language` leaves them alone.
  const switching = requested !== null && (recorded === null || recorded !== language)
  const created = []
  const skipped = []
  const relocalized = []
  const keptModified = []

  for (const rel of listFiles(templateDir)) {
    if (isLanguageVariant(rel)) continue
    // npm drops `.gitignore` from packages, so the template ships `gitignore`.
    const name = rel === 'gitignore' ? '.gitignore' : rel
    let source = fileOnDisk(templateDir, variantPath(rel, language))
    if (!existsSync(source)) source = fileOnDisk(templateDir, rel)
    if (!existsSync(source)) continue
    const destination = fileOnDisk(root, name)
    if (existsSync(destination) && !force) {
      const localized = LOCALIZED_DOCUMENTS.includes(rel)
      if (switching && localized && isShippedDocumentCopy(destination, templateDir, rel)) {
        copyFileSync(source, destination)
        relocalized.push(name)
        continue
      }
      if (switching && localized) keptModified.push(name)
      skipped.push(name)
      continue
    }
    mkdirSync(dirname(destination), { recursive: true })
    copyFileSync(source, destination)
    created.push(name)
  }

  for (const dir of ['tasks', 'data']) {
    mkdirSync(join(root, dir), { recursive: true })
  }

  const settingsPath = writeWorkspaceSettings(root, { docLanguage: language })
  return { target: root, language, created, skipped, relocalized, keptModified, settingsPath }
}

function firstExisting(candidates) {
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate !== '' && existsSync(candidate)) return candidate
  }
  return null
}

function findOnPath(names) {
  const dirs = String(process.env.PATH ?? '').split(sep)
  for (const dir of dirs) {
    if (dir === '') continue
    for (const name of names) {
      const full = join(dir, name)
      if (existsSync(full)) return full
    }
  }
  return null
}

function findPdfConv() {
  const direct = firstExisting([process.env.DSH_PDFCONV, 'D:\\Projects\\PDFConv\\src\\convert.py'])
  if (direct !== null) return { detail: direct }
  const home = process.env.DSH_HOME && process.env.DSH_HOME.trim() !== '' ? process.env.DSH_HOME : join(homedir(), '.dsh')
  try {
    for (const profile of readdirSync(join(home, 'profiles'))) {
      const marker = join(home, 'profiles', profile, 'node_modules', 'dsh-pdfconv', 'package.json')
      if (existsSync(marker)) return { detail: `${join(dirname(marker))} (plugin)` }
    }
  } catch { /* no profiles directory: fall through */ }
  return { detail: 'convert.py not found (set DSH_PDFCONV or install dsh-pdfconv)' }
}

/** Python modules the deep environment check imports (label, module, distribution, optional). */
const DEEP_PYTHON_MODULES = [
  { label: 'numpy', module: 'numpy', distribution: 'numpy' },
  { label: 'scipy', module: 'scipy', distribution: 'scipy' },
  { label: 'mpmath', module: 'mpmath', distribution: 'mpmath' },
  { label: 'sympy', module: 'sympy', distribution: 'sympy' },
  { label: 'pymupdf', module: 'pymupdf', distribution: 'pymupdf', optional: true },
  { label: 'python-docx', module: 'docx', distribution: 'python-docx', optional: true },
]

/**
 * Import the given modules in a separate Python process and report versions.
 * A missing module is reported per label instead of failing the whole check; the
 * deep `ok` only requires the non-optional ones (numpy, scipy, mpmath, sympy).
 */
export function probePythonModules(pythonPath, modules = DEEP_PYTHON_MODULES) {
  if (typeof pythonPath !== 'string' || pythonPath === '') {
    return { ok: false, versions: {}, missing: modules.map((entry) => entry.label), error: 'Python is not installed' }
  }
  const spec = JSON.stringify(modules.map((entry) => ({ label: entry.label, module: entry.module, distribution: entry.distribution })))
  const script = [
    'import json',
    `spec = json.loads(${JSON.stringify(spec)})`,
    'import importlib, importlib.metadata as md',
    'out = {}',
    'for item in spec:',
    '    version = None',
    '    try:',
    '        importlib.import_module(item["module"])',
    '        try: version = md.version(item["distribution"])',
    '        except Exception: version = "installed"',
    '    except Exception:',
    '        version = None',
    '    out[item["label"]] = version',
    'print(json.dumps(out))',
  ].join('\n')
  const result = spawnSync(pythonPath, ['-c', script], { encoding: 'utf8', windowsHide: true })
  if (result.error !== undefined || result.status !== 0) {
    const error = String(result.stderr ?? result.error?.message ?? 'python failed').trim().split('\n').slice(-1)[0]
    return { ok: false, versions: {}, missing: modules.map((entry) => entry.label), error }
  }
  let versions = {}
  try {
    versions = JSON.parse(String(result.stdout ?? '').trim())
  } catch {
    return { ok: false, versions: {}, missing: modules.map((entry) => entry.label), error: 'python printed no JSON' }
  }
  const missing = modules.filter((entry) => versions[entry.label] === null || versions[entry.label] === undefined).map((entry) => entry.label)
  const optionalMissing = missing.filter((label) => modules.find((entry) => entry.label === label)?.optional === true)
  return { ok: missing.length === optionalMissing.length, versions, missing }
}

/** Wolfram applications a session may use; the two required ones gate the deep check. */
const MATHEMATICA_PACKAGES = [
  { label: 'MaTeX', candidates: ['MaTeX'] },
  { label: 'FeynCalc', candidates: ['FeynCalc'] },
  { label: 'FeynArts', candidates: ['FeynArts', join('FeynCalc', 'FeynArts')], optional: true },
  { label: 'xAct', candidates: ['xAct'], optional: true },
]

/** Directory where Wolfram applications are installed on this machine. */
export function mathematicaApplicationsRoot() {
  const appData = typeof process.env.APPDATA === 'string' && process.env.APPDATA.trim() !== ''
    ? process.env.APPDATA.trim()
    : join(homedir(), 'AppData', 'Roaming')
  return join(appData, 'Wolfram', 'Applications')
}

function pacletVersion(dir) {
  for (const name of ['PacletInfo.wl', 'PacletInfo.m', 'PacletInfo']) {
    const file = join(dir, name)
    if (!existsSync(file)) continue
    try {
      const text = readFileSync(file, 'utf8')
      const match = /"?Version"?\s*->\s*"([^"]+)"/.exec(text)
      if (match !== null) return match[1]
    } catch { /* unreadable PacletInfo is not fatal */ }
  }
  return null
}

/**
 * What a calculation session needs on this machine. Returns [{ name, ok, detail }];
 * `detail` is the path that was found or a one-line hint on how to fix it.
 * `deep: true` adds the Python package set and the installed Mathematica packages;
 * optional packages are listed but never make `ok` false.
 */
export function checkEnvironment(options = {}) {
  const deep = options?.deep === true
  const items = []

  try {
    const kernel = resolveKernel()
    items.push({ name: 'Mathematica', ok: true, detail: kernel.path })
  } catch (error) {
    items.push({ name: 'Mathematica', ok: false, detail: 'math.exe not found (install Mathematica or set WOLFRAM_KERNEL)' })
  }

  const pdfconv = findPdfConv()
  items.push({ name: 'PDFConv', ok: ! /not found/.test(pdfconv.detail), detail: pdfconv.detail })

  // Python is pinned to 3.14 by absolute path. The `py` launcher resolves to 3.15 here
  // (no scientific stack) and a PATH lookup would silently pick the wrong interpreter,
  // so there is deliberately no fallback: DSH_PYTHON (absolute) or the fixed path.
  const pythonFallback = 'C:\\Tools\\Scripts\\Python314\\python.exe'
  const pythonEnv = typeof process.env.DSH_PYTHON === 'string' && process.env.DSH_PYTHON.trim() !== ''
    ? process.env.DSH_PYTHON.trim()
    : null
  let python = null
  let pythonDetail
  if (pythonEnv !== null && !isAbsolute(pythonEnv)) {
    pythonDetail = `DSH_PYTHON must be an absolute path: ${pythonEnv}`
  } else {
    python = firstExisting(pythonEnv !== null ? [pythonEnv] : [pythonFallback])
    pythonDetail = python ?? (pythonEnv !== null
      ? `Python not found at ${pythonEnv} (from DSH_PYTHON); point DSH_PYTHON at an absolute python.exe`
      : `Python 3.14 not found at ${pythonFallback}; install Python 3.14 or set DSH_PYTHON to an absolute python.exe path`)
  }
  items.push({ name: 'Python', ok: python !== null, detail: pythonDetail })

  const latex = firstExisting([
    'C:\\Program Files\\MiKTeX\\miktex\\bin\\x64\\pdflatex.exe',
    'C:\\Program Files\\MiKTeX\\miktex\\bin\\pdflatex.exe',
  ]) ?? findOnPath(['pdflatex.exe'])
  items.push({
    name: 'MiKTeX',
    ok: latex !== null,
    detail: latex ?? 'pdflatex not found (install MiKTeX or add it to PATH)',
  })

  const gitVersion = spawnSync('git', ['--version'], { encoding: 'utf8', windowsHide: true })
  const gitOk = gitVersion.error === undefined && gitVersion.status === 0
  items.push({
    name: 'Git',
    ok: gitOk,
    detail: gitOk
      ? `${String(gitVersion.stdout ?? '').trim()}${git(['lfs', 'version'], '.').ok ? ' + git-lfs' : ''}`
      : 'git not found (install Git for Windows)',
  })

  items.push({ name: 'Node', ok: true, detail: process.execPath })

  if (deep) {
    // Python packages: import each one in its own process, so a broken module cannot
    // take the check down with it. numpy/scipy/mpmath/sympy are required; pymupdf and
    // python-docx are listed because pdfcheck/extract-md use them.
    const probe = probePythonModules(python !== null ? python : '')
    const versionText = DEEP_PYTHON_MODULES
      .map((entry) => `${entry.label} ${probe.versions[entry.label] ?? 'missing'}`)
      .join(', ')
    const missingRequired = probe.missing.filter((label) => DEEP_PYTHON_MODULES.find((entry) => entry.label === label)?.optional !== true)
    items.push({
      name: 'Python packages',
      ok: probe.error === undefined && missingRequired.length === 0,
      detail: probe.error !== undefined
        ? `${probe.error} (checked: ${versionText})`
        : `${versionText}${probe.missing.length === 0 ? '' : ` (missing: ${probe.missing.join(', ')})`}`,
    })

    const root = mathematicaApplicationsRoot()
    const found = []
    const missing = []
    for (const pkg of MATHEMATICA_PACKAGES) {
      const path = pkg.candidates.map((candidate) => join(root, candidate)).find((candidate) => existsSync(candidate))
      if (path === undefined) {
        missing.push(pkg.optional === true ? `${pkg.label} (optional)` : pkg.label)
        continue
      }
      const version = pacletVersion(path)
      found.push(`${pkg.label}${version === null ? '' : ` ${version}`} — ${path}`)
    }
    const missingRequiredWl = missing.filter((label) => !label.endsWith('(optional)'))
    items.push({
      name: 'Mathematica packages',
      ok: existsSync(root) && missingRequiredWl.length === 0,
      detail: existsSync(root)
        ? `root ${root}${found.length === 0 ? '' : `; ${found.join('; ')}`}${missing.length === 0 ? '' : ` (missing: ${missing.join(', ')})`}`
        : `applications directory not found: ${root}`,
    })
  }
  return items
}

function git(args, cwd) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8', windowsHide: true })
  return {
    ok: result.error === undefined && result.status === 0,
    stdout: String(result.stdout ?? '').trim(),
    stderr: String(result.stderr ?? '').trim(),
    error: result.error,
  }
}

export function isGitRepository(dir) {
  return existsSync(join(dir, '.git'))
}

function commitArgs(message, dir) {
  const identity = []
  if (git(['config', 'user.name'], dir).stdout === '') {
    identity.push('-c', 'user.name=DSH', '-c', 'user.email=dsh@localhost')
  }
  return [...identity, 'commit', '-q', '-m', message]
}

/** Report and figure formats that grow the repository quickly, so they go to LFS. */
const LFS_PATTERNS = ['*.pdf', '*.docx', '*.png', '*.jpg', '*.jpeg', '*.xlsx', '*.svg', '*.zip']

/**
 * `git init` plus one commit; an existing repository is left untouched.
 * Git LFS is enabled when `git lfs` is available, so reports and figures stay out
 * of the object database.
 */
export function initGitRepository(dir, message = 'initmath: workspace template') {
  if (isGitRepository(dir)) return { ok: true, created: false, lfs: false, detail: 'already a git repository' }
  // `-b main` matches the repositories this workspace talks to; older git versions
  // do not know the flag, so fall back to their default branch.
  let init = git(['init', '-q', '-b', 'main'], dir)
  if (!init.ok) init = git(['init', '-q'], dir)
  if (!init.ok) return { ok: false, created: false, lfs: false, detail: init.error?.message ?? init.stderr ?? 'git init failed' }
  git(['config', 'core.autocrlf', 'false'], dir)

  let lfs = false
  if (git(['lfs', 'version'], dir).ok) {
    lfs = git(['lfs', 'install', '--local'], dir).ok
    if (lfs) {
      for (const pattern of LFS_PATTERNS) git(['lfs', 'track', pattern], dir)
    }
  }

  git(['add', '-A'], dir)
  const commit = git(commitArgs(message, dir), dir)
  if (!commit.ok) {
    return { ok: false, created: true, lfs, detail: `repository created, but the first commit failed: ${commit.stderr || commit.stdout}` }
  }
  const head = git(['rev-parse', '--short', 'HEAD'], dir)
  const suffix = lfs ? 'LFS on' : 'no git-lfs: binaries go into plain git'
  return { ok: true, created: true, lfs, detail: `initialized (commit ${head.stdout || '?'}, ${suffix})` }
}

/** State of the folder's git repository, for the readiness report. */
export function gitState(dir) {
  if (!isGitRepository(dir)) return { repo: false }
  const branch = git(['rev-parse', '--abbrev-ref', 'HEAD'], dir).stdout
  const commit = git(['rev-parse', '--short', 'HEAD'], dir).stdout
  const commits = Number(git(['rev-list', '--count', 'HEAD'], dir).stdout) || 0
  const dirty = git(['status', '--porcelain'], dir).stdout !== ''
  return { repo: true, branch, commit, commits, dirty }
}

/** Stage everything and commit it; the safety net for a session's files. */
export function gitSnapshot(dir, message = 'snapshot') {
  if (!isGitRepository(dir)) return { ok: false, detail: 'not a git repository — run /initmath first' }
  const add = git(['add', '-A'], dir)
  if (!add.ok) return { ok: false, detail: add.stderr || 'git add failed' }
  const status = git(['status', '--porcelain'], dir)
  if (status.stdout === '') return { ok: true, commit: null, detail: 'nothing to commit' }
  const files = status.stdout.split(/\r?\n/).filter((line) => line.trim() !== '').length
  const commit = git(commitArgs(message, dir), dir)
  if (!commit.ok) return { ok: false, detail: commit.stderr || commit.stdout || 'git commit failed' }
  const head = git(['rev-parse', '--short', 'HEAD'], dir)
  return { ok: true, commit: head.stdout, detail: `committed ${files} file(s) as ${head.stdout}` }
}

function formatEnvironment(items) {  const found = items.filter((item) => item.ok).length
  const width = Math.max(...items.map((item) => item.name.length))
  const lines = [`Environment ${found}/${items.length} OK`]
  for (const item of items) {
    lines.push(`  ${item.ok ? 'OK  ' : 'MISS'}  ${item.name.padEnd(width)}  ${item.detail}`)
  }
  const missing = items.filter((item) => !item.ok).map((item) => item.name)
  if (missing.length > 0) lines.push(`Missing: ${missing.join(', ')}`)
  return lines
}

export { formatEnvironment }

function main(argv) {
  const args = argv.slice(2)
  if (args.includes('--help') || args.includes('-h') || args.length === 0) {
    console.log('usage: node scaffold.js <target-folder> [--force] [--no-git] [--language zh|en|ru]')
    console.log('copies the calculation workspace (AGENTS.md, NOTES.md, tools/) into <target-folder>')
    console.log('and initializes a local git repository unless --no-git is given')
    console.log('--language picks the document language and records it in .dsh-wolfram/settings.json')
    return args.length === 0 ? 2 : 0
  }
  const force = args.includes('--force')
  const noGit = args.includes('--no-git')
  const languageIndex = args.findIndex((arg) => arg === '--language' || arg.startsWith('--language='))
  let language
  if (languageIndex >= 0) {
    const raw = args[languageIndex] === '--language'
      ? args[languageIndex + 1]
      : args[languageIndex].slice('--language='.length)
    language = normalizeDocumentLanguage(raw, null)
    if (language === null) {
      console.error(`[init-math] unknown language "${raw ?? ''}"; use zh, en or ru`)
      return 2
    }
  }
  const target = (() => {
    for (let index = 0; index < args.length; index += 1) {
      const arg = args[index]
      if (arg === '--force' || arg === '--no-git' || arg.startsWith('--language=')) continue
      if (arg === '--language') {
        index += 1
        continue
      }
      if (arg.startsWith('-')) continue
      return arg
    }
    return undefined
  })()
  try {
    const result = initMathWorkspace(target, { force, language })
    console.log(`[init-math] prepared ${result.target}`)
    console.log(`  language: ${result.language} (${WORKSPACE_SETTINGS_PATH})`)
    console.log(`  created: ${result.created.length === 0 ? '(nothing)' : result.created.join(', ')}`)
    if (result.skipped.length > 0) {
      console.log(`  kept   : ${result.skipped.join(', ')} (use --force to replace)`)
    }
    if (result.relocalized.length > 0) {
      console.log(`  switched: ${result.relocalized.join(', ')}`)
    }
    if (result.keptModified.length > 0) {
      console.log(`  edited : ${result.keptModified.join(', ')} (kept as written)`)
    }
    if (!noGit) {
      const snapshot = initGitRepository(result.target)
      console.log(`  git    : ${snapshot.detail}`)
    }
    console.log('')
    for (const line of formatEnvironment(checkEnvironment())) console.log(line)
    console.log('')
    console.log('next: tools/new-task.cmd <task-name>')
    return 0
  } catch (error) {
    console.error(`[init-math] ${error.message}`)
    return 1
  }
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  process.exit(main(process.argv))
}
