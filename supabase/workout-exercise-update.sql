-- One-off: sets the exercise lists of the five main workouts.
-- Paste into Supabase > SQL Editor and Run. Safe to run more than once.
-- Touches only the "main" section of SUN Full Body, MON Lower Body, WED Upper Body and Core,
-- THU Full Body and FRI Lower Body. Short Workout, warm-ups and cool-downs are left alone.

begin;

create temp table new_lists (workout text, pos int, exercise text) on commit drop;

insert into new_lists (workout, pos, exercise) values
  ('SUN Full Body', 0, 'Front Squat'),
  ('SUN Full Body', 1, 'Romanian Deadlift'),
  ('SUN Full Body', 2, 'Reverse Lunge'),
  ('SUN Full Body', 3, 'Overhead Press'),
  ('SUN Full Body', 4, 'Single-Arm Row'),
  ('SUN Full Body', 5, 'Snatch'),
  ('SUN Full Body', 6, 'Floor Press'),
  ('SUN Full Body', 7, 'Dead Bug'),

  ('MON Lower Body', 0, 'Goblet Squat'),
  ('MON Lower Body', 1, 'Romanian Deadlift'),
  ('MON Lower Body', 2, 'Raised Heels'),
  ('MON Lower Body', 3, 'Curtsy Lunges'),
  ('MON Lower Body', 4, 'Fire Hydrant L'),
  ('MON Lower Body', 5, 'Fire Hydrant R'),
  ('MON Lower Body', 6, 'Crab Walk'),
  ('MON Lower Body', 7, 'Banded Glute Bridge'),

  ('WED Upper Body and Core', 0, 'Floor Chest Fly'),
  ('WED Upper Body and Core', 1, 'Bent Over Row'),
  ('WED Upper Body and Core', 2, 'Tricep Extension'),
  ('WED Upper Body and Core', 3, 'Bicep Curl'),
  ('WED Upper Body and Core', 4, 'Push Ups'),
  ('WED Upper Body and Core', 5, 'Reverse Fly'),
  ('WED Upper Body and Core', 6, 'Mountain Climbers'),
  ('WED Upper Body and Core', 7, 'Bicycle Crunch'),

  ('THU Full Body', 0, 'Goblet Squat'),
  ('THU Full Body', 1, 'Sumo Deadlift'),
  ('THU Full Body', 2, 'Lunge Pulses'),
  ('THU Full Body', 3, 'Glute Bridge'),
  ('THU Full Body', 4, 'Arnold Press'),
  ('THU Full Body', 5, 'Upright Row'),
  ('THU Full Body', 6, 'Bird Dog'),
  ('THU Full Body', 7, 'Dumbbell Pullover'),

  ('FRI Lower Body', 0, 'Front Squat'),
  ('FRI Lower Body', 1, 'Cossack Squat'),
  ('FRI Lower Body', 2, 'Sumo Squats'),
  ('FRI Lower Body', 3, 'Single-Leg RDL'),
  ('FRI Lower Body', 4, 'Frog Pump'),
  ('FRI Lower Body', 5, 'Banded Good Morning'),
  ('FRI Lower Body', 6, 'Lunges'),
  ('FRI Lower Body', 7, 'Russian Twist');

-- 1. Add any exercises the library doesn't have yet (names match ignoring upper/lower case).
insert into public.exercises (user_id, name)
select distinct w.user_id, n.exercise
from new_lists n
join public.workouts w on w.name = n.workout
on conflict (user_id, lower(name)) do nothing;

-- 2. Clear the old main-section lists of these five workouts.
delete from public.workout_section_exercises x
using public.workouts w
where x.workout_id = w.id
  and x.kind = 'main'
  and w.name in (select distinct workout from new_lists);

-- 3. Write the new lists.
insert into public.workout_section_exercises (user_id, workout_id, kind, position, exercise_id)
select w.user_id, w.id, 'main', n.pos, e.id
from new_lists n
join public.workouts w on w.name = n.workout
join public.exercises e on e.user_id = w.user_id and lower(e.name) = lower(n.exercise);

commit;

-- Check: you should see 5 rows with 8 exercises each, in order.
select w.name, count(*) as exercises, string_agg(e.name, ' | ' order by x.position) as list
from public.workouts w
join public.workout_section_exercises x on x.workout_id = w.id and x.kind = 'main'
join public.exercises e on e.id = x.exercise_id
where w.name in ('SUN Full Body', 'MON Lower Body', 'WED Upper Body and Core', 'THU Full Body', 'FRI Lower Body')
group by w.name, w.sort_order
order by w.sort_order;

-- Optional, later: remove library exercises no workout uses any more.
-- delete from public.exercises e
-- where not exists (select 1 from public.workout_section_exercises x where x.exercise_id = e.id);
