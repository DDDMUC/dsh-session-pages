import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'

import { readTrimHistory, firstEventOfFile, sessionDirOf } from '../src/history.js'

function tempSession(slices) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-pages-history-'))
  const sessionId = 'session-history-' + Math.random().toString(36).slice(2, 10)
  const dir = path.join(root, 'ws', sessionId)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl.zstd'),
    zlib.zstdCompressSync(Buffer.from(JSON.stringify({ type: 'session' }) + '\n')))
  for (const slice of slices) {
    const meta = { type: 'trim-history', version: 1, session: sessionId, slice: slice.slice,
      windows: slice.windows, fromSeq: slice.fromSeq ?? 0, toSeq: slice.toSeq ?? 10,
      events: slice.events ?? 11, createdAt: slice.createdAt ?? '2026-01-01T00:00:00.000Z' }
    const body = [JSON.stringify(meta), ...(slice.eventsAfter ?? [])].map((line) => typeof line === 'string' ? line : JSON.stringify(line)).join('\n') + '\n'
    fs.writeFileSync(path.join(dir, 'session.v4.jsonl.zstd.h-' + String(slice.slice).padStart(3, '0')), zlib.zstdCompressSync(Buffer.from(body)))
  }
  return { root, sessionId, dir }
}

test('reads the original window range from each trim-history slice', () => {
  const { root, sessionId } = tempSession([
    { slice: 1, windows: [1, 2], eventsAfter: [{ seq: 0, type: 'user/message' }] },
    { slice: 2, windows: [3, 4], eventsAfter: [] },
  ])
  const history = readTrimHistory(sessionId, root)
  assert.equal(history.cutAway, 4)
  assert.equal(history.slices.length, 2)
  assert.deepEqual(history.slices[0].windows, [1, 2])
  assert.deepEqual(history.slices[1].windows, [3, 4])
  assert.equal(history.slices[1].slice, 2)
  assert.equal(sessionDirOf(sessionId, root), path.join(root, 'ws', sessionId))
  fs.rmSync(root, { recursive: true, force: true })
})

test('a session without slices has nothing cut away', () => {
  const { root, sessionId } = tempSession([])
  const history = readTrimHistory(sessionId, root)
  assert.equal(history.cutAway, 0)
  assert.deepEqual(history.slices, [])
  fs.rmSync(root, { recursive: true, force: true })
})

test('the first event is read from a multi-frame zstd slice', () => {
  const { root, sessionId, dir } = tempSession([{ slice: 1, windows: [1, 2], eventsAfter: [{ seq: 1, type: 'x' }] }])
  const event = firstEventOfFile(path.join(dir, 'session.v4.jsonl.zstd.h-001'))
  assert.equal(event.type, 'trim-history')
  assert.deepEqual(event.windows, [1, 2])
  fs.rmSync(root, { recursive: true, force: true })
})
