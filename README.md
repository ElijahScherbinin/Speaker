# Speaker

Fully local web application for spoken English practice with an AI tutor.
Browser microphone → STT (Speaches / faster-whisper) → LLM (LM Studio) →
TTS (Speaches / Kokoro). No cloud services are involved.

## Prerequisites

- Windows with WSL2 (Ubuntu), Docker Engine inside WSL.
- LM Studio on Windows with an instruct model loaded.
  In LM Studio: Settings → Developer → enable the server and
  "Serve on Local Network".

## First Run

```bash
cd /mnt/d/Development/LLM/Speaker
cp .env.example .env
docker compose build
docker compose up -d
```

- Frontend: http://localhost:8080
- Backend API: http://localhost:8000/api/health
- Speaches: http://localhost:9828/health

## Updating

```bash
cd /mnt/d/Development/LLM/Speaker
git pull
docker compose build
docker compose up -d
```

## How It Works

1. The browser captures your voice with an AudioWorklet, trims silence with a
   VAD and records each utterance as 16 kHz mono WAV (utterances longer than
   30 seconds are cut off).
2. The utterance is transcribed by Speaches (faster-whisper).
3. The LLM in LM Studio streams a tutor reply sentence by sentence.
4. Every finished sentence is synthesized by Kokoro TTS and played back.
   Pressing **Mute** interrupts the tutor at any time.
5. In **strict** correction mode every user phrase is additionally analyzed,
   and mistakes appear in the corrections panel.
6. The latest session is stored in `localStorage` and restored on reload.

## Smoke Check

With the stack running, verify the full pipeline from Windows PowerShell:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\smoke-check.ps1
```

It checks backend health, frontend availability, WAV transcription, a streamed
tutor turn and speech synthesis, printing PASS/FAIL per step.

## LM Studio Address

Containers reach LM Studio through `host.docker.internal`, which resolves to
the WSL gateway IP. If `GET /api/health` shows `lmstudio: down`, check that the
LM Studio server is running and "Serve on Local Network" is enabled, then
update `LMSTUDIO_BASE_URL` in `.env` if the gateway IP changed:

```bash
ip route show default
```

## Quality Gates

```bash
uv tool run ruff check backend/app
uv tool run --with fastapi --with httpx --with pydantic --with pydantic-settings \
  --with pytest --with pytest-asyncio --with respx mypy backend/app
cd frontend && npm install && npm run lint && npm run typecheck && npm test
```

## FAQ

**`lmstudio: down` in `/api/health`.**
The LM Studio server is not reachable. Make sure it is running with
"Serve on Local Network" enabled. Containers reach it through
`host.docker.internal` (the WSL gateway IP), which can change after a WSL
restart — update `LMSTUDIO_BASE_URL` in `.env` and run
`docker compose up -d backend` again.

**Ports.**
Frontend is published on `8080`, backend on `8000`, Speaches on `9828`.
If a port is taken, change the left side of the `ports:` mapping in
`docker-compose.yml` (and `VITE_API_BASE_URL` if the backend port changed).

**Whisper/Kokoro model cache.**
Models are downloaded into the `hf-hub-cache` Docker volume on first use.
Deleting the volume (`docker compose down -v`) forces a re-download; on slow
connections pre-download models into the volume manually instead.

**GPU.**
The default Speaches image is CPU-only (`latest-cpu`). For faster
transcription run a CUDA Speaches image and a GPU-enabled Docker setup;
nothing else in the project depends on the device type.

**Browser support.**
Voice capture uses the AudioWorklet API. Chrome and Edge are the target
browsers; microphone access requires `localhost` or HTTPS.

**Microphone permission is denied or nothing is recorded.**
Check the browser address-bar permission. Recording starts after a click on
**Start listening**; the tutor listens only while it is not speaking
(half-duplex mode).
