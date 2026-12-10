// Loads client.js in a stub DOM and checks that the composer chip is registered
// and that a click runs the host `/initmath` command.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const HERE = dirname(fileURLToPath(import.meta.url))
const SOURCE = readFileSync(join(HERE, '..', 'client.js'), 'utf8')

function fakeReact() {
  return {
    createElement: (type, props, ...children) => ({ type, props: props ?? {}, children, key: props?.key }),
    useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
    useRef: () => ({ current: null }),
    useEffect: () => {},
    useMemo: (fn) => fn(),
    useCallback: (fn) => fn,
    Fragment: 'fragment',
  }
}

function loadClient() {
  let mod = null
  const styleTags = []
  const document = {
    head: { appendChild: (tag) => styleTags.push(tag) },
    createElement: () => ({ setAttribute() {}, textContent: '' }),
    addEventListener() {},
    removeEventListener() {},
    body: {},
  }
  const window = {
    __ModuleLoader__: { load: ({ factory }) => { mod = factory(() => fakeReact()) } },
  }
  const sandbox = {
    window,
    document,
    React: fakeReact(),
    console,
    setTimeout,
    clearTimeout,
    AbortController,
    JSON,
    Math,
    Date,
    Node: class {},
  }
  vm.createContext(sandbox)
  vm.runInContext(SOURCE, sandbox)
  assert.ok(mod !== null, 'client.js did not register a module')
  return { mod, styleTags }
}

/** A stand-in for the Host configuration form the card and the chip share. */
function fakeForm(initial) {
  const listeners = new Set()
  const state = {
    status: 'ready',
    value: { ...initial },
    base: { ...initial },
    user: {},
    revision: 3,
    writable: true,
  }
  return {
    state,
    getSnapshot: () => state,
    subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    async mutate(ops, revision) {
      if (revision !== state.revision) return false
      for (const op of ops) state.value = { ...state.value, [op.path[0]]: op.value }
      state.user = { ...state.user, ...Object.fromEntries(ops.map((op) => [op.path[0], true])) }
      state.revision += 1
      for (const listener of listeners) listener()
      return true
    },
    async unset(field) {
      state.user = { ...state.user }
      delete state.user[field]
      state.revision += 1
      for (const listener of listeners) listener()
      return true
    },
  }
}

function renderSlot(entry, props) {
  const element = entry.component(props)
  return element?.props === undefined ? element : element.type(element.props)
}

function makeContext(options = {}) {
  const slots = []
  let dictionaries = null
  const ctx = {
    effect(fn) { const cleanup = fn(); return cleanup },
    get() { return undefined },
    locale: {
      register(ns, dicts) { dictionaries = dicts },
      bind: () => (key) => key,
      getSnapshot: () => ({ active: options.locale ?? 'en', revision: 0, locales: [] }),
      subscribe: () => () => {},
    },
    sidebarRightTabs: { register() {} },
    sidebarRight: {},
    remote: {
      commands: { execute: async () => ({ kind: 'success', text: 'Prepared D:\\work: 11 file(s) written' }) },
      workspaceFiles: {},
    },
    slots: {
      inject(name, fn) { return fn() },
      register(spec, component) { slots.push({ spec, component }); return { spec, component } },
    },
  }
  if (options.configForms !== undefined) {
    ctx.inject = (names, fn) => fn({ configForms: options.configForms })
  }
  return { ctx, slots, dictionaries: () => dictionaries }
}

test('the client registers an InitMath chip in the composer', () => {
  const { mod, styleTags } = loadClient()
  const { ctx, slots } = makeContext()
  mod.apply(ctx)

  const chip = slots.find((entry) => entry.spec.name === 'conversation.input.left')
  assert.ok(chip !== undefined, 'no chip registered for conversation.input.left')
  assert.equal(chip.spec.id, 'dsh-wolfram-nb-initmath')
  assert.equal(chip.spec.label(), 'init.chip')
  assert.ok(styleTags.length >= 1, 'chip stylesheet was not installed')
})

test('the chip runs /initmath through the host command channel', async () => {
  const { mod } = loadClient()
  const { ctx, slots } = makeContext()
  const executed = []
  ctx.remote.commands.execute = async (session, input) => {
    executed.push({ session, input })
    return { kind: 'success', text: 'Prepared D:\\work: 11 file(s) written' }
  }
  mod.apply(ctx)

  const chip = slots.find((entry) => entry.spec.name === 'conversation.input.left')
  const tree = renderSlot(chip, { sessionId: 'session-1', t: (key) => key })
  const button = tree.children.find((child) => child !== null && child?.type === 'button')
  assert.ok(button !== undefined, 'chip has no button')
  await button.props.onClick()
  assert.equal(executed.length, 1)
  assert.equal(executed[0].session, 'session-1')
  assert.equal(executed[0].input, '/initmath')
})

