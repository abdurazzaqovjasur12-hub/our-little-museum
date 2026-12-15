-- Just enough of a Supabase project for the migration to run on plain Postgres in tests:
-- the three API roles and the storage buckets table. Real Supabase already has all of this.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
grant usage on schema public to anon, authenticated, service_role;
create schema storage;
create table storage.buckets (
  id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
