-- This project's complete RLS setup is part of schema.sql.
-- Run database/schema.sql once; use this file as a reminder that every user table
-- is protected by RLS. Never add a service_role key to the frontend.
select schemaname,tablename,rowsecurity
from pg_tables where schemaname='public' order by tablename;
