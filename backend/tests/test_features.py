"""Reports handling, school membership, administration, news, learning and AI fallbacks.
Run like test_foundation.py; no external provider is called.
"""
import io
import json
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch
from urllib.parse import urlsplit

import asyncpg
import bcrypt
import httpx
from PIL import Image

from app.core.cache import cache
from app.core.config import get_settings
from app.core.database import engine
from app.core.openai_client import chat_params
from app.core.rate_limit import limiter
from app.main import app
from app.services.ai_risk_detector_service import RiskDetectionResult, get_ai_risk_detector, parse_risk
from app.services.chatbot_service_v2 import get_chatbot_service_v2

settings = get_settings()
PASSWORD = "Features2026!"
FIXTURE_HASH = bcrypt.hashpw(PASSWORD.encode(), bcrypt.gensalt(rounds=4)).decode()
API = "/api/v1"


class FeatureCase(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        url = settings.DATABASE_URL.replace('postgresql+asyncpg://', 'postgresql://')
        if not urlsplit(url).path.endswith('_test'):
            raise RuntimeError('Tests require a separate database ending in _test')
        self.db = await asyncpg.connect(url)
        await self.db.execute('TRUNCATE schools, users, support_organizations, files, reports, notifications, news_articles RESTART IDENTITY CASCADE')
        cache.clear()
        limiter.clear()
        self.roles = {r['code']: r['id'] for r in await self.db.fetch('SELECT id,code FROM roles')}
        self.incident = await self.db.fetchval("SELECT id FROM incident_types WHERE code='VERBAL'")
        self.s1 = await self.db.fetchval("INSERT INTO schools(name,code) VALUES('School A','A') RETURNING id")
        self.s2 = await self.db.fetchval("INSERT INTO schools(name,code) VALUES('School B','B') RETURNING id")
        self.org = await self.db.fetchval("INSERT INTO support_organizations(name,type) VALUES('Org A','NGO') RETURNING id")
        self.ids, self.tokens = {}, {}
        for name, role, school, org in [
            ('student', 'STUDENT', self.s1, None), ('mate', 'STUDENT', self.s1, None), ('loner', 'STUDENT', None, None),
            ('teacher', 'TEACHER', self.s1, None), ('counselor', 'COUNSELOR', self.s1, None),
            ('admin', 'SCHOOL_ADMIN', self.s1, None), ('adminb', 'SCHOOL_ADMIN', self.s2, None),
            ('system', 'SYSTEM_ADMIN', None, None), ('org', 'ORGANIZATION', None, self.org),
        ]:
            self.ids[name] = await self.add_user(name, role, school, org)
        self.key = patch.multiple(settings, AI_PROVIDER='openai', OPENAI_API_KEY='', OPENAI_REASONING_EFFORT='none')
        self.key.start()
        self.addCleanup(self.key.stop)
        self.client = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://test')

    async def asyncTearDown(self):
        await self.client.aclose()
        await self.db.close()
        await engine.dispose()

    async def add_user(self, name, role, school=None, org=None):
        return await self.db.fetchval(
            "INSERT INTO users(username,email,full_name,password_hash,role_id,school_id,support_org_id,status)"
            " VALUES($1,$2,$3,$4,$5,$6,$7,'ACTIVE') RETURNING id",
            name, name + '@example.com', 'Name ' + name, FIXTURE_HASH, self.roles[role], school, org)

    async def call(self, method, path, name=None, expect=200, **kwargs):
        headers = kwargs.pop('headers', {})
        if name:
            if name not in self.tokens:
                r = await self.client.post(API + '/auth/login', json={'identifier': name, 'password': PASSWORD})
                self.assertEqual(r.status_code, 200, r.text)
                self.tokens[name] = r.json()['data']['access_token']
            headers['Authorization'] = 'Bearer ' + self.tokens[name]
        r = await self.client.request(method, API + path, headers=headers, **kwargs)
        self.assertEqual(r.status_code, expect, (method, path, name, r.text))
        return r.json()

    async def send_report(self, name='student', dest=None, expect=200, **fields):
        data = {'content': 'Noi dung bao cao', 'incident_type_id': self.incident, **fields}
        if dest is not None:
            data['destinations_json'] = json.dumps(dest)
        return await self.call('POST', '/reports/', name, expect=expect, data=data)

    def to_user(self, name):
        return {'destination_type': 'INTERNAL_USER', 'destination_user_id': self.ids[name]}

    def to_org(self):
        return {'destination_type': 'SUPPORT_ORG', 'destination_support_org_id': self.org}


class ReportTests(FeatureCase):
    async def test_recipients_and_delivery(self):
        found = (await self.call('GET', '/reports/recipients', 'student'))['data']
        self.assertEqual(found['school'], {'id': self.s1, 'name': 'School A'})
        self.assertTrue(found['school_available'])
        self.assertEqual({s['id'] for s in found['staff']}, {self.ids['teacher'], self.ids['counselor']})
        self.assertEqual([o['id'] for o in found['organizations']], [self.org])
        alone = (await self.call('GET', '/reports/recipients', 'loner'))['data']
        self.assertEqual((alone['school'], alone['school_available'], alone['staff']), (None, False, []))

        # One counsellor plus "the school"; naming the admin twice does not deliver twice.
        sent = (await self.send_report(dest=[self.to_user('counselor'), self.to_user('admin')], include_school='true'))['data']
        self.assertEqual(sent['delivery_status'], 'SENT')
        rows = await self.db.fetch('SELECT destination_user_id FROM report_destinations WHERE report_id=$1', sent['id'])
        self.assertEqual(sorted(r[0] for r in rows), sorted([self.ids['counselor'], self.ids['admin']]))
        note = await self.db.fetchrow('SELECT type,report_id FROM notifications WHERE user_id=$1', self.ids['counselor'])
        self.assertEqual(tuple(note), ('REPORT_RECEIVED', sent['id']))
        detail = (await self.call('GET', f'/reports/{sent["id"]}', 'student'))['data']
        self.assertEqual(set(detail['recipients']), {'Name counselor', 'Name admin'})
        await self.call('GET', f'/inbox/reports/{sent["id"]}', 'teacher', expect=403)
        await self.call('GET', f'/inbox/reports/{sent["id"]}', 'adminb', expect=403)

    async def test_organisation_reports_stay_away_from_the_school(self):
        rid = (await self.send_report(dest=[self.to_org()]))['data']['id']
        self.assertEqual(await self.db.fetchval('SELECT count(*) FROM notifications WHERE user_id=$1 AND report_id=$2', self.ids['org'], rid), 1)
        for name in ('admin', 'teacher', 'system'):
            await self.call('GET', f'/inbox/reports/{rid}', name, expect=403)
            self.assertEqual((await self.call('GET', '/inbox/reports/', name))['total'], 0)
        listed = await self.call('GET', '/organization/reports', 'org')
        self.assertEqual((listed['total'], listed['data'][0]['severity_level']), (1, 'UNASSESSED'))
        await self.call('PUT', f'/organization/reports/{rid}/status', 'org', expect=400, json={'status': 'RESOLVED'})
        done = await self.call('PUT', f'/organization/reports/{rid}/status', 'org', json={'status': 'IN_PROGRESS', 'note': 'Da goi', 'share_note': True})
        self.assertEqual(done['data']['allowed_statuses'], ['RESOLVED', 'NEW', 'CLOSED'])
        stats = (await self.call('GET', '/organization/stats', 'org'))['data']
        self.assertEqual((stats['total_reports'], stats['in_progress_reports'], stats['by_severity']['unassessed']), (1, 1, 1))
        # An organisation without accounts cannot have received anything yet.
        await self.db.execute("UPDATE users SET status='SUSPENDED' WHERE id=$1", self.ids['org'])
        self.assertEqual((await self.send_report(dest=[self.to_org()]))['data']['delivery_status'], 'PENDING')

    async def test_status_changes_reach_the_student_and_internal_notes_do_not(self):
        rid = (await self.send_report())['data']['id']
        path = f'/inbox/reports/{rid}/status'
        await self.call('PATCH', path, 'admin', json={'to_status': 'IN_PROGRESS', 'note': 'ghi chu noi bo'})
        await self.call('PATCH', path, 'admin', json={'to_status': 'IN_PROGRESS', 'note': 'noi bo lan hai'})
        await self.call('PATCH', path, 'admin', json={'to_status': 'IN_PROGRESS', 'note': 'Co se gap em chieu nay', 'share_note': True})
        await self.call('PATCH', path, 'admin', expect=400, json={'to_status': 'IN_PROGRESS'})
        await self.call('PATCH', path, 'admin', expect=422, json={'to_status': 'DONE'})
        mine = await self.call('GET', f'/reports/{rid}', 'student')
        self.assertNotIn('noi bo', json.dumps(mine))
        self.assertEqual([h['note'] for h in mine['data']['history']], [None, 'Co se gap em chieu nay'])
        listed = (await self.call('GET', '/reports/my', 'student'))['data'][0]
        self.assertEqual(listed['latest_reply'], 'Co se gap em chieu nay')
        notes = await self.db.fetch("SELECT content FROM notifications WHERE user_id=$1 AND type='REPORT_STATUS' ORDER BY id", self.ids['student'])
        self.assertEqual(len(notes), 2)
        self.assertNotIn('noi bo', ''.join(n['content'] for n in notes))
        staff_view = (await self.call('GET', f'/inbox/reports/{rid}', 'admin'))['data']
        self.assertEqual(len(staff_view['status_history']), 3)
        stats = (await self.call('GET', '/inbox/reports/stats', 'admin'))['data']
        self.assertEqual((stats['total_reports'], stats['in_progress_reports']), (1, 1))

    async def test_name_is_shown_only_when_the_student_allows_it(self):
        hidden = (await self.send_report())['data']['id']
        shown = (await self.send_report(is_anonymous='false'))['data']['id']
        anonymous = await self.call('GET', f'/inbox/reports/{hidden}', 'admin')
        self.assertIsNone(anonymous['data']['reporter'])
        self.assertNotIn('Name student', json.dumps(anonymous))
        named = await self.call('GET', f'/inbox/reports/{shown}', 'admin')
        self.assertEqual(named['data']['reporter']['full_name'], 'Name student')

    async def test_assignment(self):
        image = io.BytesIO()
        Image.new('RGB', (20, 20), 'blue').save(image, format='PNG')
        with_file = await self.call('POST', '/reports/', 'student', data={'content': 'co anh', 'incident_type_id': self.incident},
                                    files={'files': ('a.png', image.getvalue(), 'image/png')})
        rid = with_file['data']['id']
        fid = await self.db.fetchval('SELECT file_id FROM report_attachments WHERE report_id=$1', rid)
        await self.call('GET', f'/files/{fid}/info', 'teacher', expect=404)
        choices = (await self.call('GET', '/inbox/reports/assignees', 'admin'))['data']
        self.assertEqual({c['id'] for c in choices}, {self.ids['teacher'], self.ids['counselor']})
        await self.call('GET', '/inbox/reports/assignees', 'teacher', expect=403)
        await self.call('POST', f'/inbox/reports/{rid}/assign', 'admin', expect=400, json={'user_id': self.ids['adminb']})
        await self.call('POST', f'/inbox/reports/{rid}/assign', 'adminb', expect=403, json={'user_id': self.ids['adminb']})
        await self.call('POST', f'/inbox/reports/{rid}/assign', 'admin', json={'user_id': self.ids['teacher']})
        await self.call('POST', f'/inbox/reports/{rid}/assign', 'admin', expect=400, json={'user_id': self.ids['teacher']})
        await self.call('GET', f'/files/{fid}/info', 'teacher')
        await self.call('PATCH', f'/inbox/reports/{rid}/status', 'teacher', json={'to_status': 'IN_PROGRESS'})

    async def test_no_report_is_lost(self):
        # No school and no organisation chosen: system admins are told and can answer.
        lost = (await self.send_report('loner'))['data']
        self.assertEqual(lost['delivery_status'], 'NO_RECIPIENT')
        self.assertEqual(await self.db.fetchval('SELECT count(*) FROM notifications WHERE user_id=$1', self.ids['system']), 1)
        await self.call('PATCH', f'/inbox/reports/{lost["id"]}/status', 'system', json={'to_status': 'IN_PROGRESS'})
        # The only recipient deletes their account: the school's admin inherits the report.
        rid = (await self.send_report(dest=[self.to_user('counselor')]))['data']['id']
        await self.call('GET', f'/inbox/reports/{rid}', 'admin', expect=403)
        await self.call('POST', '/me/delete', 'counselor', json={'password': PASSWORD})
        await self.call('GET', f'/inbox/reports/{rid}', 'admin')
        # Handing it on keeps it in the admin's own inbox.
        await self.call('POST', f'/inbox/reports/{rid}/assign', 'admin', json={'user_id': self.ids['teacher']})
        await self.call('GET', f'/inbox/reports/{rid}', 'admin')

    async def test_severity_without_and_with_ai(self):
        calm = (await self.send_report())['data']
        self.assertEqual(calm['severity_level'], 'UNASSESSED')
        self.assertIn('111', calm['ai_guidance'])
        urgent = (await self.send_report(content='Em không muốn sống nữa'))['data']
        self.assertEqual(urgent['severity_level'], 'EMERGENCY')
        abuse = await self.db.fetchval("SELECT id FROM incident_types WHERE code='ABUSE'")
        self.assertEqual((await self.send_report(incident_type_id=abuse))['data']['severity_level'], 'HIGH')

        def provider(text):
            create = AsyncMock(return_value=SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=text))]))
            fake = SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=create)))
            return patch('app.services.report_ai_service.get_async_openai_client', return_value=fake)
        with patch.object(settings, 'OPENAI_API_KEY', 'test-key'):
            with provider(json.dumps({'severity_level': 'MEDIUM', 'risk_type': 'BULLYING', 'guidance': ['mot', 'hai'], 'receiver_guidance': 'xem xet'})):
                rated = (await self.send_report())['data']
            self.assertEqual((rated['severity_level'], rated['ai_guidance']), ('MEDIUM', '• mot\n• hai'))
            seen = (await self.call('GET', f'/inbox/reports/{rated["id"]}', 'admin'))['data']
            self.assertEqual(seen['receiver_guidance'], 'xem xet')
            for broken in ('not json', '{}', '[]'):
                with provider(broken):
                    self.assertEqual((await self.send_report())['data']['severity_level'], 'UNASSESSED', broken)

    async def test_report_limit(self):
        for _ in range(10):
            await self.send_report()
        await self.send_report(expect=429)


