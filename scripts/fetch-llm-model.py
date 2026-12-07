import os

from huggingface_hub import hf_hub_download

MODEL_REPOSITORY_ID = os.environ.get(
    "LLM_MODEL_REPOSITORY_ID", "lmstudio-community/gemma-4-E4B-it-GGUF"
)
MODEL_FILE_NAME = os.environ.get("LLM_MODEL_FILE_NAME", "gemma-4-E4B-it-Q4_K_M.gguf")
MODELS_DIRECTORY_PATH = os.environ.get("LLM_MODELS_DIRECTORY", "/models")


class LlmModelFetcher:
    def __init__(
        self,
        model_repository_id: str,
        model_file_name: str,
        models_directory_path: str,
    ) -> None:
        self._model_repository_id = model_repository_id
        self._model_file_name = model_file_name
        self._models_directory_path = models_directory_path

    def fetch_model_file(self) -> str:
        model_file_path = hf_hub_download(
            repo_id=self._model_repository_id,
            filename=self._model_file_name,
            local_dir=self._models_directory_path,
        )
        print(f"LLM model ready: {model_file_path}", flush=True)
        return model_file_path


def main() -> None:
    llm_model_fetcher = LlmModelFetcher(
        MODEL_REPOSITORY_ID,
        MODEL_FILE_NAME,
        MODELS_DIRECTORY_PATH,
    )
    llm_model_fetcher.fetch_model_file()


if __name__ == "__main__":
    main()
