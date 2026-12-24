"""Integration tests against an explicitly isolated PostgreSQL database.
Run: DATABASE_URL=.../calmi_foundation_test ENVIRONMENT=development python -m unittest discover -s tests -v
No external provider calls: Resend is mocked at its SDK boundary.
"""
import asyncio
import io
import json
import os
import re
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.parse import urlsplit, parse_qs
import html
import asyncpg
import bcrypt
import httpx
from PIL import Image
from app.main import app
from app.core.config import get_settings, Settings
from app.core.database import engine
from app.core.security import create_access_token, decode_access_token

settings = get_settings()
PASSWORD = "Foundation2026!"
FIXTURE_HASH = bcrypt.hashpw(PASSWORD.encode(), bcrypt.gensalt(rounds=4)).decode()


class FoundationIntegration(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.enterContext(patch.multiple(settings, AI_PROVIDER="openai", OPENAI_API_KEY=""))
        url = settings.DATABASE_URL.replace('postgresql+asyncpg://','postgresql://')
        if not urlsplit(url).path.endswith('_test'):
            raise RuntimeError('Tests require a separate database ending in _test')
        self.db = await asyncpg.connect(url)
        await self.db.execute('TRUNCATE schools, users, support_organizations, files, reports, notifications, quiz_levels, system_settings RESTART IDENTITY CASCADE')
        self.roles = {r['code']:r['id'] for r in await self.db.fetch('SELECT id,code FROM roles')}
        self.s1 = await self.db.fetchval("INSERT INTO schools(name,code) VALUES('School A','A') RETURNING id")
        self.s2 = await self.db.fetchval("INSERT INTO schools(name,code) VALUES('School B','B') RETURNING id")
        self.o1 = await self.db.fetchval("INSERT INTO support_organizations(name,type) VALUES('Org A','NGO') RETURNING id")
        self.o2 = await self.db.fetchval("INSERT INTO support_organizations(name,type) VALUES('Org B','NGO') RETURNING id")
        self.ids = {}
        for name,role,school,org in [('student','STUDENT',self.s1,None),('other','STUDENT',self.s2,None),('teacher','TEACHER',self.s1,None),('admin','SCHOOL_ADMIN',self.s1,None),('adminb','SCHOOL_ADMIN',self.s2,None),('system','SYSTEM_ADMIN',None,None),('orga','ORGANIZATION',None,self.o1),('orgb','ORGANIZATION',None,self.o2)]:
            self.ids[name] = await self.db.fetchval('INSERT INTO users(username,email,full_name,password_hash,role_id,school_id,support_org_id,status) VALUES($1,$2,$1,$3,$4,$5,$6,\'ACTIVE\') RETURNING id', name, name+'@example.com', FIXTURE_HASH,self.roles[role],school,org)
        self.client = httpx.AsyncClient(transport=httpx.ASGITransport(app=app),base_url='http://test')
        self.tokens = {}
        self.tmp = tempfile.TemporaryDirectory()
        self.old_storage = settings.STORAGE_DIR
        settings.STORAGE_DIR = self.tmp.name

    async def asyncTearDown(self):
        await self.client.aclose()
        await self.db.close()
        await engine.dispose()
        settings.STORAGE_DIR = self.old_storage
        self.tmp.cleanup()

    async def login(self,name,password=PASSWORD):
        r = await self.client.post('/api/v1/auth/login',json={'identifier':name,'password':password})
        self.assertEqual(r.status_code,200,r.text)
        self.tokens[name]=r.json()['data']
        return self.tokens[name]

    async def request(self,method,path,name=None,**kwargs):
        headers=kwargs.pop('headers',{})
        if name:
            if name not in self.tokens:
                await self.login(name)
            headers['Authorization']='Bearer '+self.tokens[name]['access_token']
        return await self.client.request(method,path,headers=headers,**kwargs)

    async def test_admin_and_tenant_boundaries(self):
        for path in ['/api/v1/users/','/api/v1/schools/','/api/v1/classes/?school_id=1','/api/v1/system-settings/','/api/v1/notifications/user/1','/cache-stats']:
            r=await self.request('GET',path)
            self.assertEqual(r.status_code,401,(path,r.text))
        for path in ['/api/v1/users/','/api/v1/system-settings/','/cache-stats']:
            self.assertEqual((await self.request('GET',path,'student')).status_code,403,path)
        self.assertEqual((await self.request('GET',f'/api/v1/users/{self.ids["other"]}','admin')).status_code,403)
        self.assertEqual((await self.request('GET','/api/v1/users/?school_id=2','admin')).status_code,403)
        self.assertEqual((await self.request('GET','/api/v1/classes/?school_id=2','teacher')).status_code,403)
        r=await self.request('GET','/api/v1/users/','admin')
        self.assertEqual(r.status_code,200,r.text)
        self.assertTrue(all(u['school_id']==self.s1 for u in r.json()['data']))
        r=await self.request('PUT',f'/api/v1/users/{self.ids["student"]}','admin',json={'role_id':self.roles['SYSTEM_ADMIN']})
        self.assertEqual(r.status_code,403,r.text)
        r=await self.request('POST','/api/v1/users/','admin',json={'role_id':self.roles['STUDENT'],'school_id':self.s2,'username':'cross','full_name':'Cross','password':PASSWORD})
        self.assertEqual(r.status_code,403,r.text)
        r=await self.request('POST','/api/v1/users/','admin',json={'role_id':self.roles['STUDENT'],'school_id':self.s1,'username':'newstudent','full_name':'New student','password':PASSWORD,'email':'new@example.com'})
        self.assertEqual(r.status_code,201,r.text)
        stored=await self.db.fetchval("SELECT password_hash FROM users WHERE username='newstudent'")
        self.assertTrue(bcrypt.checkpw(PASSWORD.encode(),stored.encode()))
        await self.login('newstudent')
        nid=await self.db.fetchval("INSERT INTO notifications(user_id,type,title) VALUES($1,'TEST','Private') RETURNING id",self.ids['other'])
        for method,path in [('GET',f'/api/v1/notifications/{nid}'),('DELETE',f'/api/v1/notifications/{nid}')]:
            self.assertEqual((await self.request(method,path,'student')).status_code,404)
        self.assertEqual((await self.request('GET',f'/api/v1/notifications/user/{self.ids["other"]}','student')).status_code,403)
        self.assertEqual((await self.request('GET','/api/v1/system-settings/','system')).status_code,200)

    async def test_rotation_logout_and_live_revocation(self):
        old=await self.login('student')
        responses=await asyncio.gather(*[self.client.post('/api/v1/auth/refresh',json={'refresh_token':old['refresh_token']}) for _ in range(2)])
        self.assertEqual(sorted(r.status_code for r in responses),[200,401])
        rotated=next(r.json()['data'] for r in responses if r.status_code==200)
        self.assertEqual((await self.request('GET','/api/v1/auth/me','student')).status_code,401)
        self.tokens['student']=rotated
        self.assertEqual((await self.request('GET','/api/v1/auth/me','student')).status_code,200)
        r=await self.client.post('/api/v1/auth/logout',json={'refresh_token':rotated['refresh_token']})
        self.assertEqual(r.status_code,200,r.text)
        self.assertEqual((await self.request('GET','/api/v1/auth/me','student')).status_code,401)
        await self.login('student')
        r=await self.request('PUT',f'/api/v1/users/{self.ids["student"]}','admin',json={'status':'SUSPENDED'})
        self.assertEqual(r.status_code,200,r.text)
        self.assertEqual((await self.request('GET','/api/v1/auth/me','student')).status_code,401)
        r=await self.client.post('/api/v1/auth/refresh',json={'refresh_token':self.tokens['student']['refresh_token']})
        self.assertEqual(r.status_code,401)
        # Also deny an old token immediately when a role changes directly in DB.
        await self.login('admin')
        await self.db.execute("UPDATE users SET role_id=$1 WHERE id=$2",self.roles['STUDENT'],self.ids['admin'])
        self.assertEqual((await self.request('GET','/api/v1/users/','admin')).status_code,403)
        # Tokens minted before session binding are no longer accepted.
        r=await self.client.get('/api/v1/auth/me',headers={'Authorization':'Bearer '+create_access_token({'sub':str(self.ids['other'])})})
        self.assertEqual(r.status_code,401)

    async def test_email_tokens_and_password_change(self):
        sent=[]
        def provider(params):
            sent.append(params)
            return {'id':'mock-message-id'}
        await self.login('student')
        with patch.object(settings,'EMAIL_ENABLED',True), patch.object(settings,'RESEND_API_KEY','test-key'), patch('app.services.email_service._email_service',None), patch('resend.Emails.send',side_effect=provider):
            r=await self.client.post('/api/v1/auth/forgot-password',json={'email':'student@example.com'})
            self.assertEqual(r.status_code,200,r.text)
            self.assertEqual(len(sent),1)
            link=html.unescape(re.search(r'href="([^"]+)"',sent[0]['html'])[1])
            token=parse_qs(urlsplit(link).fragment)['token'][0]
            self.assertNotIn(token,r.text)
            row=await self.db.fetchrow("SELECT token_hash FROM account_action_tokens WHERE purpose='reset'")
            self.assertNotEqual(row['token_hash'],token)
            self.assertEqual(len(row['token_hash']),64)
            await self.client.post('/api/v1/auth/forgot-password',json={'email':'student@example.com'})
            self.assertEqual(len(sent),1,'Cooldown must prevent duplicate mail')
            unknown=await self.client.post('/api/v1/auth/forgot-password',json={'email':'missing@example.com'})
            self.assertEqual(unknown.json(),r.json())
            r=await self.client.post('/api/v1/auth/reset-password',json={'token':token,'new_password':'Changed2026!'})
            self.assertEqual(r.status_code,200,r.text)
            self.assertEqual((await self.client.post('/api/v1/auth/reset-password',json={'token':token,'new_password':'ChangedAgain2026!'})).status_code,400)
            self.assertEqual((await self.request('GET','/api/v1/auth/me','student')).status_code,401)
            await self.login('student','Changed2026!')
            await self.client.post('/api/v1/auth/resend-verification',json={'email':'student@example.com'})
            link=html.unescape(re.search(r'href="([^"]+)"',sent[-1]['html'])[1])
            verify=parse_qs(urlsplit(link).fragment)['token'][0]
            # Purpose binding: verification tokens cannot reset passwords.
            self.assertEqual((await self.client.post('/api/v1/auth/reset-password',json={'token':verify,'new_password':PASSWORD})).status_code,400)
            self.assertEqual((await self.client.post('/api/v1/auth/verify-email',json={'token':verify})).status_code,200)
            self.assertEqual((await self.client.post('/api/v1/auth/verify-email',json={'token':verify})).status_code,400)
            self.assertTrue((await self.request('GET','/api/v1/auth/me','student')).json()['data']['is_email_verified'])
        r=await self.request('POST','/api/v1/auth/change-password','student',json={'current_password':'Changed2026!','new_password':'Final2026!'})
        self.assertEqual(r.status_code,200,r.text)
        self.assertEqual((await self.request('GET','/api/v1/auth/me','student')).status_code,401)
        await self.login('student','Final2026!')
        self.assertEqual((await self.client.post('/api/v1/auth/forgot-password',json={'email':'student@example.com'})).status_code,503)

    async def test_anonymous_reports_files_and_organizations(self):
        output=io.BytesIO()
        exif=Image.Exif();exif[315]='Private Student Name'
        Image.new('RGB',(30,30),'red').save(output,format='JPEG',exif=exif)
        incident=await self.db.fetchval('SELECT id FROM incident_types WHERE is_active ORDER BY id LIMIT 1')
        dest=[{'destination_type':'INTERNAL_USER','destination_user_id':self.ids['teacher']},{'destination_type':'SUPPORT_ORG','destination_support_org_id':self.o1}]
        r=await self.request('POST','/api/v1/reports/','student',data={'content':'Private report content','incident_type_id':incident,'is_anonymous':'true','destinations_json':json.dumps(dest)},files={'files':('../../Private Student.jpg',output.getvalue(),'image/jpeg')})
        self.assertEqual(r.status_code,200,r.text)
        rid=r.json()['data']['id']
        self.assertEqual(await self.db.fetchval('SELECT reporter_user_id FROM reports WHERE id=$1',rid),self.ids['student'])
        own=await self.request('GET',f'/api/v1/reports/{rid}','student')
        self.assertEqual(own.status_code,200,own.text)
        self.assertIn(rid,[r['id'] for r in (await self.request('GET','/api/v1/reports/my','student')).json()['data']])
        self.assertEqual((await self.request('GET',f'/api/v1/reports/{rid}','other')).status_code,403)
        fid=own.json()['data']['attachments'][0]['file_id']
        for name in ['student','teacher','orga']:
            info=await self.request('GET',f'/api/v1/files/{fid}/info',name)
            self.assertEqual(info.status_code,200,(name,info.text))
            self.assertNotIn('Private Student',info.text)
            download=await self.request('GET',f'/api/v1/files/{fid}',name)
            self.assertEqual(download.status_code,200,(name,download.text))
            self.assertEqual(dict(Image.open(io.BytesIO(download.content)).getexif()),{})
            self.assertEqual(download.headers['x-content-type-options'],'nosniff')
        for name in ['other','adminb','orgb']:
            for suffix in ['', '/info']:
                self.assertEqual((await self.request('GET',f'/api/v1/files/{fid}'+suffix,name)).status_code,404,name)
        org=await self.request('GET',f'/api/v1/organization/reports/{rid}','orga')
        self.assertEqual(org.status_code,200,org.text)
        self.assertNotIn('reporter_user_id',org.text)
        self.assertEqual((await self.request('GET',f'/api/v1/organization/reports/{rid}','orgb')).status_code,404)
        before=await self.db.fetchval('SELECT count(*) FROM files')
        r=await self.request('POST','/api/v1/reports/','student',data={'content':'x','incident_type_id':incident},files=[('files',('okay.jpg',output.getvalue(),'image/jpeg')),('files',('bad.jpg',b'<script>bad</script>','image/jpeg'))])
        self.assertEqual(r.status_code,415,r.text)
        self.assertEqual(await self.db.fetchval('SELECT count(*) FROM files'),before)
        self.assertEqual(len(list(Path(settings.STORAGE_DIR).rglob('*.jpg'))),before)
        with patch.object(settings,'MAX_UPLOAD_BYTES',1024):
            r=await self.request('POST','/api/v1/reports/','student',data={'content':'x','incident_type_id':incident},files={'files':('big.jpg',b'x'*1025,'image/jpeg')})
            self.assertEqual(r.status_code,413,r.text)
        cross=[{'destination_type':'INTERNAL_USER','destination_user_id':self.ids['adminb']}]
        r=await self.request('POST','/api/v1/reports/','student',data={'content':'x','incident_type_id':incident,'destinations_json':json.dumps(cross)})
        self.assertEqual(r.status_code,400,r.text)
        # An arbitrary outbound email address cannot turn the API into a mail relay.
        r=await self.request('POST','/api/v1/reports/','student',data={'content':'x','incident_type_id':incident,'destinations_json':json.dumps([{'destination_type':'EMAIL','destination_email':'unknown@example.com'}])})
        self.assertEqual(r.status_code,400,r.text)

    async def test_security_edge_cases(self):
        # Locked or changed organization membership must never reuse old permission state.
        await self.login('orga')
        await self.db.execute('UPDATE support_organizations SET is_active=false WHERE id=$1',self.o1)
        self.assertEqual((await self.request('GET','/api/v1/organization/reports','orga')).status_code,403)
        # School-private contacts must not leak through national/location search.
        await self.db.execute("INSERT INTO emergency_contacts(name,contact_type,phone,school_id) VALUES('Private B','SCHOOL','0123456789',$1)",self.s2)
        contacts=await self.request('GET','/api/v1/emergency-contacts/for-location','student')
        self.assertEqual(contacts.status_code,200,contacts.text)
        self.assertNotIn('Private B',contacts.text)
        # Expired reset tokens and malformed password submissions.
        from app.services.auth_service import token_digest
        raw='x'*43
        await self.db.execute("INSERT INTO account_action_tokens(user_id,token_hash,purpose,email,expires_at) VALUES($1,$2,'reset','student@example.com',now()-interval '1 second')",self.ids['student'],token_digest(raw))
        self.assertEqual((await self.client.post('/api/v1/auth/reset-password',json={'token':raw,'new_password':PASSWORD})).status_code,400)
        short='short'
        response=await self.client.post('/api/v1/auth/register',json={'username':'badpassword','email':'bad@example.com','full_name':'Bad Password','password':short})
        self.assertEqual(response.status_code,422)
        self.assertNotIn('"input"',response.text)
        # Public registration cannot join an arbitrary school.
        response=await self.client.post('/api/v1/auth/register',json={'username':'crossschool','email':'cross@example.com','full_name':'Cross School','password':PASSWORD,'school_id':self.s2})
        self.assertEqual(response.status_code,400)
        # Reject aggregate body length before multipart parsing, including chunked uploads.
        async def chunks():
            for _ in range(8):
                yield b'x'*10000
        with patch.object(settings,'MAX_UPLOAD_BYTES',1024), patch.object(settings,'MAX_ATTACHMENTS',1):
            response=await self.request('POST','/api/v1/reports/','student',content=chunks(),headers={'Content-Type':'multipart/form-data; boundary=test'})
            self.assertEqual(response.status_code,413,response.text)
        # Changing an account's role via admin API revokes both token kinds immediately.
        await self.login('teacher')
        response=await self.request('PUT',f'/api/v1/users/{self.ids["teacher"]}','admin',json={'role_id':self.roles['STUDENT']})
        self.assertEqual(response.status_code,200,response.text)
        self.assertEqual((await self.request('GET','/api/v1/auth/me','teacher')).status_code,401)
        response=await self.client.post('/api/v1/auth/refresh',json={'refresh_token':self.tokens['teacher']['refresh_token']})
        self.assertEqual(response.status_code,401)

    async def test_seed_quiz_and_cors(self):
        from import_quiz_from_json import import_quiz
        from db_init import migrate
        await self.db.execute(Path('db/setup.sql').read_text(encoding='utf-8-sig'))
        await self.db.execute(Path('db/setup.sql').read_text(encoding='utf-8-sig'))
        await migrate(self.db)
        await migrate(self.db)
        await import_quiz()
        first=await self.db.fetch('SELECT id,file_id FROM quiz_levels ORDER BY id')
        self.assertTrue(first)
        self.assertFalse(await self.db.fetchval('SELECT EXISTS(SELECT 1 FROM quiz_levels l WHERE NOT EXISTS(SELECT 1 FROM quiz_questions q WHERE q.level_id=l.id))'))
        await self.db.execute('INSERT INTO quiz_level_progress(user_id,level_id) VALUES($1,$2)',self.ids['student'],first[0]['id'])
        await import_quiz()
        self.assertEqual(first,await self.db.fetch('SELECT id,file_id FROM quiz_levels ORDER BY id'))
        with self.assertRaises(ValueError):
            await import_quiz(replace=True,yes=True)
        self.assertEqual(await self.db.fetchval('SELECT count(*) FROM quiz_level_progress'),1)
        async with self.db.transaction():
            await self.db.execute("SET LOCAL calmi.allow_demo_seed = 'yes'")
            await self.db.execute(Path('db/seed.sql').read_text(encoding='utf-8-sig'))
        async with self.db.transaction():
            await self.db.execute("SET LOCAL calmi.allow_demo_seed = 'yes'")
            await self.db.execute(Path('db/seed.sql').read_text(encoding='utf-8-sig'))
        self.assertEqual(await self.db.fetchval('SELECT count(*) FROM classes'),2)
        seeded=await self.db.fetchval("SELECT password_hash FROM users WHERE username='student01'")
        self.assertTrue(bcrypt.checkpw(b'Password123!',seeded.encode()))
        options={'DATABASE_URL':settings.DATABASE_URL,'_env_file':None}
        self.assertEqual(Settings(**options,CORS_ORIGINS='https://a.example, https://b.example/').cors_origins_list,['https://a.example','https://b.example'])
        self.assertEqual(Settings(**options,CORS_ORIGINS='["https://a.example"]' ).cors_origins_list,['https://a.example'])
        for value in ['*','["https://a.example", 1]','https://a.example/path','[broken']:
            with self.assertRaises(ValueError):
                Settings(**options,CORS_ORIGINS=value)
        r=await self.client.options('/api/v1/auth/login',headers={'Origin':'http://localhost:13000','Access-Control-Request-Method':'POST'})
        self.assertEqual(r.headers.get('access-control-allow-origin'),'http://localhost:13000')
        r=await self.client.options('/api/v1/auth/login',headers={'Origin':'https://untrusted.example','Access-Control-Request-Method':'POST'})
        self.assertNotIn('access-control-allow-origin',r.headers)


if __name__ == '__main__':
    unittest.main()
