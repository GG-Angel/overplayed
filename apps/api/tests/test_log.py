import pytest
from loguru import logger

from src.core.log import configure_logging


@pytest.fixture(autouse=True)
def remove_logger():
    yield
    logger.remove()


def send(password):
    raise ConnectionError("Server unreachable")


def test_tracebacks_leave_out_variable_values(capsys):
    configure_logging()
    password = "my-secret"

    try:
        send(password)
    except ConnectionError:
        logger.exception("Failed to send")

    output = capsys.readouterr().err
    assert "Failed to send" in output
    assert "ConnectionError: Server unreachable" in output
    assert "my-secret" not in output
