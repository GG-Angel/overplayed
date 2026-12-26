import logging
import sys
from typing import TYPE_CHECKING

from loguru import logger
from prometheus_client import Counter

if TYPE_CHECKING:
    from loguru import Message

_ALERTING_LEVELS = ("WARNING", "ERROR")

_problems_logged = Counter(
    "logged_problems_total",
    "Warnings and errors logged.",
    ["level"],
)


def configure_logging(*, debug: bool) -> None:
    """Log to stderr, leaving variable values out of tracebacks to protect secrets."""
    logger.remove()
    logger.add(sys.stderr, level="DEBUG" if debug else "INFO", diagnose=False)

    for level in _ALERTING_LEVELS:
        _problems_logged.labels(level)
    logger.add(_count_problem, level="WARNING")

    logging.basicConfig(handlers=[_LoguruHandler()], level="INFO", force=True)


class _LoguruHandler(logging.Handler):
    """Sends logs from libraries, such as uvicorn, to loguru."""

    def emit(self, record: logging.LogRecord) -> None:
        source_logger = logger.patch(
            lambda message: message.update(
                name=record.name, function=record.funcName, line=record.lineno
            )
        )
        source_logger.opt(exception=record.exc_info).log(
            record.levelname, record.getMessage()
        )


def _count_problem(message: "Message") -> None:
    """Increment the counter for logged problems."""
    _problems_logged.labels(message.record["level"].name).inc()
