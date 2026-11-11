-- Extra services on any day of a roster week (e.g. a special Tuesday service).
-- A new enum value can't be used in the transaction that adds it, so the rest is in the next migration.
alter type public.event_kind add value if not exists 'special_service';