test('the Russian dictionary is complete and free of Chinese text', () => {
  const { mod } = loadClient()
  const { ctx, dictionaries } = makeContext()
  mod.apply(ctx)

  const { en, ru, zh } = dictionaries()
  assert.deepEqual(Object.keys(ru).sort(), Object.keys(en).sort())
  assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort())
  assert.doesNotMatch(JSON.stringify(ru), /[\u3000-\u9fff\uff00-\uffef]/)
  assert.equal(ru['init.chip'], 'Init Math')
  assert.match(ru['meta.cells'], /^[^|]+\|[^|]+\|[^|]+$/, 'meta.cells needs three plural forms')
})

test('locale metadata covers the Russian interface', () => {
  const ru = JSON.parse(readFileSync(join(HERE, '..', 'locale', 'ru.json'), 'utf8'))
  assert.ok(String(ru.meta.title).length > 0)
  assert.ok(String(ru.meta.description).length > 0)
  assert.doesNotMatch(JSON.stringify(ru), /[\u3000-\u9fff\uff00-\uffef]/)
})

test('the chip disappears when the settings switch it off', () => {
  const { mod } = loadClient()
  const form = fakeForm({ initMath: false })
  const { ctx, slots } = makeContext({ configForms: { get: () => form } })
  mod.apply(ctx)

  const chip = slots.find((entry) => entry.spec.name === 'conversation.input.left')
  const tree = renderSlot(chip, { sessionId: 'session-1', t: (key) => key, form })
  assert.equal(tree, null)
})

test('Settings is the only configuration surface for the plugin', () => {
  const { mod } = loadClient()
  const form = fakeForm({ initMath: true, timeoutMs: 180000 })
  const { ctx, slots } = makeContext({ configForms: { get: () => form } })
  mod.apply(ctx)

  assert.equal(slots.find((entry) => entry.spec.name === 'plugins.bundle.config'), undefined)
  assert.ok(slots.find((entry) => entry.spec.name === 'settings.section') !== undefined)
})

test('the card reports a Host that serves no form', () => {
  const { mod } = loadClient()
  const form = fakeForm({ initMath: true })
  form.state.status = 'unavailable'
  form.state.value = undefined
  const { ctx, slots, dictionaries } = makeContext({ configForms: { get: () => form } })
  mod.apply(ctx)

  const section = slots.find((entry) => entry.spec.name === 'settings.section')
  const page = section.component({})
  const cardElement = page.children[0]
  const card = cardElement.type(cardElement.props)

  const labels = []
  const walk = (node) => {
    if (node === null || node === undefined || typeof node !== "object") return
    if (Array.isArray(node)) { for (const child of node) walk(child); return }
    if (typeof node === "string") { labels.push(node); return }
    if (node.props !== undefined) {
      labels.push(...(node.children ?? []).filter((child) => typeof child === "string"))
      walk(node.children)
    }
  }
  walk(card)
  assert.ok(labels.includes(dictionaries().en['settings.unavailable']), 'the notice should name the missing form')
})

