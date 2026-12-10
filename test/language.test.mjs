// Language-aware workspace scaffolding: the choice is recorded in the folder and
// a later switch relocalizes template documents without clobbering edited ones.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  initMathWorkspace,
  normalizeDocumentLanguage,
  readWorkspaceSettings,
  workspaceDocumentLanguage,
  WORKSPACE_SETTINGS_PATH,
} from '../scaffold.js'

function tempWorkspace(t) {
  const dir = join(mkdtempSync(join(tmpdir(), 'math-language-')), 'work')
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

test('document languages normalize to zh, en or ru', () => {
  assert.equal(normalizeDocumentLanguage('EN'), 'en')
  assert.equal(normalizeDocumentLanguage('ru-RU'), 'ru')
  assert.equal(normalizeDocumentLanguage('zh-CN'), 'zh')
  assert.equal(normalizeDocumentLanguage('de', null), null)
  assert.equal(normalizeDocumentLanguage(undefined), 'zh')
})

test('the workspace records its language and copies the matching documents', (t) => {
  const dir = tempWorkspace(t)
  const result = initMathWorkspace(dir, { language: 'en' })

  assert.equal(result.language, 'en')
  assert.equal(result.settingsPath, join(dir, WORKSPACE_SETTINGS_PATH))
  assert.deepEqual(readWorkspaceSettings(dir), { version: 1, docLanguage: 'en' })
  assert.equal(workspaceDocumentLanguage(dir), 'en')

  assert.match(readFileSync(join(dir, 'AGENTS.md'), 'utf8'), /# AGENTS\.md — calculation folder/)
  assert.match(readFileSync(join(dir, 'NOTES.md'), 'utf8'), /Calculation folder log/)
  assert.match(readFileSync(join(dir, 'README.md'), 'utf8'), /# Calculation workspace/)
  assert.match(readFileSync(join(dir, 'tools', 'README.md'), 'utf8'), /# Tools for the calculation folder/)
  assert.match(readFileSync(join(dir, 'tools', 'task-template.md'), 'utf8'), /## Problem statement/)
  assert.match(readFileSync(join(dir, 'tools', 'report-template.md'), 'utf8'), /# Report title/)
  assert.match(readFileSync(join(dir, 'tools', 'stable-params.md'), 'utf8'), /# Parameterizations of stable/)

  // The English variants are sources, not files of their own in the workspace.
  assert.equal(existsSync(join(dir, 'AGENTS.en.md')), false)
  assert.equal(existsSync(join(dir, 'tools', 'task-template.en.md')), false)

  // A second run without an explicit language keeps the folder's own choice.
  const again = initMathWorkspace(dir)
  assert.equal(again.language, 'en')
  assert.equal(again.created.length, 0)
  assert.equal(again.relocalized.length, 0)
})

test('switching the language rewrites untouched documents and keeps edited ones', (t) => {
  const dir = tempWorkspace(t)
  initMathWorkspace(dir, { language: 'en' })
  writeFileSync(join(dir, 'AGENTS.md'), '# my own rules\n', 'utf8')

  const switched = initMathWorkspace(dir, { language: 'ru' })
  assert.equal(switched.language, 'ru')
  assert.equal(workspaceDocumentLanguage(dir), 'ru')
  assert.ok(switched.relocalized.includes('NOTES.md'))
  assert.ok(switched.relocalized.includes('tools/task-template.md'))
  assert.deepEqual(switched.keptModified, ['AGENTS.md'])
  assert.equal(readFileSync(join(dir, 'AGENTS.md'), 'utf8'), '# my own rules\n')
  assert.match(readFileSync(join(dir, 'NOTES.md'), 'utf8'), /Журнал каталога расчётов/)
  assert.match(readFileSync(join(dir, 'tools', 'task-template.md'), 'utf8'), /## Постановка задачи/)

  // Missing documents are created in the new language even without --force.
  const fresh = tempWorkspace(t)
  initMathWorkspace(fresh, { language: 'zh' })
  rmSync(join(fresh, 'NOTES.md'))
  const filled = initMathWorkspace(fresh, { language: 'ru' })
  assert.ok(filled.created.includes('NOTES.md'))
  assert.match(readFileSync(join(fresh, 'NOTES.md'), 'utf8'), /Журнал/)
})

test('a corrupt settings file falls back to Chinese instead of failing', (t) => {
  const dir = tempWorkspace(t)
  initMathWorkspace(dir, { language: 'en' })
  writeFileSync(join(dir, WORKSPACE_SETTINGS_PATH), '{ not json', 'utf8')

  assert.equal(workspaceDocumentLanguage(dir), null)
  const result = initMathWorkspace(dir, { language: 'ru' })
  assert.equal(result.language, 'ru')
  assert.equal(readWorkspaceSettings(dir).docLanguage, 'ru')
})
