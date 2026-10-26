-- Legacy password reset scripts are intentionally disabled.
DO $$ BEGIN RAISE EXCEPTION 'Use db_init.py --seed or --repair-demo-passwords in development; use the admin/auth API for real accounts'; END $$;
