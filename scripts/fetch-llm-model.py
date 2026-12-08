import os
import re
from collections.abc import Callable
from pathlib import Path

from huggingface_hub import hf_hub_download, list_repo_files

DEFAULT_LLM_MODEL_ID = "lmstudio-community/gemma-4-E4B-it-GGUF"
DEFAULT_TTS_MODEL_ID = "ggml-org/Kokoro-82M-GGUF"
DEFAULT_WHISPER_MODEL_NAME = "small"
DEFAULT_MODELS_DIRECTORY_PATH = "/models"
LLM_MODEL_FILE_NAME = "llm-model.gguf"
KOKORO_MODEL_FILE_NAME = "kokoro-model.gguf"
KOKORO_MMPROJ_FILE_NAME = "kokoro-mmproj.gguf"
WHISPER_MODEL_FILE_NAME = "whisper-model.bin"
QUANTIZATION_PREFERENCE_NAMES = (
    "Q4_K_M",
    "Q4_K_S",
    "Q4_0",
    "Q5_K_M",
    "Q5_K_S",
    "Q3_K_M",
    "Q6_K",
    "Q8_0",
    "BF16",
    "F16",
)
SHARDED_FILE_NAME_PATTERN = re.compile(r"-\d{5}-of-\d{5}\.gguf$")


class SpeechModelFetcher:
    def __init__(self, models_directory_path: Path) -> None:
        self._models_directory_path = models_directory_path

    def fetch_llm_model(self, model_id: str) -> None:
        model_file_name = self._select_gguf_file_name(model_id)
        downloaded_file_path = self._download_repo_file(model_id, model_file_name)
        self._link_downloaded_file(downloaded_file_path, LLM_MODEL_FILE_NAME)
        print(f"LLM model ready: {model_file_name}", flush=True)

    def fetch_kokoro_model(self, model_id: str) -> None:
        downloaded_model_path = self._download_repo_file(
            model_id, self._select_kokoro_model_file_name(model_id)
        )
        downloaded_mmproj_path = self._download_repo_file(
            model_id, self._select_kokoro_mmproj_file_name(model_id)
        )
        self._link_downloaded_file(downloaded_model_path, KOKORO_MODEL_FILE_NAME)
        self._link_downloaded_file(downloaded_mmproj_path, KOKORO_MMPROJ_FILE_NAME)
        print("Kokoro TTS model ready", flush=True)

    def fetch_whisper_model(self, model_name: str) -> None:
        model_file_name = f"ggml-{model_name}.bin"
        downloaded_file_path = self._download_repo_file(
            "ggerganov/whisper.cpp", model_file_name
        )
        self._link_downloaded_file(downloaded_file_path, WHISPER_MODEL_FILE_NAME)
        print(f"Whisper model ready: {model_file_name}", flush=True)

    def _download_repo_file(self, repo_id: str, file_name: str) -> Path:
        return Path(
            hf_hub_download(
                repo_id=repo_id,
                filename=file_name,
                local_dir=self._models_directory_path,
            )
        )

    def _select_gguf_file_name(self, model_id: str) -> str:
        gguf_file_names = [
            file_name
            for file_name in list_repo_files(repo_id=model_id)
            if self._is_single_weight_file_name(file_name)
        ]
        if not gguf_file_names:
            raise ValueError(f"No single-file GGUF weights found in {model_id}")
        for quantization_name in QUANTIZATION_PREFERENCE_NAMES:
            for file_name in sorted(
                gguf_file_names,
                key=lambda name: self._file_name_sort_key(model_id, name),
            ):
                if self._extract_quantization_name(file_name) == quantization_name:
                    return file_name
        return min(gguf_file_names)

    def _select_kokoro_model_file_name(self, model_id: str) -> str:
        return self._obtain_single_file_name(
            model_id,
            lambda file_name: (
                file_name.endswith(".gguf")
                and "mmproj" not in file_name.lower()
                and SHARDED_FILE_NAME_PATTERN.search(file_name.lower()) is None
            ),
            "Kokoro GGUF weights",
        )

    def _select_kokoro_mmproj_file_name(self, model_id: str) -> str:
        return self._obtain_single_file_name(
            model_id,
            lambda file_name: (
                file_name.endswith(".gguf") and "mmproj" in file_name.lower()
            ),
            "Kokoro mmproj projector",
        )

    def _obtain_single_file_name(
        self,
        model_id: str,
        is_matching_file_name: Callable[[str], bool],
        missing_file_error_text: str,
    ) -> str:
        matching_file_names = [
            file_name
            for file_name in list_repo_files(repo_id=model_id)
            if is_matching_file_name(file_name)
        ]
        if not matching_file_names:
            raise ValueError(f"No {missing_file_error_text} found in {model_id}")
        return matching_file_names[0]

    def _file_name_sort_key(self, model_id: str, file_name: str) -> tuple[int, str]:
        return (-self._count_model_id_token_matches(model_id, file_name), file_name)

    @staticmethod
    def _is_single_weight_file_name(file_name: str) -> bool:
        file_name_lower = file_name.lower()
        return (
            file_name_lower.endswith(".gguf")
            and "mmproj" not in file_name_lower
            and SHARDED_FILE_NAME_PATTERN.search(file_name_lower) is None
        )

    @staticmethod
    def _extract_quantization_name(file_name: str) -> str:
        normalized_stem = Path(file_name).stem.upper().replace(".", "-")
        return normalized_stem.rsplit("-", 1)[-1]

    @staticmethod
    def _count_model_id_token_matches(model_id: str, file_name: str) -> int:
        file_name_lower = file_name.lower()
        return sum(
            1
            for token in re.findall(r"[a-z0-9]+", model_id.lower())
            if token in file_name_lower
        )

    def _link_downloaded_file(
        self, downloaded_file_path: Path, fixed_file_name: str
    ) -> None:
        fixed_file_path = self._models_directory_path / fixed_file_name
        if downloaded_file_path != fixed_file_path:
            fixed_file_path.unlink(missing_ok=True)
            os.link(downloaded_file_path, fixed_file_path)

    def _remove_unused_model_files(self, used_model_file_names: set[str]) -> None:
        for model_file_path in sorted(self._models_directory_path.iterdir()):
            if (
                model_file_path.is_file()
                and model_file_path.name not in used_model_file_names
            ):
                model_file_path.unlink()


def main() -> None:
    speech_model_fetcher = SpeechModelFetcher(
        Path(os.environ.get("LLM_MODELS_DIRECTORY", DEFAULT_MODELS_DIRECTORY_PATH)),
    )
    llm_model_id = os.environ.get("LLM_MODEL", DEFAULT_LLM_MODEL_ID)
    tts_model_id = os.environ.get("TTS_MODEL", DEFAULT_TTS_MODEL_ID)
    whisper_model_name = os.environ.get("WHISPER_MODEL", DEFAULT_WHISPER_MODEL_NAME)
    speech_model_fetcher.fetch_llm_model(llm_model_id)
    speech_model_fetcher.fetch_kokoro_model(tts_model_id)
    speech_model_fetcher.fetch_whisper_model(whisper_model_name)
    speech_model_fetcher._remove_unused_model_files(
        {
            LLM_MODEL_FILE_NAME,
            KOKORO_MODEL_FILE_NAME,
            KOKORO_MMPROJ_FILE_NAME,
            WHISPER_MODEL_FILE_NAME,
        }
    )


if __name__ == "__main__":
    main()
