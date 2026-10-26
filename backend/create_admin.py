"""Create the first system administrator without a password in shell history."""
import argparse
import asyncio
from getpass import getpass
import asyncpg
from pydantic import EmailStr, TypeAdapter
from app.core.config import get_settings
from app.core.security import hash_password


async def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--username',required=True)
    parser.add_argument('--email',required=True)
    parser.add_argument('--name',default='System administrator')
    args=parser.parse_args()
    email=str(TypeAdapter(EmailStr).validate_python(args.email)).lower()
    if not 3 <= len(args.username) <= 50 or '@' in args.username:
        raise ValueError('Username must be 3-50 characters and cannot contain @')
    password=getpass('New admin password (8+ characters, <=72 UTF-8 bytes): ')
    if password != getpass('Confirm password: '):
        raise ValueError('Passwords do not match')
    hashed=hash_password(password)
    conn=await asyncpg.connect(get_settings().DATABASE_URL.replace('postgresql+asyncpg://','postgresql://'))
    try:
        role=await conn.fetchval("SELECT id FROM roles WHERE code='SYSTEM_ADMIN'")
        if role is None:
            raise RuntimeError('Run db_init.py first')
        try:
            await conn.execute("INSERT INTO users(role_id,username,email,full_name,password_hash,status) VALUES($1,$2,$3,$4,$5,'ACTIVE')",role,args.username,email,args.name,hashed)
        except asyncpg.UniqueViolationError:
            raise ValueError('Username or email already exists; no existing account was changed') from None
        print('Administrator created. Verify its email if email verification is enabled.')
    finally:
        await conn.close()


if __name__=='__main__':
    asyncio.run(main())
