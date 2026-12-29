-- Tend workouts. Paste into Supabase > SQL Editor and click Run. Safe to run more than once.

-- ---------- Workouts (library, plans, history) ----------
-- Exercises live once in a library; every workout section points at them in order.

create table if not exists public.exercises (
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  id         uuid not null default gen_random_uuid(),
  name       text not null,
  created_at timestamptz not null default now(),
  primary key (id)
);
create unique index if not exists exercises_user_name on public.exercises (user_id, lower(name));

create table if not exists public.workouts (
  user_id      uuid not null default auth.uid() references auth.users on delete cascade,
  id           uuid not null default gen_random_uuid(),
  name         text not null,
  pinned       boolean not null default false,
  sort_order   int not null default 0,
  prep_seconds int not null default 10 check (prep_seconds between 0 and 600),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  primary key (id)
);

-- kind: warmup | main | cooldown
create table if not exists public.workout_sections (
  user_id            uuid not null default auth.uid() references auth.users on delete cascade,
  workout_id         uuid not null references public.workouts on delete cascade,
  kind               text not null check (kind in ('warmup', 'main', 'cooldown')),
  enabled            boolean not null default true,
  reps               int not null default 1 check (reps between 1 and 200),
  work_seconds       int not null default 30 check (work_seconds between 1 and 3600),
  rest_seconds       int not null default 0 check (rest_seconds between 0 and 3600),
  long_break_every   int not null default 0 check (long_break_every between 0 and 200),
  long_break_seconds int not null default 0 check (long_break_seconds between 0 and 3600),
  primary key (workout_id, kind)
);

create table if not exists public.workout_section_exercises (
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  workout_id  uuid not null,
  kind        text not null,
  position    int not null,
  exercise_id uuid not null references public.exercises on delete restrict,
  primary key (workout_id, kind, position),
  foreign key (workout_id, kind) references public.workout_sections (workout_id, kind) on delete cascade
);

-- One row each time you finish a workout.
create table if not exists public.workout_sessions (
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  id         uuid not null default gen_random_uuid(),
  workout_id uuid references public.workouts on delete set null,
  name       text not null,
  seconds    int not null,
  done_at    timestamptz not null default now(),
  primary key (id)
);

alter table public.exercises                enable row level security;
alter table public.workouts                 enable row level security;
alter table public.workout_sections         enable row level security;
alter table public.workout_section_exercises enable row level security;
alter table public.workout_sessions         enable row level security;

do $$
declare t text;
begin
  foreach t in array array['exercises','workouts','workout_sections','workout_section_exercises','workout_sessions'] loop
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = 'own rows') then
      execute format('create policy "own rows" on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    end if;
  end loop;
end $$;

-- Optional reminder notification per workout (time of day + weekdays, Monday = bit 0).
alter table public.workouts add column if not exists notify_minutes int check (notify_minutes between 0 and 1439);
alter table public.workouts add column if not exists notify_days int not null default 127;
