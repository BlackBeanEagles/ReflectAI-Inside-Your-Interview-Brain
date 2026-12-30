"""Common access rule for account sessions and guest session handles."""
from typing import Optional

from fastapi import HTTPException
from services import session_manager


def check_session_access(session_id: str, current: Optional[dict], *, allow_missing: bool = False) -> None:
    """
    Guard against one user reading/wiping/regenerating another user's
    session by guessing or leaking a session_id (IDOR).

    Sessions created while logged in (session.user_id is set) are only
    accessible to that same user's Bearer token. Anonymous sessions
    (user_id=None) keep working via session_id alone — that's the
    documented anonymous-use model (see /session/start), not a gap.
    """
    # Report readers retain their documented empty-report fallback.
    if not allow_missing and not session_manager.session_exists(session_id):
        raise HTTPException(404, "Session expired or unavailable. Start a new interview.")
    owner_id = session_manager.get_session_user_id(session_id)
    if owner_id is not None and (not current or current.get("user_id") != owner_id):
        raise HTTPException(
            status_code=403,
            detail="You do not have access to this session.",
        )
