#!/usr/bin/env node
// Scaffold a task directory next to this hub:
//
//     node tools/new-task.mjs bathtub-vortex
//     node tools/new-task.mjs bathtub-vortex --title "Bathtub vortex"
//     node tools/new-task.mjs bathtub-vortex --language en
//
// Creates tasks/<name>/ with TASK.md (from task-template.md), report.md (from
// report-template.md), code.wl (the Wolfram Language source that produced the
// results), _plots/ and _work/. Refuses to touch an existing directory, so it is
// safe to re-run.
//
// The document language comes from `.dsh-wolfram/settings.json` in the hub
// (written by /initmath from the plugin setting); `--language` overrides it.
// The localized templates are already in place after /initmath, so a normal run
// needs neither Node configuration nor the network.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const hub = resolve(here, '..')
const taskTemplate = join(here, 'task-template.md')
const reportTemplate = join(here, 'report-template.md')

const LANGUAGES = new Set(['zh', 'en', 'ru'])

function normalizeLanguage(value) {
  const id = typeof value === 'string' ? value.trim().toLowerCase().replace(/_/g, '-') : ''
  if (LANGUAGES.has(id)) return id
  if (id === 'zh-cn' || id === 'zh-hans' || id === 'zh-hant') return 'zh'
  if (id === 'en-us' || id === 'en-gb') return 'en'
  if (id === 'ru-ru') return 'ru'
  return null
}

/** The workspace records its choice in .dsh-wolfram/settings.json. */
function workspaceLanguage() {
  try {
    const settings = JSON.parse(readFileSync(join(hub, '.dsh-wolfram', 'settings.json'), 'utf8'))
    return normalizeLanguage(settings?.docLanguage) ?? 'zh'
  } catch {
    return 'zh'
  }
}

function usage() {
  console.log('usage: node tools/new-task.mjs <task-name> [--title "..."] [--language zh|en|ru]')
  console.log('creates tasks/<task-name>/ with TASK.md, report.md, code.wl, _plots/ and _work/')
  console.log('--title     heading for TASK.md and report.md (default: the task-name)')
  console.log('--language  document language; default: .dsh-wolfram/settings.json, then zh')
  console.log('example: node tools/new-task.mjs lognormal-cos --title "Lognormal variable × cosine"')
}

function fail(message) {
  console.error(`[new-task] ${message}`)
  process.exit(2)
}

let name = ''
let title = ''
let languageOverride = null
const argv = process.argv.slice(2)
for (let i = 0; i < argv.length; i += 1) {
  const arg = argv[i]
  if (arg === '--help' || arg === '-h') {
    usage()
    process.exit(0)
  }
  if (arg === '--title') {
    i += 1
    title = String(argv[i] ?? '').trim()
    if (title === '') fail('--title needs a value: --title "Human readable title"')
    continue
  }
  if (arg.startsWith('--title=')) {
    title = arg.slice('--title='.length).trim()
    if (title === '') fail('--title needs a value: --title "Human readable title"')
    continue
  }
  if (arg === '--language') {
    i += 1
    languageOverride = normalizeLanguage(argv[i])
    if (languageOverride === null) fail('--language needs zh, en or ru')
    continue
  }
  if (arg.startsWith('--language=')) {
    languageOverride = normalizeLanguage(arg.slice('--language='.length))
    if (languageOverride === null) fail('--language needs zh, en or ru')
    continue
  }
  if (arg.startsWith('-')) fail(`unknown option "${arg}"; see --help`)
  if (name !== '') fail(`unexpected argument "${arg}"; the task name goes first`)
  name = arg.trim()
}

if (name === '') {
  usage()
  process.exit(2)
}
if (!/^[\w.-]+$/.test(name)) {
  fail(`"${name}" is not a safe directory name (letters, digits, . _ - only)`)
}
if (title === '') title = name

const language = languageOverride ?? workspaceLanguage()
const dir = join(hub, 'tasks', name)
if (existsSync(dir)) {
  console.error(`[new-task] ${dir} already exists; nothing changed`)
  process.exit(3)
}

/** Pick the localized template when the tools folder carries one. */
function templatePath(base, lang) {
  if (lang !== 'zh') {
    const variant = base.replace(/\.md$/, `.${lang}.md`)
    if (existsSync(variant)) return variant
  }
  return base
}

