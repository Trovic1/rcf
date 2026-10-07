-- New enum values must be committed before they are used, so this lives in its own migration.
alter type public.member_role add value if not exists 'admin';
