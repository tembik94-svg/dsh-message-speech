"""Long-lived Silero Russian speech worker.

The host starts this once and keeps the loaded voice in memory, so only the
first reading pays the model start-up cost. Requests and replies are one JSON
line each; a successful reply names a temporary WAV the host reads and
removes immediately.

Usage:
    python silero_worker.py --model <v5_6_ru.pt> --out-dir <directory>
"""

import argparse
import json
import os
import sys
import uuid

from silero_tts import synth, wav_bytes


def reply(payload):
    print(json.dumps(payload, ensure_ascii=False), flush=True)


def main():
    parser = argparse.ArgumentParser(description="Silero v5 Russian voice worker")
    parser.add_argument("--model", required=True, help="path to v5_6_ru.pt")
    parser.add_argument("--out-dir", required=True, help="directory for completed WAV files")
    args = parser.parse_args()

    os.makedirs(args.out_dir, exist_ok=True)

    # Delayed import: the host sees "ready" only after torch and the weights
    # are fully loaded, so a queued request never races the model start-up.
    import torch

    torch.set_num_threads(max(1, min(8, os.cpu_count() or 4)))
    importer = torch.package.PackageImporter(args.model)
    model = importer.load_pickle("tts_models", "model")
    model.to("cpu")

    speakers = list(getattr(model, "speakers", []))
    reply({"ready": True, "speakers": speakers})

    for line in sys.stdin:
        line = line.strip()
        if line == "":
            continue
        try:
            request = json.loads(line)
        except Exception as error:
            reply({"ok": False, "error": "bad request: %s" % error})
            continue
        if request.get("type") == "shutdown":
            break

        request_id = request.get("id")
        try:
            speaker = request.get("speaker")
            if speaker not in speakers:
                raise ValueError("unknown speaker %r" % (speaker,))
            text = request.get("text", "")
            if not isinstance(text, str) or text.strip() == "":
                raise ValueError("empty text")
            pcm = synth(model, speaker, text)
            name = "%s-%s.wav" % (request_id, uuid.uuid4().hex)
            path = os.path.join(args.out_dir, name)
            temporary = path + ".part"
            with open(temporary, "wb") as output:
                output.write(wav_bytes(pcm))
            os.replace(temporary, path)
            reply({"id": request_id, "ok": True, "path": path})
        except Exception as error:
            reply({"id": request_id, "ok": False, "error": str(error)[:500]})

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
