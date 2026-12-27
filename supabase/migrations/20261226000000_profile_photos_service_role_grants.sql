-- The profile photo API uses the server-side service role to manage photo rows.
-- Grant only that role table access; browser clients continue to use the API.
grant usage on schema public to service_role;
grant select, insert, update, delete on table public.profile_photos to service_role;
