-- Seed default version rows (edit from Supabase dashboard / SQL when releasing).
insert into public.app_versions (platform, latest_version, minimum_supported_version, release_notes, update_url, update_type)
values
  ('android', '1.0.0', '1.0.0', 'Rilis pertama Gigan Finance.', 'https://play.google.com/store/apps/details?id=com.gigan.finance', 'optional'),
  ('ios', '1.0.0', '1.0.0', 'Rilis pertama Gigan Finance.', 'https://apps.apple.com/app/id0000000000', 'optional')
on conflict do nothing;

insert into public.app_settings (setting_key, setting_value)
values ('update_notifications_enabled', 'true'::jsonb)
on conflict (setting_key) do nothing;

