"""Regression tests for feature stability without external providers.
Run like test_foundation.py: DATABASE_URL=.../calmi_foundation_test python -m unittest discover -s tests -v
"""
import json
import unittest
from datetime import date
from pathlib import Path
from unittest.mock import AsyncMock, patch
from urllib.parse import urlsplit

import asyncpg
import bcrypt
import httpx

from app.core.cache import cache
from app.core.config import get_settings
from app.core.database import engine
from app.main import app
from app.services.mood_service import summarize_week

settings = get_settings()
ROOT = Path(__file__).resolve().parents[1]
PASSWORD = "Stability2026!"
FIXTURE_HASH = bcrypt.hashpw(PASSWORD.encode(), bcrypt.gensalt(rounds=4)).decode()


class StabilityIntegration(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        url = settings.DATABASE_URL.replace('postgresql+asyncpg://', 'postgresql://')
        if not urlsplit(url).path.endswith('_test'):
            raise RuntimeError('Tests require a separate database ending in _test')
        self.db = await asyncpg.connect(url)
        await self.db.execute('TRUNCATE users, daily_kind_messages RESTART IDENTITY CASCADE')
        role = await self.db.fetchval("SELECT id FROM roles WHERE code='STUDENT'")
        await self.db.execute(
            "INSERT INTO users(username,email,full_name,password_hash,role_id,status) VALUES('stu','stu@example.com','Stu',$1,$2,'ACTIVE')",
            FIXTURE_HASH, role)
        cache.clear()
        self.client = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://test')
        r = await self.client.post('/api/v1/auth/login', json={'identifier': 'stu', 'password': PASSWORD})
        self.assertEqual(r.status_code, 200, r.text)
        self.headers = {'Authorization': 'Bearer ' + r.json()['data']['access_token']}

    async def asyncTearDown(self):
        await self.client.aclose()
        await self.db.close()
        await engine.dispose()

    async def test_chat_without_openai_reports_unavailable_instead_of_500(self):
        with patch.multiple(settings, AI_PROVIDER='openai', OPENAI_API_KEY=''):
            r = await self.client.post('/api/v1/chat/sessions', headers=self.headers)
            self.assertEqual(r.status_code, 201, r.text)
            sid = r.json()['data']['session_id']
            r = await self.client.get('/api/v1/chat/sessions', headers=self.headers)
            self.assertEqual(r.status_code, 200, r.text)
            r = await self.client.get(f'/api/v1/chat/sessions/{sid}/messages', headers=self.headers)
            self.assertEqual(r.status_code, 200, r.text)
            r = await self.client.post(f'/api/v1/chat/sessions/{sid}/messages', headers=self.headers, json={'content': 'xin chao'})
            self.assertEqual(r.status_code, 503, r.text)
            r = await self.client.post(f'/api/v1/chat/sessions/{sid}/messages/stream-v2', headers=self.headers, json={'content': 'xin chao'})
            events = [json.loads(line[6:]) for line in r.text.split('\n\n') if line.startswith('data: ')]
            self.assertEqual(events, [{'type': 'error', 'content': 'AI_UNAVAILABLE'}])
            r = await self.client.post('/api/v1/voice-chat/rtc/session', headers=self.headers)
            self.assertEqual(r.status_code, 503, r.text)

    async def test_daily_message_rotates_when_schedule_runs_out(self):
        r = await self.client.get('/api/v1/education/daily-kind-message', headers=self.headers)
        self.assertEqual(r.status_code, 404, r.text)
        # Only past-dated messages, like a seed that was loaded more than 30 days ago.
        for i in range(3):
            await self.db.execute(
                "INSERT INTO daily_kind_messages(message_text,active_date,created_at) VALUES($1,$2,now())",
                f'msg {i}', date(2020, 1, 1 + i))
        cache.clear()
        r = await self.client.get('/api/v1/education/daily-kind-message', headers=self.headers)
        self.assertEqual(r.status_code, 200, r.text)
        self.assertFalse(r.json()['data']['has_responded'])
        r = await self.client.post('/api/v1/education/daily-kind-message/respond', headers=self.headers, json={'response_text': 'giup ban'})
        self.assertEqual(r.status_code, 201, r.text)
        r = await self.client.post('/api/v1/education/daily-kind-message/respond', headers=self.headers, json={'response_text': 'lan nua'})
        self.assertEqual(r.status_code, 400, r.text)
        # A response from an earlier rotation of the same message does not block today.
        await self.db.execute("UPDATE daily_kind_responses SET responded_at = now() - interval '3 days'")
        cache.clear()
        r = await self.client.get('/api/v1/education/daily-kind-message', headers=self.headers)
        self.assertFalse(r.json()['data']['has_responded'])
        # A message scheduled for today wins over the rotation.
        await self.db.execute(
            "INSERT INTO daily_kind_messages(message_text,active_date,created_at) VALUES('today', (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, now())")
        cache.clear()
        r = await self.client.get('/api/v1/education/daily-kind-message', headers=self.headers)
        self.assertEqual(r.json()['data']['message_text'], 'today')


    async def test_quiz_fill_blanks_are_answerable_and_migration_fixes_f1_q6(self):
        levels = json.loads((ROOT / 'file1.json').read_text(encoding='utf-8-sig'))['files']
        self.assertTrue(levels)
        for level in levels:
            for q in level.get('questions', []):
                if q['question_type'] != 'fill_blank':
                    continue
                inter = q['interaction']
                bank = {w.strip().lower() for w in inter.get('bank') or inter.get('word_bank') or []}
                for answer in inter.get('sentence_answers', []):
                    self.assertIn(answer.strip().lower(), bank, q['question_id'])

        await self.db.execute('TRUNCATE quiz_levels RESTART IDENTITY CASCADE')
        lid = await self.db.fetchval(
            "INSERT INTO quiz_levels(file_id,set_number,set_title,tags,is_active,unlock_order) VALUES('FILE_1',1,'L1','[]',true,1) RETURNING id")
        broken = {'bank': ['vật lý', 'tinh thần'], 'sentence_answers': ['tác động vật lý', 'tinh thần'],
                  'sentence_template': 'Bạo lực không chỉ là [tác động vật lý] mà còn là tổn thương về [tinh thần].'}
        edited = {**broken, 'sentence_answers': ['tác động vật lý', 'tâm lý']}
        for qid, inter in (('F1_Q6', broken), ('F9_Q6', edited)):
            await self.db.execute(
                "INSERT INTO quiz_questions(level_id,question_id,question_type,prompt,interaction,order_index) VALUES($1,$2,'fill_blank','p',$3::jsonb,1)",
                lid, qid, json.dumps(inter))
        sql = (ROOT / 'db/migrations/003_fix_quiz_f1_q6.sql').read_text(encoding='utf-8')
        await self.db.execute(sql)
        await self.db.execute(sql)  # idempotent
        fixed = json.loads(await self.db.fetchval("SELECT interaction::text FROM quiz_questions WHERE question_id='F1_Q6'"))
        self.assertEqual(fixed['sentence_answers'], ['vật lý', 'tinh thần'])
        self.assertIn('tác động [vật lý]', fixed['sentence_template'])
        untouched = json.loads(await self.db.fetchval("SELECT interaction::text FROM quiz_questions WHERE question_id='F9_Q6'"))
        self.assertEqual(untouched['sentence_answers'], ['tác động vật lý', 'tâm lý'])


    def test_week_summary_uses_ui_labels_and_trend_direction(self):
        days = [{'date': f'2026-10-{d:02d}', 'mood_value': v} for d, v in
                [(20, 80), (21, 80), (22, None), (23, 80), (24, 40), (25, 40), (26, 20)]]
        week = summarize_week(days)
        self.assertEqual(week['days_tracked'], 6)
        self.assertIn('2026-10-24: Buồn', week['mood_text'])
        self.assertIn('2026-10-26: Tức giận', week['mood_text'])
        self.assertEqual(week['trend'], 'down')  # latest days are worse than earlier ones
        self.assertEqual(summarize_week(list(reversed(days)))['trend'], 'up')
        self.assertEqual(summarize_week(days[:3])['trend'], 'neutral')

    async def test_ai_mood_summary_prompt_and_unavailable(self):
        r = await self.client.post('/api/v1/moods/', headers=self.headers, json={'mood_value': 40, 'note': 'Buồn'})
        self.assertTrue(r.json()['success'], r.text)
        cache.clear()
        with patch.multiple(settings, AI_PROVIDER='openai', OPENAI_API_KEY=''):
            r = await self.client.get('/api/v1/moods/ai-summary', headers=self.headers)
        self.assertEqual(r.status_code, 503, r.text)
        cache.clear()
        with patch.object(settings, 'OPENAI_API_KEY', 'test-key'), \
                patch('app.api.v1.moods.quick_chat_completion', new=AsyncMock(return_value=' ok ')) as ai:
            r = await self.client.get('/api/v1/moods/ai-summary', headers=self.headers)
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()['data']['days_tracked'], 1)
        prompt = ai.await_args.kwargs['messages'][0]['content']
        self.assertIn(': Buồn', prompt)
        self.assertIn('40/100', prompt)


if __name__ == '__main__':
    unittest.main()
