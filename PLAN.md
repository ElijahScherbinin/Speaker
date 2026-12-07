# План реализации проекта Speaker

Приложение для тренировки разговорного английского: пользователь говорит в микрофон,
речь локально распознаётся (STT), отправляется в LLM (LM Studio), ответ стримится
в интерфейс и озвучивается (TTS). Всё полностью локально.

Правила кода — в [AGENTS.md](AGENTS.md). План дополняет их: что строим, в каком порядке,
по каким критериям принимаем этапы.

---

## 1. Цели и рамки

**Цель (product goal):** разговорная практика английского с «репетитором», который
поддерживает диалог и исправляет ошибки, без облаков и внешних сервисов.

**В рамки входит:**
- браузерный интерфейс: запись микрофона, история диалога, озвучка ответов;
- STT/TTS через Speaches (faster-whisper + Kokoro) в Docker;
- LLM через LM Studio на хосте (OpenAI-совместимый API);
- стриминг ответа + озвучка по предложениям (низкая задержка);
- режимы репетитора: уровень языка, сценарии, разбор ошибок;
- история сессий в браузере (localStorage);
- развёртывание через docker-compose.

**Не входит (non-goals первой версии):**
- аккаунты, многопользовательность, серверная БД (история — в localStorage);
- мобильные приложения;
- распознавание/озвучка языков кроме английского;
- стриминговый STT «на лету» (sherpa-onnx) — возможный этап 6+;
- оценка произношения по аудио (только по транскрипту).

---

## 2. Архитектура

```
Браузер (frontend, static)
│  MediaRecorder/AudioWorklet → WAV 16 kHz mono
│  1) POST /api/dialogue/transcribe        (аудио → текст)
│  2) POST /api/dialogue/turn/stream       (SSE: токены ответа)
│  4) POST /api/dialogue/synthesize        (предложение → mp3)
│  5) POST /api/corrections/analyze        (реплика → разбор ошибок)
▼
FastAPI backend (Docker :8000)
│  SpeechTranscriptionRepository ──► Speaches :9828 /v1/audio/transcriptions
│  ChatCompletionRepository ──────► LM Studio (host.docker.internal:1234/v1)
│  SpeechSynthesisRepository ─────► Speaches :9828 /v1/audio/speech
▼
Speaches (Docker :9828) — faster-whisper STT + Kokoro TTS, кэш моделей в volume
```

Ключевые решения:
- Разбиение стрима на предложения — **на фронтенде** (`SentenceSplitUtils`): бэкенд
  остаётся тонким, паузы между предложениями не зависят от Round-trip до бэкенда.
- TTS-запросы на каждое предложение идут с фронтенда, очередь воспроизведения —
  тоже на фронтенде (перебивание собеседника = очистка очереди).
- История диалога хранится на фронтенде и передаётся в `turn/stream` целиком —
  бэкенд не хранит состояние сессий (stateless, проще масштабировать и отлаживать).
- Вся «педагогика» — системные промпты, собираемые `TutorPromptService` на бэкенде
  по параметрам (уровень, сценарий, строгость исправлений).

---

## 3. Технологический стек

| Слой | Технология |
|---|---|
| Backend | Python 3.11+, FastAPI, uvicorn, httpx, pydantic v2 |
| Линт/типизация backend | Ruff, mypy |
| Тесты backend | pytest, pytest-asyncio, respx (мок httpx) |
| Frontend | TypeScript (strict), Vite, vanilla DOM (без фреймворка в v1) |
| Линт/формат frontend | ESLint, Prettier (2 пробела, одинарные кавычки, `;`, ширина 100) |
| Тесты frontend | Vitest |
| STT/TTS | Speaches (`ghcr.io/speaches-ai/speaches`) |
| LLM | LM Studio на хосте (Llama 3.1 8B Instruct Q4 или Qwen 2.5 7B Instruct) |
| Развёртывание | docker compose (backend + frontend + speaches) |
| Среда развёртывания | WSL2 Ubuntu 26.04 (Docker Engine 29 + Compose 2.40 внутри WSL) |

Модели по умолчанию:
- STT: `deepdml/faster-whisper-large-v3-turbo-ct2` (int8) — CPU-совместимо, качество уровня large-v3;
- TTS: `hexgrad/Kokoro-82M`, голос `af_heart`;
- LLM: любая instruct-модель 7–8B Q4_K_M с хорошим английским.

---

## 4. Контракты

