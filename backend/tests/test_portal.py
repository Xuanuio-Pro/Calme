"""Administration portal: dashboards, privacy of small groups, exports, import, settings and audit log."""
import io
import json
import unittest
from datetime import timedelta
from unittest.mock import patch

from openpyxl import Workbook, load_workbook

from app.services.export_service import safe
from app.services.mood_service import get_vietnam_date
from app.services.stats_service import too_small
from app.services.student_import_service import HEADER, suggest_username
from tests.test_features import API, PASSWORD, FeatureCase, settings

TODAY = get_vietnam_date()


class PortalCase(FeatureCase):
    async def asyncSetUp(self):
        await super().asyncSetUp()
        await self.db.execute("TRUNCATE audit_logs, system_settings, academic_years RESTART IDENTITY CASCADE")
        await self.db.execute("DELETE FROM incident_types WHERE code LIKE 'CUSTOM_%'")
        self.a = await self.add_class('2A', '2')
        self.b = await self.add_class('3C', '3')

    async def add_class(self, name, grade, school=None):
        return await self.db.fetchval("INSERT INTO classes(school_id,name,grade) VALUES($1,$2,$3) RETURNING id",
                                      school or self.s1, name, grade)

    async def add_pupils(self, class_id, count, moods=(), school=None):
        """`moods` are the values for today, yesterday, ... of every new pupil."""
        ids = []
        for i in range(count):
            uid = await self.add_user(f'p{class_id}x{i}', 'STUDENT', school or self.s1)
            await self.db.execute('INSERT INTO student_profiles(user_id,class_id) VALUES($1,$2)', uid, class_id)
            for back, value in enumerate(moods):
                await self.db.execute("INSERT INTO mood_entries(user_id,mood_value,mood_date,note) VALUES($1,$2,$3,'bi mat')",
                                      uid, value, TODAY - timedelta(days=back))
            ids.append(uid)
        return ids

    async def get(self, path, name='admin', expect=200):
        body = await self.call('GET', path, name, expect=expect)
        return body.get('data')

    async def download(self, path, name='admin', expect=200):
        await self.call('GET', '/auth/me', name)
        r = await self.client.get(API + path, headers={'Authorization': 'Bearer ' + self.tokens[name]})
        self.assertEqual(r.status_code, expect, r.text[:300])
        return r


class RuleTests(unittest.TestCase):
    def test_hidden_groups_cannot_be_worked_out_by_subtraction(self):
        self.assertEqual(too_small({'a': 10, 'b': 20}, 5), set())
        self.assertEqual(too_small({'a': 2, 'b': 20, 'c': 8}, 5), {'a', 'c'})
        self.assertEqual(too_small({'a': 2, 'b': 3, 'c': 8}, 5), {'a', 'b'})
        self.assertEqual(too_small({'a': 2, 'b': 0}, 5), {'a'})

    def test_text_cannot_become_a_formula(self):
        self.assertEqual(safe('=HYPERLINK("x")'), '\'=HYPERLINK("x")')
        self.assertEqual((safe('Lớp 2A'), safe(-3)), ('Lớp 2A', -3))

    def test_usernames(self):
        self.assertEqual(suggest_username('Đỗ Thị Ánh', '2A', set()), 'anhdt.2a')
        self.assertEqual(suggest_username('Đỗ Thị Ánh', '2A', {'anhdt.2a'}), 'anhdt.2a2')


