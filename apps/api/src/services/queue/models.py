from datetime import datetime
from typing import Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    NonNegativeInt,
    PositiveInt,
)


class PendingUserStatus(BaseModel):
    status: Literal["confirmation_pending"] = "confirmation_pending"


class ConfirmationFailedStatus(BaseModel):
    """The verification link expired or its email could not be sent."""

    status: Literal["confirmation_failed"] = "confirmation_failed"


class QueuedUserStatus(BaseModel):
    status: Literal["in_queue"] = "in_queue"
    position: PositiveInt
    start_time: datetime | None


class ActiveUserStatus(BaseModel):
    status: Literal["active"] = "active"
    end_time: datetime


class EndedUserStatus(BaseModel):
    status: Literal["access_ended"] = "access_ended"


QueueUserStatus = (
    PendingUserStatus
    | ConfirmationFailedStatus
    | QueuedUserStatus
    | ActiveUserStatus
    | EndedUserStatus
)


class QueueOverview(BaseModel):
    """Overview of the queue: its users, its limits and when the next slot opens."""

    num_active: NonNegativeInt
    num_queued: NonNegativeInt
    user_limit: PositiveInt
    additions_left: NonNegativeInt
    next_available_time: datetime | None

    @property
    def filled_slots(self) -> int:
        """Slots that a new user could not claim right now."""
        return self.user_limit - self.open_slots

    @property
    def open_slots(self) -> int:
        """Slots a new user could claim right now."""
        return max(0, self._openings - self.num_queued)

    @property
    def num_waiting(self) -> int:
        """Users waiting on a slot that does not exist yet."""
        return max(0, self.num_queued - self._openings)

    @property
    def _openings(self) -> int:
        """Users that both limits allow to be added right now."""
        return max(0, min(self.user_limit - self.num_active, self.additions_left))


class AccessRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    email: EmailStr
    turnstile_token: str = Field(alias="cf-turnstile-response")
