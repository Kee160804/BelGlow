-- Route public contact submissions to platform administrators in-app and by email.
begin;

create or replace function public.queue_support_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Confirm receipt to the person who submitted the request.
  insert into public.notification_outbox(recipient_email, kind, subject, body, support_request_id)
  values (
    new.requester_email,
    'support_received',
    'BelGlow support request received',
    'Your support request has been received. Reference BG-' || upper(left(new.id::text, 8)) || '.',
    new.id
  );

  -- Notify every current platform administrator using their actual account email.
  insert into public.notification_outbox(recipient_email, kind, subject, body, support_request_id)
  select
    auth_user.email::text,
    'support_admin',
    'New BelGlow support request: ' || new.subject,
    'A new ' || new.topic || ' request was submitted by ' || new.requester_name ||
      ' (' || new.requester_email || '). Reference BG-' || upper(left(new.id::text, 8)) ||
      '. Open the Support inbox in the admin dashboard to review it.',
    new.id
  from public.platform_admins admin_account
  join auth.users auth_user on auth_user.id = admin_account.user_id
  where auth_user.email is not null;

  -- Also surface the request in the admin notification bell.
  insert into public.notifications(user_id, kind, title, body, href)
  select
    admin_account.user_id,
    'support_request',
    'New support request',
    left(new.subject || ' · ' || new.requester_name, 240),
    '/admin/support'
  from public.platform_admins admin_account;

  return new;
end;
$$;

drop trigger if exists queue_support_email on public.support_requests;
create trigger queue_support_email
  after insert on public.support_requests
  for each row execute procedure public.queue_support_email();

commit;
