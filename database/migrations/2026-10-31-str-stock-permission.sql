-- Grant STR Stock page permission to admin (and re-run safe for other seeded admins).
INSERT INTO public.user_permissions (user_id, page_key, can_view, can_edit, can_delete)
SELECT u.id, 'str-stock', true, true, true
FROM public.app_users u
WHERE u.role = 'admin'
ON CONFLICT (user_id, page_key) DO UPDATE SET
  can_view = EXCLUDED.can_view,
  can_edit = EXCLUDED.can_edit,
  can_delete = EXCLUDED.can_delete;