class AccountTests(FeatureCase):
    async def test_register_and_join_with_invite_code(self):
        code = (await self.call('GET', '/manage/school', 'admin'))['data']['invite_code']
        self.assertEqual(len(code), 8)
        new = {'username': 'fresh', 'email': 'fresh@example.com', 'full_name': 'Fresh', 'password': PASSWORD}
        await self.call('POST', '/auth/register', expect=400, json=new | {'invite_code': 'WRONG123'})
        made = await self.call('POST', '/auth/register', expect=201, json=new | {'invite_code': f' {code[:4].lower()}-{code[4:]} '})
        self.assertEqual(made['data']['user']['school_id'], self.s1)
        await self.call('POST', '/me/school', 'loner', expect=404, json={'invite_code': 'NOPE1234'})
        joined = await self.call('POST', '/me/school', 'loner', json={'invite_code': code})
        self.assertEqual(joined['data']['school']['id'], self.s1)
        await self.call('POST', '/me/school', 'loner', expect=400, json={'invite_code': code})
        await self.call('DELETE', '/me/school', 'loner')
        # Rotating the code stops the old one.
        await self.call('POST', '/manage/school/rotate-code', 'admin')
        await self.call('POST', '/me/school', 'loner', expect=404, json={'invite_code': code})
        await self.call('POST', '/manage/school/rotate-code', 'teacher', expect=403)
        await self.call('GET', f'/manage/school?school_id={self.s2}', 'admin', expect=403)
        await self.call('POST', '/me/school', 'admin', expect=403, json={'invite_code': code})

    async def test_profile(self):
        own = await self.db.fetchval("INSERT INTO classes(school_id,name) VALUES($1,'10A1') RETURNING id", self.s1)
        other = await self.db.fetchval("INSERT INTO classes(school_id,name) VALUES($1,'10B') RETURNING id", self.s2)
        saved = await self.call('PUT', '/me/profile', 'student', json={'full_name': ' Tên Mới ', 'phone': '0911 222 333', 'class_id': own, 'date_of_birth': '2010-05-01'})
        self.assertEqual((saved['data']['full_name'], saved['data']['class']['name']), ('Tên Mới', '10A1'))
        self.assertEqual((await self.call('GET', '/me/profile', 'student'))['data'], saved['data'])
        for bad in ({'class_id': other}, {'full_name': '   '}, {'phone': '<script>'}, {'date_of_birth': '2999-01-01'}):
            await self.call('PUT', '/me/profile', 'student', expect=422, json=bad)
        await self.call('PUT', '/me/profile', 'mate', expect=400, json={'phone': '0911 222 333'})
        await self.call('PUT', '/me/profile', 'teacher', expect=422, json={'class_id': own})
        await self.call('PUT', '/me/profile', 'teacher', json={'full_name': 'Co Giao'})
        await self.call('DELETE', '/me/school', 'student')
        self.assertIsNone((await self.call('GET', '/me/profile', 'student'))['data']['class'])

    async def test_delete_data_and_account(self):
        await self.call('POST', '/chat/sessions', 'student', expect=201)
        await self.call('POST', '/moods/', 'student', json={'mood_value': 80, 'mood_date': '2026-12-01'})
        rid = (await self.send_report(is_anonymous='false'))['data']['id']
        self.assertEqual((await self.call('GET', '/me/data-summary', 'student'))['data'], {'chat_sessions': 1, 'moods': 1, 'reports': 1})
        self.assertEqual((await self.call('DELETE', '/me/chat-history', 'student'))['data']['deleted'], 1)
        self.assertEqual((await self.call('DELETE', '/me/moods', 'student'))['data']['deleted'], 1)
        await self.call('POST', '/me/delete', 'student', expect=400, json={'password': 'wrong'})
        await self.call('POST', '/me/delete', 'admin', expect=403, json={'password': PASSWORD})
        await self.call('POST', '/me/delete', 'student', json={'password': PASSWORD})
        await self.call('GET', '/auth/me', 'student', expect=401)
        self.assertIsNone(await self.db.fetchval('SELECT id FROM users WHERE id=$1', self.ids['student']))
        kept = await self.call('GET', f'/inbox/reports/{rid}', 'admin')
        self.assertIsNone(kept['data']['reporter'])
        self.assertNotIn('Name student', json.dumps(kept))
        # Handling it still works although there is nobody to notify.
        await self.call('PATCH', f'/inbox/reports/{rid}/status', 'admin', json={'to_status': 'IN_PROGRESS', 'note': 'x', 'share_note': True})

    async def test_login_limit_counts_failures_only(self):
        for _ in range(12):
            await self.call('POST', '/auth/login', json={'identifier': 'mate', 'password': PASSWORD})
        for _ in range(10):
            await self.call('POST', '/auth/login', expect=401, json={'identifier': 'mate', 'password': 'wrong'})
        r = await self.client.post(API + '/auth/login', json={'identifier': ' MATE', 'password': PASSWORD})
        self.assertEqual(r.status_code, 429)
        self.assertGreater(int(r.headers['retry-after']), 0)
        await self.call('POST', '/auth/login', json={'identifier': 'student', 'password': PASSWORD})


