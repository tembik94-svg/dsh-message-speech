# Model card for Silero v5_6_ru

- **Project:** Silero Models — <https://github.com/snakers4/silero-models>
- **Model file:** `v5_6_ru.pt` — <https://models.silero.ai/models/tts/ru/v5_6_ru.pt>
- **Language:** Russian (`ru`)
- **Speakers:** aidar (male), baya (female), kseniya (female), eugene (male), xenia (female)
- **Sample rates:** 8000, 24000, 48000 Hz (the plugin uses 48000 Hz, mono, 16-bit WAV)
- **Capabilities:** automatic stress, homographs, questions, emphasis and exclamations
- **License:** Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International (CC BY-NC-SA 4.0); a copy is in `LICENSE` beside this card
- **Downloaded:** 2026-12-19

The model is loaded by `runtime/silero_tts.py` with `torch.package.PackageImporter` and is inferred fully locally.