### 4.1. REST/SSE API бэкенда

| Метод | Путь | Вход | Выход |
|---|---|---|---|
| GET | `/api/health` | — | статус LM Studio / Speaches |
| POST | `/api/dialogue/transcribe` | multipart: аудио WAV | `TranscriptionResultDto` |
| POST | `/api/dialogue/turn/stream` | `DialogueTurnRequestDto` | SSE: `token` / `done` события |
| POST | `/api/dialogue/synthesize` | `SynthesisRequestDto` | `audio/mpeg` |
| POST | `/api/corrections/analyze` | `CorrectionAnalysisRequestDto` | `CorrectionReportDto` |
| GET | `/api/tutor/scenarios` | — | список сценариев и уровней |

### 4.2. Доменные модели (общие для бэкенда и фронтенда, зеркально)

- `DialogueRole` (enum): `system | user | tutor`
- `Message`: роль, текст, отметка времени
- `DialogueSession`: id, уровень (`TutorLevel`: A2…C1), сценарий, сообщения
- `Correction`: фрагмент ученика, исправление, объяснение, категория
  (grammar / vocabulary / collocation)
- `TutorScenario`: id, название, системный промпт-фрагмент (например, «At the coffee shop»)

### 4.3. DTO

Backend (pydantic): `DialogueTurnRequestDto`, `ChatCompletionChunkDto`,
`TranscriptionResultDto`, `SynthesisRequestDto`, `CorrectionAnalysisRequestDto`,
`CorrectionReportDto`, `TutorScenarioDto`, `HealthStatusDto`.

Frontend (TS-интерфейсы): зеркальные `*.dto.ts`.

---

## 5. Структура репозитория

```
Speaker/
  AGENTS.md                      # правила кода
  PLAN.md                        # этот план
  README.md                      # запуск, настройка LM Studio
  docker-compose.yml
  backend/
    Dockerfile
    pyproject.toml               # ruff + mypy + pytest конфигурация
    app/
      main.py                    # сборка приложения, DI-композиция
      config/
        ApplicationConfig.py     # env-конфиг (base_url сервисов, модели)
      controller/
        HealthController.py
        DialogueController.py
        CorrectionController.py
        TutorScenarioController.py
      service/
        DialogueTurnService.py   # оркестрация одного хода: prompt → LLM stream
        TutorPromptService.py    # сборка системного промпта
        CorrectionAnalysisService.py
      repository/
        BaseHttpClient.py        # общий httpx-клиент (таймауты, ретраи)
        ChatCompletionRepository.py      # LM Studio
        SpeechTranscriptionRepository.py # Speaches STT
        SpeechSynthesisRepository.py     # Speaches TTS
      dto/                       # pydantic-модели транспорта
      model/                     # Message, DialogueSession, Correction, ...
      mapper/
        MessageMapper.py
        CorrectionMapper.py
      utils/
        SentenceSplitUtils.py    # разбиение текста на предложения (тесты!)
  frontend/
    Dockerfile
    package.json  tsconfig.json  vite.config.ts  eslint.config.js
    src/
      controller/                # обработчики UI-событий
        MicrophoneRecordingController.ts
        DialogueChatController.ts
        AudioPlaybackController.ts
        CorrectionPanelController.ts
        SessionHistoryController.ts
      service/
        DialogueTurnStreamService.ts    # SSE-клиент, события токенов
        SpeechRecorderService.ts        # getUserMedia + AudioWorklet → WAV
        AudioQueuePlaybackService.ts    # очередь <audio>, прерывание
        LocalSessionStorageService.ts   # история в localStorage
      repository/
        SpeakerApiClient.ts      # HTTP к бэкенду (fetch + SSE)
      dto/                       # зеркальные TS-типы
      model/
      mapper/
      utils/
        SentenceSplitUtils.ts
        PcmWavEncoderUtils.ts    # PCM-чанки → WAV Blob
        SilenceDetectorUtils.ts  # RMS-детекция конца фразы
      view/                      # DOM-компоненты (index.html + модули разметки)
  scripts/
    smoke-check.ps1              # проверка доступности LM Studio/Speaches
```

Примечание: frontend — только TypeScript (`.ts`); строка
`MicrophoneRecordingController.py → .ts` в схеме — опечатка-заглушка, в репозитории
файл будет `MicrophoneRecordingController.ts`.

---

## 6. Этапы реализации

