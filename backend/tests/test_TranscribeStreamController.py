import json
from typing import TYPE_CHECKING, cast

import pytest

from app.config.ApplicationConfig import ApplicationConfig
from app.controller.TranscribeStreamController import TranscribeStreamController

if TYPE_CHECKING:
    from websockets.asyncio.client import ClientConnection


class RecordingUpstreamSocket:
    def __init__(self) -> None:
        self._sent_texts: list[str] = []

    @property
    def sent_texts(self) -> list[str]:
        return self._sent_texts

    async def send(self, message_text: str) -> None:
        self._sent_texts.append(message_text)


@pytest.mark.asyncio()
async def test_session_update_configures_transcription_without_generated_responses() -> None:
    application_config = ApplicationConfig(whisper_model="test-whisper")
    transcribe_stream_controller = TranscribeStreamController(application_config)
    upstream_socket = RecordingUpstreamSocket()

    await transcribe_stream_controller._send_realtime_session_update(
        cast("ClientConnection", upstream_socket)
    )

    session_update_payload = json.loads(upstream_socket.sent_texts[0])
    session_payload = session_update_payload["session"]
    assert session_payload["input_audio_transcription"]["model"] == "test-whisper"
    assert session_payload["turn_detection"]["create_response"] is False
    assert session_payload["turn_detection"]["type"] == "server_vad"
