"""Synthesize Russian text with a Silero v5_6_ru voice and write a WAV to stdout.

The bundle's v5_6_ru model is loaded directly with torch.package, so this
script needs only torch, numpy and the standard library. The model is local:
no text or audio leaves this machine.

Usage:
    python silero_tts.py --model <v5_6_ru.pt> --speaker kseniya < text.txt > out.wav
"""

import argparse
import io
import os
import re
import sys
import warnings
import wave

warnings.filterwarnings("ignore")

import numpy as np
import torch

SAMPLE_RATE = 48000
MAX_CHUNK_CHARS = 800
SENTENCE_PAUSE_SECONDS = 0.24
CLAUSE_PAUSE_SECONDS = 0.12
PEAK_TARGET = 0.94

# Russian spelling of common technical words that appear inside Russian
# replies. Lower-case keys; the whole Latin token is looked up.
WORDS = {
    "ai": "ЭйАй",
    "android": "Андроид",
    "api": "ЭйПиАй",
    "chatgpt": "ЧатГПТ",
    "chrome": "Хром",
    "chromium": "Хромиум",
    "cpu": "СиПиЮ",
    "css": "СиЭсЭс",
    "deepseek": "ДипСик",
    "dns": "ДиЭнЭс",
    "dsh": "ДиЭсЭйч",
    "excel": "Эксель",
    "gpu": "ГиПиЮ",
    "github": "ГитХаб",
    "gitlab": "ГитЛаб",
    "google": "Гугл",
    "html": "ЭйчТиЭмЭл",
    "http": "ЭйчТиТиПи",
    "https": "ЭйчТиТиПиЭс",
    "javascript": "Джаваскрипт",
    "json": "Джейсон",
    "linux": "Линукс",
    "llm": "ЭлЭлЭм",
    "node": "Нод",
    "nodejs": "НодДжейЭс",
    "npm": "ЭнПиЭм",
    "openai": "ОпенЭйАй",
    "pdf": "ПиДиЭф",
    "piper": "Пайпер",
    "powershell": "ПауэрШелл",
    "python": "Пайтон",
    "readme": "Ридми",
    "silero": "Силеро",
    "sql": "ЭсКьюЭл",
    "ssh": "ЭсЭсЭйч",
    "telegram": "Телеграм",
    "typescript": "Тайпскрипт",
    "ui": "ЮАй",
    "url": "ЮАрЭл",
    "usb": "ЮЭсБи",
    "ux": "ЮЭкс",
    "vpn": "ВиПиЭн",
    "windows": "Виндоус",
    "yaml": "Ямл",
    "yandex": "Яндекс",
    "youtube": "Ютуб",
}

LETTER_NAMES = {
    "a": "эй", "b": "би", "c": "си", "d": "ди", "e": "и", "f": "эф",
    "g": "джи", "h": "эйч", "i": "ай", "j": "джей", "k": "кей",
    "l": "эль", "m": "эм", "n": "эн", "o": "оу", "p": "пи", "q": "кью",
    "r": "ар", "s": "эс", "t": "ти", "u": "ю", "v": "ви", "w": "дабл ю",
    "x": "экс", "y": "уай", "z": "зи",
}

DIGRAPHS = (
    ("tion", "шн"),
    ("sion", "жн"),
    ("ture", "чер"),
    ("ough", "о"),
    ("ch", "ч"),
    ("sh", "ш"),
    ("th", "с"),
    ("ph", "ф"),
    ("wh", "в"),
    ("ck", "к"),
    ("qu", "кв"),
    ("gh", "г"),
    ("ee", "и"),
    ("ea", "и"),
    ("oo", "у"),
    ("ai", "эй"),
    ("ay", "эй"),
    ("ey", "ей"),
    ("oy", "ой"),
    ("oi", "ой"),
    ("ou", "ау"),
    ("ow", "оу"),
)

LETTERS = {
    "a": "а", "b": "б", "c": "к", "d": "д", "e": "е", "f": "ф", "g": "г",
    "h": "х", "i": "и", "j": "дж", "k": "к", "l": "л", "m": "м", "n": "н",
    "o": "о", "p": "п", "q": "к", "r": "р", "s": "с", "t": "т", "u": "у",
    "v": "в", "w": "в", "x": "кс", "y": "и", "z": "з",
}

LATIN_TOKEN = re.compile(r"[A-Za-z][A-Za-z0-9]*")


def spyell(letters):
    """Speak a short all-caps abbreviation letter by letter."""
    return " ".join(LETTER_NAMES[ch.lower()] for ch in letters if ch.isalpha())


def transliterate_word(word):
    """Approximate Russian pronunciation of an English word using Cyrillic."""
    lower = word.lower()
    out = []
    index = 0
    while index < len(lower):
        ch = lower[index]
        if not ch.isalpha():
            out.append(ch)
            index += 1
            continue
        matched = False
        for spelling, sound in DIGRAPHS:
            if lower.startswith(spelling, index):
                out.append(sound)
                index += len(spelling)
                matched = True
                break
        if matched:
            continue
        if ch == "c" and index + 1 < len(lower) and lower[index + 1] in "eiy":
            out.append("с")
        else:
            out.append(LETTERS[ch])
        index += 1
    return "".join(out)