/** Replace the template's first heading, whatever language it is written in. */
function withTitle(text, heading) {
  return text.replace(/^#\s+.*$/m, () => `# ${heading}`)
}

mkdirSync(join(dir, '_plots'), { recursive: true })
mkdirSync(join(dir, '_work'), { recursive: true })

const created = []
const write = (file, text) => {
  writeFileSync(file, text, 'utf8')
  created.push(file.slice(dir.length + 1))
}

const taskSource = templatePath(taskTemplate, language)
const reportSource = templatePath(reportTemplate, language)
write(join(dir, 'TASK.md'), withTitle(readFileSync(taskSource, 'utf8'), title))
write(join(dir, 'report.md'), withTitle(readFileSync(reportSource, 'utf8'), title))

const CODE_TEXT = {
  zh: {
    intro: (taskTitle, date) => [
      `(* ${taskTitle} — 本任务的 Wolfram Language 源文件（${date}）。`,
      '   把报告依赖的每一步计算都保留在这里，以便复现全部数字与图形：运行',
      `       wolfram_eval { code: "Get[\\"${join(dir, 'code.wl').replace(/\\/g, '\\\\')}\\"]" }`,
      '   或用 Mathematica 打开这个文件。章节与 report.md 对应。 *)',
    ],
    setup: [
      '(* 0. 准备：Needs、参数 *)',
      '(* 包放在最上面的单独单元格/行。taskDir 在 Get["code.wl"] 与交互式会话里',
      '   都能用：加载文件时取文件目录，否则取 Directory[]。 *)',
    ],
    sections: [
      ['(* 1. 参数 *)', '(* params = <|"a" -> 1, "n" -> 10|>; *)'],
      ['(* 2. 符号解 *)', '(* sol = Assuming[a > 0, Integrate[Exp[-a x^2], {x, 0, Infinity}]] *)'],
      ['(* 3. 数值验证 *)', '(* NIntegrate[Exp[-x^2], {x, 0, Infinity}] — 与 sol /. a -> 1 比较 *)'],
      ['(* 4. 图形：Export 到 _plots/ *)', '(* fig1 = Plot[Sin[x], {x, 0, 2 Pi}, Frame -> True, PlotLabel -> "示例"];',
        '   Export[FileNameJoin[{plotsDir, "fig1.png"}], fig1, ImageResolution -> 200]; *)'],
      ['(* 5. 结论：Print[...] *)'],
    ],
    done: '完成',
  },
  en: {
    intro: (taskTitle, date) => [
      `(* ${taskTitle} — Wolfram Language source for this task (${date}).`,
      '   Keep every computation that the report relies on here, so the numbers and',
      '   figures can be reproduced: run it with',
      `       wolfram_eval { code: "Get[\\"${join(dir, 'code.wl').replace(/\\/g, '\\\\')}\\"]" }`,
      '   or open the file in Mathematica. Sections follow report.md. *)',
    ],
    setup: [
      '(* 0. setup: Needs, parameters *)',
      '(* Packages go in a separate cell/line at the top. taskDir works both under',
      '   Get["code.wl"] and in an interactive session: when the file is loaded it',
      '   takes the file directory, otherwise Directory[]. *)',
    ],
    sections: [
      ['(* 1. parameters *)', '(* params = <|"a" -> 1, "n" -> 10|>; *)'],
      ['(* 2. symbolic solution *)', '(* sol = Assuming[a > 0, Integrate[Exp[-a x^2], {x, 0, Infinity}]] *)'],
      ['(* 3. numerical check *)', '(* NIntegrate[Exp[-x^2], {x, 0, Infinity}] — compare with sol /. a -> 1 *)'],
      ['(* 4. figures: Export to _plots/ *)', '(* fig1 = Plot[Sin[x], {x, 0, 2 Pi}, Frame -> True, PlotLabel -> "example"];',
        '   Export[FileNameJoin[{plotsDir, "fig1.png"}], fig1, ImageResolution -> 200]; *)'],
      ['(* 5. summary: Print[...] *)'],
    ],
    done: 'done',
  },
  ru: {
    intro: (taskTitle, date) => [
      `(* ${taskTitle} — исходник Wolfram Language для этой задачи (${date}).`,
      '   Держите здесь все вычисления, на которые опирается отчёт, чтобы числа и',
      '   графики можно было воспроизвести: запустите',
      `       wolfram_eval { code: "Get[\\"${join(dir, 'code.wl').replace(/\\/g, '\\\\')}\\"]" }`,
      '   или откройте файл в Mathematica. Разделы соответствуют report.md. *)',
    ],
    setup: [
      '(* 0. подготовка: Needs, параметры *)',
      '(* Пакеты — отдельной ячейкой/строкой в начале. taskDir работает и при Get["code.wl"],',
      '   и в интерактивной сессии: при загрузке файла берётся его каталог, иначе Directory[]. *)',
    ],
    sections: [
      ['(* 1. параметры *)', '(* params = <|"a" -> 1, "n" -> 10|>; *)'],
      ['(* 2. символьное решение *)', '(* sol = Assuming[a > 0, Integrate[Exp[-a x^2], {x, 0, Infinity}]] *)'],
      ['(* 3. численная проверка *)', '(* NIntegrate[Exp[-x^2], {x, 0, Infinity}] — сравнить с sol /. a -> 1 *)'],
      ['(* 4. графики: Export в _plots/ *)', '(* fig1 = Plot[Sin[x], {x, 0, 2 Pi}, Frame -> True, PlotLabel -> "пример"];',
        '   Export[FileNameJoin[{plotsDir, "fig1.png"}], fig1, ImageResolution -> 200]; *)'],
      ['(* 5. итог: Print[...] *)'],
    ],
    done: 'готово',
  },
}

const text = CODE_TEXT[language]
const codeWl = [
  ...text.intro(title, new Date().toISOString().slice(0, 10)),
  '',
  ...text.setup,
  'taskDir = With[{loaded = Quiet@Check[$InputFileName, ""]},',
  '  If[StringQ[loaded] && loaded =!= "", DirectoryName[loaded], Directory[]]];',
  'plotsDir = FileNameJoin[{taskDir, "_plots"}];',
  'If[! DirectoryQ[plotsDir], CreateDirectory[plotsDir]];',
  ...text.sections.flatMap((lines) => ['', ...lines]),
  'Print["' + text.done + ': ", taskDir];',
  '',
].join('\n')
write(join(dir, 'code.wl'), codeWl)

console.log(`[new-task] ${dir}`)
console.log(`  language  — ${language}`)
console.log(`  title     — ${title}`)
for (const file of created) console.log(`  created   — ${file}`)
console.log('  _plots/   — final figures referenced by report.md')
console.log('  _work/    — scratch files (git-ignored)')
console.log('')
console.log(`next: fill in TASK.md, then code.wl, then`)
console.log(`      tools\\build-report.cmd tasks\\${name}\\report.md`)
console.log(`      tools\\check-report.cmd tasks\\${name}\\report.pdf`)
