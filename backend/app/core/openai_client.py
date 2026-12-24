"""
Provider selection and pooled OpenAI-compatible Chat Completions.
"""
import re
from dataclasses import dataclass, field
from functools import lru_cache

import httpx
from openai import AsyncOpenAI
from pydantic import HttpUrl

from app.core.config import AIUnavailableError, get_settings

settings = get_settings()

# GPT-5/6 and o-series models reason before answering: they reject `max_tokens`, and accept a
# custom temperature only when reasoning is off.
_REASONING_MODEL = re.compile(r"^(gpt-[5-9]|o\d)")


@dataclass(frozen=True)
class ChatProvider:
    name: str
    base_url: str
    model: str
    api_key: str = field(repr=False)


def resolve_chat_provider() -> ChatProvider | None:
    """Select by configuration priority. Never retry with another provider."""
    selected = settings.AI_PROVIDER
    if selected in ("auto", "openai") and settings.OPENAI_API_KEY.strip():
        if not settings.OPENAI_MODEL.strip():
            return None
        return ChatProvider("openai", "https://api.openai.com/v1", settings.OPENAI_MODEL.strip(),
                            settings.OPENAI_API_KEY.strip())
    if selected in ("auto", "gemini") and settings.GEMINI_API_KEY.strip():
        if not settings.GEMINI_MODEL.strip():
            return None
        return ChatProvider("gemini", "https://generativelanguage.googleapis.com/v1beta/openai/",
                            settings.GEMINI_MODEL.strip(), settings.GEMINI_API_KEY.strip())
    if selected in ("auto", "custom") and settings.CUSTOM_AI_MODEL.strip():
        base = settings.CUSTOM_AI_BASE_URL.strip()
        if not re.match(r"^https?://[^/]", base, re.I) or re.search(r"[\\\s]", base):
            return None
        try:
            url = HttpUrl(base)
        except ValueError:
            return None
        if any(part is not None for part in (url.username, url.password, url.query, url.fragment)):
            return None
        # The SDK requires a nonempty key even for local servers like Ollama.
        return ChatProvider("custom", str(url), settings.CUSTOM_AI_MODEL.strip(),
                            settings.CUSTOM_AI_API_KEY.strip() or "local")
    return None


def require_chat_provider() -> ChatProvider:
    provider = resolve_chat_provider()
    if provider is None:
        raise AIUnavailableError("Chat provider unavailable")
    return provider


def describe_ai_error(exc: Exception) -> str:
    """Error type and HTTP status for logs. The message may quote a student or a key, so leave it out."""
    status = getattr(exc, "status_code", None)
    return f"{type(exc).__name__} (HTTP {status})" if isinstance(status, int) else type(exc).__name__


def get_async_openai_client() -> AsyncOpenAI:
    return _client_for(require_chat_provider())


@lru_cache(maxsize=1)
def _client_for(provider: ChatProvider) -> AsyncOpenAI:
    return AsyncOpenAI(
        api_key=provider.api_key,
        base_url=provider.base_url,
        http_client=httpx.AsyncClient(
            http2=True,
            limits=httpx.Limits(max_keepalive_connections=30, max_connections=100, keepalive_expiry=60.0),
            timeout=httpx.Timeout(connect=5.0, read=45.0, write=10.0, pool=5.0),
        ),
        max_retries=1,
        timeout=30.0,
    )


def chat_params(max_tokens: int, temperature: float | None = None, model: str | None = None) -> dict:
    """Model name and limits for chat.completions.create, valid for old and new models."""
    provider = require_chat_provider()
    model = model or provider.model
    if provider.name == "gemini":
        # 3.x cannot disable thinking. Leave headroom for short summaries and JSON.
        params = {"model": model, "max_tokens": max_tokens + 2048}
        if model.startswith(("gemini-3.1-flash-lite", "gemini-3-flash")):
            params["reasoning_effort"] = "minimal"
        elif model.startswith("gemini-2.5-flash"):
            params.update(reasoning_effort="none", max_tokens=max_tokens)
        elif model.startswith("gemini-2.5-pro"):
            params["reasoning_effort"] = "low"
        return params
    if provider.name == "custom":
        params = {"model": model, "max_tokens": max_tokens}
        if temperature is not None:
            params["temperature"] = temperature
        return params
    params = {"model": model, "max_completion_tokens": max_tokens}
    if _REASONING_MODEL.match(model):
        effort = settings.OPENAI_REASONING_EFFORT
        params["reasoning_effort"] = effort
        if effort != "none":
            # Hidden reasoning tokens count against the same limit.
            params["max_completion_tokens"] = max_tokens + 2000
            return params
    if temperature is not None:
        params["temperature"] = temperature
    return params


async def quick_chat_completion(
    messages: list[dict],
    max_tokens: int = 300,
    temperature: float | None = None,
    response_format: dict | None = None,
) -> str:
    """One non-streaming completion; raises when the provider fails."""
    kwargs = chat_params(max_tokens, temperature)
    if response_format:
        kwargs["response_format"] = response_format
    response = await get_async_openai_client().chat.completions.create(messages=messages, **kwargs)
    content = response.choices[0].message.content
    if not content or not content.strip():
        raise AIUnavailableError("Empty completion")
    return content
