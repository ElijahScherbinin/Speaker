from app.model.ServiceHealthState import ServiceHealthState
from app.model.ServiceName import ServiceName


class ExternalServiceHealth:
    def __init__(self, service_name: ServiceName, state: ServiceHealthState, detail: str) -> None:
        self._service_name = service_name
        self._state = state
        self._detail = detail

    @property
    def service_name(self) -> ServiceName:
        return self._service_name

    @property
    def state(self) -> ServiceHealthState:
        return self._state

    @property
    def detail(self) -> str:
        return self._detail
