from app.dto.MessageDto import MessageDto
from app.mapper.MessageMapper import MessageMapper
from app.model.DialogueRole import DialogueRole
from app.model.Message import Message


class TestMessageMapperToDomain:
    def test_maps_user_message_dto_to_domain(self) -> None:
        message_mapper = MessageMapper()
        message = message_mapper.to_domain(MessageDto(role=DialogueRole.USER, text="Hello tutor"))
        assert message.role == DialogueRole.USER
        assert message.text == "Hello tutor"

    def test_maps_tutor_message_dto_to_domain(self) -> None:
        message_mapper = MessageMapper()
        message = message_mapper.to_domain(
            MessageDto(role=DialogueRole.TUTOR, text="Hello student")
        )
        assert message.role == DialogueRole.TUTOR


class TestMessageMapperToDomainList:
    def test_maps_empty_list(self) -> None:
        message_mapper = MessageMapper()
        assert message_mapper.to_domain_list([]) == []

    def test_maps_all_items_in_order(self) -> None:
        message_mapper = MessageMapper()
        message_dtos = [
            MessageDto(role=DialogueRole.USER, text="First"),
            MessageDto(role=DialogueRole.TUTOR, text="Second"),
        ]
        messages = message_mapper.to_domain_list(message_dtos)
        assert [message.text for message in messages] == ["First", "Second"]


class TestMessageMapperToDto:
    def test_maps_domain_message_to_dto(self) -> None:
        message_mapper = MessageMapper()
        message_dto = message_mapper.to_dto(Message(role=DialogueRole.TUTOR, text="Well done"))
        assert message_dto.role == DialogueRole.TUTOR
        assert message_dto.text == "Well done"


class TestMessageMapperRoundTrip:
    def test_round_trip_preserves_role_and_text(self) -> None:
        message_mapper = MessageMapper()
        message_dto = MessageDto(role=DialogueRole.USER, text="I go to school yesterday")
        round_trip_message_dto = message_mapper.to_dto(message_mapper.to_domain(message_dto))
        assert round_trip_message_dto == message_dto
