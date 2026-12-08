import io
import json
import math
import os
import struct
import time
import urllib.error
import urllib.request
import wave

LLM_TTS_BASE_URL = os.environ.get("LLM_TTS_BASE_URL", "http://llama-tts-server:8080")
WHISPER_BASE_URL = os.environ.get("WHISPER_BASE_URL", "http://whisper-server:8080")
TTS_VOICE = os.environ.get("TTS_VOICE", "af_heart")
HEALTH_CHECK_TIMEOUT_SECONDS = 300
HEALTH_CHECK_INTERVAL_SECONDS = 2
HEALTH_CHECK_PATHS = {
    LLM_TTS_BASE_URL: "/health",
    WHISPER_BASE_URL: "/health",
}
HTTP_STATUS_OK = 200


def build_tone_wav_bytes(sample_rate: int, duration_seconds: float) -> bytes:
    wav_buffer = io.BytesIO()
    with wave.open(wav_buffer, "wb") as wav_file:
        wav_file.setnchannels(1)
        wav_file.setsampwidth(2)
        wav_file.setframerate(sample_rate)
        frames = bytearray()
        for sample_index in range(int(sample_rate * duration_seconds)):
            sample_value = 0.3 * math.sin(
                2 * math.pi * 220 * sample_index / sample_rate
            )
            frames += struct.pack("<h", int(sample_value * 32767))
        wav_file.writeframes(bytes(frames))
    return wav_buffer.getvalue()


def wait_for_service_health(service_base_url: str) -> None:
    health_url = f"{service_base_url}{HEALTH_CHECK_PATHS[service_base_url]}"
    deadline = time.monotonic() + HEALTH_CHECK_TIMEOUT_SECONDS
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(health_url, timeout=5) as health_response:
                if health_response.status == HTTP_STATUS_OK:
                    print(f"{service_base_url} is healthy", flush=True)
                    return
        except (urllib.error.URLError, TimeoutError, OSError) as health_error:
            print(f"Waiting for {service_base_url}: {health_error}", flush=True)
        time.sleep(HEALTH_CHECK_INTERVAL_SECONDS)
    raise RuntimeError(f"{service_base_url} did not become healthy in time")


def warm_tts_service() -> None:
    speech_url = f"{LLM_TTS_BASE_URL}/v1/audio/speech"
    speech_payload = json.dumps(
        {
            "input": "Hi",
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
        print(
            f"Warm tts: HTTP {speech_response.status} bytes={audio_length}", flush=True
        )


def warm_stt_service() -> None:
    inference_url = f"{WHISPER_BASE_URL}/inference"
    tone_wav_bytes = build_tone_wav_bytes(16000, 1.0)
    boundary = "preloadboundary1234567890"
    form_body = b""
    form_body += (
        f'--{boundary}\r\nContent-Disposition: form-data; name="language"\r\n\r\nen\r\n'
    ).encode()
    form_body += (
        f'--{boundary}\r\nContent-Disposition: form-data; name="response_format"\r\n\r\njson\r\n'
    ).encode()
    form_body += (
        f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="preload.wav"\r\n'
        f"Content-Type: audio/wav\r\n\r\n"
    ).encode()
    form_body += tone_wav_bytes + f"\r\n--{boundary}--\r\n".encode()
    inference_request = urllib.request.Request(
        inference_url,
        data=form_body,
        method="POST",
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
    )
    with urllib.request.urlopen(inference_request, timeout=600) as inference_response:
        print(f"Warm stt: HTTP {inference_response.status}", flush=True)


def main() -> None:
    wait_for_service_health(LLM_TTS_BASE_URL)
    wait_for_service_health(WHISPER_BASE_URL)
    warm_tts_service()
    warm_stt_service()
    print("Model preload complete", flush=True)


if __name__ == "__main__":
    main()