class DashboardTests(PortalCase):
    async def test_only_managers_and_only_their_school(self):
        paths = ['/dashboard/filters', '/dashboard/overview', '/dashboard/mood/trend', '/dashboard/mood/breakdown?by=class',
                 '/dashboard/letters', '/dashboard/alerts', '/dashboard/students', '/dashboard/export?report=mood']
        for path in paths:
            for name in ('student', 'teacher', 'counselor', 'org'):
                await self.get(path, name, expect=403)
            joiner = '&' if '?' in path else '?'
            await self.get(f'{path}{joiner}school_id={self.s2}', 'admin', expect=403)
            await self.call('GET', path, expect=401)
        foreign = await self.add_class('9Z', '9', self.s2)
        await self.get(f'/dashboard/overview?class_id={foreign}', expect=404)
        await self.get('/dashboard/mood/breakdown?by=school', expect=403)
        for path in ('overview', 'settings', 'academic-years', 'incident-types', 'audit-logs'):
            await self.get('/admin/' + path, 'admin', expect=403)

    async def test_numbers(self):
        await self.db.execute("UPDATE users SET status='SUSPENDED' WHERE username IN ('student','mate')")
        await self.add_pupils(self.a, 5, [100, 40])
        await self.add_pupils(self.b, 5, [60])
        # Neither a locked account nor another school may change the result.
        locked = (await self.add_pupils(await self.add_class('4A', '4'), 1, [20]))[0]
        await self.db.execute("UPDATE users SET status='SUSPENDED' WHERE id=$1", locked)
        await self.add_pupils(await self.add_class('2A', '2', self.s2), 6, [20], self.s2)

        period = f'from={TODAY - timedelta(days=1)}&to={TODAY}'
        data = await self.get(f'/dashboard/overview?{period}')
        self.assertEqual((data['students'], data['period']['days']), (10, 2))
        self.assertEqual(data['mood']['counts'], {'100': 5, '80': 0, '60': 5, '40': 5, '20': 0})
        self.assertEqual((data['mood']['average'], data['mood']['contributors']), (66.7, 10))
        self.assertEqual((data['mood']['positive_rate'], data['checkin_rate']), (33.3, 75.0))
        one = await self.get(f'/dashboard/overview?{period}&class_id={self.a}')
        self.assertEqual((one['students'], one['mood']['average'], one['checkin_rate']), (5, 70.0, 100.0))
        grade = await self.get(f'/dashboard/overview?{period}&grade=3')
        self.assertEqual((grade['students'], grade['mood']['average']), (5, 60.0))

        trend = await self.get(f'/dashboard/mood/trend?{period}')
        self.assertEqual([(d['average'], d['entries']) for d in trend], [(40.0, 5), (80.0, 10)])
        rows = {r['label']: r for r in await self.get(f'/dashboard/mood/breakdown?by=class&{period}')}
        self.assertEqual((rows['2A']['average'], rows['3C']['average'], rows['4A']['students']), (70.0, 60.0, 0))
        self.assertIsNone(rows['4A']['average'])

        everything = await self.get(f'/dashboard/overview?{period}', 'system')
        self.assertEqual(everything['mood']['entries'], 21)
        schools = {r['label']: r['average'] for r in await self.get(f'/dashboard/mood/breakdown?by=school&{period}', 'system')}
        self.assertEqual(schools, {'School A': 66.7, 'School B': 20.0})
        await self.get('/dashboard/mood/breakdown?by=class', 'system', expect=422)

    async def test_small_groups_stay_hidden_everywhere(self):
        await self.add_pupils(self.a, 2, [20, 20])
        await self.add_pupils(self.b, 8, [100, 100])
        big = await self.add_class('4A', '4')
        await self.add_pupils(big, 9, [60, 60])
        rows = {r['label']: r for r in await self.get('/dashboard/mood/breakdown?by=class')}
        # 3C is hidden as well: the school's total minus the others would show 2A.
        self.assertEqual([rows[n]['hidden'] for n in ('2A', '3C', '4A')], [True, True, False])
        self.assertEqual((rows['2A']['average'], rows['2A']['counts'], rows['2A']['entries']), (None, None, None))
        for query in (f'class_id={self.a}', 'grade=2', f'class_id={self.b}'):
            data = await self.get(f'/dashboard/overview?{query}')
            self.assertEqual((data['hidden'], data['mood'], data['previous_average']), (True, None, None), query)
            for day in await self.get(f'/dashboard/mood/trend?{query}'):
                self.assertIsNone(day['average'])
        book = load_workbook(io.BytesIO((await self.download(f'/dashboard/export?report=mood&class_id={self.a}')).content))
        self.assertTrue(all(row[1] is None for row in book['Cảm xúc theo ngày'].iter_rows(min_row=2, values_only=True)))
        self.assertTrue((await self.get('/dashboard/overview'))['mood'])

        # A big class where one pupil wrote something is still about one pupil.
        await self.db.execute('DELETE FROM mood_entries WHERE user_id NOT IN (SELECT min(id) FROM users WHERE username LIKE $1)', f'p{big}x%')
        self.assertTrue((await self.get(f'/dashboard/overview?class_id={big}'))['hidden'])
        self.assertTrue(all(d['average'] is None for d in await self.get(f'/dashboard/mood/trend?class_id={big}')))

    async def test_pupil_list_never_shows_a_mood(self):
        await self.add_pupils(self.a, 2, [20, 40])
        body = await self.call('GET', f'/dashboard/students?class_id={self.a}', 'admin')
        self.assertEqual((body['total'], body['data'][0]['checkin_days'], body['data'][0]['class_name']), (2, 2, '2A'))
        text = json.dumps(body)
        self.assertNotIn('mood', text)
        self.assertNotIn('bi mat', text)
        self.assertEqual({s['username'] for s in await self.get('/dashboard/students?class_id=0')}, {'student', 'mate'})
        self.assertEqual(len(await self.get('/dashboard/students?q=mate')), 1)

    async def test_letters_are_counted_by_what_the_school_may_read(self):
        rid = (await self.send_report())['data']['id']
        await self.send_report(dest=[self.to_org()])
        await self.call('PATCH', f'/inbox/reports/{rid}/status', 'admin', json={'to_status': 'IN_PROGRESS'})
        await self.call('PATCH', f'/inbox/reports/{rid}/status', 'admin', json={'to_status': 'RESOLVED'})
        school = await self.get('/dashboard/letters')
        self.assertEqual((school['total'], school['completion_rate'], school['by_status']['RESOLVED']), (1, 100.0, 1))
        self.assertIsNotNone(school['average_resolution_hours'])
        self.assertEqual((await self.get('/dashboard/letters', 'system'))['total'], 2)
        self.assertEqual((await self.get('/dashboard/letters', 'adminb'))['total'], 0)

    async def test_alerts(self):
        # Pupils without a class are a small group too, and would hide the smallest grade with them.
        for name in ('student', 'mate'):
            await self.db.execute('INSERT INTO student_profiles(user_id,class_id) VALUES($1,$2)', self.ids[name], self.a)
        # Three weeks, newest first: 40, 80, 100. Nobody in 3C records anything.
        await self.add_pupils(self.a, 5, [40] * 7 + [80] * 7 + [100] * 7)
        await self.add_pupils(self.b, 5)
        for _ in range(3):
            await self.send_report()
        found = {(a['type'], a['scope']) for a in await self.get('/dashboard/alerts')}
        self.assertLessEqual({('NEGATIVE_RISE', 'lớp 2A'), ('AVERAGE_DROP', 'lớp 2A'), ('LOW_PARTICIPATION', 'lớp 3C'),
                              ('LETTER_RISE', 'School A')}, found)
        self.assertNotIn(('NEGATIVE_RISE', 'lớp 3C'), found)
        self.assertFalse(any('lớp' in a['scope'] for a in await self.get('/dashboard/alerts', 'system')))

    async def test_bad_periods(self):
        for query in (f'from={TODAY}&to={TODAY - timedelta(days=3)}', 'from=2020-01-01', 'from=abc'):
            await self.get('/dashboard/overview?' + query, expect=422)


