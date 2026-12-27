create table if not exists applications (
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
);
