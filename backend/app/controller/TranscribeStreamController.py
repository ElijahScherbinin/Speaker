import asyncio
import contextlib
import json
from urllib.parse import quote

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from websockets.asyncio.client import ClientConnection
from websockets.asyncio.client import connect as upstream_websocket_connect
from websockets.exceptions import ConnectionClosed

from app.config.ApplicationConfig import ApplicationConfig

WS_CLOSE_NORMAL = 1000
REALTIME_VAD_THRESHOLD = 0.9
REALTIME_VAD_PREFIX_PADDING_MS = 0
REALTIME_VAD_SILENCE_DURATION_MS = 550


class TranscribeStreamController:
    def __init__(self, application_config: ApplicationConfig) -> None:
        self._application_config = application_config
        self.router = APIRouter(prefix="/api/dialogue", tags=["dialogue"])
        self.router.add_api_websocket_route(
            path="/transcribe-stream",
            endpoint=self.relate_transcription_stream,
        )

    async def relate_transcription_stream(self, websocket: WebSocket) -> None:
        await websocket.accept()
        upstream_uri = self._build_upstream_uri()
        try:
            async with upstream_websocket_connect(
                upstream_uri, ping_interval=None, ping_timeout=None
            ) as upstream_socket:
                await self._send_realtime_session_update(upstream_socket)
                await self._relay_both_directions(websocket, upstream_socket)
        except (TimeoutError, WebSocketDisconnect, ConnectionClosed, OSError):
            pass
        finally:
            with contextlib.suppress(Exception):
                await websocket.close()

    async def _send_realtime_session_update(self, upstream_socket: ClientConnection) -> None:
        await asyncio.sleep(0.1)
        session_update_payload = {
            "type": "session.update",
            "session": {
                "input_audio_transcription": {
                    "model": self._application_config.whisper_model,
                },
                "turn_detection": {
                    "type": "server_vad",
                    "threshold": REALTIME_VAD_THRESHOLD,
                    "prefix_padding_ms": REALTIME_VAD_PREFIX_PADDING_MS,
                    "silence_duration_ms": REALTIME_VAD_SILENCE_DURATION_MS,
                    "create_response": False,
                },
            },
        }
        await upstream_socket.send(json.dumps(session_update_payload))

    def _build_upstream_uri(self) -> str:
        speaches_ws_base_url = self._application_config.speaches_base_url.replace(
            "http://", "ws://"
        )
        whisper_model = quote(self._application_config.whisper_model, safe="")
        return f"{speaches_ws_base_url}/realtime?model={whisper_model}"

    async def _relay_both_directions(
        self,
        frontend_socket: WebSocket,
        upstream_socket: ClientConnection,
    ) -> None:
        client_to_upstream_task = asyncio.create_task(
            self._relay_client_to_upstream(frontend_socket, upstream_socket)
        )
        upstream_to_client_task = asyncio.create_task(
            self._relay_upstream_to_client(frontend_socket, upstream_socket)
        )
        done_tasks, pending_tasks = await asyncio.wait(
            {client_to_upstream_task, upstream_to_client_task},
            return_when=asyncio.FIRST_COMPLETED,
        )
        for done_task in done_tasks:
            with contextlib.suppress(Exception):
                done_task.result()
        for pending_task in pending_tasks:
            pending_task.cancel()

    async def _relay_client_to_upstream(
        self,
        frontend_socket: WebSocket,
        upstream_socket: ClientConnection,
    ) -> None:
        try:
            while True:
                frontend_message = await frontend_socket.receive_text()
                await upstream_socket.send(frontend_message)
        except (WebSocketDisconnect, ConnectionClosed):
            with contextlib.suppress(Exception):
                await upstream_socket.close(code=WS_CLOSE_NORMAL)

    async def _relay_upstream_to_client(
        self,
        frontend_socket: WebSocket,
        upstream_socket: ClientConnection,
    ) -> None:
        try:
            async for upstream_message in upstream_socket:
                if isinstance(upstream_message, bytes):
                    continue
                await frontend_socket.send_text(upstream_message)
        except (WebSocketDisconnect, ConnectionClosed):
            with contextlib.suppress(Exception):
                await frontend_socket.close(code=WS_CLOSE_NORMAL)
