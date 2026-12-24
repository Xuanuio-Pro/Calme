"""No database access or network requests. Set DATABASE_URL for app imports."""
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import httpx
from fastapi import HTTPException
from openai import AuthenticationError

from app.api.v1.voice_chat import create_rtc_session
from app.core import openai_client as ai
from app.core.config import AIUnavailableError, get_settings
from app.services.ai_risk_detector_service import RiskDetectionResult, get_ai_risk_detector
from app.services.chatbot_service_v2 import ChatbotUnavailableError, get_chatbot_service_v2
from app.services.report_ai_service import ReportAIService

settings = get_settings()


class ProviderTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.enterContext(patch.multiple(
            settings, AI_PROVIDER="auto", OPENAI_API_KEY="", GEMINI_API_KEY="",
            GEMINI_MODEL="gemini-3.1-flash-lite", OPENAI_REASONING_EFFORT="low",
            CUSTOM_AI_BASE_URL="", CUSTOM_AI_MODEL="", CUSTOM_AI_API_KEY="",
        ))
        ai._client_for.cache_clear()
        self.addCleanup(ai._client_for.cache_clear)
        self.enterContext(patch.object(ai.httpx, "AsyncClient"))
        self.sdk = self.enterContext(patch.object(ai, "AsyncOpenAI"))
        self.create = AsyncMock()
        self.sdk.return_value.chat.completions.create = self.create

    def test_openai_reasoning_budget(self):
        settings.OPENAI_API_KEY = "test-openai"
        self.assertEqual(ai.chat_params(150, 0.7, "gpt-6-luna"), {
            "model": "gpt-6-luna", "reasoning_effort": "low", "max_completion_tokens": 2150,
        })

    def test_auto_priority_and_client_isolation(self):
        settings.OPENAI_API_KEY = "test-openai"
        settings.GEMINI_API_KEY = "test-gemini"
        settings.CUSTOM_AI_BASE_URL = "http://localhost:11434/v1"
        settings.CUSTOM_AI_MODEL = "gpt-5-local"
        self.assertEqual(ai.require_chat_provider().name, "openai")
        ai.get_async_openai_client()
        ai.get_async_openai_client()
        self.sdk.assert_called_once()
        self.assertEqual(self.sdk.call_args.kwargs["api_key"], "test-openai")
        settings.OPENAI_API_KEY = " "
        self.assertEqual(ai.require_chat_provider().name, "gemini")
        ai.get_async_openai_client()
        self.assertEqual(self.sdk.call_args.kwargs["api_key"], "test-gemini")
        settings.GEMINI_API_KEY = ""
        self.assertEqual(ai.require_chat_provider().name, "custom")
        ai.get_async_openai_client()
        self.assertTrue(self.sdk.call_args.kwargs["api_key"])
        self.assertEqual(self.sdk.call_args.kwargs["base_url"], settings.CUSTOM_AI_BASE_URL)
        self.assertEqual(ai.chat_params(150, 0.3), {
            "model": "gpt-5-local", "max_tokens": 150, "temperature": 0.3,
        })

    def test_explicit_selection_never_falls_through(self):
        for provider, openai, gemini in [
            ("openai", "", "test-gemini"), ("gemini", "test-openai", " "),
            ("custom", "test-openai", "test-gemini"), ("auto", "", ""),
        ]:
            with self.subTest(provider=provider), patch.multiple(
                settings, AI_PROVIDER=provider, OPENAI_API_KEY=openai, GEMINI_API_KEY=gemini,
            ):
                with self.assertRaises(AIUnavailableError):
                    ai.get_async_openai_client()
        self.sdk.assert_not_called()

    def test_custom_rejects_invalid_or_credentialed_urls(self):
        settings.CUSTOM_AI_MODEL = "local"
        for url in ("", "localhost:8080", "ftp://host", "http://", "http://a b",
                    "https://host:99999", "https://user:pass@host", "https://host/?key=x"):
            with self.subTest(url=url):
                settings.CUSTOM_AI_BASE_URL = url
                self.assertIsNone(ai.resolve_chat_provider())

    async def test_gemini_only_stream_and_voice(self):
        async def chunks():
            yield SimpleNamespace(choices=[SimpleNamespace(delta=SimpleNamespace(content="ok"))])

        settings.GEMINI_API_KEY = "test-gemini"
        self.create.return_value = chunks()
        reply = await get_chatbot_service_v2().generate_reply(
            SimpleNamespace(conversation_summary=None), "hello", [],
            RiskDetectionResult("LOW", "OTHER", [], False, []),
        )
        self.assertEqual(reply.ai_message, "ok")
        self.assertEqual(self.sdk.call_args.kwargs["api_key"], "test-gemini")
        self.assertEqual(self.sdk.call_args.kwargs["base_url"],
                         "https://generativelanguage.googleapis.com/v1beta/openai/")
        params = self.create.await_args.kwargs
        self.assertTrue(params["stream"])
        self.assertEqual(params["model"], "gemini-3.1-flash-lite")
        self.assertEqual(params["reasoning_effort"], "minimal")
        self.assertGreater(params["max_tokens"], 400)
        self.assertNotIn("max_completion_tokens", params)
        self.assertNotIn("temperature", params)
        with self.assertRaises(HTTPException) as error:
            await create_rtc_session(SimpleNamespace(id=1))
        self.assertEqual((error.exception.status_code, error.exception.detail), (503, "AI_UNAVAILABLE"))

    async def test_report_uses_selected_model_for_json_and_images(self):
        settings.AI_PROVIDER = "gemini"
        settings.OPENAI_API_KEY = "voice-only"
        settings.GEMINI_API_KEY = "test-gemini"
        settings.GEMINI_MODEL = "gemini-2.5-flash"
        service = ReportAIService(None)
        report = SimpleNamespace(content="test", incident_type=None, location_text=None)
        message = SimpleNamespace(content='{"severity_level":"MEDIUM"}')
        self.create.return_value = SimpleNamespace(choices=[SimpleNamespace(message=message)])
        with patch.object(service, "_encode_image_to_base64", return_value="YWJj"):
            result = await service.analyze_report(report, ["example.png"])
        params = self.create.await_args.kwargs
        self.assertEqual(self.sdk.call_args.kwargs["api_key"], "test-gemini")
        self.assertEqual(params["model"], settings.GEMINI_MODEL)
        self.assertEqual(result.model_name, params["model"])
        self.assertEqual(result.raw_result["model"], params["model"])
        self.assertEqual(params["reasoning_effort"], "none")
        self.assertEqual(params["response_format"], {"type": "json_object"})
        image = params["messages"][-1]["content"][-1]["image_url"]
        self.assertEqual(image["url"], "data:image/png;base64,YWJj")

    async def test_failure_uses_rules_and_redacts_errors(self):
        settings.GEMINI_API_KEY = "test-gemini"
        settings.CUSTOM_AI_BASE_URL = "http://localhost:11434/v1"
        settings.CUSTOM_AI_MODEL = "local"
        self.create.side_effect = AuthenticationError(
            "sensitive provider detail", body=None,
            response=httpx.Response(401, request=httpx.Request("POST", "http://test")),
        )
        service = ReportAIService(None)
        service.attach_repo.list_by_report = AsyncMock(return_value=[])
        service.analysis_repo.create = AsyncMock()
        service.report_repo.update_ai_result = AsyncMock()
        report = SimpleNamespace(id=1, title="", content="mình muốn tự tử",
                                 incident_type=None, location_text=None)
        with self.assertLogs(level="ERROR") as logs:
            risk = await get_ai_risk_detector().analyze_async(report.content)
            result = await service.analyze_and_save(report)
            with self.assertRaises(ChatbotUnavailableError):
                await get_chatbot_service_v2().generate_reply(
                    SimpleNamespace(conversation_summary=None), "hello", [],
                    RiskDetectionResult("LOW", "OTHER", [], False, []),
                )
        self.assertEqual(risk.risk_level, "CRITICAL")
        self.assertEqual((result.model_name, result.severity_level), ("keyword-rules", "EMERGENCY"))
        self.sdk.assert_called_once()
        self.assertEqual(self.sdk.call_args.kwargs["api_key"], "test-gemini")
        self.assertNotIn("sensitive provider detail", str(logs.output))
        self.assertEqual(len(logs.output), 3)
        for line in logs.output:
            self.assertIn("AuthenticationError (HTTP 401)", line)