def latin_to_cyrillic(text):
    def replace(match):
        word = match.group(0)
        known = WORDS.get(word.lower())
        if known is not None:
            return known
        letters = "".join(ch for ch in word if ch.isalpha())
        # Short ALL-CAPS abbreviations (API, GPU, DSH, V3) are read as letters.
        if 1 <= len(letters) <= 5 and letters.isupper():
            return " ".join(LETTER_NAMES[ch.lower()] for ch in letters if ch.isalpha())
        if len(letters) <= 3 and not any(ch in "aeiouy" for ch in letters.lower()):
            return spyell(letters)
        return transliterate_word(word)

    return LATIN_TOKEN.sub(replace, text)


def normalize_text(text):
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = re.sub(r"[\u200b-\u200d\ufeff\u00ad]", "", text)
    text = text.replace("\u00a0", " ")
    text = latin_to_cyrillic(text)
    return re.sub(r"\s+", " ", text).strip()


def split_sentences(text):
    """Split after sentence-ending punctuation while keeping it attached."""
    sentences = []
    start = 0
    for match in re.finditer(r"[.!?…]+[»\"')\]]*(?=\s|$)", text):
        piece = text[start:match.end()].strip()
        if piece:
            sentences.append(piece)
        start = match.end()
    tail = text[start:].strip()
    if tail:
        sentences.append(tail)
    return sentences


def split_long(sentence, limit):
    """Split one oversized sentence at word boundaries."""
    parts = []
    current = ""
    for word in sentence.split(" "):
        while len(word) > limit:
            if current:
                parts.append(current)
                current = ""
            parts.append(word[:limit])
            word = word[limit:]
        if current and len(current) + 1 + len(word) <= limit:
            current += " " + word
        else:
            if current:
                parts.append(current)
            current = word
    if current:
        parts.append(current)
    return parts


def chunk_text(text, limit=MAX_CHUNK_CHARS):
    """Pack sentences into model-sized chunks without cutting words."""
    chunks = []
    current = ""
    for sentence in split_sentences(text):
        pieces = [sentence] if len(sentence) <= limit else split_long(sentence, limit)
        for piece in pieces:
            if current and len(current) + 1 + len(piece) <= limit:
                current += " " + piece
            else:
                if current:
                    chunks.append(current)
                current = piece
    if current:
        chunks.append(current)
    return chunks


def pause_after(chunk):
    if chunk.rstrip().endswith((".", "!", "?", "…", "»", '"', ")")):
        return SENTENCE_PAUSE_SECONDS
    return CLAUSE_PAUSE_SECONDS


def synth(model, speaker, text):
    chunks = chunk_text(normalize_text(text))
    if not chunks:
        raise ValueError("no readable text")

    pieces = []
    for index, chunk in enumerate(chunks):
        audio = model.apply_tts(text=chunk, speaker=speaker, sample_rate=SAMPLE_RATE)
        if hasattr(audio, "detach"):
            audio = audio.detach().cpu().numpy()
        samples = np.asarray(audio, dtype=np.float32).reshape(-1)
        if samples.size == 0:
            continue
        pieces.append(samples)
        if index < len(chunks) - 1:
            gap = int(SAMPLE_RATE * pause_after(chunk))
            pieces.append(np.zeros(max(gap, 0), dtype=np.float32))

    if not pieces:
        raise ValueError("the voice produced no audio")

    merged = np.concatenate(pieces)
    peak = float(np.max(np.abs(merged)))
    if peak > 0.0:
        merged = merged * (PEAK_TARGET / peak)

    # Short fades keep boundary clicks out of the final WAV.
    fade = min(merged.size // 2, int(0.008 * SAMPLE_RATE))
    if fade > 0:
        ramp = np.linspace(0.0, 1.0, fade, dtype=np.float32)
        merged[:fade] *= ramp
        merged[-fade:] *= ramp[::-1]

    return np.clip(np.round(merged * 32767.0), -32768, 32767).astype("<i2")


def wav_bytes(pcm):
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as output:
        output.setnchannels(1)
        output.setsampwidth(2)
        output.setframerate(SAMPLE_RATE)
        output.writeframes(pcm.tobytes())
    return buffer.getvalue()


def main():
    parser = argparse.ArgumentParser(description="Silero v5 Russian voice synthesis")
    parser.add_argument("--model", required=True, help="path to v5_6_ru.pt")
    parser.add_argument("--speaker", required=True, help="voice name, for example kseniya")
    args = parser.parse_args()

    text = sys.stdin.buffer.read().decode("utf-8", "replace")
    if text.strip() == "":
        print("silero_tts: empty text", file=sys.stderr)
        return 2

    torch.set_num_threads(max(1, min(8, os.cpu_count() or 4)))
    importer = torch.package.PackageImporter(args.model)
    model = importer.load_pickle("tts_models", "model")
    model.to("cpu")

    speakers = list(getattr(model, "speakers", []))
    if args.speaker not in speakers:
        print(
            "silero_tts: speaker %r is not in the model (%s)" % (args.speaker, ", ".join(speakers)),
            file=sys.stderr,
        )
        return 2

    pcm = synth(model, args.speaker, text)
    sys.stdout.buffer.write(wav_bytes(pcm))
    sys.stdout.buffer.flush()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
