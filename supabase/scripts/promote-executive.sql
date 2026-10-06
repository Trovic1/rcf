-- Run in the Supabase SQL editor of the PRODUCTION project after the person has signed up in the app.
-- Replace the phone with theirs in +234 format.
update public.members
set role = 'executive', status = 'approved'
where phone = '+234XXXXXXXXXX'
returning full_name, role, status;
