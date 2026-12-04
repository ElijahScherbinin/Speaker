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