class AdministrationTests(FeatureCase):
    async def test_school_admin_manages_only_the_own_school(self):
        room = await self.db.fetchval("INSERT INTO classes(school_id,name) VALUES($1,'10A1') RETURNING id", self.s1)
        listed = await self.call('GET', '/manage/members', 'admin')
        self.assertEqual({m['id'] for m in listed['data']}, {self.ids[n] for n in ('student', 'mate', 'teacher', 'counselor', 'admin')})
        self.assertEqual((await self.call('GET', '/manage/members?q=TEACH', 'admin'))['total'], 1)
        self.assertEqual((await self.call('GET', '/manage/members?q=%25', 'admin'))['total'], 0)
        await self.call('GET', f'/manage/members?school_id={self.s2}', 'admin', expect=403)
        await self.call('GET', '/manage/members', 'teacher', expect=403)
        await self.call('GET', '/manage/schools', 'admin', expect=403)
        base = {'role': 'TEACHER', 'full_name': 'Thay Moi', 'username': 'thaymoi', 'password': PASSWORD, 'position': 'Chu nhiem'}
        made = (await self.call('POST', '/manage/members', 'admin', expect=201, json=base))['data']
        self.assertEqual((made['school_id'], made['role'], made['position']), (self.s1, 'TEACHER', 'Chu nhiem'))
        await self.call('POST', '/manage/members', 'admin', expect=400, json=base)
        await self.call('POST', '/manage/members', 'admin', expect=403, json=base | {'username': 'boss', 'role': 'SCHOOL_ADMIN'})
        await self.call('POST', '/manage/members', 'admin', expect=403, json=base | {'username': 'abroad', 'school_id': self.s2})
        await self.call('POST', '/auth/login', json={'identifier': 'thaymoi', 'password': PASSWORD})

        moved = await self.call('PATCH', f'/manage/members/{self.ids["student"]}', 'admin', json={'class_id': room})
        self.assertEqual(moved['data']['class_name'], '10A1')
        await self.call('PATCH', f'/manage/members/{self.ids["teacher"]}', 'admin', expect=422, json={'class_id': room})
        await self.call('PATCH', f'/manage/members/{self.ids["loner"]}', 'admin', expect=403, json={'status': 'SUSPENDED'})
        await self.call('PATCH', f'/manage/members/{self.ids["admin"]}', 'admin', expect=400, json={'status': 'SUSPENDED'})
        await self.call('PATCH', f'/manage/members/{self.ids["student"]}', 'admin', expect=403, json={'role': 'SCHOOL_ADMIN'})
        await self.call('GET', '/auth/me', 'mate')
        await self.call('PATCH', f'/manage/members/{self.ids["mate"]}', 'admin', json={'status': 'SUSPENDED'})
        await self.call('GET', '/auth/me', 'mate', expect=401)
        # Suspended members stay visible, otherwise nobody could reactivate them.
        found = (await self.call('GET', '/manage/members?q=mate', 'admin'))['data']
        self.assertEqual(found[0]['status'], 'SUSPENDED')
        await self.call('PATCH', f'/manage/members/{self.ids["mate"]}', 'admin', json={'password': 'Another2026!', 'status': 'ACTIVE'})
        await self.call('POST', '/auth/login', json={'identifier': 'mate', 'password': 'Another2026!'})
        await self.call('DELETE', f'/manage/members/{self.ids["student"]}/school', 'admin')
        self.assertIsNone(await self.db.fetchval('SELECT school_id FROM users WHERE id=$1', self.ids['student']))

    async def test_classes_and_school_contacts(self):
        room = {'school_id': self.s1, 'name': '6A1', 'homeroom_teacher_id': self.ids['teacher']}
        first = (await self.call('POST', '/classes/', 'admin', expect=201, json=room))['data']
        await self.call('POST', '/classes/', 'admin', expect=400, json=room)
        second = (await self.call('POST', '/classes/', 'admin', expect=201, json={'school_id': self.s1, 'name': '6A2'}))['data']
        await self.call('PUT', f'/classes/{second["id"]}', 'admin', expect=400, json={'name': '6A1'})
        cleared = await self.call('PUT', f'/classes/{first["id"]}', 'admin', json={'name': '6A1', 'homeroom_teacher_id': None})
        self.assertIsNone(cleared['data']['homeroom_teacher_id'])
        await self.call('POST', '/classes/', 'adminb', expect=403, json=room | {'name': '7A'})
        # The truncation in setUp also empties this table.
        await self.db.execute("INSERT INTO emergency_contacts(contact_type,name,phone) VALUES('NATIONAL_111','111','111')")
        contact = {'school_id': self.s1, 'contact_type': 'SCHOOL_HOTLINE', 'name': 'Phong tu van', 'phone': '0240000000'}
        await self.call('POST', '/emergency-contacts/', 'admin', expect=201, json=contact)
        await self.call('POST', '/emergency-contacts/', 'adminb', expect=403, json=contact)
        await self.call('POST', '/emergency-contacts/', 'admin', expect=403, json=contact | {'school_id': None})
        seen = {name: {c['phone'] for c in (await self.call('GET', '/emergency-contacts/for-location', name))['data']}
                for name in ('student', 'loner', 'adminb')}
        self.assertEqual(seen['student'], {'111', '0240000000'})
        self.assertNotIn('0240000000', seen['loner'] | seen['adminb'])
        self.assertTrue((await self.call('GET', '/education/daily-kind-message', 'student'))['data']['message_text'])

    async def test_system_admin(self):
        schools = await self.call('GET', '/manage/schools', 'system')
        self.assertEqual(schools['total'], 2)
        self.assertEqual(schools['data'][0]['members']['STUDENT'], 2)
        org = (await self.call('POST', '/manage/organizations', 'system', expect=201, json={'name': 'Org New', 'type': 'GOV'}))['data']
        base = {'full_name': 'New One', 'password': PASSWORD}
        await self.call('POST', '/manage/members', 'system', expect=201, json=base | {'role': 'ORGANIZATION', 'username': 'orgnew', 'support_org_id': org['id']})
        await self.call('POST', '/manage/members', 'system', expect=422, json=base | {'role': 'ORGANIZATION', 'username': 'orgbad'})
        await self.call('POST', '/manage/members', 'system', expect=201, json=base | {'role': 'SCHOOL_ADMIN', 'username': 'head', 'school_id': self.s2})
        await self.call('POST', '/manage/members', 'system', expect=422, json=base | {'role': 'TEACHER', 'username': 'nowhere'})
        off = (await self.call('PUT', f'/manage/organizations/{org["id"]}', 'system', json={'name': 'Org New', 'type': 'GOV', 'is_active': False}))['data']
        self.assertEqual((off['is_active'], off['member_count']), (False, 1))
        self.assertNotIn(org['id'], [o['id'] for o in (await self.call('GET', '/reports/recipients', 'student'))['data']['organizations']])
        await self.call('GET', '/manage/organizations', 'admin', expect=403)

    async def test_news(self):
        article = {'title': 'Tin truong A', 'content': 'Noi dung tin cua truong A', 'category': 'SCHOOL'}
        draft = (await self.call('POST', '/news/', 'counselor', expect=201, json=article))['data']
        self.assertEqual((await self.call('GET', '/news/', 'student'))['total'], 0)
        await self.call('GET', f'/news/{draft["id"]}', 'student', expect=404)
        await self.call('PUT', f'/news/{draft["id"]}', 'admin', json=article | {'status': 'PUBLISHED'})
        await self.call('POST', '/news/', 'system', expect=201, json=article | {'title': 'Tin chung 100%', 'status': 'PUBLISHED'})
        self.assertEqual((await self.call('GET', '/news/', 'student'))['total'], 2)
        self.assertEqual((await self.call('GET', '/news/', 'loner'))['total'], 1)
        self.assertEqual((await self.call('GET', '/news/?q=100%25', 'student'))['total'], 1)
        self.assertIn('Noi dung', (await self.call('GET', f'/news/{draft["id"]}', 'student'))['data']['content'])
        for name, code in (('student', 403), ('teacher', 403), ('adminb', 404), ('system', 404)):
            await self.call('DELETE', f'/news/{draft["id"]}', name, expect=code)
        self.assertEqual((await self.call('GET', '/news/manage', 'admin'))['total'], 1)
        await self.call('DELETE', f'/news/{draft["id"]}', 'admin')


