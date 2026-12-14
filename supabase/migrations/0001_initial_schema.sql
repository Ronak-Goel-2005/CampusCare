-- CampusCare initial schema outline. Review and apply in Supabase SQL Editor.
-- All demo schemes and records must be labeled fictional.
create extension if not exists pgcrypto;
create extension if not exists vector;

create type public.app_role as enum ('student', 'finance_officer', 'admin');
create type public.application_status as enum
  ('draft','submitted','under_review','needs_information','resubmitted','approved','rejected','withdrawn');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  college_id text,
  course text,
  year_of_study int,
  role public.app_role not null default 'student',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  description text not null,
  category text not null default 'financial_welfare',
  is_fictional boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.eligibility_rule_sets (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.services(id) on delete cascade,
  version int not null,
  rules_json jsonb not null,
  active boolean not null default false,
  created_at timestamptz not null default now(),
  unique(service_id, version)
);

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  reference_number text unique not null,
  student_id uuid not null references public.profiles(id),
  service_id uuid not null references public.services(id),
  status public.application_status not null default 'draft',
  form_data jsonb not null default '{}'::jsonb,
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.application_documents (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id) on delete cascade,
  storage_path text not null,
  original_filename text not null,
  mime_type text not null,
  size_bytes bigint not null,
  uploaded_at timestamptz not null default now()
);

create table public.review_actions (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id) on delete cascade,
  actor_id uuid not null references public.profiles(id),
  action text not null,
  note text,
  created_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  body text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.policy_documents (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  source_name text not null,
  version_label text not null,
  approved boolean not null default false,
  is_fictional boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.policy_chunks (
  id uuid primary key default gen_random_uuid(),
  policy_document_id uuid not null references public.policy_documents(id) on delete cascade,
  chunk_text text not null,
  embedding vector(768),
  metadata jsonb not null default '{}'::jsonb
);

create table public.audit_events (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id),
  event_type text not null,
  entity_type text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Enable RLS and add explicit policies before connecting the application.
-- Do not expose service-role keys in the browser.
