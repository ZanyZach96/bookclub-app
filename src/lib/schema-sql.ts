export const EMBEDDED_MIGRATIONS = [
  {
    name: "001_init.sql",
    sql: `create table if not exists applications (
  id text primary key,
  full_name text not null,
  email text not null,
  phone text,
  linkedin_or_website text not null,
  role_organization text not null,
  referral text,
  accredited_confirmed boolean not null default false,
  note text,
  status text not null,
  stripe_customer_id text,
  stripe_checkout_session_id text,
  stripe_setup_intent_id text,
  stripe_payment_method_id text,
  payment_method_type text,
  payment_method_summary text,
  stripe_subscription_id text,
  charge_status text,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  payment_setup_at timestamptz,
  approved_at timestamptz,
  declined_at timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists applications_status_idx on applications (status);
create index if not exists applications_email_idx on applications (email);
create index if not exists applications_created_idx on applications (created_at desc);
create index if not exists applications_session_idx on applications (stripe_checkout_session_id);

create table if not exists app_kv (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

create table if not exists rate_limits (
  key text primary key,
  count integer not null,
  window_start timestamptz not null
);`,
  },
  {
    name: "002_investor_profile.sql",
    sql: `alter table applications add column if not exists average_check_size text;
alter table applications add column if not exists preferred_rounds text;
alter table applications add column if not exists preferred_sectors text;
alter table applications add column if not exists preferred_sectors_other text;`,
  },
  {
    name: "003_member_mail.sql",
    sql: `create table if not exists member_emails (
  resend_email_id text primary key,
  recipient_email text not null,
  subject text,
  from_email text,
  status text,
  sent_at timestamptz,
  delivered_at timestamptz,
  opened_at timestamptz,
  open_count integer not null default 0,
  clicked_at timestamptz,
  last_event text,
  updated_at timestamptz not null default now()
);

create index if not exists member_emails_recipient_idx
  on member_emails (recipient_email);
create index if not exists member_emails_sent_idx
  on member_emails (sent_at desc);

create table if not exists inbound_emails (
  resend_email_id text primary key,
  from_email text not null,
  from_name text,
  to_emails text not null,
  subject text,
  text_body text,
  html_body text,
  received_at timestamptz,
  raw_json text,
  updated_at timestamptz not null default now()
);

create index if not exists inbound_emails_from_idx
  on inbound_emails (from_email);
create index if not exists inbound_emails_received_idx
  on inbound_emails (received_at desc);`,
  },
  {
    name: "004_inbound_source.sql",
    sql: `alter table inbound_emails add column if not exists source text;
alter table inbound_emails add column if not exists thread_id text;

update inbound_emails
set source = 'resend'
where source is null or source = '';

create index if not exists inbound_emails_source_idx
  on inbound_emails (source);
create unique index if not exists inbound_emails_id_uidx
  on inbound_emails (resend_email_id);`,
  },
];
