-- Stop writers and back up task_craft first. This removes only preparation checks.
UPDATE task_craft AS c
SET data = jsonb_set(c.data, '{materials}', (
  SELECT jsonb_agg(item - 'done' ORDER BY ordinal)
  FROM jsonb_array_elements(c.data->'materials') WITH ORDINALITY AS m(item, ordinal)
))
WHERE jsonb_typeof(c.data->'materials') = 'array'
  AND c.data @? '$.materials[*].done';
