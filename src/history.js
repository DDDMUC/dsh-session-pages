// dsh-session-pages - log-trim history slices.
//
// dsh-log-trim cuts finished windows out of the live log and stores them beside
// it as `<log>.h-NNN` (three wide, lexicographic = time order). DSH never reads
// these; they are a local archive. Each one starts with a `trim-history` event
// declaring which ORIGINAL windows it holds, so the current log's window 1 may
// really be original window #3.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'

export const LOG_BASENAME = 'session.v4.jsonl.zstd'
export const SLICE_PATTERN = /^session\.v4\.jsonl\.zstd\.h-\d{3,}$/
const SESSIONS_ROOT = path.join(os.homedir(), '.dsh', 'sessions')
const HISTORY_CACHE = new Map()
const HISTORY_TTL_MS = 10000

/** The directory holding a session's log, or null when there is none. */
export function sessionDirOf(sessionId, root = SESSIONS_ROOT) {
  try {
    for (const workspace of fs.readdirSync(root)) {
      const candidate = path.join(root, workspace, sessionId)
      if (fs.existsSync(path.join(candidate, LOG_BASENAME))) return candidate
    }
  } catch (error) {
    // no sessions root or unreadable directory: treat as no history
  }
  return null
}

/** The first JSON line of a zstd log. Only the first frame is decompressed. */
export function firstEventOfFile(file) {
  const parse = (buffer) => {
    const text = zlib.zstdDecompressSync(buffer).toString('utf8')
    const newline = text.indexOf('\n')
    const line = (newline === -1 ? text : text.slice(0, newline)).trim()
    return line === '' ? null : JSON.parse(line)
  }
  let fd
  try {
    fd = fs.openSync(file, 'r')
    const head = Buffer.alloc(64 * 1024)
    const read = fs.readSync(fd, head, 0, head.length, 0)
    const frame = read < head.length ? head.subarray(0, read) : head
    return parse(frame)
  } catch (error) {
    // the header frame was larger than the read, or unreadable as a prefix:
    // fall back to the whole file, whose first frame still decodes on its own
    try {
      return parse(fs.readFileSync(file))
    } catch (ignored) {
      return null
    }
  } finally {
    if (fd !== undefined) {
      try { fs.closeSync(fd) } catch (ignored) { /* closed */ }
    }
  }
}

/** { cutAway, slices } for one session. `cutAway` is the highest cut window number. */
export function readTrimHistory(sessionId, root = SESSIONS_ROOT) {
  const cached = HISTORY_CACHE.get(sessionId)
  if (cached !== undefined && Date.now() - cached.at < HISTORY_TTL_MS) {
    return { cutAway: cached.cutAway, slices: cached.slices }
  }
  const dir = sessionDirOf(sessionId, root)
  const slices = []
  let cutAway = 0
  if (dir !== null) {
    let names = []
    try {
      names = fs.readdirSync(dir).filter((name) => SLICE_PATTERN.test(name)).sort()
    } catch (error) {
      names = []
    }
    for (const name of names) {
      const meta = firstEventOfFile(path.join(dir, name))
      if (meta === null || meta.type !== 'trim-history') continue
      const windows = Array.isArray(meta.windows) ? meta.windows : []
      const high = Number(windows[1])
      if (Number.isSafeInteger(high) && high > cutAway) cutAway = high
      slices.push({
        slice: Number(meta.slice) || slices.length + 1,
        file: name,
        windows,
        fromSeq: Number(meta.fromSeq) || 0,
        toSeq: Number(meta.toSeq) || 0,
        events: Number(meta.events) || 0,
        createdAt: typeof meta.createdAt === 'string' ? meta.createdAt : null,
      })
    }
  }
  HISTORY_CACHE.set(sessionId, { at: Date.now(), cutAway, slices })
  return { cutAway, slices }
}

/** Decompress a log written as concatenated zstd frames (Node decodes only the first). */
export function decodeZstdFrames(buffer) {
  const magic = Buffer.from([0x28, 0xb5, 0x2f, 0xfd])
  const starts = []
  for (let index = 0; index <= buffer.length - 4; index += 1) {
    if (buffer[index] === magic[0] && buffer[index + 1] === magic[1]
      && buffer[index + 2] === magic[2] && buffer[index + 3] === magic[3]) starts.push(index)
  }
  if (starts.length === 0) return zlib.zstdDecompressSync(buffer)
  const parts = []
  for (let index = 0; index < starts.length; index += 1) {
    const from = starts[index]
    const to = index + 1 < starts.length ? starts[index + 1] : buffer.length
    try {
      parts.push(zlib.zstdDecompressSync(buffer.subarray(from, to)))
    } catch (error) {
      // an unreadable frame is skipped instead of failing the whole slice
    }
  }
  return Buffer.concat(parts)
}

/**
 * Every original event inside one history slice: the first line is the
 * `trim-history` header, the rest are the events the slice archived.
 */
export function readSliceEvents(file) {
  let raw
  try {
    raw = decodeZstdFrames(fs.readFileSync(file))
  } catch (error) {
    return []
  }
  const lines = raw.toString('utf8').split('\n')
  const events = []
  for (let index = 1; index < lines.length; index += 1) {
    const line = lines[index].trim()
    if (line === '') continue
    try {
      events.push(JSON.parse(line))
    } catch (error) {
      // a torn line in an archived slice is skipped
    }
  }
  return events
}
