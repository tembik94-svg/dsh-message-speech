/**
 * Host half of the message-speech bundle.
 *
 * It serves the browser three same-origin routes:
 * - voices: the bundled Silero Russian and Piper English voices,
 * - speak: synthesizes one cleaned message into a WAV file,
 * - last-reply: returns the text of a session's latest assistant reply.
 *
 * Speech runs from the plugin's local Python virtual environment: Silero v5.6
 * for Russian (a warm worker keeps the model loaded) and Piper for English.
 * Synthesized audio stays on this machine; message text is passed to the
 * local process over stdin and never leaves the host for this synthesis.
 */
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream, existsSync, mkdtempSync, readFileSync, rmSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { createInterface } from 'node:readline'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'

/** Cordis services this plugin needs; the Host half stays inactive without them. */
export const inject = ['webServer', 'connection', 'sessionQuery']

const ROUTE_PREFIX = '/message-speech'
const VOICES_PATH = `${ROUTE_PREFIX}/voices`
const SPEAK_PATH = `${ROUTE_PREFIX}/speak`
const LAST_REPLY_PATH = `${ROUTE_PREFIX}/last-reply`

const PLUGIN_DIR = dirname(fileURLToPath(import.meta.url))
/**
 * The prebuilt Windows release is a self-contained runtime/python copy; a
 * source checkout normally has a runtime/venv created with the setup script.
 */
const PYTHON_CANDIDATES = process.platform === 'win32'
  ? [
    join(PLUGIN_DIR, 'runtime', 'venv', 'Scripts', 'python.exe'),
    join(PLUGIN_DIR, 'runtime', 'python', 'python.exe'),
  ]
  : [
    join(PLUGIN_DIR, 'runtime', 'venv', 'bin', 'python'),
    join(PLUGIN_DIR, 'runtime', 'python', 'bin', 'python3'),
  ]
/** Resolve on use so a bundle unpacked after module load is picked up. */
function pythonPath() {
  return PYTHON_CANDIDATES.find(candidate => existsSync(candidate)) ?? PYTHON_CANDIDATES[0]
}
const MODELS_DIR = join(PLUGIN_DIR, 'models')
const SILERO_MODEL_PATH = join(MODELS_DIR, 'silero', 'v5_6_ru.pt')
const SILERO_WORKER_PATH = join(PLUGIN_DIR, 'runtime', 'silero_worker.py')
const EN_MODEL_PATH = join(MODELS_DIR, 'en_US-lessac-medium.onnx')
const EN_CONFIG_PATH = join(MODELS_DIR, 'en_US-lessac-medium.onnx.json')
const RUNTIME_BUNDLE_DIR = join(PLUGIN_DIR, 'runtime', 'bundle', 'win-x64')
const RUNTIME_BUNDLE_MANIFEST = join(RUNTIME_BUNDLE_DIR, 'manifest.json')
const RUNTIME_BUNDLE_ARCHIVE = join(RUNTIME_BUNDLE_DIR, '.assembled.zip')
const RUNTIME_BUNDLE_MEMBERS = [
  'runtime/python',
  'models/silero/v5_6_ru.pt',
  'models/en_US-lessac-medium.onnx',
]

const MAX_BODY_BYTES = 256 * 1024
const MAX_SPEAK_CHARS = 20_000
const MAX_SESSION_ID_CHARS = 200
const SYNTHESIS_TIMEOUT_MS = 5 * 60 * 1000
const STARTUP_TIMEOUT_MS = 2 * 60 * 1000

/**
 * Local voices installed with the bundle. Russian voices are Silero v5_6_ru
 * (48 kHz, automatic stress and homographs); English stays on Piper Lessac.
 */
