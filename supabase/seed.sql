-- Seed data for local development. Fake data only (AGENTS.md).
-- Dev personas and sample rows are added in M1 (T1.2, npm run seed:dev).

-- 15 common skills (the real starting list is DECISIONS B6).
insert into public.skills (name) values
  ('JavaScript'),
  ('TypeScript'),
  ('Python'),
  ('React'),
  ('Node.js'),
  ('SQL'),
  ('PostgreSQL'),
  ('Java'),
  ('C++'),
  ('Go'),
  ('Rust'),
  ('Git'),
  ('Figma'),
  ('Machine Learning'),
  ('Data Analysis')
on conflict do nothing;
