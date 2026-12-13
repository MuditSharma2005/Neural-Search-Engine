"""FastAPI application entrypoint and factory."""

from contextlib import asynccontextmanager
import logging
import sqlite3
from typing import AsyncIterator

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.router import api_router
from app.api.routes.health import router as health_router
from app.core.config import Settings, get_settings
from app.core.exceptions import AppError
from app.core.logging import configure_logging
from app.database.init_db import initialize_database

logger = logging.getLogger(__name__)


def _register_exception_handlers(application: FastAPI) -> None:
    """Attach structured exception handlers for domain and database errors."""

    @application.exception_handler(AppError)
    async def handle_app_error(_request: Request, exc: AppError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={"detail": exc.message, "code": exc.code},
        )

    @application.exception_handler(sqlite3.Error)
    async def handle_sqlite_error(_request: Request, exc: sqlite3.Error) -> JSONResponse:
        logger.exception("Unhandled SQLite database error: %s", exc)
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"detail": "A local database error occurred.", "code": "database_error"},
        )

    @application.exception_handler(Exception)
    async def handle_unexpected_error(_request: Request, exc: Exception) -> JSONResponse:
        logger.exception("Unhandled server error: %s", exc)
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"detail": "An unexpected internal error occurred.", "code": "internal_error"},
        )


def create_app(settings: Settings | None = None) -> FastAPI:
    """Create and configure the FastAPI application instance."""
    resolved_settings = settings or get_settings()
    configure_logging(
        level=resolved_settings.log_level,
        log_search_queries=resolved_settings.log_search_queries,
    )

    @asynccontextmanager
    async def lifespan(application: FastAPI) -> AsyncIterator[None]:
        application.state.settings = resolved_settings
        initialize_database(resolved_settings.resolved_database_path, resolved_settings)
        logger.info(
            "Started %s (%s) with CORS origins: %s",
            resolved_settings.app_name,
            resolved_settings.environment,
            resolved_settings.cors_origins_list,
        )
        yield

    application = FastAPI(
        title=resolved_settings.app_name,
        version=resolved_settings.app_version,
        lifespan=lifespan,
    )
    application.state.settings = resolved_settings

    # Restrict CORS to explicit local web and desktop origins without wildcard credentials.
    application.add_middleware(
        CORSMiddleware,
        allow_origins=resolved_settings.cors_origins_list,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "Authorization", "Accept"],
    )

    _register_exception_handlers(application)

    # Mount routes under /api (standard REST prefix) and configured api_prefix (e.g. /api/v1).
    application.include_router(api_router, prefix="/api")
    if resolved_settings.api_prefix != "/api":
        application.include_router(api_router, prefix=resolved_settings.api_prefix)

    # Also mount /health at root for simple process liveness probes.
    application.include_router(health_router)

    return application


app = create_app()
