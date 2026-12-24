"""Who is told when a chat message shows signs of self-harm, and what they are told."""
import asyncio
import json
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from app.services import chat_risk_alert_service as alerts
from app.services.ai_risk_detector_service import RiskDetectionResult, detect_with_rules, get_ai_risk_detector
from tests.test_features import API, PASSWORD, settings
from tests.test_portal import PortalCase

SECRET = 'câu rất riêng tư của em'


def risk(level='CRITICAL', kind='SELF_HARM'):
    return RiskDetectionResult(level, kind, [], True, ['OPEN_SOS_MODULE'])


class RuleTests(unittest.TestCase):
    def test_which_messages_need_an_adult(self):
        for level, kind, expected in (
            ('CRITICAL', 'SELF_HARM', True), ('HIGH', 'SELF_HARM', True), ('CRITICAL', 'EMOTIONAL', True),
            ('MEDIUM', 'SELF_HARM', False), ('HIGH', 'EMOTIONAL', False), ('HIGH', 'BULLYING', False),
            ('CRITICAL', 'VIOLENCE', False), ('LOW', 'OTHER', False),
        ):
            self.assertEqual(alerts.needs_adult(risk(level, kind)), expected, (level, kind))

    def test_keyword_rules_recognise_self_harm_when_ai_is_down(self):
        for text in ('em muốn tự tử', 'em nghĩ đến tự sát', 'em muốn nhảy lầu', 'em không muốn sống nữa', 'em hay cắt tay'):
            self.assertTrue(alerts.needs_adult(detect_with_rules(text)), text)
        for text in ('hôm nay em buồn', 'em bị bắt nạt', 'em uống thuốc cảm'):
            self.assertFalse(alerts.needs_adult(detect_with_rules(text)), text)