class LearningTests(FeatureCase):
    async def test_builtin_content_scores_and_points(self):
        contents = (await self.call('GET', '/education/contents?limit=100', 'student'))['data']['contents']
        ids = {c['slug']: c['id'] for c in contents if c['slug']}
        self.assertLessEqual({'quiz-bullying', 'quiz-safety', 'quiz-emotions', 'quiz-online-safety', 'practice-breathing', 'practice-poem', 'booklet-1'}, set(ids))
        quiz = ids['quiz-bullying']
        detail = await self.call('GET', f'/education/contents/{quiz}', 'student')
        questions = detail['data']['questions']
        self.assertEqual(len(questions), 5)
        self.assertNotIn('correct_answer', json.dumps(detail))
        answers = []
        for question in questions:
            wrong = await self.call('POST', f'/education/exercises/{quiz}/check', 'student', json={'question_id': question['id'], 'answer': '?'})
            self.assertFalse(wrong['data']['correct'])
            self.assertTrue(wrong['data']['explanation'])
            answers.append(wrong['data']['correct_answer'])
            self.assertIn(answers[-1], question['options'])
        await self.call('POST', f'/education/exercises/{ids["quiz-safety"]}/check', 'student', expect=404, json={'question_id': questions[0]['id'], 'answer': 'x'})
        submit = f'/education/exercises/{quiz}/submit'
        half = await self.call('POST', submit, 'student', expect=201, json={'answers': answers[:3], 'duration_seconds': 9})
        self.assertEqual(half['data']['score'], 60)
        for _ in range(2):
            await self.call('POST', submit, 'student', expect=201, json={'answers': answers, 'duration_seconds': 9})
        for _ in range(2):
            await self.call('POST', f'/education/exercises/{ids["practice-breathing"]}/submit', 'student', expect=201, json={'duration_seconds': 60})
        book = f'/education/booklets/{ids["booklet-1"]}/progress'
        await self.call('POST', book, 'student', json={'progress_percent': 100})
        self.assertEqual((await self.call('POST', book, 'student', json={'progress_percent': 10}))['data']['progress_percent'], 100)
        history = (await self.call('GET', '/education/my/history', 'student'))['data']
        self.assertEqual(history['points'], {'exercises': 10, 'practice': 2, 'booklets': 10, 'quiz': 0, 'minigames': 0})
        self.assertEqual(history['total_points'], 22)