Каждый этап завершается работающим, проверяемым состоянием (Definition of Done).
Слои внутри этапов: сначала model/dto, потом repository, потом service, потом
controller — зависимости направлены вниз.

### Этап 0. Инфраструктура и скелет (0,5–1 день)

**Задачи:**
1. `docker-compose.yml`: `backend` (:8000), `frontend` (dev-server Vite :5173),
   `speaches` (:9828), volume под кэш HuggingFace, `extra_hosts` для
   `host.docker.internal`.
2. Backend-скелет: `main.py` с композицией зависимостей (конструкторное DI,
   без глобальных синглтонов), `ApplicationConfig` из env, `HealthController`
   c реальной проверкой LM Studio и Speaches.
3. Frontend-скелет: Vite + strict TS, ESLint/Prettier по AGENTS.md, пустые каталоги
   слоёв, страница-заглушка.
4. `pyproject.toml` (ruff, mypy strict, pytest), vitest.
5. `README.md`: установка LM Studio, включение сервера, первый запуск compose.

**DoD:**
- `docker compose up` поднимает все три сервиса; `GET /api/health` возвращает
  статусы обоих внешних сервисов;
- `ruff check`, `mypy`, `eslint`, `prettier --check` — чисто;
- в LM Studio загружена модель, из контейнера бэкенда она доступна.

**Примечание (WSL2):** деплой выполняется в WSL Ubuntu (Docker Engine установлен
внутри WSL, не Docker Desktop). Команды compose запускаются из `/mnt/d/Development/LLM/Speaker`.
Доступ к LM Studio — через IP шлюза WSL (`ip route show default`, сейчас `172.27.48.1`),
не через `localhost`; `host.docker.internal` из Linux-контейнеров не работает
без `extra_hosts: ["host.docker.internal:host-gateway"]` в compose.
На 04.12.2026 LM Studio на `172.27.48.1:1234` из WSL недоступна — при старте этапа 0
нужно проверить, что сервер LM Studio запущен и слушает на всех интерфейсах
(Settings → Developer → «Serve on Local Network»), иначе использовать зеркалирование
(natNetwork) или обновить IP шлюза.

### Этап 1. MVP-цикл «нажал → сказал → услышал» (1–2 дня)

Цель: полный цикл без стриминга — запись целиком, ответ целиком, озвучка целиком.

**Backend:**
1. `model/`: `DialogueRole`, `Message`, `DialogueSession`, `TutorLevel`,
   `TutorScenario`, `Correction`.
2. `dto/` + `mapper/`: `MessageMapper` (dto ↔ model).
3. `repository/`:
   - `BaseHttpClient` (httpx.AsyncClient, таймауты, базовые URL из конфига);
   - `SpeechTranscriptionRepository.transcribe_recorded_audio(audioWav, model)` → текст;
   - `ChatCompletionRepository.complete_chat(messages, model, temperature)` → полный текст
     (без стрима);
   - `SpeechSynthesisRepository.synthesize_speech(text, voice, speed)` → байты аудио.
4. `service/`:
   - `TutorPromptService.build_system_prompt(level, scenario)` — каркас: короткие ответы,
     follow-up вопросы, формат «💡 By the way: …» для исправлений;
   - `DialogueTurnService.process_dialogue_turn(session, userText)`:
     prompt + история + реплика → ответ репетитора (получает репозитории через
     конструктор).
5. `controller/`: `DialogueController` с тремя роутами (`transcribe`, `turn`,
   `synthesize`) — только валидация dto, вызов сервиса, формирование ответа.

**Frontend:**
1. `model/`, `dto/`, `mapper/` — зеркально.
2. `repository/SpeakerApiClient`: `transcribe_audio`, `send_dialogue_turn`,
   `synthesize_speech`.
3. `service/SpeechRecorderService`: `getUserMedia`, `MediaRecorder`, стоп по кнопке.
4. `service/AudioQueuePlaybackService`: очередь Blob-ов в `<audio>`.
5. `controller/`: `MicrophoneRecordingController` (кнопка «запись»),
   `DialogueChatController` (ввод → транскрипция → ответ → озвучка, отрисовка чата).
6. `view/`: минимальная разметка чата.

**DoD:**
- пользователь: говорит фразу → видит свой транскрипт → видит ответ репетитора →
  слышит его голосом; история ходов видна;
