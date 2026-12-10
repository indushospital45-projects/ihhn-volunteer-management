-- 016: The "Programs supported" check boxes are removed from the volunteer form. A volunteer's programs now come
-- from program tagging (program_people, edited on the Program pages). So that nobody loses a program, every old
-- check-box link (volunteer_programs) is copied into program_people (no role label) unless already tagged.
-- The volunteer_programs table itself is kept untouched (no longer read or written by the app).

INSERT INTO program_people (program_id, volunteer_id, created_at)
SELECT vp.program_id, vp.volunteer_id, now()
  FROM volunteer_programs vp
ON CONFLICT (program_id, volunteer_id) DO NOTHING;
