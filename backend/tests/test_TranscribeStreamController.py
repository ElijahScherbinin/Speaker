import json
from typing import TYPE_CHECKING, cast

import pytest
from fastapi import WebSocketDisconnect
from websockets.exceptions import ConnectionClosedError
from websockets.frames import Close

from app.config.ApplicationConfig import ApplicationConfig
from app.controller.TranscribeStreamController import (
    WS_CLOSE_NORMAL,
    TranscribeStreamController,
)

if TYPE_CHECKING:
    from fastapi import WebSocket
    from websockets.asyncio.client import ClientConnection


class RecordingUpstreamSocket:
    def __init__(self) -> None:
        self._sent_texts: list[str] = []

    @property
    def sent_texts(self) -> list[str]:
        return self._sent_texts

    async def send(self, message_text: str) -> None:
        self._sent_texts.append(message_text)


class RecordingFrontendSocket:
    def __init__(self) -> None:
        self._pending_messages = ["audio-chunk"]

    async def receive_text(self) -> str:
        if len(self._pending_messages) == 0:
            raise WebSocketDisconnect(code=WS_CLOSE_NORMAL)
        return self._pending_messages.pop(0)


class FailingUpstreamSocket:
    def __init__(self) -> None:
        self.close_codes: list[int] = []

    async def send(self, message_text: str) -> None:
        raise ConnectionClosedError(None, Close(1006, ""), None)

    async def close(self, code: int = WS_CLOSE_NORMAL) -> None:
        self.close_codes.append(code)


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


@pytest.mark.asyncio()
async def test_client_relay_closes_upstream_when_connection_drops() -> None:
    transcribe_stream_controller = TranscribeStreamController(ApplicationConfig())
    frontend_socket = RecordingFrontendSocket()
    upstream_socket = FailingUpstreamSocket()

    await transcribe_stream_controller._relay_client_to_upstream(
        cast("WebSocket", frontend_socket),
        cast("ClientConnection", upstream_socket),
    )

    assert upstream_socket.close_codes == [WS_CLOSE_NORMAL]
