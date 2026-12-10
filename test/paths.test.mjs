// Path identity for the notebook picker: one `.nb` reached through a relative
// directory and through the absolute directory of the open notebook must fold
// into a single key, whatever the slash direction or letter case.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const HERE = dirname(fileURLToPath(import.meta.url))
const SOURCE = readFileSync(join(HERE, '..', 'client.js'), 'utf8')

function loadPathKey() {
  let mod = null
  const sandbox = {
    window: { __ModuleLoader__: { load: ({ factory }) => { mod = factory(() => ({ createElement: () => null })) } } },
    document: { head: { appendChild() {} }, createElement: () => ({ setAttribute() {}, textContent: '' }) },
    console,
    TextDecoder,
  }
  vm.createContext(sandbox)
  vm.runInContext(SOURCE, sandbox)
  assert.ok(mod !== null, 'client.js did not register a module')
  return sandbox.window.__dshWolframPaths.pathKey
}

const pathKey = loadPathKey()
const ROOT = 'C:/Users/mike/work'

test('a relative directory resolves against the workspace root', () => {
  assert.equal(pathKey('wolfram-notebooks/demo.nb', ROOT), 'c:/users/mike/work/wolfram-notebooks/demo.nb')
})

test('backslashes, slashes and letter case resolve to one key', () => {
  const expected = pathKey('wolfram-notebooks/demo.nb', ROOT)
  assert.equal(pathKey('C:\\Users\\Mike\\work\\wolfram-notebooks\\demo.nb', ROOT), expected)
  assert.equal(pathKey('C:/Users/Mike/Work/wolfram-notebooks/demo.nb', ROOT), expected)
})

test('redundant segments collapse', () => {
  assert.equal(pathKey('wolfram-notebooks/./demo.nb', ROOT), pathKey('wolfram-notebooks/demo.nb', ROOT))
  assert.equal(pathKey('wolfram-notebooks/sub/../demo.nb', ROOT), pathKey('wolfram-notebooks/demo.nb', ROOT))
})

test('the workspace root and a trailing slash name the same directory', () => {
  assert.equal(pathKey('', ROOT), 'c:/users/mike/work')
  assert.equal(pathKey('C:/Users/Mike/Work/', ROOT), 'c:/users/mike/work')
})

// The Host publishes `workspace` as a Windows path (`C:\Users\...`), so the root
// itself must be slash-normalized before it is glued to a relative entry.
const WINDOWS_ROOT = 'C:\\Users\\Mike\\Work'

test('a Windows workspace root folds a relative entry with its absolute spelling', () => {
  const relative = pathKey('wolfram-notebooks/demo.nb', WINDOWS_ROOT)
  assert.equal(relative, 'c:/users/mike/work/wolfram-notebooks/demo.nb')
  assert.equal(pathKey('C:\\Users\\Mike\\Work\\wolfram-notebooks\\demo.nb', WINDOWS_ROOT), relative)
  assert.equal(pathKey('C:/Users/Mike/Work/wolfram-notebooks/demo.nb', WINDOWS_ROOT), relative)
})

test('the same directory scanned relatively and absolutely yields one directory key', () => {
  assert.equal(
    pathKey('wolfram-notebooks', WINDOWS_ROOT),
    pathKey('C:/Users/Mike/Work/wolfram-notebooks', WINDOWS_ROOT),
  )
})
