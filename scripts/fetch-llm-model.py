import os
import re
from pathlib import Path

from huggingface_hub import hf_hub_download, list_repo_files

DEFAULT_MODEL_ID = "lmstudio-community/gemma-4-E4B-it-GGUF"
DEFAULT_MODELS_DIRECTORY_PATH = "/models"
MODEL_FILE_NAME = "model.gguf"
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


class LlmModelFetcher:
    def __init__(self, model_id: str, models_directory_path: Path) -> None:
        self._model_id = model_id
        self._models_directory_path = models_directory_path

    def fetch_model_file(self) -> None:
        model_file_name = self._select_model_file_name()
        hf_hub_download(
            repo_id=self._model_id,
            filename=model_file_name,
            local_dir=self._models_directory_path,
        )
        downloaded_file_path = self._models_directory_path / model_file_name
        model_file_path = self._models_directory_path / MODEL_FILE_NAME
        if downloaded_file_path != model_file_path:
            model_file_path.unlink(missing_ok=True)
            os.link(downloaded_file_path, model_file_path)
        self._remove_unused_model_files(used_model_file_name=model_file_name)
        print(f"LLM model ready: {model_file_path} ({model_file_name})", flush=True)

    def _select_model_file_name(self) -> str:
        gguf_file_names = [
            file_name
            for file_name in list_repo_files(repo_id=self._model_id)
            if self._is_single_weight_file_name(file_name)
        ]
        if not gguf_file_names:
            raise ValueError(f"No single-file GGUF weights found in {self._model_id}")
        for quantization_name in QUANTIZATION_PREFERENCE_NAMES:
            for file_name in sorted(gguf_file_names, key=self._file_name_sort_key):
                if self._extract_quantization_name(file_name) == quantization_name:
                    return file_name
        return min(gguf_file_names)

    def _file_name_sort_key(self, file_name: str) -> tuple[int, str]:
        return (-self._count_model_id_token_matches(file_name), file_name)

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

    def _count_model_id_token_matches(self, file_name: str) -> int:
        file_name_lower = file_name.lower()
        return sum(
            1
            for token in re.findall(r"[a-z0-9]+", self._model_id.lower())
            if token in file_name_lower
        )

    def _remove_unused_model_files(self, used_model_file_name: str) -> None:
        for model_file_path in sorted(self._models_directory_path.glob("*.gguf")):
            if model_file_path.name not in {MODEL_FILE_NAME, used_model_file_name}:
                model_file_path.unlink()


def main() -> None:
    llm_model_fetcher = LlmModelFetcher(
        os.environ.get("LLM_MODEL", DEFAULT_MODEL_ID),
        Path(os.environ.get("LLM_MODELS_DIRECTORY", DEFAULT_MODELS_DIRECTORY_PATH)),
    )
    llm_model_fetcher.fetch_model_file()


if __name__ == "__main__":
    main()
