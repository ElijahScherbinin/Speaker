from pydantic import BaseModel, Field


class ChatCompletionDeltaDto(BaseModel):
    content: str | None = None


class ChatCompletionChoiceDto(BaseModel):
    delta: ChatCompletionDeltaDto = Field(default_factory=ChatCompletionDeltaDto)


class ChatCompletionChunkDto(BaseModel):
    choices: list[ChatCompletionChoiceDto] = Field(default_factory=list)
