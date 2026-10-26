"""WebSocket follows the same session revocation checks as HTTP."""
from app.core.deps import authenticate_token as get_current_user_from_token
