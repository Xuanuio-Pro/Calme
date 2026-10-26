"""Safe database setup: schema+migrations by default; demo data is opt-in."""
import argparse
import asyncio
import hashlib
import os
from pathlib import Path
import asyncpg
from dotenv import load_dotenv

load_dotenv()
ROOT = Path(__file__).resolve().parent


async def migrate(conn):
    async with conn.transaction():
        await conn.execute("SELECT pg_advisory_xact_lock(847251)")
        await conn.execute("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())")
        for path in sorted((ROOT / "db/migrations").glob("*.sql")):
            sql = path.read_text(encoding="utf-8-sig")
            checksum = hashlib.sha256(sql.encode()).hexdigest()
            old = await conn.fetchval("SELECT checksum FROM schema_migrations WHERE name=$1", path.name)
            if old:
                if old != checksum:
                    raise RuntimeError(f"Migration changed after application: {path.name}")
                continue
            await conn.execute(sql)
            await conn.execute("INSERT INTO schema_migrations(name,checksum) VALUES($1,$2)", path.name, checksum)
            print(f"Applied {path.name}")


async def main():
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group()
    for flag in ("schema", "migrate", "seed", "quiz", "check", "repair-demo-passwords"):
        group.add_argument("--"+flag, action="store_true")
    args = parser.parse_args()
    url = os.environ.get("DATABASE_URL", "").replace("postgresql+asyncpg://", "postgresql://")
    if not url:
        raise RuntimeError("DATABASE_URL is required")
    conn = await asyncpg.connect(url)
    try:
        if args.seed or args.repair_demo_passwords:
            if os.environ.get("ENVIRONMENT", "development").lower() == "production":
                raise RuntimeError("Demo seed/password repair is disabled in production")
        if args.seed:
            async with conn.transaction():
                await conn.execute("SET LOCAL calmi.allow_demo_seed = 'yes'")
                await conn.execute((ROOT / "db/seed.sql").read_text(encoding="utf-8-sig"))
        elif args.repair_demo_passwords:
            import bcrypt
            new_hash = bcrypt.hashpw(b"Password123!", bcrypt.gensalt()).decode()
            old_hash = '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/X4.IXbJ9j0xYxNxPu'
            async with conn.transaction():
                ids = await conn.fetch("UPDATE users SET password_hash=$1 WHERE password_hash=$2 AND username=ANY($3::text[]) RETURNING id", new_hash, old_hash, ["teacher01","counselor01","admin01","schooladmin01","student01","student02","student03"])
                await conn.execute("UPDATE auth_refresh_tokens SET is_revoked=true,revoked_at=now() WHERE user_id=ANY($1::bigint[])", [r['id'] for r in ids])
                print(f"Repaired {len(ids)} unchanged demo hashes; existing custom passwords preserved")
        elif args.quiz:
            from import_quiz_from_json import import_quiz
            await import_quiz()
        elif args.check:
            for table in ("users", "roles", "reports", "quiz_levels", "quiz_questions", "account_action_tokens", "schema_migrations"):
                count = await conn.fetchval(f'SELECT count(*) FROM {table}')
                print(f"{table}: {count}")
        elif args.migrate:
            await migrate(conn)
        else:
            async with conn.transaction():
                await conn.execute((ROOT / "db/setup.sql").read_text(encoding="utf-8-sig"))
            await migrate(conn)
    finally:
        await conn.close()


if __name__ == "__main__":
    asyncio.run(main())
