from contextvars import ContextVar, Token
from typing import Optional

_request_id_ctx: ContextVar[Optional[str]] = ContextVar("campuscare_request_id", default=None)


def get_request_id() -> Optional[str]:
    """Return the correlation request ID for the current request context, if set."""
    return _request_id_ctx.get()


def set_request_id(request_id: Optional[str]) -> Token[Optional[str]]:
    """Bind a correlation request ID to the current async/thread context."""
    return _request_id_ctx.set(request_id)


def reset_request_id(token: Token[Optional[str]]) -> None:
    """Restore the previous correlation request ID after request completion."""
    _request_id_ctx.reset(token)