const VOICES = [
  {
    id: 'ru-kseniya',
    name: 'Kseniya',
    lang: 'ru-RU',
    gender: 'female',
    engine: 'silero',
    speaker: 'kseniya',
    default: true,
  },
  {
    id: 'ru-xenia',
    name: 'Xenia',
    lang: 'ru-RU',
    gender: 'female',
    engine: 'silero',
    speaker: 'xenia',
    default: false,
  },
  {
    id: 'ru-baya',
    name: 'Baya',
    lang: 'ru-RU',
    gender: 'female',
    engine: 'silero',
    speaker: 'baya',
    default: false,
  },
  {
    id: 'ru-aidar',
    name: 'Aidar',
    lang: 'ru-RU',
    gender: 'male',
    engine: 'silero',
    speaker: 'aidar',
    default: false,
  },
  {
    id: 'ru-eugene',
    name: 'Eugene',
    lang: 'ru-RU',
    gender: 'male',
    engine: 'silero',
    speaker: 'eugene',
    default: false,
  },
  {
    id: 'en-lessac',
    name: 'Lessac',
    lang: 'en-US',
    gender: 'female',
    engine: 'piper',
    model: 'en_US-lessac-medium.onnx',
    config: 'en_US-lessac-medium.onnx.json',
    default: true,
  },
]

const VOICE_BY_ID = new Map(VOICES.map(voice => [voice.id, voice]))

/** JSON response with no-store caching, so live voice and session facts stay fresh. */
function sendJson(res, status, payload) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}

/** One-line JSON refusal for a wrong HTTP method. */
function methodNotAllowed(res, allowed) {
  res.setHeader('allow', allowed)
  sendJson(res, 405, { code: 'method-not-allowed', message: `use ${allowed}` })
}

/**
 * Read a bounded request body. The promise resolves to null when the body is
 * over the limit; the rest of the stream is drained so the refusal is readable.
 */
async function readBoundedBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += buffer.byteLength
    if (size > MAX_BODY_BYTES) {
      req.resume()
      return null
    }
    chunks.push(buffer)
  }
  return Buffer.concat(chunks, size).toString('utf8')
}

/**
 * Validate the JSON wire shape before it reaches the speech engine.
 * Sends the matching refusal itself and resolves to undefined.
 */
async function readJsonObject(req, res) {
  const essence = String(req.headers['content-type'] ?? '').split(';', 1)[0]?.trim().toLowerCase()
  if (essence !== 'application/json') {
    sendJson(res, 415, { code: 'unsupported-media-type', message: 'content-type must be application/json' })
    return undefined
  }
  let text
  try {
    text = await readBoundedBody(req)
  } catch {
    sendJson(res, 400, { code: 'bad-request', message: 'request body is unreadable' })
    return undefined
  }
  if (text === null) {
    sendJson(res, 413, { code: 'payload-too-large', message: 'request body is too large' })
    return undefined
  }
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch {
    sendJson(res, 400, { code: 'bad-request', message: 'request body must be JSON' })
    return undefined
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    sendJson(res, 400, { code: 'bad-request', message: 'request body must be a JSON object' })
    return undefined
  }
  return parsed
}

/** Error carrying the small wire code the browser maps to localized copy. */
function codedError(code, detail) {
  const error = new Error(detail ? `${code}: ${detail}` : code)
  error.code = code
  return error
}

/** An aborted request is not a synthesis failure worth logging. */
function abortError() {
  const error = new Error('aborted')
  error.name = 'AbortError'
  return error
}

/** True when the local runtime and one voice's model files are present. */
function voiceReady(voice) {
  if (!existsSync(pythonPath())) return false
  if (voice.engine === 'silero') {
    return existsSync(SILERO_MODEL_PATH) && existsSync(SILERO_WORKER_PATH)
  }
  return existsSync(join(MODELS_DIR, voice.model))
    && existsSync(join(MODELS_DIR, voice.config))
}

/** True when the portable Windows Python and both voice models are on disk. */
function runtimeInstalled() {
  return existsSync(pythonPath())
    && existsSync(SILERO_MODEL_PATH)
    && existsSync(EN_MODEL_PATH)
    && existsSync(EN_CONFIG_PATH)
}

