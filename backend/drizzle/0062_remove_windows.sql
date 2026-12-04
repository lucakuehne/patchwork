-- Fenster braucht es in den Plänen nicht (Entscheid vom 04.12.2026): bestehende Fenster fallen weg, Türen und Öffnungen
-- bleiben in ihrer Reihenfolge.
UPDATE "plan_floors" SET "openings" = coalesce((
  SELECT jsonb_agg(o.value ORDER BY o.ordinality)
  FROM jsonb_array_elements("openings") WITH ORDINALITY AS o(value, ordinality)
  WHERE o.value->>'kind' IS DISTINCT FROM 'window'
), '[]'::jsonb)
WHERE "openings" @> '[{"kind": "window"}]'::jsonb;
