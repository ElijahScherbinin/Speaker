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

The project is deployed inside WSL at `/home/main/speacker`. Clone it there
and run the stack from that directory:

```bash
git clone https://github.com/ElijahScherbinin/Speaker.git /home/main/speacker
cd /home/main/speacker
cp .env.example .env
```

Then set `LMSTUDIO_BASE_URL` in `.env` to the WSL gateway IP (see
[LMS Studio Address](#lm-studio-address)), and start:

```bash
docker compose build
docker compose up -d
```

On the first start a helper container (`speaches-preload`) waits for the
Speaches service, downloads the Whisper STT and Kokoro TTS models into the
`hf-hub-cache` volume and warms them with a tiny request, so the app is usable
right after startup. On later starts it exits almost immediately (models are
already downloaded). The only model not managed this way is the LLM you load
in LM Studio yourself.

- Frontend: http://localhost:8080
- Backend API: http://localhost:8000/api/health
- Speaches: http://localhost:9828/health

## Updating

```bash
cd /home/main/speacker
git pull
docker compose build
docker compose up -d
```

## How It Works

1. Press **Record** and speak; press it again (or wait for the 30 second limit)
   to stop. The utterance is recorded as 16 kHz mono WAV, transcribed and
   placed into the message input as editable text.
2. Speech is recognized in Russian and English only. The **language** selector
   forces one of them; in `auto` mode the backend compares segment confidences
   and drops low-confidence hallucinated segments (third-language output).
3. Check or edit the recognized text and press **Send** (or Enter) to deliver
   it to the tutor.
4. The LLM in LM Studio streams a tutor reply sentence by sentence.
5. Every finished sentence is synthesized by Kokoro TTS and played back.
   Pressing **Mute** interrupts the tutor at any time.
6. In **strict** correction mode every sent phrase is additionally analyzed,
   and mistakes appear in the corrections panel.
7. The latest session is stored in `localStorage` and restored on reload.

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
Models are downloaded into the `hf-hub-cache` Docker volume automatically by
the `speaches-preload` helper container on every `docker compose up -d`.
Deleting the volume (`docker compose down -v`) forces a re-download on the
next start; on slow connections let the helper container finish (watch it with
`docker compose logs -f speaches-preload`) before using the app.

**GPU.**
The default Speaches image is CPU-only (`latest-cpu`). For faster
transcription run a CUDA Speaches image and a GPU-enabled Docker setup;
nothing else in the project depends on the device type.

**Browser support.**
Voice capture uses the AudioWorklet API. Chrome and Edge are the target
browsers; microphone access requires `localhost` or HTTPS.

**Transcription returns an unexpected language.**
Recognition is restricted to Russian and English. In `auto` mode Whisper
sometimes appends low-confidence fragments in other languages; the backend
drops segments with high `no_speech_prob` or low `avg_logprob` and picks the
stronger of the two languages by total confidence. Use the **language**
selector to force Russian or English if a mixed phrase is misinterpreted.

**Microphone permission is denied or nothing is recorded.**
Check the browser address-bar permission. Recording starts after a click on
**Record** and stops on the second click; the tutor does not record while it
is speaking or generating a reply.
