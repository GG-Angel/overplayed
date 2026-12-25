import sys

from loguru import logger


def configure_logging(*, debug: bool) -> None:
    """Log to stderr, leaving variable values out of tracebacks to protect secrets."""
    logger.remove()
    logger.add(sys.stderr, level="DEBUG" if debug else "INFO", diagnose=False)
