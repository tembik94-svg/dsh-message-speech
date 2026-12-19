# Third-party components

## Silero Models (Russian voices)

`models/silero/v5_6_ru.pt` is the Russian `v5_6_ru` text-to-speech model from the Silero Models project: <https://github.com/snakers4/silero-models> (model file: <https://models.silero.ai/models/tts/ru/v5_6_ru.pt>). The model has five speakers (aidar, baya, kseniya, eugene, xenia), supports automatic stress, homographs, questions, and emphasis, and runs with the Silero TTS code embedded in the model package.

The Silero Models repository and its models are published under the Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International license (CC BY-NC-SA 4.0); a copy is kept at `models/silero/LICENSE`. The Silero model is licensed separately from this bundle's GPL-3.0-or-later code.

`runtime/venv` also contains CPU PyTorch (`torch`), used to load and run the Silero model package. Its license and the licenses of its dependencies are kept inside the installed distribution metadata in `runtime/venv`.

## Piper (piper-tts)

The source setup installs `piper-tts` 1.9.1 and its Python dependencies into `runtime/venv`; the prebuilt Windows archive ships them in `runtime/python`. piper-tts is licensed under GPL-3.0-or-later; its license text and the licenses of its dependencies are kept inside the installed distribution metadata and package files. Source: <https://github.com/OHF-Voice/piper1-gpl>.

## Voice models

The `.onnx` files and their `.onnx.json` configs under `models/` come from the `rhasspy/piper-voices` model collection: <https://huggingface.co/rhasspy/piper-voices>. The corresponding `MODEL_CARD-*` files are kept beside them.

- `en_US-lessac-medium` (Lessac): English (US), female. Dataset source Blizzard 2013 Lessac; see the model card for its license link.

## Other Python dependencies

`runtime/requirements.txt` lists the installed Python package versions. Their license files are kept in `runtime/venv/Lib/site-packages/*.dist-info` on Windows (and `runtime/venv/lib/python3.12/site-packages/*.dist-info` on other platforms), or in `runtime/python/Lib/site-packages/*.dist-info` in the prebuilt Windows archive.

## Python runtime in the prebuilt archive

The prebuilt Windows archive includes a self-contained copy of Python 3.12 in `runtime/python` (Python Software Foundation License; see `runtime/python/LICENSE.txt`). Its `Lib/site-packages` holds the pinned packages from `runtime/requirements.txt` together with their license files. The git repository does not contain this directory.
