-- Rejected attack runs never reach decapsulation timing on the client, so they are stored with
-- decapsulate_ms = 0. Average every timing over verified runs only so the stats stay meaningful.
CREATE OR REPLACE FUNCTION public.pqc_lab_stats()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'runs', count(*),
    'verified', count(*) FILTER (WHERE outcome = 'verified'),
    'attacks_rejected', count(*) FILTER (WHERE outcome <> 'verified'),
    'avg_keygen_ms', coalesce(round(avg(keygen_ms) FILTER (WHERE outcome = 'verified'), 3), 0),
    'avg_encapsulate_ms', coalesce(round(avg(encapsulate_ms) FILTER (WHERE outcome = 'verified'), 3), 0),
    'avg_decapsulate_ms', coalesce(round(avg(decapsulate_ms) FILTER (WHERE outcome = 'verified'), 3), 0),
    'last_24h', count(*) FILTER (WHERE created_at > now() - interval '24 hours')
  )
  FROM public.pqc_lab_runs;
$$;

-- CREATE OR REPLACE keeps existing grants, but restate them so this migration is self-describing.
REVOKE ALL ON FUNCTION public.pqc_lab_stats() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.pqc_lab_stats() TO anon, authenticated;