class PortalExportTests(PortalCase):
    async def test_export_files_and_log(self):
        await self.add_pupils(self.a, 5, [80])
        await self.db.execute("UPDATE classes SET name='=1+1' WHERE id=$1", self.b)
        await self.send_report(content='Noi dung rat rieng tu', title='Tieu de rieng')
        for report in ('overview', 'mood', 'classes', 'letters'):
            r = await self.download(f'/dashboard/export?report={report}')
            book = load_workbook(io.BytesIO(r.content))
            cells = [str(c) for sheet in book for row in sheet.iter_rows(values_only=True) for c in row if c is not None]
            self.assertIn('School A', cells)
            self.assertFalse([c for c in cells if c.startswith('=') or 'rieng' in c or 'Name student' in c])
            csv = (await self.download(f'/dashboard/export?report={report}&format=csv')).content
            self.assertTrue(csv.startswith(b'\xef\xbb\xbf'))
        log = await self.call('GET', '/admin/audit-logs?action=export', 'system')
        self.assertEqual((log['total'], log['data'][0]['actor'], log['data'][0]['label']), (8, 'Name admin', 'Xuất báo cáo'))


class PortalInboxTests(PortalCase):
    async def test_search_severity_and_log(self):
        rid = (await self.send_report(title='Chuyện ở sân bóng'))['data']['id']
        other = (await self.send_report(title='Khác'))['data']['id']
        for q, ids in (('sân', [rid]), (f'%23{other}', [other]), ('không có', []), ('99999999999999999999999', [])):
            self.assertEqual([r['id'] for r in await self.get(f'/inbox/reports/?q={q}')], ids, q)
        path = f'/inbox/reports/{rid}/severity'
        changed = (await self.call('PATCH', path, 'admin', json={'severity_level': 'HIGH', 'note': 'Đã gặp em'}))['data']
        self.assertEqual(changed['severity_level'], 'HIGH')
        self.assertIn('Đã gặp em', changed['status_history'][0]['note'])
        await self.call('PATCH', path, 'admin', expect=400, json={'severity_level': 'HIGH'})
        await self.call('PATCH', path, 'admin', expect=422, json={'severity_level': 'UNASSESSED'})
        for name in ('adminb', 'teacher', 'system'):
            await self.call('PATCH', path, name, expect=403, json={'severity_level': 'LOW'})
        # The pupil sees neither the internal reason nor a notification about it.
        self.assertNotIn('Đã gặp em', json.dumps(await self.call('GET', f'/reports/{rid}', 'student')))
        self.assertEqual(await self.db.fetchval('SELECT count(*) FROM notifications WHERE user_id=$1', self.ids['student']), 0)
        await self.get(f'/inbox/reports/{rid}')
        log = await self.call('GET', '/admin/audit-logs', 'system')
        self.assertEqual([e['action'] for e in log['data']], ['report.view', 'report.severity'])
        self.assertNotIn('Name student', json.dumps(log))

    async def test_email_only_says_that_a_letter_is_waiting(self):
        sent = []
        mail = patch.multiple(settings, EMAIL_ENABLED=True, RESEND_API_KEY='test-key')
        with mail, patch('app.services.email_service._email_service', None), \
                patch('resend.Emails.send', side_effect=lambda p: sent.append(p) or {'id': 'x'}):
            await self.send_report(content='Noi dung rat rieng tu', title='Tieu de rieng')
            self.assertEqual([m['to'] for m in sent], [['admin@example.com']])
            text = json.dumps(sent)
            for private in ('rieng', 'Name student', 'student@', 'Bị trêu'):
                self.assertNotIn(private, text)
            self.assertNotIn('attachments', sent[0])
            await self.call('PUT', '/admin/settings', 'system', json={'values': {'letters.notify_email': False}})
            await self.send_report()
            self.assertEqual(len(sent), 1)
        with mail, patch('app.services.email_service._email_service', None), \
                patch('resend.Emails.send', side_effect=RuntimeError('down')):
            await self.call('PUT', '/admin/settings', 'system', json={'values': {'letters.notify_email': True}})
            self.assertEqual((await self.send_report())['data']['delivery_status'], 'SENT')


