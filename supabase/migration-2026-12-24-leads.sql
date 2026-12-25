-- Website leads: opt-in, follow-up and unsubscribes. Additive only, safe to run twice.
alter table prospects add column if not exists optin_at     timestamptz; -- when they ticked the box
alter table prospects add column if not exists optin_text   text;        -- the exact words they agreed to
alter table prospects add column if not exists link_sent_at timestamptz;
alter table prospects add column if not exists nudge1_at    timestamptz;
alter table prospects add column if not exists nudge2_at    timestamptz;

create table if not exists be_unsubscribes (
  email      text primary key,
  created_at timestamptz not null default now()
);
alter table be_unsubscribes enable row level security;
revoke all on be_unsubscribes from anon, authenticated;

insert into be_settings (key, value) values
  ('email_address',       '""'),    -- mailing address printed in every email; empty means no commercial email goes out
  ('lead_emails_enabled', 'false'), -- emails to people who made a preview; Brad approves the wording first
  ('ads_token',           to_jsonb(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')))
on conflict (key) do nothing;
