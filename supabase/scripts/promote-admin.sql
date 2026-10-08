-- First admin on a fresh project: run in the Supabase SQL editor after the person has signed up in the app.
-- Replace the phone with theirs in +234 format. After this, admins (and executives) promote others in the app.
update public.members
set role = 'admin', status = 'approved'
where phone = '+234XXXXXXXXXX'
returning full_name, role, status;