- разговор держит 10+ реплик подряд (история не теряется);
- юнит-тесты: `SentenceSplitUtils`, `TutorPromptService`, `MessageMapper`,
  `DialogueTurnService` (репозитории замоканы интерфейсами);
- ручной чек-лист прогнан.

### Этап 2. Стриминг и озвучка по предложениям (1–2 дня)

Цель: первый звук через ~2–3 с после конца реплики, ощущение живого диалога.

**Backend:**
1. `ChatCompletionRepository.stream_chat_completion(...)` — async-генератор чанков
   (SSE от LM Studio).
2. `DialogueController.turn_stream` — SSE-эндпоинт: события `token` (текст) и `done`.
3. `dto/ChatCompletionChunkDto`.

**Frontend:**
1. `utils/SentenceSplitUtils.split_text_into_sentences(streamBuffer)` — инкрементное
   разбиение (не рвать `Mr.`, `e.g.`, числа с точкой — таблица исключений + тесты).
2. `service/DialogueTurnStreamService`: fetch-стрим SSE, callback `onToken`,
   `onSentenceComplete`, `onDone`.
3. `service/AudioQueuePlaybackService`: по `onSentenceComplete` — запрос TTS,
   постановка в очередь, последовательное воспроизведение;
   `interrupt_playback()` — очистка очереди (кнопка «Стоп»).
4. `controller/DialogueChatController`: печать текста по токенам, запуск озвучки,
   блокировка ввода на время хода, кнопка прерывания.

**DoD:**
- текст появляется по мере генерации; озвучка начинается до завершения генерации;
- «Стоп» останавливает звук и разблокирует ввод;
- метрика: от отпускания кнопки записи до первого звука ≤ 4 с на CPU;
- юнит-тесты инкрементного сплиттера (включая `Mr.` / `3.14` / многоточие).

### Этап 3. Педагогика: сценарии и разбор ошибок (1–2 дня)

**Backend:**
1. `TutorPromptService`: режимы — free talk / ролевой сценарий / строгий режим;
   параметр `TutorLevel`; каталог `TutorScenario` (5–8 сценариев: кафе, аэропорт,
   собеседование, small talk…).
2. `CorrectionAnalysisService.analyze_student_utterance(userText, level)` — второй
   «тихий» вызов LLM с требованием JSON-ответа; парсинг с защитой от кривого JSON
   (regex-извлечение, повторный запрос при сбое).
3. `CorrectionController` + `CorrectionMapper`.
4. `GET /api/tutor/scenarios` + `TutorScenarioController`.

**Frontend:**
1. Панель выбора уровня и сценария (`SessionHistoryController` — начало сессии).
2. `CorrectionPanelController`: карточки исправлений под репликой ученика
   (фрагмент → исправление → объяснение), сводка «ошибки за сессию».
3. `LocalSessionStorageService`: сохранение сессий, возобновление последней,
   список прошлых сессий.
4. Отображение «💡 By the way: …» из основного ответа — стилизованным блоком.

**DoD:**
- можно выбрать уровень и сценарий — тон ответа меняется;
- каждая реплика ученика с ошибкой получает карточку разбора;
- сессия переживает перезагрузку страницы;
- тесты: `CorrectionAnalysisService` (мок LLM, кривой JSON), парсинг сценариев.

### Этап 4. Качество аудио и UX (1–2 дня)

**Frontend:**
1. `service/SpeechRecorderService` v2: `AudioWorklet` → PCM 16 кГц mono →
   `PcmWavEncoderUtils` → WAV (надёжность транскрипции, меньше трафика).
2. `utils/SilenceDetectorUtils`: RMS-порог, ~1 с тишины → автоматический стоп
   записи; индикатор уровня микрофона.
3. Индикаторы состояний: запись / распознавание / думает / говорит.
4. Обработка ошибок: недоступен бэкенд/Speaches/LM Studio — понятные сообщения,
   кнопка «повторить»; таймауты.
5. Ограничение записи 30 с с предупреждением.

**Backend:**
- валидация формата/размера аудио в `transcribe`; понятные HTTP-ошибки (400/502/504)
  с текстом для UI.

**DoD:**
- конец фразы детектится тишиной (не нужно жать «стоп»);
- webm-запись заменена WAV, транскрипция стабильна;
- отключение любого сервиса даёт внятное сообщение, а не «молчание».

### Этап 5. Тесты, сборка, релиз v1 (1 день)

1. Prod-сборка frontend (`vite build`) — отдача статики nginx-контейнером или
   FastAPI (`StaticFiles`); финальный `docker-compose.yml` без dev-сервера.
