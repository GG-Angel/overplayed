import logging

import pytest
from loguru import logger
from prometheus_client import REGISTRY

from src.core.log import configure_logging


@pytest.fixture(autouse=True)
def remove_logger():
    yield
    logger.remove()


def send(password):
    raise ConnectionError("Server unreachable")


def test_tracebacks_leave_out_variable_values(capsys):
    configure_logging(debug=False)
    password = "my-secret"

    try:
        send(password)
    except ConnectionError:
        logger.exception("Failed to send")

    output = capsys.readouterr().err
    assert "Failed to send" in output
    assert "ConnectionError: Server unreachable" in output
    assert "my-secret" not in output


@pytest.mark.parametrize(
    ("debug", "expected_messages"),
    [(False, ["Queued user"]), (True, ["Cache hit", "Queued user"])],
)
def test_debug_messages_only_show_in_debug_mode(capsys, debug, expected_messages):
    configure_logging(debug=debug)

    logger.debug("Cache hit")
    logger.info("Queued user")

    lines = capsys.readouterr().err.splitlines()
    assert [line.split(" - ")[-1] for line in lines] == expected_messages


def test_warnings_and_errors_are_counted():
    configure_logging(debug=False)
    problems_before = {level: count_problems(level) for level in ("WARNING", "ERROR")}

    logger.info("Queued user")
    logger.warning("Retrying email")
    logger.error("Gave up on email")

    assert count_problems("WARNING") == problems_before["WARNING"] + 1
    assert count_problems("ERROR") == problems_before["ERROR"] + 1


def test_library_errors_are_logged_and_counted(capsys):
    configure_logging(debug=False)
    errors_before = count_problems("ERROR")

    try:
        send("password")
    except ConnectionError:
        logging.getLogger("uvicorn.error").exception("Request failed")

    output = capsys.readouterr().err
    assert "uvicorn.error" in output
    assert "Request failed" in output
    assert "ConnectionError: Server unreachable" in output
    assert count_problems("ERROR") == errors_before + 1


def count_problems(level):
    return REGISTRY.get_sample_value("logged_problems_total", {"level": level})
