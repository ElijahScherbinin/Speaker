MIN_RECORDING_BYTE_LENGTH = 44
WAV_MIME_TYPES = ("audio/wav", "audio/x-wav", "audio/wave", "audio/vnd.wave")
WAV_HEADER_MAGIC = b"RIFF"
WAVE_FORMAT_MAGIC = b"WAVE"


def has_wav_signature(recorded_audio_bytes: bytes) -> bool:
    return (
        len(recorded_audio_bytes) >= MIN_RECORDING_BYTE_LENGTH
        and recorded_audio_bytes[:4] == WAV_HEADER_MAGIC
        and recorded_audio_bytes[8:12] == WAVE_FORMAT_MAGIC
    )


def is_acceptable_recording_content_type(recorded_audio_content_type: str | None) -> bool:
    if recorded_audio_content_type is None:
        return True
    return recorded_audio_content_type.split(";")[0].strip().lower() in WAV_MIME_TYPES