/**
 * Assemble the numbered GitHub-source bundle parts and verify the result
 * against the digest recorded when the payload was split.
 */
async function assembleRuntimeBundle(manifest) {
  const hash = createHash('sha256')
  let total = 0
  const chunks = Readable.from((async function* () {
    for (const part of manifest.parts) {
      for await (const chunk of createReadStream(join(RUNTIME_BUNDLE_DIR, part.file))) {
        total += chunk.byteLength
        if (total > manifest.totalBytes) throw new Error('runtime bundle is larger than expected')
        hash.update(chunk)
        yield chunk
      }
    }
  })(), { objectMode: false })
  await pipeline(chunks, createWriteStream(RUNTIME_BUNDLE_ARCHIVE))
  if (total !== manifest.totalBytes || hash.digest('hex') !== manifest.sha256) {
    throw new Error('runtime bundle failed its size or SHA-256 check')
  }
}

/** Extract only the Python runtime and the two model weights from the release archive. */
function unpackRuntimeBundle() {
  const tar = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe')
  const members = RUNTIME_BUNDLE_MEMBERS.map(member => `dsh-message-speech/${member}`)
  return new Promise((resolve, reject) => {
    const child = spawn(
      tar,
      ['-xf', RUNTIME_BUNDLE_ARCHIVE, '-C', PLUGIN_DIR, '--strip-components=1', ...members],
      { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] },
    )
    let stderr = ''
    child.stderr.on('data', chunk => {
      if (stderr.length < 16 * 1024) stderr += chunk.toString()
    })
    child.on('error', reject)
    child.on('close', code => {
      if (code === 0) resolve()
      else reject(new Error(`tar exited with code ${code}: ${stderr.trim()}`))
    })
  })
}

/** Read and validate the small integrity manifest shipped next to the bundle parts. */
function readRuntimeBundleManifest() {
  const manifest = JSON.parse(readFileSync(RUNTIME_BUNDLE_MANIFEST, 'utf8'))
  if (manifest.format !== 1 || !Array.isArray(manifest.parts) || manifest.parts.length === 0) {
    throw new Error('runtime bundle manifest is not in format 1')
  }
  if (!Number.isSafeInteger(manifest.totalBytes) || manifest.totalBytes <= 0
    || typeof manifest.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(manifest.sha256)) {
    throw new Error('runtime bundle manifest has invalid size or digest')
  }
  let total = 0
  for (const part of manifest.parts) {
    if (typeof part.file !== 'string' || !/^[a-zA-Z0-9._-]+$/.test(part.file)
      || !Number.isSafeInteger(part.bytes) || part.bytes <= 0) {
      throw new Error('runtime bundle manifest has an invalid part')
    }
    total += part.bytes
  }
  if (total !== manifest.totalBytes) throw new Error('runtime bundle part sizes do not add up')
  return manifest
}

async function restoreRuntimeBundle() {
  const manifest = readRuntimeBundleManifest()
  try {
    await assembleRuntimeBundle(manifest)
    await unpackRuntimeBundle()
    if (!runtimeInstalled()) throw new Error('runtime bundle did not provide the expected files')
  } finally {
    rmSync(RUNTIME_BUNDLE_ARCHIVE, { force: true })
  }
}

let runtimeRestore = null

/**
 * GitHub-source installs include the Windows payload as split archive parts.
 * Unpack them on the first voice request, once per installed copy. Release
 * archives and source checkouts with their own runtime are already complete.
 */
function ensureRuntime() {
  if (runtimeRestore !== null) return runtimeRestore
  if (runtimeInstalled()) return Promise.resolve(true)
  if (process.platform !== 'win32' || !existsSync(RUNTIME_BUNDLE_MANIFEST)) return Promise.resolve(false)
  runtimeRestore = restoreRuntimeBundle()
    .then(() => true)
    .catch(error => {
      console.error('[message-speech] could not unpack the bundled runtime:', error)
      return false
    })
    .finally(() => {
      runtimeRestore = null
    })
  return runtimeRestore
}

