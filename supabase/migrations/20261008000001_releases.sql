-- Public download bucket for the Android app: oc-hub.apk + latest.json.
-- No write policies: only the service role (publish-release script) uploads.
insert into storage.buckets (id, name, public)
values ('releases', 'releases', true)
on conflict (id) do nothing;
