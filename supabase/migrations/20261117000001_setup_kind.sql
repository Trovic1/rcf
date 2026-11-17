-- Version 2: Saturday setup for Sunday's service (everyone, like the unit meeting).
-- A new enum value can't be used in the transaction that adds it, so the rest is in the next migration.
alter type public.event_kind add value if not exists 'setup';
