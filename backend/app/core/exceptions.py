"""Domain and application exception classes for structured API error handling."""


class AppError(Exception):
    """Base application error carrying an HTTP status code and machine-readable code."""

    def __init__(self, message: str, status_code: int = 500, code: str = "internal_error") -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.code = code


class NotFoundError(AppError):
    """Raised when a requested resource does not exist in local storage."""

    def __init__(self, message: str) -> None:
        super().__init__(message=message, status_code=404, code="not_found")


class ValidationAppError(AppError):
    """Raised when business-rule validation fails."""

    def __init__(self, message: str) -> None:
        super().__init__(message=message, status_code=400, code="validation_error")


class ForbiddenError(AppError):
    """Raised when an operation is disallowed by local security policy."""

    def __init__(self, message: str) -> None:
        super().__init__(message=message, status_code=403, code="forbidden")


class DatabaseAppError(AppError):
    """Raised when a SQLite persistence operation fails unexpectedly."""

    def __init__(self, message: str = "Database operation failed.") -> None:
        super().__init__(message=message, status_code=500, code="database_error")


class ExternalSearchError(AppError):
    """Raised when the configured external search provider fails or is unreachable."""

    def __init__(
        self,
        message: str,
        status_code: int = 502,
        code: str = "web_search_unavailable",
    ) -> None:
        super().__init__(message=message, status_code=status_code, code=code)