class PortalAdminTests(PortalCase):
    def sheet(self, *rows, header=HEADER):
        book = Workbook()
        book.active.append(header)
        for row in rows:
            book.active.append(row)
        out = io.BytesIO()
        book.save(out)
        return {'file': ('ds.xlsx', out.getvalue())}

    async def test_import(self):
        path = '/manage/students/import'
        bad = self.sheet(['Nguyễn Văn An', 'Nam', '2A', ''], ['Trần B', 'nữ', '9Z', ''], ['C', 'x', '2a', 'student'])
        result = (await self.call('POST', path + '?dry_run=false', 'admin', files=bad))['data']
        self.assertEqual((result['created'], [e['row'] for e in result['errors']]), (0, [3, 4]))
        good = self.sheet(['Nguyễn Văn An', 'Nam', '2A', ''], ['Nguyễn Văn An', 'Nam', '2a', ''], ['Trần Bình', 'nữ', '3C', 'binh.3c'])
        self.assertEqual((await self.call('POST', path, 'admin', files=good))['data'], {'valid': 3, 'created': 0, 'errors': []})
        result = (await self.call('POST', path + '?dry_run=false', 'admin', files=good))['data']
        self.assertEqual([a['username'] for a in result['accounts']], ['annv.2a', 'annv.2a2', 'binh.3c'])
        account = result['accounts'][2]
        login = await self.call('POST', '/auth/login', json={'identifier': account['username'], 'password': account['password']})
        self.assertEqual(login['data']['user']['school_id'], self.s1)
        row = await self.db.fetchrow("SELECT p.gender, p.class_id FROM student_profiles p JOIN users u ON u.id=p.user_id WHERE username='binh.3c'")
        self.assertEqual(tuple(row), ('Nữ', self.b))
        self.assertNotIn(account['password'], json.dumps(await self.call('GET', '/admin/audit-logs', 'system')))

        await self.call('POST', path + f'?school_id={self.s2}', 'admin', expect=403, files=good)
        await self.call('POST', path, 'teacher', expect=403, files=good)
        await self.call('POST', path, 'admin', expect=422, files={'file': ('x.xlsx', b'not a zip')})
        await self.call('POST', path, 'admin', expect=422, files=self.sheet(['a'], header=['Sai']))
        await self.call('POST', path, 'admin', expect=413, files={'file': ('x.xlsx', b'0' * (2 * 1024 * 1024 + 1))})
        template = load_workbook(io.BytesIO((await self.download('/manage/students/template')).content))
        self.assertEqual([c.value for c in template.active[1]], HEADER)

    async def test_gender_and_class_history(self):
        new = {'role': 'STUDENT', 'full_name': 'Em Moi', 'username': 'emmoi', 'password': PASSWORD, 'class_id': self.a, 'gender': 'Nữ'}
        member = (await self.call('POST', '/manage/members', 'admin', expect=201, json=new))['data']
        self.assertEqual((member['gender'], member['class_name']), ('Nữ', '2A'))
        moved = await self.call('PATCH', f"/manage/members/{member['id']}", 'admin', json={'class_id': self.b, 'gender': 'Khác'})
        self.assertEqual((moved['data']['gender'], moved['data']['class_name']), ('Khác', '3C'))
        # Somebody without a profile yet gets one, once.
        await self.call('PATCH', f"/manage/members/{self.ids['mate']}", 'admin', json={'class_id': self.a, 'gender': 'Nam'})
        history = await self.db.fetch('SELECT class_name, ended_at IS NULL AS open FROM student_class_history WHERE user_id=$1 ORDER BY id', member['id'])
        self.assertEqual([tuple(h) for h in history], [('2A', False), ('3C', True)])

    async def test_settings(self):
        values = {s['key']: s['value'] for s in await self.get('/admin/settings', 'system')}
        self.assertEqual((values['stats.min_group_size'], values['letters.notify_email']), (5, True))
        for bad in ({'stats.min_group_size': 1}, {'stats.min_group_size': True}, {'letters.notify_email': 1}, {'x': 1}, {}):
            await self.call('PUT', '/admin/settings', 'system', expect=422, json={'values': bad})
        saved = await self.call('PUT', '/admin/settings', 'system', json={'values': {'stats.min_group_size': 2}})
        self.assertEqual(saved['data'][0]['value'], 2)
        self.assertEqual((await self.get('/dashboard/filters'))['min_group_size'], 2)
        self.assertIn('5 → 2', (await self.get('/admin/audit-logs', 'system'))[0]['detail'])

    async def test_school_years_and_incident_types(self):
        terms = [{'name': 'Học kỳ 2', 'starts_on': str(TODAY + timedelta(days=10)), 'ends_on': str(TODAY + timedelta(days=90))},
                 {'name': 'Học kỳ 1', 'starts_on': str(TODAY - timedelta(days=90)), 'ends_on': str(TODAY)}]
        year = (await self.call('POST', '/admin/academic-years', 'system', expect=201, json={'name': '2026-2027', 'semesters': terms}))['data']
        self.assertEqual([s['name'] for s in year['semesters']], ['Học kỳ 1', 'Học kỳ 2'])
        self.assertEqual([s['current'] for s in (await self.get('/dashboard/filters'))['semesters']], [False, True])
        await self.call('POST', '/admin/academic-years', 'system', expect=400, json={'name': '2026-2027', 'semesters': terms})
        await self.call('PUT', f"/admin/academic-years/{year['id']}", 'system', expect=422, json={'name': '2026-2027', 'semesters': [terms[0], terms[0]]})
        await self.call('PUT', f"/admin/academic-years/{year['id']}", 'system', json={'name': '2026-27', 'semesters': terms[:1]})
        self.assertEqual(await self.db.fetchval('SELECT count(*) FROM semesters'), 1)
        await self.call('DELETE', f"/admin/academic-years/{year['id']}", 'system')

        await self.call('GET', '/reports/incident-types')
        made = (await self.call('POST', '/admin/incident-types', 'system', expect=201, json={'name': 'Mất đồ'}))['data']
        self.assertIn('Mất đồ', [t['name'] for t in (await self.call('GET', '/reports/incident-types'))['data']])
        await self.call('PUT', f"/admin/incident-types/{made['id']}", 'system', json={'name': 'Mất đồ', 'is_active': False})
        self.assertNotIn('Mất đồ', [t['name'] for t in (await self.call('GET', '/reports/incident-types'))['data']])

    async def test_locked_school(self):
        await self.get('/auth/me', 'student')
        await self.call('PUT', f'/schools/{self.s1}', 'admin', expect=403, json={'status': 'INACTIVE'})
        await self.call('PUT', f'/schools/{self.s1}', 'admin', json={'phone': '024'})
        await self.call('PUT', f'/schools/{self.s1}', 'system', expect=422, json={'status': 'whatever'})
        await self.call('PUT', f'/schools/{self.s1}', 'system', json={'status': 'INACTIVE'})
        await self.get('/auth/me', 'student', expect=401)
        await self.call('POST', '/auth/login', expect=403, json={'identifier': 'mate', 'password': PASSWORD})
        await self.get('/auth/me', 'adminb')
        await self.call('PUT', f'/schools/{self.s1}', 'system', json={'status': 'ACTIVE'})
        await self.get('/auth/me', 'student')

    async def test_admin_overview_shows_no_secret(self):
        data = await self.get('/admin/overview', 'system')
        self.assertEqual((data['schools'], data['students'], data['teachers']), (2, 3, 4))
        self.assertEqual(data['ai'], {'configured': False, 'provider': None, 'model': None})
        for provider, key in (('gemini', 'GEMINI_API_KEY'), ('openai', 'OPENAI_API_KEY')):
            with patch.multiple(settings, AI_PROVIDER=provider, **{key: 'secret-key-value'}):
                body = await self.call('GET', '/admin/overview', 'system')
                self.assertEqual((body['data']['ai']['configured'], body['data']['ai']['provider']), (True, provider))
                self.assertIsInstance(body['data']['ai']['model'], str)
                self.assertNotIn('secret-key-value', json.dumps(body))


if __name__ == '__main__':
    unittest.main()
