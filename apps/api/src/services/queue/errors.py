class SpotifyError(Exception):
    """Raised when a error occurs in the Spotify process."""


class SpotifyValidationError(SpotifyError):
    """Raised when a error occurs in the Spotify user validation process."""


class SpotifyTokenError(SpotifyError):
    """Raised when a error occurs in the Spotify token process."""


class SpotifyUserManagementError(SpotifyError):
    """Raised when a error occurs in the Spotify user management process."""


class SpotifyUnavailableError(SpotifyUserManagementError):
    """Raised when Spotify refused a change for a reason unrelated to the user."""


class SpotifyUnrecognizedError(SpotifyUserManagementError):
    """Raised when Spotify refused a change with a client error we do not know."""


class SpotifyOutcomeUnknownError(SpotifyUserManagementError):
    """Raised when a change may or may not have been applied by Spotify."""


class QueueError(Exception):
    """Raised when a error occurs in the queue process."""


class QueueLockError(QueueError):
    """Raised when a distributed lock could not be acquired in time."""


class UnknownUserError(QueueError):
    """Raised when an email does not belong to an existing Spotify user."""


class InvalidTokenError(QueueError):
    """Raised when a one-time verification token is invalid or expired."""