class ChatRiskAlertTests(PortalCase):
    async def asyncSetUp(self):
        await super().asyncSetUp()
        await self.db.execute('INSERT INTO student_profiles(user_id,class_id) VALUES($1,$2)', self.ids['student'], self.b)

    async def say(self, found, name='student'):
        """One message. The model is down, so the reply is the fixed safety text. Returns the events and how
        many alerts were stored when the reply was asked for."""
        stored = []

        async def reply(**_):
            stored.append(await self.db.fetchval("SELECT count(*) FROM notifications WHERE type='CHAT_RISK'"))
            raise RuntimeError('down')
        model = SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=reply)))
        sid = (await self.call('POST', '/chat/sessions', name, expect=201))['data']['session_id']
        with patch.object(settings, 'OPENAI_API_KEY', 'test-key'), \
                patch('app.services.chatbot_service_v2.get_async_openai_client', return_value=model), \
                patch.object(type(get_ai_risk_detector()), 'analyze_async', AsyncMock(return_value=found)), \
                self.assertLogs(level='ERROR'):
            r = await self.client.post(f'{API}/chat/sessions/{sid}/messages/stream-v2', json={'content': SECRET},
                                       headers={'Authorization': 'Bearer ' + self.tokens[name]})
        await asyncio.gather(*alerts._mails)
        return [json.loads(line[6:]) for line in r.text.split('\n\n') if line.startswith('data: ')], stored[0]

    async def alerted(self):
        rows = await self.db.fetch("SELECT u.username FROM notifications n JOIN users u ON u.id=n.user_id"
                                   " WHERE n.type='CHAT_RISK' ORDER BY n.id")
        return [r[0] for r in rows]

    async def unread(self, name):
        return await self.get(f'/notifications/user/{self.ids[name]}/unread-count', name)

    async def test_manager_gets_the_name_and_never_the_message(self):
        self.assertFalse((await self.unread('admin'))['student_at_risk'])
        events, stored_before_reply = await self.say(risk())
        self.assertEqual(stored_before_reply, 1)
        self.assertEqual(events[-1]['type'], 'done')
        self.assertEqual(await self.alerted(), ['admin'])
        self.assertTrue((await self.unread('admin'))['student_at_risk'])
        note = (await self.get(f"/notifications/user/{self.ids['admin']}"))[0]
        self.assertIn('Name student (lớp 3C)', note['content'])
        self.assertIn('Khẩn cấp', note['title'])
        self.assertNotIn(SECRET, json.dumps(note, ensure_ascii=False))
        # Neither the student nor the audit log learns more than before.
        self.assertEqual((await self.unread('student'))['unread_count'], 0)
        self.assertNotIn('Name student', json.dumps(await self.get('/admin/audit-logs', 'system')))
        await self.call('POST', f"/notifications/mark-read?user_id={self.ids['admin']}", 'admin',
                        json={'notification_ids': [note['id']]})
        self.assertFalse((await self.unread('admin'))['student_at_risk'])

    async def test_one_conversation_does_not_alert_again_unless_it_gets_worse(self):
        await self.say(risk('HIGH'))
        await self.say(risk('HIGH'))
        self.assertEqual(len(await self.alerted()), 1)
        await self.say(risk('CRITICAL'))
        await self.say(risk('CRITICAL'))
        await self.say(risk('HIGH'))
        self.assertEqual(len(await self.alerted()), 2)
        # Another student is not covered by somebody else's alert.
        await self.say(risk(), 'mate')
        self.assertEqual(len(await self.alerted()), 3)
        await self.db.execute("UPDATE notifications SET created_at = created_at - interval '7 hours'")
        await self.say(risk('HIGH'))
        self.assertEqual(len(await self.alerted()), 4)

    async def test_system_admin_is_told_when_there_is_no_manager(self):
        await self.say(risk(), 'loner')
        self.assertEqual(await self.alerted(), ['system'])
        await self.db.execute('UPDATE users SET deleted_at=now() WHERE id=$1', self.ids['admin'])
        await self.say(risk())
        self.assertEqual(await self.alerted(), ['system', 'system'])

    async def test_other_risks_and_the_switch(self):
        await self.say(risk('HIGH', 'BULLYING'))
        await self.call('PUT', '/admin/settings', 'system', json={'values': {'alerts.chat_risk': False}})
        await self.say(risk())
        self.assertEqual(await self.alerted(), [])
        await self.call('PUT', '/admin/settings', 'system', json={'values': {'alerts.chat_risk': True}})
        await self.say(risk())
        self.assertEqual(await self.alerted(), ['admin'])

    async def test_student_is_answered_when_the_alert_fails(self):
        with patch.object(alerts, 'load_settings', AsyncMock(side_effect=RuntimeError('database down'))):
            events, _ = await self.say(risk())
        self.assertIn('111', events[1]['content'])
        self.assertEqual(events[-1]['type'], 'done')

    async def test_deleting_the_account_deletes_the_alert(self):
        await self.say(risk())
        await self.call('POST', '/me/delete', 'student', json={'password': PASSWORD})
        self.assertEqual(await self.alerted(), [])

    async def test_email_names_nobody(self):
        sent = []
        mail = patch.multiple(settings, EMAIL_ENABLED=True, RESEND_API_KEY='test-key')
        with mail, patch('app.services.email_service._email_service', None), \
                patch('resend.Emails.send', side_effect=lambda p: sent.append(p) or {'id': 'x'}):
            await self.say(risk())
        self.assertEqual([m['to'] for m in sent], [['admin@example.com']])
        for private in ('Name student', 'student@', '3C', SECRET):
            self.assertNotIn(private, json.dumps(sent, ensure_ascii=False))
        with mail, patch('app.services.email_service._email_service', None), \
                patch('resend.Emails.send', side_effect=RuntimeError('down')):
            events, _ = await self.say(risk(), 'mate')
        self.assertEqual((events[-1]['type'], len(await self.alerted())), ('done', 2))


if __name__ == '__main__':
    unittest.main()
