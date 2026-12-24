"""
Shared OpenAI client (HTTP/2, pooled connections) and the one place that knows which
Chat Completions parameters the configured model accepts.
"""
import re
from functools import lru_cache

import httpx
from openai import AsyncOpenAI

from app.core.config import get_settings

settings = get_settings()

# GPT-5/6 and o-series models reason before answering: they reject `max_tokens`, and accept a
# custom temperature only when reasoning is off.
_REASONING_MODEL = re.compile(r"^(gpt-[5-9]|o\d)")


@lru_cache(maxsize=1)
def get_async_openai_client() -> AsyncOpenAI:
    """Shared AsyncOpenAI client."""
    return AsyncOpenAI(
        api_key=settings.OPENAI_API_KEY,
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
    model = model or settings.OPENAI_MODEL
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
    return response.choices[0].message.content or ""
