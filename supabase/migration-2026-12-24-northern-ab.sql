-- Northern Alberta sales engine. Additive only: no existing table is changed.
-- Every table has row level security on and NO policies, so only the server
-- functions (service role) can read or write them.

create table if not exists prospects (
  id             uuid primary key default gen_random_uuid(),
  created_at     timestamptz not null default now(),
  code           text not null unique,
  source         text not null default 'mail',       -- mail | web
  status         text not null default 'queued',     -- queued | mailed | paid | optout | hold
  batch          integer,
  business_name  text not null,
  owner_name     text,
  segment        text,
  address1       text,
  city           text,
  province       text default 'AB',
  postal_code    text,
  phone          text,
  contact_email  text,
  site_data      jsonb not null default '{}'::jsonb,
  research       jsonb not null default '{}'::jsonb,
  mailed_at      timestamptz,
  second_mailed_at timestamptz,
  first_scan_at  timestamptz,
  last_scan_at   timestamptz,
  scan_count     integer not null default 0,
  expires_at     timestamptz
);
create index if not exists prospects_status_idx on prospects (status, batch);

create table if not exists orders (
  id                 uuid primary key default gen_random_uuid(),
  created_at         timestamptz not null default now(),
  stripe_session_id  text not null unique,
  prospect_id        uuid not null references prospects(id),
  client_id          uuid,
  package            text not null check (package in ('one','four')),
  amount_cents       integer not null,
  currency           text not null default 'cad',
  livemode           boolean not null default false,
  email              text not null,
  phone              text,
  domain_wanted      text,
  refunded_at        timestamptz,
  confirm_sent_at    timestamptz,
  brad_told_at       timestamptz,
  remind1_at         timestamptz,
  remind2_at         timestamptz,
  checkin_at         timestamptz,
  month_at           timestamptz
);

create table if not exists sites (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  order_id     uuid not null unique references orders(id),
  slug         text not null unique,
  edit_token   text not null unique,
  pages        integer not null default 1,
  status       text not null default 'live',         -- live | suspended
  domain       text unique,
  domain_ready_at timestamptz,
  transfer_to  text,
  data         jsonb not null default '{}'::jsonb,
  edited_at    timestamptz
);

create table if not exists site_photos (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  site_id     uuid not null references sites(id) on delete cascade,
  mime        text not null default 'image/jpeg',
  data_b64    text not null
);

create table if not exists be_settings (
  key    text primary key,
  value  jsonb not null
);
insert into be_settings (key, value) values
  ('mail_enabled',   'false'),   -- nothing is ever mailed until this is true
  ('mail_cap_cents', '0'),       -- lifetime spending ceiling for mail, in cents
  ('mail_piece_cents','0'),      -- all-in price per piece, in cents; must be set
  ('mail_batch',     '5')
on conflict (key) do nothing;

create table if not exists be_events (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  kind        text not null,
  ref         text,
  cost_cents  integer not null default 0,
  detail      jsonb not null default '{}'::jsonb
);
create index if not exists be_events_kind_idx on be_events (kind, created_at);

alter table prospects   enable row level security;
alter table orders      enable row level security;
alter table sites       enable row level security;
alter table site_photos enable row level security;
alter table be_settings enable row level security;
alter table be_events   enable row level security;
revoke all on prospects, orders, sites, site_photos, be_settings, be_events from anon, authenticated;