/**
 * Synthesize text with one local Piper voice. The WAV bytes come back on
 * stdout; model and config paths come from the fixed manifest above, never
 * from request input.
 */
function synthesize(text, voice, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError())
      return
    }
    const child = spawn(
      pythonPath(),
      [
        '-B',
        '-m', 'piper_tts',
        '-m', join(MODELS_DIR, voice.model),
        '-c', join(MODELS_DIR, voice.config),
        '-f', '-',
      ],
      {
        cwd: PLUGIN_DIR,
        env: {
          ...process.env,
          PYTHONIOENCODING: 'utf-8',
          PYTHONUTF8: '1',
          PYTHONDONTWRITEBYTECODE: '1',
        },
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      },
    )
    const chunks = []
    let stderr = ''
    let settled = false
    let timer
    const kill = () => {
      try {
        child.kill('SIGKILL')
      } catch {}
    }
    const finish = (error, wav) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      if (error) reject(error)
      else resolve(wav)
    }
    const onAbort = () => {
      kill()
      finish(abortError())
    }
    signal?.addEventListener('abort', onAbort, { once: true })
    timer = setTimeout(() => {
      kill()
      finish(codedError('synthesis-timeout'))
    }, SYNTHESIS_TIMEOUT_MS)
    child.on('error', (error) => {
      finish(codedError('synthesis-failed', error instanceof Error ? error.message : String(error)))
    })
    child.stdout.on('data', (chunk) => {
      chunks.push(chunk)
    })
    child.stderr.on('data', (chunk) => {
      if (stderr.length < 64 * 1024) stderr += chunk.toString()
    })
    child.on('close', (code) => {
      if (settled) return
      if (code !== 0) {
        finish(codedError('synthesis-failed', stderr.trim()))
        return
      }
      const wav = Buffer.concat(chunks)
      if (wav.length < 44 || wav.subarray(0, 4).toString('ascii') !== 'RIFF') {
        finish(codedError('synthesis-failed', stderr.trim() || 'Piper returned no WAV data'))
        return
      }
      finish(null, wav)
    })
    child.stdin.on('error', () => {})
    child.stdin.end(text, 'utf8')
  })
}

/**
 * Long-lived Silero worker. The model is loaded once and kept in memory, so
 * only the first reading pays the start-up cost. A new reading cancels the
 * worker and the next one starts a fresh process with a clean model state.
 */
