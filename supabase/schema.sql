-- Tend database. Paste this whole file into Supabase > SQL Editor and click Run.
-- Safe to run more than once.
--
-- Every row belongs to a logged-in user, and row level security makes sure
-- you can only ever read or write your own rows.

create table if not exists public.tasks (
  user_id      uuid not null default auth.uid() references auth.users on delete cascade,
  id           text not null,               -- stable key, history points at it
  category     text not null,               -- WEIGH | WALK | WATER | WORKOUT | MEDS | BEAUTY | LIFESTYLE | CHORE
  title        text not null,
  details      text not null default '',
  duration_min int,
  days_mask    int  not null default 127,   -- bit 0 = Monday ... bit 6 = Sunday
  time_minutes int,                         -- minutes after midnight, optional
  videos       jsonb,                       -- video options, e.g. [{"title": "...", "url": "https://..."}]
  steps        jsonb,                       -- optional exercise list, e.g. ["15 squats", ...]
  start_date   date,                        -- optional: only show from this day
  end_date     date,                        -- optional: only show until this day
  sort_order   int  not null default 0,
  archived     boolean not null default false,
  created_at   timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists public.completions (
  user_id        uuid not null default auth.uid() references auth.users on delete cascade,
  date           date not null,
  task_id        text not null,
  title_snapshot text not null default '',  -- name at the time, so history reads right after renames
  completed_at   timestamptz not null default now(),
  primary key (user_id, date, task_id)
);

create table if not exists public.weights (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  date    date not null,
  kg      numeric(5, 2) not null check (kg between 20 and 400),
  primary key (user_id, date)
);

create table if not exists public.user_settings (
  user_id          uuid primary key default auth.uid() references auth.users on delete cascade,
  defaults_version int not null default 0   -- which version of the built-in plan was added already
);

-- Added later; harmless if the columns already exist.
alter table public.tasks add column if not exists start_date date;
alter table public.tasks add column if not exists end_date   date;
alter table public.tasks add column if not exists notify     boolean not null default false; -- push reminder at time_minutes
alter table public.tasks add column if not exists every_days int check (every_days between 1 and 365); -- every N days from start_date
alter table public.tasks add column if not exists day_part text check (day_part in ('morning', 'afternoon', 'evening')); -- rough timing when there's no exact time
-- One-off: notes that were just "Morning" / "Evening · 10 min" become the item's timing.
update public.tasks
   set day_part = lower(substring(details from '^(Morning|Afternoon|Evening)')),
       details  = regexp_replace(details, '^(Morning|Afternoon|Evening)( · \d+ min)?$', '')
 where day_part is null and time_minutes is null and details ~ '^(Morning|Afternoon|Evening)( · \d+ min)?$';

-- thoughts: free-text entries per day.
create table if not exists public.thoughts (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  date       date not null,
  text       text not null check (char_length(text) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists thoughts_user_date on public.thoughts (user_id, date);

-- Optional weight goal.
alter table public.user_settings add column if not exists goal_kg numeric(5, 2);

alter table public.thoughts      enable row level security;
alter table public.tasks         enable row level security;
alter table public.completions   enable row level security;
alter table public.weights       enable row level security;
alter table public.user_settings enable row level security;


-- Food log: what you ate each day, plus meals remembered for one-tap reuse.
create table if not exists public.food_entries (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  date       date not null,
  name       text not null check (char_length(name) between 1 and 200),
  kcal       int  not null check (kcal between 0 and 10000),
  protein    numeric(5, 1) not null check (protein between 0 and 1000),
  carbs      numeric(5, 1) not null default 0 check (carbs between 0 and 1000),
  fat        numeric(5, 1) not null default 0 check (fat between 0 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists food_entries_user_date on public.food_entries (user_id, date);

create table if not exists public.saved_foods (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null default auth.uid() references auth.users on delete cascade,
  name      text not null check (char_length(name) between 1 and 200),
  kcal      int  not null check (kcal between 0 and 10000),
  protein   numeric(5, 1) not null check (protein between 0 and 1000),
  carbs     numeric(5, 1) not null default 0 check (carbs between 0 and 1000),
  fat       numeric(5, 1) not null default 0 check (fat between 0 and 1000),
  last_used timestamptz not null default now(),
  unique (user_id, name)
);

-- Carbs and fat (grams) were added later; older rows count as 0.
alter table public.food_entries add column if not exists carbs numeric(5, 1) not null default 0 check (carbs between 0 and 1000);
alter table public.food_entries add column if not exists fat   numeric(5, 1) not null default 0 check (fat between 0 and 1000);
alter table public.saved_foods  add column if not exists carbs numeric(5, 1) not null default 0 check (carbs between 0 and 1000);
alter table public.saved_foods  add column if not exists fat   numeric(5, 1) not null default 0 check (fat between 0 and 1000);

alter table public.food_entries enable row level security;
alter table public.saved_foods  enable row level security;

-- Daily food goals (editable in the Food tab); empty means the defaults, 1800 kcal and 120 g.
alter table public.user_settings add column if not exists kcal_goal    int;
alter table public.user_settings add column if not exists protein_goal numeric(5, 1);

-- Sharing the app: new accounts start empty and get a quick setup; parts they skip stay hidden.
alter table public.user_settings add column if not exists onboarded    boolean not null default false;
alter table public.user_settings add column if not exists hidden       text[]  not null default '{}'; -- e.g. {FOOD,BEAUTY}
alter table public.user_settings add column if not exists water_goal_l numeric(3, 1) check (water_goal_l between 0.5 and 8);
-- Accounts that already have the built-in plan count as set up.
update public.user_settings set onboarded = true where defaults_version > 0 and not onboarded;

do $$
declare t text;
begin
  foreach t in array array['tasks', 'completions', 'weights', 'user_settings', 'thoughts', 'food_entries', 'saved_foods'] loop
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format(
      'create policy "own rows" on public.%I for all to authenticated
         using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;


-- Soul: one mood a day (1 = rough ... 5 = great), and the weekdays you work out (days_mask bits, Monday = 1).
create table if not exists public.moods (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  date    date not null,
  score   int  not null check (score between 1 and 5),
  primary key (user_id, date)
);
alter table public.moods enable row level security;
drop policy if exists "own rows" on public.moods;
create policy "own rows" on public.moods for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
alter table public.user_settings add column if not exists workout_days int check (workout_days between 0 and 127);
alter table public.user_settings add column if not exists walk_days int check (walk_days between 0 and 127);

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