test('Settings gets its own page for the configuration card', () => {
  const { mod } = loadClient()
  const form = fakeForm({ initMath: true, timeoutMs: 180000 })
  const { ctx, slots, dictionaries } = makeContext({ configForms: { get: () => form } })
  mod.apply(ctx)

  const section = slots.find((entry) => entry.spec.name === 'settings.section')
  assert.ok(section !== undefined, "no Settings page was registered")
  assert.equal(section.spec.label(), dictionaries().en['settings.nav'])
  assert.ok(Number.isFinite(section.spec.order))

  const page = section.component({})
  assert.equal(page.type, "div")
  const cardElement = page.children[0]
  const card = cardElement.type(cardElement.props)
  assert.equal(card.props['data-plugin'], 'dsh-wolfram-nb')

  const flat = []
  const walk = (node) => {
    if (node === null || node === undefined || typeof node !== "object") return
    if (Array.isArray(node)) { for (const child of node) walk(child); return }
    if (node.props !== undefined) {
      flat.push(node)
      walk(node.children)
    }
  }
  walk(card)
  const inputs = flat.filter((node) => node.type === "input" && node.props.type !== "checkbox")
  assert.deepEqual(
    inputs.map((node) => node.props.id).sort(),
    ['kernel', 'kernelArgs', 'timeoutMs', 'idleMs', 'maxRunningJobs'].map((key) => `dsw-wl-setting-${key}`).sort(),
  )
  const selects = flat.filter((node) => node.type === "select")
  assert.equal(selects.length, 2, 'page language and document language need a select each')
  const pageLanguage = selects.find((node) => node.props.id === 'dsw-wl-setting-uiLanguage')
  assert.ok(pageLanguage !== undefined, 'the page-language select is missing')
  assert.equal(pageLanguage.props.value, 'auto')
  assert.deepEqual(
    pageLanguage.children.flat().map((option) => option.props.value),
    ['auto', 'zh', 'en', 'ru'],
  )
  const documentLanguage = selects.find((node) => node.props.id === 'dsw-wl-setting-docLanguage')
  assert.ok(documentLanguage !== undefined, 'the document-language select is missing')
  assert.equal(documentLanguage.props.value, 'zh')
  assert.deepEqual(
    documentLanguage.children.flat().map((option) => option.props.value),
    ['zh', 'en', 'ru'],
  )
  // The new setting sits after the Init Math switch, at the end of the card.
  const rows = flat.filter((node) => typeof node.props?.['data-setting'] === 'string')
  assert.deepEqual(rows.map((node) => node.props['data-setting']), [
    'uiLanguage', 'kernel', 'kernelArgs', 'timeoutMs', 'idleMs', 'maxRunningJobs', 'initMath', 'docLanguage',
  ])
  const switches = flat.filter((node) => node.type === "input" && node.props.type === "checkbox")
  assert.equal(switches.length, 1)
  assert.equal(switches[0].props.checked, true)
  // The switch shares the label row: a checkbox below a full-width label ends
  // up on a line of its own.
  const switchLabel = flat.find((node) => node.type === "label" && node.props.htmlFor === 'dsw-wl-setting-initMath')
  assert.ok(switchLabel !== undefined, 'the switch row has no label')
  assert.equal(switchLabel.props.style.display, 'flex')
  const holder = switchLabel.children.find((child) => child !== null && typeof child === 'object' && child.type === 'span')
  assert.ok(holder !== undefined, 'the switch is not drawn next to its label')
  assert.equal(holder.children[0], switches[0])
  const save = flat.find((node) => node.type === "button" && node.props.disabled === true)
  assert.ok(save !== undefined, 'the card starts with nothing to save')

  const icon = slots.find((entry) => entry.spec.name === 'settings.section.icon')
  assert.ok(icon !== undefined, "the Settings page has no navigation glyph")
  assert.equal(icon.spec.id, section.spec.id)
  const glyph = icon.component({ size: 16, active: true })
  assert.equal(glyph.type, 'svg')
  assert.equal(glyph.props.width, 16)
})

test('the language row drives the copy of this page only', () => {
  const { mod } = loadClient()
  const form = fakeForm({ initMath: true, uiLanguage: 'ru' })
  const { ctx, slots, dictionaries } = makeContext({ configForms: { get: () => form } })
  mod.apply(ctx)

  const section = slots.find((entry) => entry.spec.name === 'settings.section')
  assert.equal(section.spec.label(), dictionaries().ru['settings.nav'])

  const cardElement = section.component({}).children[0]
  const card = cardElement.type(cardElement.props)
  const texts = []
  const walk = (node) => {
    if (typeof node === "string") { texts.push(node); return }
    if (node === null || node === undefined || typeof node !== "object") return
    if (Array.isArray(node)) { for (const child of node) walk(child); return }
    walk(node.children)
  }
  walk(card)
  assert.ok(texts.includes(dictionaries().ru['settings.language']), 'the card should be in Russian')
  assert.ok(!texts.includes(dictionaries().zh['settings.initMath']), 'the card must not stay in Chinese')
})

test('"auto" makes the page follow the DSH language', () => {
  const { mod } = loadClient()
  const form = fakeForm({ initMath: true, uiLanguage: 'auto' })
  const { ctx, slots, dictionaries } = makeContext({ locale: 'zh-CN', configForms: { get: () => form } })
  mod.apply(ctx)

  const section = slots.find((entry) => entry.spec.name === 'settings.section')
  assert.equal(section.spec.label(), dictionaries().zh['settings.nav'])
})
