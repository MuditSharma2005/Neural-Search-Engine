"""Filesystem path normalization, traversal protection, and symlink safety helpers."""

import os
from pathlib import Path
import re

from app.core.exceptions import ForbiddenError, ValidationAppError

_INVALID_FILENAME_CHARS = re.compile(r'[<>:"/\\|?*\x00-\x1f]')


def ensure_parent_directory(file_path: str) -> None:
    """Create parent directory for a database or data file if it does not exist."""
    if file_path == ":memory:":
        return
    Path(file_path).expanduser().resolve().parent.mkdir(parents=True, exist_ok=True)


def sanitize_uploaded_filename(raw_filename: str | None) -> str:
    """Extract a safe single-segment filename without path traversal or control chars."""
    if not raw_filename or "\x00" in raw_filename:
        raise ValidationAppError("Uploaded file must have a valid filename.")
    # Handle both POSIX and Windows separators if a client includes relative folder path.
    leaf = raw_filename.replace("\\", "/").split("/")[-1].strip()
    if not leaf or leaf in {".", ".."} or ".." in Path(leaf).parts:
        raise ValidationAppError("Invalid uploaded filename.")
    cleaned = _INVALID_FILENAME_CHARS.sub("_", leaf)
    if not cleaned:
        raise ValidationAppError("Uploaded file must have a valid filename.")
    return cleaned


def has_symlink_component(target: Path) -> bool:
    """Return True if target or any existing ancestor directory is a symbolic link."""
    current = target
    while True:
        if current.exists() and current.is_symlink():
            return True
        if current.parent == current:
            break
        current = current.parent
    return False


def validate_authorized_local_path(
    raw_path: str,
    authorized_roots: list[Path],
    allow_local_indexing: bool,
) -> Path:
    """Validate an explicit local filesystem path against traversal, symlinks, and policy."""
    if not allow_local_indexing:
        raise ForbiddenError(
            "Local filesystem path indexing is disabled in browser-only mode. "
            "Select files explicitly or enable desktop/local folder authorization."
        )

    if not raw_path or "\x00" in raw_path:
        raise ValidationAppError("Invalid local path.")

    stripped_path = raw_path.strip()
    if stripped_path.startswith("\\\\") or stripped_path.startswith("//"):
        raise ForbiddenError("Network UNC paths are not permitted for local indexing.")

    candidate = Path(stripped_path)
    if not candidate.is_absolute():
        raise ValidationAppError("Local folder or file path must be an absolute path.")

    if ".." in candidate.parts:
        raise ValidationAppError("Directory traversal ('..') is not allowed in paths.")

    if not candidate.exists():
        raise ValidationAppError(f"Path does not exist: {raw_path}")

    if has_symlink_component(candidate):
        raise ForbiddenError("Symbolic links are not permitted for local document indexing.")

    resolved = candidate.resolve(strict=True)

    if authorized_roots:
        allowed = any(resolved == root or resolved.is_relative_to(root) for root in authorized_roots)
        if not allowed:
            raise ForbiddenError(
                "Requested path is outside the explicitly authorized directories."
            )

    return resolved


def iter_safe_directory_files(
    folder: Path,
    supported_extensions: set[str],
) -> list[Path]:
    """Walk an authorized directory without following symlinks and collect supported files."""
    collected: list[Path] = []
    for root_str, dir_names, file_names in os.walk(folder, followlinks=False):
        root_path = Path(root_str)
        # Prune symlinked or hidden system directories in-place.
        dir_names[:] = [
            d for d in dir_names if not (root_path / d).is_symlink()
        ]
        for file_name in sorted(file_names):
            file_path = root_path / file_name
            if file_path.is_symlink() or not file_path.is_file():
                continue
            if file_path.suffix.lower() in supported_extensions:
                collected.append(file_path.resolve(strict=True))
    return collected
