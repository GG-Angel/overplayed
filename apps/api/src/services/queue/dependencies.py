from typing import Annotated

from fastapi import Depends

from src.services.queue import QueueService
from src.services.turnstile import TurnstileVerifier
from src.state import State, get_state


def get_queue_service(state: Annotated[State, Depends(get_state)]) -> QueueService:
    return state.queue_service


def get_turnstile_verifier(
    state: Annotated[State, Depends(get_state)],
) -> TurnstileVerifier:
    return state.turnstile_verifier