function createSileroEngine() {
  let child = null
  let reader = null
  let outputDir = null
  let state = 'stopped'
  let restarting = false
  let disposed = false
  let nextId = 1
  let stderr = ''
  let startupTimer = null
  const pending = new Map()
  const readyWaiters = []

  function cleanupDir() {
    if (outputDir === null) return
    try {
      rmSync(outputDir, { recursive: true, force: true })
    } catch {}
    outputDir = null
  }

  function removeFile(path) {
    try {
      unlinkSync(path)
    } catch {}
  }

  function settleReady(error) {
    if (startupTimer !== null) {
      clearTimeout(startupTimer)
      startupTimer = null
    }
    const waiters = readyWaiters.splice(0)
    for (const waiter of waiters) {
      waiter.signal?.removeEventListener('abort', waiter.onAbort)
      clearTimeout(waiter.timer)
      if (error) waiter.reject(error)
      else waiter.resolve()
    }
  }

  function failPending(error) {
    for (const [id, job] of pending) {
      pending.delete(id)
      clearTimeout(job.timer)
      job.signal?.removeEventListener('abort', job.onAbort)
      job.reject(error)
    }
  }

  function finishProcess(current, error) {
    if (child !== current) return
    child = null
    const wasRestarting = restarting
    restarting = false
    try {
      reader?.close()
    } catch {}
    reader = null
    if (!disposed) {
      const detail = stderr.trim()
      const failure = error || codedError(
        'synthesis-failed',
        detail || 'the Silero speech process stopped unexpectedly',
      )
      failPending(failure)
      state = 'stopped'
      cleanupDir()
      if (wasRestarting && readyWaiters.length > 0) {
        // A cancelled reading recycles the worker; calls already waiting for
        // the next voice keep their place and receive the fresh worker.
        start()
        return
      }
      if (!wasRestarting) settleReady(failure)
      return
    }
    cleanupDir()
  }

  function start() {
    if (disposed) {
      settleReady(codedError('engine-unavailable', 'speech engine was disposed'))
      return
    }
    if (child !== null) return
    stderr = ''
    outputDir = mkdtempSync(join(tmpdir(), 'dsh-message-speech-'))
    const current = spawn(
      pythonPath(),
      ['-B', SILERO_WORKER_PATH, '--model', SILERO_MODEL_PATH, '--out-dir', outputDir],
      {
        cwd: PLUGIN_DIR,
        env: {
          ...process.env,
          PYTHONIOENCODING: 'utf-8',
          PYTHONUTF8: '1',
          PYTHONDONTWRITEBYTECODE: '1',
        },
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      },
    )
    child = current
    state = 'starting'
    current.stdin.on('error', () => {})
    current.stderr.on('data', (chunk) => {
      if (stderr.length < 64 * 1024) stderr += chunk.toString()
    })
    reader = createInterface({ input: current.stdout })
    reader.on('line', (line) => {
      if (child !== current) return
      let message
      try {
        message = JSON.parse(line)
      } catch {
        console.error('[message-speech] silero worker wrote unexpected output:', line.slice(0, 300))
        return
      }
      if (message.ready === true) {
        if (state === 'starting') {
          state = 'ready'
          settleReady(null)
        }
        return
      }
      const id = message.id
      if (typeof id !== 'number') return
      const job = pending.get(id)
      if (job === undefined) {
        if (typeof message.path === 'string') removeFile(message.path)
        return
      }
      pending.delete(id)
      clearTimeout(job.timer)
      job.signal?.removeEventListener('abort', job.onAbort)
      if (message.ok !== true) {
        job.reject(codedError('synthesis-failed', typeof message.error === 'string' ? message.error : ''))
        return
      }
      try {
        const wav = readFileSync(message.path)
        removeFile(message.path)
        job.resolve(wav)
      } catch (error) {
        removeFile(message.path)
        job.reject(codedError('synthesis-failed', error instanceof Error ? error.message : String(error)))
      }
    })
    current.on('error', (error) => {
      if (child !== current) return
      finishProcess(current, codedError(
        'synthesis-failed',
        error instanceof Error ? error.message : String(error),
      ))
    })
    current.on('close', (code, signal) => {
      if (child !== current) return
      finishProcess(current, disposed ? undefined : codedError(
        'synthesis-failed',
        `the Silero speech process stopped (${signal ?? code ?? 'unknown'})`,
      ))
    })
    startupTimer = setTimeout(() => {
      startupTimer = null
      if (child !== current) return
      try {
        current.kill('SIGKILL')
      } catch {}
      finishProcess(current, codedError('synthesis-timeout', 'the Silero voice did not start in time'))
    }, STARTUP_TIMEOUT_MS)
  }

  function whenReady(signal) {
    if (disposed) return Promise.reject(codedError('engine-unavailable', 'speech engine was disposed'))
    if (state === 'ready') return Promise.resolve()
    if (signal?.aborted) return Promise.reject(abortError())
    return new Promise((resolve, reject) => {
      const waiter = { resolve, reject, signal: signal ?? null }
      waiter.onAbort = () => {
        const index = readyWaiters.indexOf(waiter)
        if (index >= 0) readyWaiters.splice(index, 1)
        clearTimeout(waiter.timer)
        reject(abortError())
      }
      waiter.timer = setTimeout(() => {
        waiter.onAbort()
        reject(codedError('synthesis-timeout', 'the Silero voice did not start in time'))
      }, STARTUP_TIMEOUT_MS)
      signal?.addEventListener('abort', waiter.onAbort, { once: true })
      readyWaiters.push(waiter)
      start()
    })
  }

  function cancel(id, error, restart) {
    const job = pending.get(id)
    if (job === undefined) return
    pending.delete(id)
    clearTimeout(job.timer)
    job.signal?.removeEventListener('abort', job.onAbort)
    job.reject(error)
    if (restart && child !== null) {
      // Silero cannot interrupt a running synthesis; recycle the worker.
      state = 'stopping'
      restarting = true
      try {
        child.kill('SIGKILL')
      } catch {}
    }
  }

  function send(text, voice, signal) {
    if (state !== 'ready' || child === null) {
      return Promise.reject(codedError('synthesis-failed', 'the Silero voice is not ready'))
    }
    if (signal?.aborted) return Promise.reject(abortError())
    const id = nextId
    nextId += 1
    return new Promise((resolve, reject) => {
      const job = { resolve, reject, signal: signal ?? null }
      job.timer = setTimeout(() => {
        cancel(id, codedError('synthesis-timeout'), true)
      }, SYNTHESIS_TIMEOUT_MS)
      job.onAbort = () => {
        cancel(id, abortError(), true)
      }
      signal?.addEventListener('abort', job.onAbort, { once: true })
      pending.set(id, job)
      child.stdin.write(`${JSON.stringify({ id, speaker: voice.speaker, text })}\n`)
    })
  }

  return {
    /** Begin loading the model in the background; a failure is retried on need. */
    warm() {
      if (disposed || state !== 'stopped') return
      start()
    },
    async synthesize(text, voice, signal) {
      await whenReady(signal)
      return send(text, voice, signal)
    },
    dispose() {
      if (disposed) return
      disposed = true
      const dying = child
      child = null
      state = 'stopped'
      settleReady(codedError('engine-unavailable', 'speech engine was disposed'))
      failPending(codedError('engine-unavailable', 'speech engine was disposed'))
      if (dying !== null) {
        try {
          dying.kill('SIGKILL')
        } catch {}
      }
      try {
        reader?.close()
      } catch {}
      reader = null
      cleanupDir()
    },
  }
}

