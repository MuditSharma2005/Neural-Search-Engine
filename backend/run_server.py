"""Standalone sidecar entrypoint for launching the Neural Search FastAPI server."""

import multiprocessing
import os
import signal
import sys

import uvicorn

from app.main import app


def _handle_signal(_signum: int, _frame: object) -> None:
    """Exit cleanly when parent desktop app signals shutdown."""
    sys.exit(0)


def main() -> None:
    multiprocessing.freeze_support()
    signal.signal(signal.SIGINT, _handle_signal)
    signal.signal(signal.SIGTERM, _handle_signal)

    host = os.environ.get("HOST", "127.0.0.1")
    port = int(os.environ.get("PORT", "8765"))
    log_level = os.environ.get("LOG_LEVEL", "info").lower()

    uvicorn.run(
        app,
        host=host,
        port=port,
        log_level=log_level,
        access_log=False,
    )


if __name__ == "__main__":
    main()
