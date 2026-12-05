from enum import StrEnum


class ExternalServiceFailureKind(StrEnum):
    UPSTREAM_BAD_REQUEST = "upstream_bad_request"
    UPSTREAM_UNAVAILABLE = "upstream_unavailable"
    UPSTREAM_TIMEOUT = "upstream_timeout"
    UPSTREAM_BAD_RESPONSE = "upstream_bad_response"


class ExternalServiceError(Exception):
    def __init__(
        self, service_name: str, failure_kind: ExternalServiceFailureKind, detail: str
    ) -> None:
        self.service_name = service_name
        self.failure_kind = failure_kind
        self.detail = detail
        super().__init__(detail)
