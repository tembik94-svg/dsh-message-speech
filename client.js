window.__ModuleLoader__.load({
  id: 'dsh-message-speech',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useSyncExternalStore } = React

    const NS = 'messageSpeech'
    const STORAGE_KEY = 'dsh.message-speech.preferences.v2'
    const VOICES_ROUTE = 'message-speech/voices'
    const SPEAK_ROUTE = 'message-speech/speak'
    const LAST_REPLY_ROUTE = 'message-speech/last-reply'
    const MAX_SPEAK_CHARS = 20000
    const MIN_SPEED = 0.5
    const MAX_SPEED = 2
    const DEFAULT_SPEED = 1
    const DEFAULT_VOLUME = 0.8

    const en = {
      'panel.title': 'Speech',
      'panel.subtitle': 'Natural voices',
      'panel.aria': 'Speech controls',
      'panel.collapse': 'Collapse speech controls',
      'panel.expand': 'Expand speech controls',
      'player.section': 'Playback',
      'status.idle': 'Ready',
      'status.preparing': 'Preparing…',
      'status.speaking': 'Speaking…',
      'seek.label': 'Playback position',
      'seek.valuetext': '{position} of {duration}',
      'stop': 'Stop',
      'dismiss': 'Dismiss',
      'footer.error': 'Error',
      'voice.label': 'Voice',
      'voice.loading': 'Loading voices…',
      'voice.empty': 'No voices available',
      'voice.unavailable': 'Could not load the voices.',
      'voice.retry': 'Retry',
      'voice.nextReadingHint': 'Voice changes apply to the next reading.',
      'levels.section': 'Speed and volume',
      'rate.label': 'Speed',
      'volume.label': 'Volume',
      'gender.female': 'female',
      'gender.male': 'male',
      'action.speakMessage': 'Read message aloud',
      'action.speakLast': 'Read the latest reply aloud',
      'action.speakLastTitled': 'Read the latest reply aloud: {title}',
      'action.stop': 'Stop reading',
      'error.noVoices': 'No local voices are available.',
      'error.noText': 'There is no readable text to speak.',
      'error.noReply': 'This session has no reply to read yet.',
      'error.sessionUnavailable': "Could not load the session's latest reply.",
      'error.synthFailed': 'Could not synthesize speech.',
      'error.playbackFailed': 'Could not play the audio.',
      'error.tooLong': 'This message is too long to read aloud (limit 20,000 characters).',
      'error.unknown': 'Speech failed.',
    }

    const ru = {
      'panel.title': 'Озвучка',
      'panel.subtitle': 'Естественные голоса',
      'panel.aria': 'Управление озвучкой',
      'panel.collapse': 'Свернуть панель озвучки',
      'panel.expand': 'Развернуть панель озвучки',
      'player.section': 'Воспроизведение',
      'status.idle': 'Готово',
      'status.preparing': 'Подготовка…',
      'status.speaking': 'Читаю…',
      'seek.label': 'Позиция воспроизведения',
      'seek.valuetext': '{position} из {duration}',
      'stop': 'Стоп',
      'dismiss': 'Закрыть',
      'footer.error': 'Ошибка',
      'voice.label': 'Голос',
      'voice.loading': 'Загрузка голосов…',
      'voice.empty': 'Нет доступных голосов',
      'voice.unavailable': 'Не удалось загрузить голоса.',
      'voice.retry': 'Повторить',
      'voice.nextReadingHint': 'Голос применяется со следующей озвучки.',
      'levels.section': 'Скорость и громкость',
      'rate.label': 'Скорость',
      'volume.label': 'Громкость',
      'gender.female': 'женский',
      'gender.male': 'мужской',
      'action.speakMessage': 'Озвучить сообщение',
      'action.speakLast': 'Озвучить последнее сообщение',
      'action.speakLastTitled': 'Озвучить последнее сообщение: {title}',
      'action.stop': 'Остановить озвучку',
      'error.noVoices': 'Нет доступных локальных голосов.',
      'error.noText': 'Нет текста для озвучки.',
      'error.noReply': 'В этой сессии пока нет ответа для озвучки.',
      'error.sessionUnavailable': 'Не удалось получить последнее сообщение сессии.',
      'error.synthFailed': 'Не удалось синтезировать речь.',
      'error.playbackFailed': 'Не удалось воспроизвести аудио.',
      'error.tooLong': 'Сообщение слишком длинное для озвучки (лимит 20 000 символов).',
      'error.unknown': 'Не удалось озвучить сообщение.',
    }

    const ERROR_KEYS = {
      'no-voices': 'error.noVoices',
      'no-text': 'error.noText',
      'no-reply': 'error.noReply',
      'session-unavailable': 'error.sessionUnavailable',
      'synth-failed': 'error.synthFailed',
      'playback-failed': 'error.playbackFailed',
      'too-long': 'error.tooLong',
      unknown: 'error.unknown',
    }

    const CSS = `
      /* The footer action stack is a row by default. The slot's own anchor and
         each entry anchor are display:contents, so address the real flex
         container through the stable slot anchor ahead of our card. Turning it
         into a column keeps every footer action full-width instead of letting
         the chips squeeze each other. The collapsed rail keeps its host row. */
      div:has(> div[data-slot="sidebar.footer.action"] > div[data-slot-item] > .msp-footer:not(.is-rail)) {
        flex-direction: column; align-items: stretch; gap: 6px;
      }
      .msp-footer { grid-column: 1 / -1; width: 100%; min-width: 0; }
      .msp-footer.is-rail { width: auto; }
      .msp-footerChip {
        display: flex; align-items: center; justify-content: center; width: 36px; height: 36px;
        padding: 0; border: 1px solid transparent; border-radius: 8px; background: transparent;
        color: var(--dsw-alias-label-primary); font: inherit; cursor: pointer;
        transition: background-color .12s ease, border-color .12s ease;
      }
      .msp-footerChip:hover { background: var(--dsw-alias-bg-layer-2); }
      .msp-footerChip:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
      .msp-footerGlyph { flex: none; width: 15px; height: 15px; color: var(--dsw-alias-label-secondary); }

      /* Wide footer card: one quiet block like the spending card: a small
         icon, a title/value header, a single detail line and a chevron. */
      .msp-footCard {
        box-sizing: border-box; width: 100%; margin: 2px 0 4px;
        border: none; border-radius: 10px;
        background: color-mix(in srgb, currentColor 4%, transparent); color: inherit;
        transition: background-color 120ms ease;
      }
      .msp-footCard:hover { background: var(--dsw-alias-interactive-bg-hover); }
      .msp-footMain {
        appearance: none; box-sizing: border-box; display: flex; align-items: center; gap: 8px;
        width: 100%; padding: 8px 10px; border: none; border-radius: 10px; background: transparent;
        color: inherit; font: inherit; text-align: left; cursor: pointer;
      }
      .msp-footMain:focus-visible { outline: none; box-shadow: 0 0 0 2px color-mix(in srgb, currentColor 45%, transparent); }
      .msp-footIcon { flex: none; width: 14px; height: 14px; opacity: .55; }
      .msp-footBody { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
      .msp-footHead { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
      .msp-footTitle { font-size: 11px; opacity: .6; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .msp-footValue { font-size: 14px; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
      .msp-footValue[data-error] { color: var(--dsw-alias-state-error-primary); }
      .msp-footLine {
        font-size: 10.5px; opacity: .55; font-variant-numeric: tabular-nums;
        overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
      }
      .msp-footLine[data-error] { color: var(--dsw-alias-state-error-primary); opacity: 1; }
      .msp-footChevron { flex: none; opacity: .4; }
      .msp-dot { flex: none; width: 6px; height: 6px; border-radius: 50%; background: var(--dsw-alias-brand-primary); }
      .msp-sr {
        position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
        overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0;
      }
      .msp-turn { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; padding: 2px 0 6px; }
      .msp-turnBtn {
        display: inline-flex; align-items: center; gap: 6px; border: 0; border-radius: 7px;
        padding: 3px 7px; background: transparent; color: var(--dsw-alias-label-secondary);
        font: inherit; font-size: 11px; cursor: pointer;
      }
      .msp-turnBtn:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
      .msp-turnBtn[data-active] { color: var(--dsw-alias-brand-primary); }
      .msp-turnBtn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }

      .msp-leading {
        display: inline-flex; align-items: center; justify-content: center;
        width: 20px; height: 20px; margin: 0 -2px; padding: 0; border: none;
        border-radius: var(--dsw-radius-xs, 4px); background: transparent;
        color: var(--dsw-alias-label-secondary); cursor: pointer;
      }
      .msp-leading svg { width: 14px; height: 14px; }
      @media (hover: hover) {
        .msp-leading:hover { background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-2)); color: var(--dsw-alias-label-primary); }
      }
      .msp-leading[data-active] { color: var(--dsw-alias-brand-primary); }
      .msp-leading:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: -2px; }
      /* The row gives this cell to one marker at a time. When the shipped
         scheduled-task clock is present, keep that glyph readable and leave
         reading in the session menu instead of squeezing two glyphs into 16px. */
      [data-session-schedule-mark] ~ .msp-leading { display: none; }

      .msp-panel {
        position: absolute; left: 16px; bottom: 140px; z-index: 1;
        display: flex; flex-direction: column; width: min(420px, calc(100vw - 32px));
        max-height: min(78vh, 620px); box-sizing: border-box; overflow: hidden;
        border: 1px solid var(--dsw-alias-border-l1); border-radius: 14px;
        background: var(--dsw-alias-bg-overlay); color: var(--dsw-alias-label-primary);
        box-shadow: 0 18px 48px rgba(0, 0, 0, .28); font-size: 13px; line-height: 1.35;
        pointer-events: auto;
      }
      .msp-head { display: flex; align-items: flex-start; gap: 8px; padding: 14px 14px 8px; }
      .msp-head-text { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1 1 auto; }
      .msp-head-title { font-size: 14px; font-weight: 600; }
      .msp-head-sub { font-size: 11px; color: var(--dsw-alias-label-secondary); }
      .msp-close {
        flex: none; width: 26px; height: 26px; border: 0; border-radius: 7px;
        background: transparent; color: var(--dsw-alias-label-secondary);
        font: inherit; font-size: 16px; line-height: 1; cursor: pointer;
      }
      .msp-close:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
      .msp-close:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
      .msp-body { overflow: auto; padding: 0 14px 12px; display: flex; flex-direction: column; gap: 14px; }
      .msp-section { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
      .msp-section-title { font-size: 10px; letter-spacing: .04em; text-transform: uppercase; color: var(--dsw-alias-label-secondary); }

      .msp-player { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
      .msp-player-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; min-width: 0; }
      .msp-player-hero { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
      .msp-player-time {
        font-size: 26px; font-weight: 650; letter-spacing: -.01em; line-height: 1.1;
        font-variant-numeric: tabular-nums;
      }
      .msp-player-meta {
        display: flex; align-items: baseline; flex-wrap: wrap; gap: 2px 8px;
        min-width: 0; font-size: 11px; color: var(--dsw-alias-label-secondary);
      }
      .msp-status { min-width: 0; font-size: 11px; line-height: 1.35; color: var(--dsw-alias-label-secondary); }
      .msp-status[data-error] { color: var(--dsw-alias-state-error-primary); }
      .msp-player-total { color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; white-space: nowrap; }
      .msp-playerBtn {
        flex: none; height: 24px; padding: 0 8px; border: 1px solid var(--dsw-alias-border-l1);
        border-radius: 7px; background: transparent; color: var(--dsw-alias-label-primary);
        font: inherit; font-size: 11px; cursor: pointer; white-space: nowrap;
      }
      .msp-playerBtn:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); }
      .msp-playerBtn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
      .msp-playerBtn:disabled { opacity: .45; cursor: default; }

      .msp-seek, .msp-range {
        -webkit-appearance: none; appearance: none; width: 100%; height: 18px; margin: 0;
        background: transparent; cursor: pointer;
      }
      .msp-seek::-webkit-slider-runnable-track, .msp-range::-webkit-slider-runnable-track {
        height: 4px; border-radius: 999px;
        background: linear-gradient(
          to right,
          var(--dsw-alias-brand-primary) 0,
          var(--dsw-alias-brand-primary) var(--msp-progress, 0%),
          var(--dsw-alias-border-l1) var(--msp-progress, 0%),
          var(--dsw-alias-border-l1) 100%
        );
      }
      .msp-seek::-webkit-slider-thumb, .msp-range::-webkit-slider-thumb {
        -webkit-appearance: none; width: 12px; height: 12px; margin-top: -4px;
        border-radius: 50%; border: 2px solid var(--dsw-alias-bg-overlay);
        background: var(--dsw-alias-brand-primary); box-sizing: border-box;
      }
      .msp-seek:focus-visible, .msp-range:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
      .msp-seek:disabled, .msp-range:disabled { opacity: .5; cursor: default; }

      .msp-field { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
      .msp-fieldHead {
        display: flex; align-items: baseline; justify-content: space-between; gap: 8px;
        color: var(--dsw-alias-label-secondary); font-size: 11px;
      }
      .msp-value { color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; white-space: nowrap; }
      .msp-select {
        width: 100%; height: 30px; padding: 0 8px; box-sizing: border-box;
        border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px;
        background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary);
        font: inherit; font-size: 12px; outline: none;
      }
      .msp-select:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
      .msp-select:disabled { opacity: .55; }
      .msp-warning {
        display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px;
        color: var(--dsw-alias-state-warn-primary); font-size: 11px; line-height: 1.3;
      }
      .msp-link {
        border: none; background: transparent; padding: 0; color: var(--dsw-alias-brand-primary);
        font: inherit; font-size: 11px; text-decoration: underline; cursor: pointer;
      }
      .msp-link:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; border-radius: 3px; }
      .msp-hint { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.3; }

      .msp-chevron { flex: none; }
    `

    function clamp(value, min, max) {
      return Math.min(max, Math.max(min, value))
    }

    function baseLanguage(language) {
      const value = String(language || '').toLowerCase()
      if (value === '') return 'und'
      return value.split(/[-_]/)[0] || 'und'
    }

    function compareText(a, b, locale) {
      try {
        return String(a).localeCompare(String(b), locale)
      } catch {
        return String(a).localeCompare(String(b))
      }
    }

    function formatSpeed(value, locale) {
      try {
        return `${new Intl.NumberFormat(locale || 'en', { maximumFractionDigits: 2 }).format(value)}×`
      } catch {
        return `${value}×`
      }
    }

    function formatSpeedBadge(value, locale) {
      try {
        return `×${new Intl.NumberFormat(locale || 'en', { maximumFractionDigits: 2 }).format(value)}`
      } catch {
        return `×${value}`
      }
    }

    function formatTime(seconds) {
      let total = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0
      const hours = Math.floor(total / 3600)
      total %= 3600
      const minutes = Math.floor(total / 60)
      const secs = total % 60
      if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
      return `${minutes}:${String(secs).padStart(2, '0')}`
    }

    function routeUrl(route) {
      try {
        return new URL(route, document.baseURI).href
      } catch {
        return route
      }
    }

    const languageLabelCache = new Map()
    function languageLabel(code, locale) {
      const key = `${locale}|${code}`
      if (languageLabelCache.has(key)) return languageLabelCache.get(key)
      let label = code
      try {
        if (typeof Intl === 'object' && typeof Intl.DisplayNames === 'function') {
          const names = new Intl.DisplayNames([locale || 'en'], { type: 'language' })
          const resolved = names.of(code)
          if (typeof resolved === 'string' && resolved !== '') label = resolved
        }
      } catch {}
      languageLabelCache.set(key, label)
      return label
    }

    function cleanForSpeech(raw) {
      if (typeof raw !== 'string' || raw === '') return ''
      let text = raw.replace(/\r\n?/g, '\n')
      text = text.replace(/```[\s\S]*?(?:```|$)/g, ' ')
      text = text.replace(/~~~[\s\S]*?(?:~~~|$)/g, ' ')
      text = text.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
      text = text.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      text = text.replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1')
      text = text.replace(/^\s{0,3}\[[^\]]+\]:\s+\S+.*$/gm, ' ')
      text = text.replace(/`([^`\n]+)`/g, '$1')
      text = text.replace(/<((?:https?:\/\/|mailto:)[^>]+)>/g, ' ')
      text = text.replace(/https?:\/\/[^\s)]+/g, ' ')
      text = text.replace(/<\/?[a-zA-Z][^>]*>/g, ' ')
      text = text.replace(/^#{1,6}\s+/gm, '')
      text = text.replace(/^>\s?/gm, '')
      text = text.replace(/^\s*(?:[-*+]|\d+[.)])\s+/gm, '')
      text = text.replace(/^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/gm, ' ')
      text = text.replace(/^\s*[-*_]{3,}\s*$/gm, ' ')
      text = text.replace(/\*\*([^*\n]+)\*\*/g, '$1')
      text = text.replace(/__([^_\n]+)__/g, '$1')
      text = text.replace(/~~([^~\n]+)~~/g, '$1')
      text = text.replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s.,!?;:)]|$)/g, '$1$2')
      text = text.replace(/(^|[\s(])_([^_\n]+)_(?=[\s.,!?;:)]|$)/g, '$1$2')
      text = text.replace(/\|/g, ' ')
      text = text.replace(/\s+/g, ' ').trim()
      return text
    }

    function assistantBlocksText(blocks) {
      if (!Array.isArray(blocks)) return ''
      const parts = []
      for (const block of blocks) {
        if (block && block.kind === 'text' && typeof block.text === 'string') parts.push(block.text)
      }
      return parts.join('\n\n')
    }

    const messageTextBySnapshot = new WeakMap()

    function buildMessageTextIndex(snapshot) {
      const fromAssistant = new Map()
      const fromTail = new Map()
      try {
        for (const node of snapshot.nodes.values()) {
          if (!node) continue
          if (node.kind === 'turn-tail') {
            const closing = node.data?.closing
            const messageId = closing?.finalNode?.messageId
            if (typeof messageId === 'string') {
              const text = assistantBlocksText(closing.blocks)
              if (text !== '') fromTail.set(messageId, text)
            }
          } else if (node.kind === 'assistant-step') {
            const data = node.data
            if (!data) continue
            const messageId = data.finalNode?.messageId ?? data.messageId
            if (typeof messageId === 'string') {
              const blocks = Array.isArray(data.finalNode?.blocks) ? data.finalNode.blocks : data.blocks
              const text = assistantBlocksText(blocks)
              if (text !== '') fromAssistant.set(messageId, text)
            }
          }
        }
      } catch {}
      for (const [messageId, text] of fromAssistant) {
        if (!fromTail.has(messageId)) fromTail.set(messageId, text)
      }
      return fromTail
    }

    function assistantMessageText(snapshot, messageId) {
      if (!snapshot || !snapshot.nodes || typeof snapshot.nodes.values !== 'function') return ''
      let index = messageTextBySnapshot.get(snapshot)
      if (index === undefined) {
        index = buildMessageTextIndex(snapshot)
        messageTextBySnapshot.set(snapshot, index)
      }
      const text = index.get(messageId)
      return typeof text === 'string' ? text : ''
    }

    const turnMessageBySnapshot = new WeakMap()

    function assistantTurnMessageId(snapshot, turnNumber) {
      if (!snapshot || !snapshot.nodes || typeof snapshot.nodes.values !== 'function') return ''
      let byTurn = turnMessageBySnapshot.get(snapshot)
      if (byTurn === undefined) {
        byTurn = new Map()
        try {
          for (const node of snapshot.nodes.values()) {
            if (node?.kind !== 'turn-tail') continue
            const turn = node.data?.turn
            if (typeof turn === 'number') {
              byTurn.set(turn, node.data?.closing?.finalNode?.messageId ?? '')
            }
          }
        } catch {}
        turnMessageBySnapshot.set(snapshot, byTurn)
      }
      const messageId = byTurn.get(turnNumber)
      return typeof messageId === 'string' ? messageId : ''
    }

    function readPrefs() {
      const defaults = { voiceId: '', speed: DEFAULT_SPEED, volume: DEFAULT_VOLUME, collapsed: false }
      let raw = null
      try {
        raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
      } catch {
        raw = null
      }
      if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return defaults
      const speed = Number(raw.speed)
      const volume = Number(raw.volume)
      return {
        voiceId: typeof raw.voiceId === 'string' ? raw.voiceId : '',
        speed: Number.isFinite(speed) ? clamp(speed, MIN_SPEED, MAX_SPEED) : defaults.speed,
        volume: Number.isFinite(volume) ? clamp(volume, 0, 1) : defaults.volume,
        collapsed: typeof raw.collapsed === 'boolean' ? raw.collapsed : defaults.collapsed,
      }
    }

    let state = {
      voiceId: '',
      speed: DEFAULT_SPEED,
      volume: DEFAULT_VOLUME,
      collapsed: false,
      uiLocale: 'en',
      voices: [],
      voicesStatus: 'idle',
      activeKey: null,
      phase: 'idle',
      error: null,
      position: 0,
      duration: 0,
    }
    const listeners = new Set()
    let voicesRequest = null
    let currentJob = null
    let audioElement = null
    let currentAudioUrl = null
    let persistTimer = null
    let disposed = false

    function subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    }

    function setState(patch) {
      state = { ...state, ...patch }
      for (const listener of Array.from(listeners)) {
        try {
          listener()
        } catch (error) {
          console.error('[message-speech] UI subscriber failed:', error)
        }
      }
    }

    function useSpeechState(selector) {
      return useSyncExternalStore(
        subscribe,
        () => selector(state),
        () => selector(state),
      )
    }

    // The sidebar footer chip measures the footer action stack and publishes the
    // panel's bottom offset. The panel therefore sits above the speech chip and
    // the shipped Usage and cost chip without reading any host DOM.
    let footerBottom = 140
    const footerBottomListeners = new Set()

    function subscribeFooterBottom(listener) {
      footerBottomListeners.add(listener)
      return () => {
        footerBottomListeners.delete(listener)
      }
    }

    function setFooterBottom(value) {
      if (!Number.isFinite(value)) return
      const next = Math.max(0, Math.round(value))
      if (next === footerBottom) return
      footerBottom = next
      for (const listener of Array.from(footerBottomListeners)) {
        try {
          listener()
        } catch (error) {
          console.error('[message-speech] footer subscriber failed:', error)
        }
      }
    }

    function useFooterBottom() {
      return useSyncExternalStore(
        subscribeFooterBottom,
        () => footerBottom,
        () => footerBottom,
      )
    }

    function writePrefs() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
          voiceId: state.voiceId,
          speed: state.speed,
          volume: state.volume,
          collapsed: state.collapsed,
        }))
      } catch {}
    }

    function schedulePersist() {
      if (persistTimer !== null) return
      persistTimer = setTimeout(() => {
        persistTimer = null
        writePrefs()
      }, 200)
    }

    function flushPersist() {
      if (persistTimer !== null) {
        clearTimeout(persistTimer)
        persistTimer = null
      }
      writePrefs()
    }

    function preferredLanguagesFor(locale) {
      const codes = []
      const add = (tag) => {
        const base = baseLanguage(tag)
        if (base !== '' && base !== 'und' && !codes.includes(base)) codes.push(base)
      }
      try {
        add(navigator.language)
      } catch {}
      add(locale)
      return codes
    }

    function defaultVoice(snapshot) {
      const voices = snapshot.voices
      if (voices.length === 0) return null
      for (const code of preferredLanguagesFor(snapshot.uiLocale)) {
        const matches = voices.filter(voice => baseLanguage(voice.lang) === code)
        if (matches.length > 0) return matches.find(voice => voice.default) || matches[0]
      }
      return voices.find(voice => voice.default) || voices[0]
    }

    function effectiveVoice(snapshot) {
      if (snapshot.voiceId !== '') {
        const selected = snapshot.voices.find(voice => voice.id === snapshot.voiceId)
        if (selected) return selected
      }
      return defaultVoice(snapshot)
    }

    function buildVoiceGroups(voices, locale) {
      const groups = new Map()
      for (const voice of voices) {
        const key = baseLanguage(voice.lang)
        let group = groups.get(key)
        if (!group) {
          group = { key, voices: [] }
          groups.set(key, group)
        }
        group.voices.push(voice)
      }
      const preferred = preferredLanguagesFor(locale)
      const sorted = Array.from(groups.values()).sort((a, b) => {
        const ar = preferred.indexOf(a.key)
        const br = preferred.indexOf(b.key)
        const aRank = ar === -1 ? preferred.length : ar
        const bRank = br === -1 ? preferred.length : br
        if (aRank !== bRank) return aRank - bRank
        return compareText(languageLabel(a.key, locale), languageLabel(b.key, locale), locale)
      })
      for (const group of sorted) {
        group.voices.sort((a, b) => {
          if (Boolean(a.default) !== Boolean(b.default)) return a.default ? -1 : 1
          return compareText(a.name, b.name, locale)
        })
      }
      return sorted.map(group => ({
        key: group.key,
        label: languageLabel(group.key, locale),
        voices: group.voices,
      }))
    }

    function codedError(code) {
      const error = new Error(code)
      error.code = code
      return error
    }

    function isAbortError(error) {
      return error !== null && typeof error === 'object' && error.name === 'AbortError'
    }

    function voicesFromPayload(payload) {
      const list = Array.isArray(payload?.voices) ? payload.voices : []
      const voices = []
      for (const voice of list) {
        if (!voice || typeof voice.id !== 'string' || typeof voice.name !== 'string') continue
        voices.push({
          id: voice.id,
          name: voice.name,
          lang: typeof voice.lang === 'string' ? voice.lang : 'und',
          gender: typeof voice.gender === 'string' ? voice.gender : null,
          default: voice.default === true,
        })
      }
      return voices
    }

    function loadVoices(force) {
      if (voicesRequest) return voicesRequest
      if (!force && state.voicesStatus === 'ready') return Promise.resolve(state.voices)
      setState({ voicesStatus: 'loading' })
      voicesRequest = (async () => {
        try {
          const response = await fetch(routeUrl(VOICES_ROUTE), {
            credentials: 'same-origin',
            headers: { accept: 'application/json' },
          })
          if (!response.ok) throw new Error(`voice list HTTP ${response.status}`)
          const payload = await response.json()
          const voices = voicesFromPayload(payload)
          if (voices.length === 0) throw new Error('voice list is empty')
          if (!disposed) setState({ voices, voicesStatus: 'ready' })
          return voices
        } catch (error) {
          console.error('[message-speech] voices failed to load:', error)
          if (!disposed) setState({ voicesStatus: 'error' })
          return state.voices
        } finally {
          voicesRequest = null
        }
      })()
      return voicesRequest
    }

    function ensureAudioElement() {
      if (audioElement === null) {
        audioElement = new window.Audio()
        audioElement.preload = 'auto'
        try {
          audioElement.preservesPitch = true
        } catch {}
        try {
          audioElement.webkitPreservesPitch = true
        } catch {}
      }
      return audioElement
    }

    function stopAudioElement() {
      const audio = audioElement
      if (audio !== null) {
        audio.onloadedmetadata = null
        audio.ontimeupdate = null
        audio.onplaying = null
        audio.onended = null
        audio.onerror = null
        try {
          audio.pause()
        } catch {}
        audio.removeAttribute('src')
        try {
          audio.load()
        } catch {}
      }
      if (currentAudioUrl !== null) {
        try {
          URL.revokeObjectURL(currentAudioUrl)
        } catch {}
        currentAudioUrl = null
      }
    }

    function stopJobResources(job) {
      if (job) {
        try {
          job.abort.abort()
        } catch {}
      }
      stopAudioElement()
    }

    function cancelCurrentJob() {
      const previous = currentJob
      currentJob = null
      stopJobResources(previous)
      return previous
    }

    function failJob(job, code) {
      if (currentJob !== job) return
      currentJob = null
      stopJobResources(job)
      setState({
        activeKey: null,
        phase: 'idle',
        error: { code },
        collapsed: false,
        position: 0,
        duration: 0,
      })
    }

    function completeJob(job) {
      if (currentJob !== job) return
      currentJob = null
      stopJobResources(job)
      setState({
        activeKey: null,
        phase: 'idle',
        error: null,
        position: 0,
        duration: 0,
      })
    }

    async function fetchLastReply(sessionId, signal) {
      let response
      try {
        response = await fetch(routeUrl(LAST_REPLY_ROUTE), {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify({ sessionId }),
          signal,
        })
      } catch (error) {
        if (isAbortError(error)) throw error
        throw codedError('session-unavailable')
      }
      if (!response.ok) {
        let code
        try {
          code = (await response.json())?.code
        } catch {}
        throw codedError(code === 'no-reply' ? 'no-reply' : 'session-unavailable')
      }
      let payload
      try {
        payload = await response.json()
      } catch {
        throw codedError('session-unavailable')
      }
      if (typeof payload?.text !== 'string') throw codedError('session-unavailable')
      return payload.text
    }

    async function requestSpeech(job, text, voice) {
      let response
      try {
        response = await fetch(routeUrl(SPEAK_ROUTE), {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json', accept: 'audio/wav' },
          body: JSON.stringify({ text, voice: voice.id }),
          signal: job.abort.signal,
        })
      } catch (error) {
        if (isAbortError(error)) throw error
        throw codedError('synth-failed')
      }
      if (!response.ok) {
        let code
        try {
          code = (await response.json())?.code
        } catch {}
        if (code === 'text-too-long') throw codedError('too-long')
        if (code === 'unknown-voice' || code === 'engine-unavailable') throw codedError('no-voices')
        throw codedError('synth-failed')
      }
      try {
        return await response.blob()
      } catch (error) {
        if (isAbortError(error)) throw error
        throw codedError('synth-failed')
      }
    }

    async function prepareVoice(job) {
      if (currentJob !== job) return null
      if (state.voices.length === 0 && state.voicesStatus !== 'ready') {
        await loadVoices(false)
        if (currentJob !== job) return null
      }
      let voice = job.voiceId !== '' ? state.voices.find(candidate => candidate.id === job.voiceId) : undefined
      if (!voice) voice = defaultVoice(state)
      return voice || null
    }

    async function executeJob(job) {
      try {
        let raw = job.text
        if (raw === null) {
          raw = await fetchLastReply(job.sessionId, job.abort.signal)
        }
        if (currentJob !== job) return
        const text = cleanForSpeech(raw)
        if (text === '') {
          failJob(job, 'no-text')
          return
        }
        if (text.length > MAX_SPEAK_CHARS) {
          failJob(job, 'too-long')
          return
        }
        const voice = await prepareVoice(job)
        if (currentJob !== job) return
        if (!voice) {
          failJob(job, 'no-voices')
          return
        }
        const blob = await requestSpeech(job, text, voice)
        if (currentJob !== job) return
        const audio = ensureAudioElement()
        audio.onloadedmetadata = () => {
          if (currentJob !== job) return
          const duration = Number.isFinite(audio.duration) ? audio.duration : 0
          setState({ duration })
        }
        audio.ontimeupdate = () => {
          if (currentJob !== job) return
          const position = Number.isFinite(audio.currentTime) ? audio.currentTime : 0
          setState({ position })
        }
        audio.onplaying = () => {
          if (currentJob === job) setState({ phase: 'speaking' })
        }
        audio.onended = () => {
          if (currentJob === job) completeJob(job)
        }
        audio.onerror = () => {
          if (currentJob === job) failJob(job, 'playback-failed')
        }
        const url = URL.createObjectURL(blob)
        currentAudioUrl = url
        audio.src = url
        audio.volume = clamp(state.volume, 0, 1)
        audio.playbackRate = clamp(state.speed, MIN_SPEED, MAX_SPEED)
        try {
          audio.load()
        } catch {}
        let playing
        try {
          playing = audio.play()
        } catch {
          failJob(job, 'playback-failed')
          return
        }
        if (playing && typeof playing.catch === 'function') {
          playing.catch((error) => {
            if (currentJob !== job) return
            if (isAbortError(error)) return
            failJob(job, 'playback-failed')
          })
        }
      } catch (error) {
        if (currentJob !== job) return
        if (isAbortError(error)) return
        const code = typeof error?.code === 'string' ? error.code : 'unknown'
        failJob(job, code)
      }
    }

    function startJob(key, text, sessionId) {
      if (disposed) return
      cancelCurrentJob()
      const job = {
        key,
        text,
        sessionId,
        abort: new AbortController(),
        voiceId: state.voiceId,
      }
      currentJob = job
      setState({
        activeKey: key,
        phase: 'preparing',
        error: null,
        position: 0,
        duration: 0,
      })
      void executeJob(job).catch((error) => {
        console.error('[message-speech] unexpected playback failure:', error)
        if (currentJob === job) {
          currentJob = null
          stopJobResources(job)
          setState({
            activeKey: null,
            phase: 'idle',
            error: { code: 'unknown' },
            collapsed: false,
            position: 0,
            duration: 0,
          })
        }
      })
    }

    function speakMessage(key, text) {
      if (typeof text !== 'string' || text === '') return
      startJob(key, text, undefined)
    }

    function speakSession(key, sessionId) {
      if (typeof sessionId !== 'string' || sessionId === '') return
      startJob(key, null, sessionId)
    }

    function stopSpeech() {
      cancelCurrentJob()
      setState({
        activeKey: null,
        phase: 'idle',
        error: null,
        position: 0,
        duration: 0,
      })
    }

    function dismissError() {
      if (state.error === null) return
      setState({ error: null })
    }

    function isJobActive(key) {
      return currentJob !== null && currentJob.key === key
    }

    function setVoiceId(value) {
      const voiceId = typeof value === 'string' ? value : ''
      if (voiceId === state.voiceId) return
      setState({ voiceId })
      schedulePersist()
    }

    function setSpeed(value) {
      const number = Number(value)
      if (!Number.isFinite(number)) return
      const speed = clamp(number, MIN_SPEED, MAX_SPEED)
      if (speed === state.speed) return
      setState({ speed })
      if (currentJob !== null && audioElement !== null) {
        try {
          audioElement.playbackRate = speed
        } catch {}
      }
      schedulePersist()
    }

    function setVolume(value) {
      const number = Number(value)
      if (!Number.isFinite(number)) return
      const volume = clamp(number, 0, 1)
      if (volume === state.volume) return
      setState({ volume })
      if (currentJob !== null && audioElement !== null) {
        audioElement.volume = volume
      }
      schedulePersist()
    }

    function setCollapsed(value) {
      const collapsed = value === true
      if (collapsed === state.collapsed) return
      setState({ collapsed })
      schedulePersist()
    }

    function seekTo(value) {
      const seconds = Number(value)
      if (!Number.isFinite(seconds)) return
      if (currentJob === null || audioElement === null) return
      const duration = state.duration
      if (!Number.isFinite(duration) || duration <= 0) return
      const target = clamp(seconds, 0, duration)
      try {
        audioElement.currentTime = target
      } catch {}
      setState({ position: target })
    }

    function activateSpeech() {
      disposed = false
      cancelCurrentJob()
      const prefs = readPrefs()
      setState({
        voiceId: prefs.voiceId,
        speed: prefs.speed,
        volume: prefs.volume,
        collapsed: prefs.collapsed,
        voices: [],
        voicesStatus: 'idle',
        activeKey: null,
        phase: 'idle',
        error: null,
        position: 0,
        duration: 0,
      })
    }

    function disposeSpeech() {
      disposed = true
      flushPersist()
      cancelCurrentJob()
      listeners.clear()
    }

    function SpeakerIcon({ size = 15, className }) {
      return h('svg', {
        className,
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
        focusable: 'false',
      },
        h('path', { d: 'M4 9.5h3.1L11.5 6v12l-4.4-3.5H4z' }),
        h('path', { d: 'M15 9.3a3.8 3.8 0 0 1 0 5.4' }),
        h('path', { d: 'M17.8 6.8a7.3 7.3 0 0 1 0 10.4' }),
      )
    }

    function PlayIcon({ size = 14, className }) {
      return h('svg', {
        className,
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'currentColor',
        'aria-hidden': 'true',
        focusable: 'false',
      }, h('path', { d: 'M8 5.5v13l10-6.5z' }))
    }

    function StopIcon({ size = 15, className }) {
      return h('svg', {
        className,
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'currentColor',
        'aria-hidden': 'true',
        focusable: 'false',
      }, h('rect', { x: 6, y: 6, width: 12, height: 12, rx: 2 }))
    }

    function ChevronIcon({ up, className }) {
      return h('svg', {
        className: 'msp-chevron' + (className ? ' ' + className : ''),
        width: 12,
        height: 12,
        viewBox: '0 0 16 16',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.4,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
        focusable: 'false',
        style: { transform: up ? 'rotate(180deg)' : 'none' },
      }, h('path', { d: 'm4 6 4 4 4-4' }))
    }

    function TurnTailSpeechButton(props) {
      const { turn, t, useChat } = props
      const activeKey = useSpeechState(snapshot => snapshot.activeKey)
      useSpeechState(snapshot => snapshot.uiLocale)
      const turnNumber = typeof turn === 'number'
        ? turn
        : (turn && typeof turn.turn === 'number' ? turn.turn : Number(turn))
      const messageId = useChat(snapshot => assistantTurnMessageId(snapshot, turnNumber))
      const rawText = useChat(snapshot => assistantMessageText(snapshot, messageId))
      const speechText = useMemo(() => cleanForSpeech(rawText || ''), [rawText])
      const key = messageId === '' ? '' : `message:${messageId}`
      const active = activeKey === key && key !== ''
      const onClick = useCallback(() => {
        if (key === '' || speechText === '') return
        if (isJobActive(key)) {
          stopSpeech()
          return
        }
        speakMessage(key, speechText)
      }, [key, speechText])
      if (key === '' || speechText === '') return null
      const label = active ? t('action.stop') : t('action.speakMessage')
      return h('div', { className: 'msp-turn' },
        h('button', {
          type: 'button',
          className: 'msp-turnBtn',
          'aria-label': label,
          title: label,
          'data-active': active ? 'true' : undefined,
          onClick,
        },
        active ? h(StopIcon, { size: 12 }) : h(SpeakerIcon, { size: 12 }),
        h('span', null, label)),
      )
    }

    function SessionLeadingSpeakButton(props) {
      const { sessionId, t } = props
      const activeKey = useSpeechState(snapshot => snapshot.activeKey)
      useSpeechState(snapshot => snapshot.uiLocale)
      const key = `session:${sessionId}`
      const active = activeKey === key
      const onClick = useCallback((event) => {
        event.stopPropagation()
        if (isJobActive(key)) {
          stopSpeech()
          return
        }
        speakSession(key, sessionId)
      }, [key, sessionId])
      const label = active ? t('action.stop') : t('action.speakLast')
      return h('button', {
        type: 'button',
        className: 'msp-leading',
        'aria-label': label,
        title: label,
        'data-active': active ? 'true' : undefined,
        onClick,
      }, active ? h(StopIcon, { size: 13 }) : h(PlayIcon, { size: 14 }))
    }

    function SessionSpeakMenuItem(props) {
      const { sessionId, t, useMenuOpenState } = props
      const activeKey = useSpeechState(snapshot => snapshot.activeKey)
      useSpeechState(snapshot => snapshot.uiLocale)
      const [, setMenuOpen] = useMenuOpenState()
      const key = `session:${sessionId}`
      const active = activeKey === key
      const onClick = useCallback(() => {
        if (isJobActive(key)) stopSpeech()
        else speakSession(key, sessionId)
        setMenuOpen(false)
      }, [key, sessionId, setMenuOpen])
      return h('button', {
        type: 'button',
        role: 'menuitem',
        onClick,
      }, active ? t('action.stop') : t('action.speakLast'))
    }

    function voiceOptionLabel(voice, t) {
      if (voice.gender === 'female') return `${voice.name} · ${t('gender.female')}`
      if (voice.gender === 'male') return `${voice.name} · ${t('gender.male')}`
      return voice.name
    }

    function SpeechFooterChip(props) {
      const { wide, t } = props
      const snapshot = useSpeechState(current => current)
      const wrapperRef = useRef(null)
      const mainRef = useRef(null)
      const wasOpen = useRef(false)
      useEffect(() => {
        void loadVoices(false)
      }, [])
      // Collapsing from the panel's own close button unmounts the focused
      // control; keep keyboard focus on the footer card that opened it.
      useEffect(() => {
        const open = !snapshot.collapsed
        if (wasOpen.current && !open && mainRef.current !== null) {
          try {
            mainRef.current.focus()
          } catch {}
        }
        wasOpen.current = open
      }, [snapshot.collapsed])
      useLayoutEffect(() => {
        const element = wrapperRef.current
        if (!element || typeof window === 'undefined') return undefined
        let frame = 0
        // Our wrapper sits inside display:contents slot and item anchors, so
        // walk to the stable slot anchor and measure the flex stack that owns
        // it. (element.parentElement is the item anchor, not the stack.)
        const slotAnchor = element.closest('[data-slot="sidebar.footer.action"]')
        const footerActions = slotAnchor?.parentElement
        const panelAnchor = footerActions || element
        const measure = () => {
          frame = 0
          const rect = panelAnchor.getBoundingClientRect()
          if (rect.height > 0) setFooterBottom(window.innerHeight - rect.top + 8)
        }
        const schedule = () => {
          if (frame !== 0) return
          frame = requestAnimationFrame(measure)
        }
        measure()
        const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null
        if (observer !== null) {
          observer.observe(element)
          observer.observe(panelAnchor)
          if (panelAnchor.parentElement) observer.observe(panelAnchor.parentElement)
        }
        window.addEventListener('resize', schedule)
        return () => {
          if (frame !== 0) cancelAnimationFrame(frame)
          if (observer !== null) observer.disconnect()
          window.removeEventListener('resize', schedule)
        }
      }, [])
      const locale = snapshot.uiLocale || 'en'
      const voice = effectiveVoice(snapshot)
      const busy = snapshot.activeKey !== null
      const errorText = snapshot.error ? t(ERROR_KEYS[snapshot.error.code] || 'error.unknown') : ''
      const statusText = snapshot.phase === 'speaking'
        ? t('status.speaking')
        : (snapshot.phase === 'preparing' ? t('status.preparing') : t('status.idle'))
      const amount = errorText !== '' ? t('footer.error') : statusText
      const open = !snapshot.collapsed
      const duration = Number.isFinite(snapshot.duration) && snapshot.duration > 0 ? snapshot.duration : 0
      const position = duration > 0 && Number.isFinite(snapshot.position)
        ? clamp(snapshot.position, 0, duration)
        : 0
      const timeMeta = duration > 0 ? `${formatTime(position)} / ${formatTime(duration)}` : ''
      const title = errorText !== '' ? errorText : `${t('panel.title')} · ${statusText}`
      const toggle = () => setCollapsed(open)
      const announcer = snapshot.collapsed
        ? h('span', { className: 'msp-sr', role: 'status', 'aria-live': 'polite' }, errorText !== '' ? errorText : statusText)
        : null
      if (!wide) {
        return h('div', { className: 'msp-footer is-rail', ref: wrapperRef },
          h('button', {
            type: 'button',
            ref: mainRef,
            className: 'msp-footerChip',
            'aria-expanded': open ? 'true' : 'false',
            'aria-controls': open ? 'message-speech-panel' : undefined,
            'aria-label': `${t('panel.title')} — ${amount}`,
            title,
            onClick: toggle,
          },
            h(SpeakerIcon, { size: 15, className: 'msp-footerGlyph' }),
            busy ? h('span', { className: 'msp-dot', 'aria-hidden': 'true' }) : null,
          ),
          announcer,
        )
      }
      const voicesUnavailable = snapshot.voicesStatus === 'error'
      const voiceText = voice !== null
        ? voiceOptionLabel(voice, t)
        : (voicesUnavailable ? t('voice.unavailable') : (snapshot.voicesStatus === 'loading' || snapshot.voicesStatus === 'idle'
          ? t('voice.loading') : t('voice.empty')))
      const detailText = timeMeta !== '' ? `${voiceText} · ${timeMeta}` : voiceText
      return h('div', { className: 'msp-footer', ref: wrapperRef },
        h('div', { className: 'msp-footCard' },
          h('button', {
            type: 'button',
            ref: mainRef,
            className: 'msp-footMain',
            'aria-expanded': open ? 'true' : 'false',
            'aria-controls': open ? 'message-speech-panel' : undefined,
            title,
            onClick: toggle,
          },
            h(SpeakerIcon, { size: 14, className: 'msp-footIcon' }),
            h('span', { className: 'msp-footBody' },
              h('span', { className: 'msp-footHead' },
                h('span', { className: 'msp-footTitle' }, t('panel.title')),
                h('span', {
                  className: 'msp-footValue',
                  'data-error': errorText !== '' ? 'true' : undefined,
                }, amount)),
              h('span', { className: 'msp-footLine' }, detailText),
              errorText !== '' ? h('span', { className: 'msp-footLine', 'data-error': 'true' }, errorText) : null),
            h(ChevronIcon, { up: !open, className: 'msp-footChevron' })),
        ),
        announcer,
      )
    }

    function SpeechPanel(props) {
      const { t } = props
      const baseId = useId()
      const snapshot = useSpeechState(current => current)
      const panelBottom = useFooterBottom()
      useEffect(() => {
        void loadVoices(false)
      }, [])
      const locale = snapshot.uiLocale || 'en'
      const voice = effectiveVoice(snapshot)
      const busy = snapshot.activeKey !== null
      const errorText = snapshot.error ? t(ERROR_KEYS[snapshot.error.code] || 'error.unknown') : ''
      const statusText = errorText !== ''
        ? errorText
        : (snapshot.phase === 'speaking'
          ? t('status.speaking')
          : (snapshot.phase === 'preparing' ? t('status.preparing') : t('status.idle')))
      const groups = useMemo(
        () => buildVoiceGroups(snapshot.voices, locale),
        [snapshot.voices, locale],
      )
      const duration = Number.isFinite(snapshot.duration) && snapshot.duration > 0 ? snapshot.duration : 0
      const seekable = busy && duration > 0
      const position = seekable && Number.isFinite(snapshot.position)
        ? clamp(snapshot.position, 0, duration)
        : 0
      const timeNow = formatTime(position)
      const timeTotal = formatTime(duration)
      const seekPercent = duration > 0 ? clamp(position / duration * 100, 0, 100) : 0
      const noVoicesText = snapshot.voicesStatus === 'loading' || snapshot.voicesStatus === 'idle'
        ? t('voice.loading')
        : t('voice.empty')
      const voiceSelectId = `${baseId}-voice`
      const speedInputId = `${baseId}-speed`
      const volumeInputId = `${baseId}-volume`
      const speedPercent = clamp((snapshot.speed - MIN_SPEED) / (MAX_SPEED - MIN_SPEED) * 100, 0, 100)
      const volumePercent = clamp(snapshot.volume * 100, 0, 100)

      if (snapshot.collapsed) return null

      const playerSection = h('div', { className: 'msp-section' },
        h('div', { className: 'msp-section-title' }, t('player.section')),
        h('div', { className: 'msp-player' },
          h('div', { className: 'msp-player-top' },
            h('div', { className: 'msp-player-hero' },
              h('div', { className: 'msp-player-time' }, timeNow),
              h('div', { className: 'msp-player-meta' },
                h('span', {
                  className: 'msp-status',
                  role: 'status',
                  'aria-live': 'polite',
                  'data-error': errorText !== '' ? 'true' : undefined,
                }, statusText),
                duration > 0 ? h('span', { className: 'msp-player-total' }, `/ ${timeTotal}`) : null,
              ),
            ),
            errorText !== ''
              ? h('button', {
                type: 'button',
                className: 'msp-playerBtn',
                onClick: dismissError,
              }, t('dismiss'))
              : h('button', {
                type: 'button',
                className: 'msp-playerBtn',
                disabled: !busy,
                onClick: stopSpeech,
              }, t('stop')),
          ),
          h('input', {
            type: 'range',
            className: 'msp-seek',
            min: 0,
            max: seekable ? duration : 1,
            step: 0.1,
            value: position,
            disabled: !seekable,
            style: { '--msp-progress': `${seekPercent}%` },
            'aria-label': t('seek.label'),
            'aria-valuetext': t('seek.valuetext', { position: timeNow, duration: timeTotal }),
            onChange: event => seekTo(Number(event.target.value)),
          }),
        ),
      )

      const voiceSection = h('div', { className: 'msp-section' },
        h('div', { className: 'msp-section-title' }, t('voice.label')),
        h('select', {
          id: voiceSelectId,
          className: 'msp-select',
          'aria-label': t('voice.label'),
          value: voice ? voice.id : '',
          disabled: groups.length === 0,
          onChange: event => setVoiceId(event.target.value),
        },
          groups.length === 0 ? h('option', { value: '' }, noVoicesText) : null,
          groups.map(group => h('optgroup', { key: group.key, label: group.label },
            group.voices.map(candidate => h('option', { key: candidate.id, value: candidate.id }, voiceOptionLabel(candidate, t))),
          )),
        ),
        snapshot.voicesStatus === 'error' ? h('div', { className: 'msp-warning', role: 'status' },
          h('span', null, t('voice.unavailable')),
          h('button', {
            type: 'button',
            className: 'msp-link',
            onClick: () => {
              void loadVoices(true)
            },
          }, t('voice.retry')),
        ) : null,
        busy ? h('p', { className: 'msp-hint' }, t('voice.nextReadingHint')) : null,
      )

      const levelsSection = h('div', { className: 'msp-section' },
        h('div', { className: 'msp-section-title' }, t('levels.section')),
        h('div', { className: 'msp-field' },
          h('div', { className: 'msp-fieldHead' },
            h('label', { htmlFor: speedInputId }, t('rate.label')),
            h('span', { className: 'msp-value' }, formatSpeed(snapshot.speed, locale)),
          ),
          h('input', {
            id: speedInputId,
            type: 'range',
            className: 'msp-range',
            min: MIN_SPEED,
            max: MAX_SPEED,
            step: 0.05,
            value: snapshot.speed,
            style: { '--msp-progress': `${speedPercent}%` },
            'aria-valuetext': formatSpeed(snapshot.speed, locale),
            onChange: event => setSpeed(Number(event.target.value)),
          }),
        ),
        h('div', { className: 'msp-field' },
          h('div', { className: 'msp-fieldHead' },
            h('label', { htmlFor: volumeInputId }, t('volume.label')),
            h('span', { className: 'msp-value' }, `${Math.round(snapshot.volume * 100)}%`),
          ),
          h('input', {
            id: volumeInputId,
            type: 'range',
            className: 'msp-range',
            min: 0,
            max: 100,
            step: 5,
            value: Math.round(snapshot.volume * 100),
            style: { '--msp-progress': `${volumePercent}%` },
            'aria-valuetext': `${Math.round(snapshot.volume * 100)}%`,
            onChange: event => setVolume(Number(event.target.value) / 100),
          }),
        ),
      )

      return h('div', {
        id: 'message-speech-panel',
        className: 'msp-panel',
        role: 'region',
        'aria-label': t('panel.aria'),
        'data-open': 'true',
        style: {
          bottom: `${panelBottom}px`,
          maxHeight: `min(620px, 78vh, calc(100vh - ${panelBottom}px - 24px))`,
        },
      },
        h('div', { className: 'msp-head' },
          h('div', { className: 'msp-head-text' },
            h('div', { className: 'msp-head-title' }, t('panel.title')),
            h('div', { className: 'msp-head-sub' }, t('panel.subtitle')),
          ),
          h('button', {
            type: 'button',
            className: 'msp-close',
            'aria-label': t('panel.collapse'),
            title: t('panel.collapse'),
            onClick: () => setCollapsed(true),
          }, '×'),
        ),
        h('div', { className: 'msp-body' },
          playerSection,
          voiceSection,
          levelsSection,
        ),
      )
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { en, ru }), 'message-speech: dictionaries')
        const t = ctx.locale.bind(NS)
        activateSpeech()
        try {
          const active = ctx.locale.getSnapshot().active
          if (typeof active === 'string' && active !== '' && active !== state.uiLocale) {
            setState({ uiLocale: active })
          }
        } catch {}
        ctx.on('locale/change', (localeSnapshot) => {
          const active = localeSnapshot?.active
          if (typeof active === 'string' && active !== '' && active !== state.uiLocale) {
            setState({ uiLocale: active })
          }
        })

        ctx.effect(() => {
          const style = document.createElement('style')
          style.setAttribute('data-message-speech', '')
          style.textContent = CSS
          document.head.appendChild(style)
          return () => {
            style.remove()
          }
        }, 'message-speech: styles')

        ctx.effect(() => () => {
          disposeSpeech()
        }, 'message-speech: playback')

        ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
          name: 'sidebar.footer.action',
          id: 'message-speech',
          order: 4,
          locale: NS,
          label: () => t('panel.title'),
        }, SpeechFooterChip))

        ctx.slots.inject('conversation.chat.turnTail', () => ctx.slots.register({
          name: 'conversation.chat.turnTail',
          id: 'message-speech',
          order: 20,
          locale: NS,
          label: () => t('action.speakMessage'),
        }, TurnTailSpeechButton))

        ctx.slots.inject('sidebar.session.row.leading', () => ctx.slots.register({
          name: 'sidebar.session.row.leading',
          id: 'message-speech',
          order: 50,
          locale: NS,
          label: () => t('action.speakLast'),
        }, SessionLeadingSpeakButton))

        ctx.slots.inject('sidebar.workspaces.session.menu.item', () => ctx.slots.register({
          name: 'sidebar.workspaces.session.menu.item',
          id: 'message-speech',
          order: 50,
          locale: NS,
          label: () => t('action.speakLast'),
        }, SessionSpeakMenuItem))

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'message-speech.panel',
          order: 100,
          locale: NS,
        }, SpeechPanel))
      },
    }
  },
})
