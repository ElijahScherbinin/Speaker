import io
import json
import math
import os
import struct
import time
import urllib.error
import urllib.request
import wave

SPEACHES_BASE_URL = os.environ.get("SPEACHES_BASE_URL", "http://speaches:8000")
WHISPER_MODEL = os.environ.get("WHISPER_MODEL", "deepdml/faster-whisper-large-v3-turbo-ct2")
TTS_MODEL = os.environ.get("TTS_MODEL", "speaches-ai/Kokoro-82M-v1.0-ONNX")
TTS_VOICE = os.environ.get("TTS_VOICE", "af_heart")
HEALTH_CHECK_TIMEOUT_SECONDS = 300
HEALTH_CHECK_INTERVAL_SECONDS = 2
HTTP_STATUS_OK = 200


def build_tone_wav_bytes(sample_rate: int, duration_seconds: float) -> bytes:
    wav_buffer = io.BytesIO()
    with wave.open(wav_buffer, "wb") as wav_file:
        wav_file.setnchannels(1)
        wav_file.setsampwidth(2)
        wav_file.setframerate(sample_rate)
        frames = bytearray()
        for sample_index in range(int(sample_rate * duration_seconds)):
            sample_value = 0.3 * math.sin(2 * math.pi * 220 * sample_index / sample_rate)
            frames += struct.pack("<h", int(sample_value * 32767))
        wav_file.writeframes(bytes(frames))
    return wav_buffer.getvalue()


def wait_for_health() -> None:
    health_url = f"{SPEACHES_BASE_URL}/health"
    deadline = time.monotonic() + HEALTH_CHECK_TIMEOUT_SECONDS
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(health_url, timeout=5) as health_response:
                if health_response.status == HTTP_STATUS_OK:
                    print("Speaches is healthy", flush=True)
                    return
        except (urllib.error.URLError, TimeoutError, OSError) as health_error:
            print(f"Waiting for Speaches: {health_error}", flush=True)
        time.sleep(HEALTH_CHECK_INTERVAL_SECONDS)
    raise RuntimeError("Speaches did not become healthy in time")


def download_model(model_id: str) -> None:
    model_url = f"{SPEACHES_BASE_URL}/v1/models/{model_id}"
    request = urllib.request.Request(model_url, method="POST")
    with urllib.request.urlopen(request, timeout=3600) as download_response:
        body = download_response.read().decode("utf-8", errors="replace")
        print(f"Download {model_id}: HTTP {download_response.status} {body}", flush=True)


def warm_whisper_model() -> None:
    transcribe_url = f"{SPEACHES_BASE_URL}/v1/audio/transcriptions"
    tone_wav_bytes = build_tone_wav_bytes(16000, 1.0)
    boundary = "preloadboundary1234567890"
    form_body = b""
    form_body += (
        f'--{boundary}\r\nContent-Disposition: form-data; name="model"\r\n\r\n{WHISPER_MODEL}\r\n'
    ).encode()
    form_body += (
        f'--{boundary}\r\nContent-Disposition: form-data; name="language"\r\n\r\nen\r\n'
    ).encode()
    form_body += (
        f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="preload.wav"\r\n'
        f"Content-Type: audio/wav\r\n\r\n"
    ).encode()
    form_body += tone_wav_bytes + f"\r\n--{boundary}--\r\n".encode()
    transcribe_request = urllib.request.Request(
        transcribe_url,
        data=form_body,
        method="POST",
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
    )
    with urllib.request.urlopen(transcribe_request, timeout=600) as transcribe_response:
        print(f"Warm whisper: HTTP {transcribe_response.status}", flush=True)


def warm_kokoro_model() -> None:
    speech_url = f"{SPEACHES_BASE_URL}/v1/audio/speech"
    speech_payload = json.dumps(
        {
            "input": "Hi",
            "model": TTS_MODEL,
            "voice": TTS_VOICE,
            "response_format": "wav",
            "speed": 1.0,
        }
    ).encode()
    speech_request = urllib.request.Request(
        speech_url,
        data=speech_payload,
        method="POST",
        headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(speech_request, timeout=600) as speech_response:
        audio_length = len(speech_response.read())
        print(f"Warm kokoro: HTTP {speech_response.status} bytes={audio_length}", flush=True)


def list_local_models() -> None:
    models_url = f"{SPEACHES_BASE_URL}/v1/models"
    with urllib.request.urlopen(models_url, timeout=60) as models_response:
        models_payload = json.loads(models_response.read().decode())
        model_ids = [model["id"] for model in models_payload.get("data", [])]
        print(f"Local models: {model_ids}", flush=True)


def main() -> None:
    wait_for_health()
    download_model(WHISPER_MODEL)
    download_model(TTS_MODEL)
    warm_whisper_model()
    warm_kokoro_model()
    list_local_models()
    print("Model preload complete", flush=True)


if __name__ == "__main__":
    main()
