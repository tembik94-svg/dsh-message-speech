# Message speech for DeepSeek Harness

[Русский](README.md) · [GitHub Releases](https://github.com/tembik94-svg/dsh-message-speech/releases)

Local text-to-speech for DeepSeek Harness assistant replies: Silero v5.6 Russian voices and the Piper Lessac English voice. Speech is synthesized on this computer and never sent to a remote service.

![Speech player in DeepSeek Harness](docs/screenshots/speech-player.png)

## Features

- **“Read message aloud”** under every turn's final assistant reply — always visible, not only on hover.
- **A ▶ button in the session row** (idle sessions) and a “Read the latest reply aloud” item in every session menu read that session's latest finalized reply.
- **A minimal “Speech” card** at the bottom of the sidebar: a full-width row with status, voice, and playback time. Clicking it opens the player panel.
- **The player panel**: seek slider across the whole reply, Stop, voice selection, speed 0.5–2×, and volume.
- **Silero v5.6 Russian voices**: Kseniya (female, default), Xenia (female), Baya (female), Aidar (male), and Eugene (male). Silero places stress automatically and handles homographs, questions, and emphasis.
- **Piper Lessac English voice** (en-US, female).
- **One track at a time**: starting any reading stops the previous one.
- **Settings** (voice, speed, volume, panel open/closed state) persist in the browser.
- **Clean text**: fenced code blocks, Markdown syntax, links, and URLs are removed before synthesis; inline-code contents stay.
- Russian and English interface.

## Screenshots

| Player and sidebar card | Actions under a reply and in the session list | Controls |
| --- | --- | --- |
| ![Player](docs/screenshots/speech-player.png) | ![Actions](docs/screenshots/speech-actions.png) | ![Controls](docs/screenshots/speech-controls.png) |

These are illustrative previews composed from the current markup, DSH theme CSS variables, and the plugin dictionaries; colors and fonts follow the active DeepSeek Harness theme.

## Installation

### Windows x64 — prebuilt archive

1. Download `dsh-message-speech-1.3.1-win-x64.zip` from [Releases](https://github.com/tembik94-svg/dsh-message-speech/releases) and extract it, for example to `C:\Users\<you>\dsh-message-speech`.
2. In DeepSeek Harness open **Plugins → Add plugin** and select the extracted folder (it contains `package.json`), or run `dsh plugin --profile desktop add C:\Users\<you>\dsh-message-speech`.
3. Refresh the page if it did not reload by itself. A “Speech” card appears at the bottom of the sidebar.

The archive is self-contained: `runtime/python` holds Python 3.12 with every pip package installed, `runtime/` has the Silero script, and both voice models are included. Nothing else needs to be installed. Platform: Windows x64.

### From a plugin market or git source

For git-source installs (the kind DSH plugin markets use), the Windows payload travels with the repository as six parts under `runtime/bundle/win-x64`. On the first voice-list request the plugin joins the parts, verifies their SHA-256, unpacks Python and both models with the system `tar.exe`, and removes the temporary archive. Allow about 1.2 GB of free disk space; the first load takes longer, later ones are unchanged. Windows x64 is required.

### Bring your own environment (development)

To use a separate Python instead of the bundled Windows payload, build a Python 3.12 environment yourself:

```powershell
# models
mkdir models\silero -Force
curl.exe -L -o models\silero\v5_6_ru.pt https://models.silero.ai/models/tts/ru/v5_6_ru.pt
curl.exe -L -o models\en_US-lessac-medium.onnx https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/lessac/medium/en_US-lessac-medium.onnx
curl.exe -L -o models\en_US-lessac-medium.onnx.json https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/lessac/medium/en_US-lessac-medium.onnx.json

# environment
python -m venv runtime\venv
runtime\venv\Scripts\python.exe -m pip install --extra-index-url https://download.pytorch.org/whl/cpu -r runtime\requirements.txt
```

Then add the plugin folder to DeepSeek Harness as described above.

## Usage

- **Read a reply** — click “Read message aloud” under the final assistant reply. While speaking, the button becomes “Stop reading”.
- **Read the latest reply of a session** — click ▶ beside the title of an idle session, or choose “Read the latest reply aloud” from the session `…` menu.
- **The “Speech” card** shows the status (`Ready`, `Preparing…`, `Speaking…`, or `Error`), the selected voice, and the time. Clicking the card (or its chevron) opens or collapses the player panel.
- **The player panel** shows the position and duration, the seek slider, Stop, voice choice, speed, and volume. A voice change applies to the next reading; speed and volume apply live.
- **Preferences** are stored in browser `localStorage` under `dsh.message-speech.preferences.v2`.

## Limitations

- The per-message action is attached to the final assistant reply of a turn. DSH Chat has no additive action seat for user messages or intermediate assistant steps, so those are not read individually.
- Active, completed, or unread sessions show a status dot in the title row, so their ▶ action lives in the session menu. A scheduled-task mark also hides the ▶ button; use the menu instead.
- Only Russian and English are bundled. English words inside Russian text are replaced with Cyrillic transliterations (common technical names use fixed spellings) so the Russian voice keeps them; pick Lessac for an English reply.
- Replies over 20,000 cleaned characters are refused. Long Russian text is split into chunks of at most 800 characters at sentence and word boundaries; the result is one WAV for the whole reply, so the seek slider covers the entire message.
- Synthesis is local: text goes to a local Python process over stdin and never leaves the machine. The first Silero load can take a few seconds; the warmed worker keeps the model in memory for later readings.
- Playback is single-track inside one page: a new reading cancels the previous one. Separate tabs are not coordinated.
- The prebuilt archive targets Windows x64; other platforms build the environment from source.

## Privacy

The plugin sends neither text nor audio to an external service. Synthesis runs in local `runtime/python` processes. The network is used only during first-time setup (`pip`, model downloads); the speech plugin itself makes no network requests.

## Layout and development

| File | Purpose |
| --- | --- |
| `index.js` | Host half: `/message-speech/voices`, `/message-speech/speak`, and `/message-speech/last-reply` routes. |
| `client.js` | Client half: slots `sidebar.footer.action`, `conversation.chat.turnTail`, `sidebar.session.row.leading`, `sidebar.workspaces.session.menu.item`, `shell.overlay`. |
| `runtime/silero_worker.py` | Warm Silero process: loads the model once and reuses it. |
| `runtime/silero_tts.py` | Russian text preparation and WAV synthesis (48 kHz, mono, 16-bit). |
| `runtime/requirements.txt` | Pinned Python package versions. |
| `runtime/bundle/win-x64/` | Numbered `payload.zip.001…006` parts and `manifest.json` (size and SHA-256) for git-source installs. |
| `models/` | The Silero Russian model, the Piper Lessac English model, model cards, and licenses. |
| `docs/DETAIL.md` | Longer plugin detail document. |

Tested on DeepSeek Harness `0.3.0-rc.3`; the same range is declared in `engines.dsh`.

## Licenses

- Plugin code — **GPL-3.0-or-later**, see [LICENSE](LICENSE).
- **Silero v5.6 Russian model** — **CC BY-NC-SA 4.0**: non-commercial use only, see [models/silero/LICENSE](models/silero/LICENSE) and the model card next to it.
- **Piper Lessac** and **piper-tts** — see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- The Windows release archive also includes Python 3.12 (PSF License) and its packages; their license files sit next to the packages in `runtime/python/Lib/site-packages`.

If you use the plugin in a commercial product, either replace the Silero Russian voices or obtain a separate license from the rights holder.