/** Text blocks of one durable message, joined for reading. */
function textOfContent(content) {
  if (!Array.isArray(content)) return ''
  const parts = []
  for (const block of content) {
    if (block !== null && typeof block === 'object' && block.type === 'text' && typeof block.text === 'string') {
      parts.push(block.text)
    }
  }
  return parts.join('\n\n')
}

/**
 * Latest assistant message that carries visible text. Tool-only and empty
 * assistant messages are skipped; the caller gets the most recent readable reply.
 */
function latestAssistantReply(events) {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index]
    if (event?.type !== 'assistant/message') continue
    const message = event.data?.message
    const text = textOfContent(message?.content)
    if (text.trim() !== '') return text
  }
  return ''
}

/** Register the routes behind the same connection trust fence open-in-app uses. */
export function apply(ctx) {
  /** Authentication and source checks are enforced by WebServer route admission
   * (0.2.2-rc.2+); these routes keep the default auth: 'required'. */
  const rejected = () => false
  const silero = createSileroEngine()
  ctx.effect(() => () => silero.dispose(), 'message-speech: Silero worker')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    auth: 'required',
    path: VOICES_PATH,
    handler: async (req, res) => {
      if (rejected(req, res)) return
      if (req.method !== 'GET') {
        methodNotAllowed(res, 'GET')
        return
      }
      await ensureRuntime()
      const ready = VOICES.filter(voiceReady)
      if (ready.length === 0) {
        sendJson(res, 503, {
          code: 'engine-unavailable',
          message: 'No local voices are installed.',
        })
        return
      }
      if (ready.some(voice => voice.engine === 'silero')) silero.warm()
      sendJson(res, 200, {
        voices: ready.map(voice => ({
          id: voice.id,
          name: voice.name,
          lang: voice.lang,
          gender: voice.gender,
          default: voice.default,
        })),
      })
    },
  }), `message-speech: GET ${VOICES_PATH}`)

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    auth: 'required',
    path: SPEAK_PATH,
    handler: async (req, res) => {
      if (rejected(req, res)) return
      if (req.method !== 'POST') {
        methodNotAllowed(res, 'POST')
        return
      }
      const body = await readJsonObject(req, res)
      if (body === undefined) return
      const text = typeof body.text === 'string' ? body.text.trim() : ''
      if (text === '') {
        sendJson(res, 400, { code: 'empty-text', message: 'text must be a non-empty string' })
        return
      }
      if (text.length > MAX_SPEAK_CHARS) {
        sendJson(res, 413, { code: 'text-too-long', message: `text must be at most ${MAX_SPEAK_CHARS} characters` })
        return
      }
      const voice = typeof body.voice === 'string' ? VOICE_BY_ID.get(body.voice) : undefined
      if (voice === undefined) {
        sendJson(res, 400, { code: 'unknown-voice', message: 'unknown voice' })
        return
      }
      await ensureRuntime()
      if (!voiceReady(voice)) {
        sendJson(res, 503, { code: 'engine-unavailable', message: `voice ${voice.id} is not installed` })
        return
      }

      const controller = new AbortController()
      const abort = () => {
        if (!res.writableEnded) controller.abort()
      }
      req.on('aborted', abort)
      res.on('close', abort)
      try {
        const wav = voice.engine === 'silero'
          ? await silero.synthesize(text, voice, controller.signal)
          : await synthesize(text, voice, controller.signal)
        if (controller.signal.aborted || res.destroyed || res.writableEnded) return
        res.statusCode = 200
        res.setHeader('content-type', 'audio/wav')
        res.setHeader('content-length', String(wav.byteLength))
        res.setHeader('cache-control', 'no-store')
        res.end(wav)
      } catch (error) {
        if (controller.signal.aborted) return
        console.error('[message-speech] speech synthesis failed:', error)
        if (res.destroyed || res.writableEnded) return
        sendJson(res, 500, {
          code: 'synthesis-failed',
          message: 'The local speech engine could not synthesize this text.',
        })
      } finally {
        req.off('aborted', abort)
        res.off('close', abort)
      }
    },
  }), `message-speech: POST ${SPEAK_PATH}`)

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    auth: 'required',
    path: LAST_REPLY_PATH,
    handler: async (req, res) => {
      if (rejected(req, res)) return
      if (req.method !== 'POST') {
        methodNotAllowed(res, 'POST')
        return
      }
      const body = await readJsonObject(req, res)
      if (body === undefined) return
      const sessionId = typeof body.sessionId === 'string' ? body.sessionId : ''
      if (sessionId === '' || sessionId.length > MAX_SESSION_ID_CHARS) {
        sendJson(res, 400, { code: 'bad-session', message: 'sessionId must be a non-empty string' })
        return
      }
      try {
        const snapshot = await ctx.sessionQuery.readSession(sessionId)
        const text = latestAssistantReply(snapshot.events)
        if (text === '') {
          sendJson(res, 404, { code: 'no-reply', message: 'this session has no readable assistant reply yet' })
          return
        }
        sendJson(res, 200, { text })
      } catch (error) {
        console.error('[message-speech] could not read the session:', error)
        sendJson(res, 404, { code: 'session-unavailable', message: 'the session could not be read' })
      }
    },
  }), `message-speech: POST ${LAST_REPLY_PATH}`)
}