2. Полный прогон: `ruff check`, `ruff format --check`, `mypy`, `pytest`,
   `eslint`, `prettier --check`, `vitest run`, `tsc --noEmit`.
3. Интеграционный smoke: `scripts/smoke-check.ps1` (health → транскрипция
   тестового WAV → короткий ход → синтез).
4. README: скриншоты, настройка моделей, FAQ (порты, кэш, GPU).

**DoD (релиз):**
- `docker compose up` на чистой машине → рабочий диалог ≤ 5 команд;
- чек-лист AGENTS.md пройден по всем файлам;
- ручной сценарий «5 минут практики» выполняется без сбоев.

### Этап 6 (опционально, после v1)

- Стриминговый STT (sherpa-onnx WebSocket): транскрипция во время речи, VAD,
  мгновенные прерывания.
- Статистика прогресса: новые слова, динамика ошибок по категориям, график.
- Серверное хранение сессий (SQLite) — если понадобится статистика между машинами.
- Озвучка русского текста системных сообщений (второй TTS-голос).

---

## 7. Порядок работ внутри этапа (шаблон)

1. Доменные модели и enum-ы (`model/`).
2. DTO и мапперы (`dto/`, `mapper/`).
3. Репозитории: интерфейс → реализация → мок-тесты.
4. Сервисы: бизнес-логика, юнит-тесты с мок-репозиториями.
5. Контроллеры: валидация dto, вызов сервиса.
6. Frontend: repository → service → utils → controller → view.
7. Прогон линтеров и типизации, ручной чек-лист этапа.

Класс-заготовка (соответствие AGENTS.md):

```python
class DialogueTurnService:
    def __init__(
        self,
        chat_completion_repository: ChatCompletionRepository,
        tutor_prompt_service: TutorPromptService,
    ) -> None: ...

    def process_dialogue_turn(self, dialogue_session: DialogueSession, user_text: str) -> str: ...

    def _build_dialogue_history_messages(self, dialogue_session: DialogueSession) -> list[Message]: ...
```

---

## 8. Вехи

| Веха | Что можно делать | После этапа |
|---|---|---|
| M0 | Сервисы подняты, health зелёный | 0 |
| M1 | Полный голосовой цикл «сказал → услышал» | 1 |
| M2 | Живой диалог: стриминг + озвучка по предложениям | 2 |
| M3 | Репетитор: уровни, сценарии, разбор ошибок, история | 3 |
| M4 | Устойчивый UX: авто-стоп по тишине, WAV, обработка ошибок | 4 |
| M5 | Релиз v1: prod-compose, тесты, README | 5 |

Итого оценка: ~5–8 рабочих дней в спокойном темпе; M1 достижим за один вечер
после M0.

---

## 9. Риски и меры

| Риск | Мера |
|---|---|
| Speaches плохо переваривает webm/ogg | WAV 16 kHz mono с этапа 4 (MVP терпит webm) |
| LM Studio недоступна из контейнера | IP шлюза WSL из `ip route show default` как base_url + `extra_hosts: host-gateway`; проверка в `/api/health`; README |
| Первый запуск качает модели (нет сети) | Кэш HF в compose-volume; документировать первичный прогон |
| Автоплей аудио заблокирован браузером | Первый `play()` — по клику пользователя (кнопка «Start session») |
| LLM возвращает кривой JSON в анализе ошибок | Регексы-извлечение + повторный запрос; дефолт «нет исправлений» |
| Whisper «на слуху» долго на длинных репликах | Лимит записи 30 с + предупреждение |
| TTS-очередь «залипает» при перебивании | Единый владелец очереди (`AudioQueuePlaybackService`), идемпотентный `interrupt_playback` |
| Chrome-only API (AudioWorklet) | Accept: Chrome/Edge — целевые браузеры v1; fallback `MediaRecorder` остаётся с этапа 1 |

---

## 10. Метрики приёмки (что считаем успехом)

- Задержка «конец реплики → первый звук»: ≤ 4 с CPU, ≤ 2 с GPU.
- Точность транскрипта: short phrases уровня B1 распознаются без искажения ошибок
  ученика (ручная проверка на 20 фразах).
- Стабильность: сессия 20+ реплик без потери истории и зависаний очереди.
- Локальность: `docker compose up` работает при выключенном интернете
  (после первичной загрузки моделей).
