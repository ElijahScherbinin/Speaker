# Speaker

Fully local web application for spoken English practice with an AI tutor.
Browser microphone → STT (whisper.cpp server / whisper) → LLM (llama.cpp server) →
TTS (llama.cpp server / Kokoro). No cloud services are involved.

## Prerequisites

- Windows with WSL2 (Ubuntu), Docker Engine inside WSL.

## First Run

The project is deployed inside WSL at `/home/main/speacker`. Clone it there
and run the stack from that directory:

```bash
git clone https://github.com/ElijahScherbinin/Speaker.git /home/main/speacker
cd /home/main/speacker
cp .env.example .env
```

Start the stack (defaults in `.env.example` already point the backend at the
in-stack LLM server):

```bash
docker compose build
docker compose up -d
```

On the first start the helper container prepares the models:

- `llama-model-fetch` downloads the LLM GGUF
  (`lmstudio-community/gemma-4-E4B-it-GGUF`, ~5.0 GB), the Kokoro TTS GGUF
  (`ggml-org/Kokoro-82M-GGUF`, ~270 MB) and the Whisper ggml model (`small`,
  ~466 MB) into the `cache_models` directory next to `docker-compose.yml`,
  renaming them to the fixed
  file names `llm-model.gguf`, `kokoro-model.gguf`, `kokoro-mmproj.gguf` and
  `whisper-model.bin`.
- `llama-server` (llama.cpp) serves the LLM as an OpenAI-compatible API on port
  8081, `llama-tts-server` serves Kokoro TTS on port 8082, `whisper-server`
  (whisper.cpp) serves STT on port 8083.

Both helpers exit almost immediately on later starts (models are already
downloaded).

- Frontend: http://localhost:8080
- Backend API: http://localhost:8000/api/health
- LLM server: http://localhost:8081 (OpenAI-compatible `/v1`)
- TTS server: http://localhost:8082 (`/v1/audio/speech`)
- STT server: http://localhost:8083 (`/inference`)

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
4. The LLM server (llama.cpp) streams a tutor reply sentence by sentence.
5. Every finished sentence is synthesized by Kokoro TTS (llama.cpp) and played
   back. Pressing **Mute** interrupts the tutor at any time.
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

## Changing the LLM Model

The LLM runs as the `llama-server` container (llama.cpp, CPU build). To use a
different GGUF model, set in `.env`:

```bash
LLM_MODEL=<hf repo id with single-file GGUF weights>
```

The fetcher picks the best single-file quantization automatically
(Q4_K_M, then Q4_K_S, Q4_0, Q5_K_M, ...) and stores it as a fixed
`llm-model.gguf` in the `cache_models` directory; the same `LLM_MODEL`
value is used as the model alias by the backend and `llama-server`. After
changing it run `docker compose up -d llama-model-fetch llama-server`.

## Quality Gates

```bash
uv tool run ruff check backend/app
uv tool run --with fastapi --with httpx --with pydantic --with pydantic-settings \
  --with pytest --with pytest-asyncio --with respx mypy backend/app
cd frontend && npm install && npm run lint && npm run typecheck && npm test
```

## FAQ

**`llama-server: down` in `/api/health`.**
The LLM container is still loading the model into RAM (~4.8 GB) or the fetch
container is still downloading it. Check `docker compose logs -f llama-server`
and `docker compose logs -f llama-model-fetch`. The first load can take a
minute; after that the server stays ready.

**Ports.**
Frontend is published on `8080`, backend on `8000`, LLM server on `8081`,
TTS server on `8082`, STT server on `8083`.
If a port is taken, change the left side of the `ports:` mapping in
`docker-compose.yml` (and `VITE_API_BASE_URL` if the backend port changed).

**Model cache.**
All models are downloaded into the `cache_models` directory next to
`docker-compose.yml` (bind-mounted into the containers as `/models`)
automatically by the `llama-model-fetch` helper container on every
`docker compose up -d`. Deleting the directory contents
(`rm -rf cache_models/*`) forces a re-download on the next start; on slow
connections let the helper container finish (watch it with
`docker compose logs -f llama-model-fetch`) before using the app.

**`Warning: You are sending unauthenticated requests to the HF Hub`.**
This is informational, not an error: the models are public and download
anonymously. To get higher rate limits and faster downloads, create a free
token at https://huggingface.co/settings/tokens and put it into `HF_TOKEN`
in `.env`, then run `docker compose up -d llama-model-fetch`. An empty
`HF_TOKEN` keeps anonymous access.

**GPU.**
The `llama-server`, `llama-tts-server` and `whisper-server` containers request
all GPUs through the NVIDIA device plugin. For CPU-only hosts remove the
`deploy.resources` blocks and switch the images to `ghcr.io/ggml-org/llama.cpp:server`
and `ghcr.io/ggml-org/whisper.cpp:main`; nothing else in the project depends
on the device type.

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