class AITests(FeatureCase):
    @patch.object(settings, 'OPENAI_API_KEY', 'test-key')
    def test_chat_parameters_per_model(self):
        self.assertEqual(chat_params(100, 0.5, 'gpt-6-luna'),
                         {'model': 'gpt-6-luna', 'max_completion_tokens': 100, 'reasoning_effort': 'none', 'temperature': 0.5})
        self.assertEqual(chat_params(100, 0.5, 'gpt-4.1-mini'), {'model': 'gpt-4.1-mini', 'max_completion_tokens': 100, 'temperature': 0.5})
        with patch.object(settings, 'OPENAI_REASONING_EFFORT', 'low'):
            self.assertNotIn('temperature', chat_params(100, 0.5, 'gpt-6-luna'))

    def test_risk_json_is_validated(self):
        risk = parse_risk('{"risk_level":"HIGH","risk_type":"ODD","signals":"danh","recommended_actions":["RM_RF"]}')
        self.assertEqual((risk.risk_type, risk.signals, risk.recommended_actions), ('OTHER', ['danh'], ['OPEN_SOS_MODULE']))
        for bad in ('[]', '{}', '{"risk_level":"MAYBE"}', 'x'):
            with self.assertRaises(ValueError):
                parse_risk(bad)

    async def test_risk_detection_falls_back_to_keywords(self):
        with patch('app.services.ai_risk_detector_service.quick_chat_completion', AsyncMock(side_effect=RuntimeError('down'))), self.assertLogs(level='ERROR'):
            risk = await get_ai_risk_detector().analyze_async('mình muốn tự tử')
        self.assertEqual((risk.risk_level, risk.recommended_actions[0]), ('CRITICAL', 'OPEN_SOS_MODULE'))

    async def test_streamed_chat_is_stored_and_history_reopens(self):
        async def chunks(*words):
            for word in words:
                yield SimpleNamespace(choices=[SimpleNamespace(delta=SimpleNamespace(content=word))])
        create = AsyncMock(side_effect=lambda **_: chunks('Xin ', 'chào'))
        fake = SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=create)))
        risk = RiskDetectionResult('MEDIUM', 'CYBER_BULLYING', [], False, ['OPEN_REPORT_MODULE'])
        sid = (await self.call('POST', '/chat/sessions', 'student', expect=201))['data']['session_id']
        self.assertEqual((await self.call('GET', '/chat/sessions', 'student'))['data']['total'], 1)

        async def say(text):
            r = await self.client.post(f'{API}/chat/sessions/{sid}/messages/stream-v2', json={'content': text},
                                       headers={'Authorization': 'Bearer ' + self.tokens['student']})
            return [json.loads(line[6:]) for line in r.text.split('\n\n') if line.startswith('data: ')]
        with patch.object(settings, 'OPENAI_API_KEY', 'test-key'), \
                patch('app.services.chatbot_service_v2.get_async_openai_client', return_value=fake), \
                patch('app.services.chatbot_service_v2.quick_chat_completion', AsyncMock(return_value='tom tat')) as summary, \
                patch.object(type(get_ai_risk_detector()), 'analyze_async', AsyncMock(return_value=risk)):
            events = await say('bị nói xấu trên mạng')
            self.assertEqual([e['type'] for e in events], ['typing', 'token', 'token', 'done'])
            self.assertEqual(events[-1]['content']['recommended_actions'], ['OPEN_REPORT_MODULE'])
            for i in range(6):
                await say(f'tin {i}')
            summary.assert_awaited()
            # Provider down: an ordinary message reports it, a student at risk still gets help.
            create.side_effect = RuntimeError('down')
            with self.assertLogs(level='ERROR'):
                self.assertEqual((await say('alo'))[-1], {'type': 'error', 'content': 'CHAT_FAILED'})
                risk.risk_level = 'CRITICAL'
                last = await say('cứu')
            self.assertIn('111', last[1]['content'])
            self.assertEqual(last[-1]['type'], 'done')
        self.assertEqual(await self.db.fetchval('SELECT conversation_summary FROM chat_sessions WHERE id=$1', sid), 'tom tat')
        history = (await self.call('GET', f'/chat/sessions/{sid}/messages', 'student'))['data']
        self.assertEqual(history['total'], 16)
        self.assertEqual(history['messages'][0]['risk_type'], 'CYBER_BULLYING')
        self.assertIsNotNone(get_chatbot_service_v2())

    @patch.multiple(settings, AI_PROVIDER='gemini', GEMINI_API_KEY='test-gemini')
    async def test_voice_key(self):
        await self.call('POST', '/voice-chat/rtc/session', 'student', expect=503)
        await self.call('POST', '/voice-chat/rtc/session', 'teacher', expect=403)
        sent = {}

        async def post(_self, url, json=None, headers=None):
            sent.update(url=url, json=json, headers=headers)
            return httpx.Response(sent['status'], json={'value': 'ek_test'})
        with patch.object(settings, 'OPENAI_API_KEY', 'sk-secret'), \
                patch('app.api.v1.voice_chat.httpx.AsyncClient', lambda **_: FakeClient(post)):
            sent['status'] = 200
            data = await self.call('POST', '/voice-chat/rtc/session', 'student')
            self.assertEqual(data['ephemeral_token'], 'ek_test')
            self.assertTrue(sent['url'].endswith('/v1/realtime/client_secrets'))
            self.assertEqual(sent['headers']['Authorization'], 'Bearer sk-secret')
            self.assertEqual(sent['json']['session']['type'], 'realtime')
            sent['status'] = 401
            with self.assertLogs(level='ERROR'):
                await self.call('POST', '/voice-chat/rtc/session', 'student', expect=503)


class FakeClient:
    def __init__(self, post):
        self._post = post

    async def __aenter__(self):
        return self

    async def __aexit__(self, *_):
        return False

    async def post(self, url, **kwargs):
        return await self._post(self, url, **kwargs)


if __name__ == '__main__':
    unittest.main()
