-- Advisor hardening: SECURITY DEFINER functions run with an EMPTY search_path, so no object a
-- caller could create can shadow the names they use. Every reference in their bodies is already
-- schema-qualified (public.*), and pg_catalog built-ins resolve regardless of search_path.
ALTER FUNCTION public.rate_limit_inserts() SET search_path = '';
ALTER FUNCTION public.quiz_stats() SET search_path = '';
ALTER FUNCTION public.pqc_lab_stats() SET search_path = '';
ALTER FUNCTION public.get_shared_report(uuid) SET search_path = '';
