-- Keep privileged operations outside the API-exposed schema. Public RPC
-- wrappers run as the caller; the private implementations guard auth.uid().
BEGIN;
ALTER FUNCTION public.get_learning_state() SET SCHEMA linguagrow_private;
ALTER FUNCTION public.commit_learning_state(jsonb, integer, uuid) SET SCHEMA linguagrow_private;
GRANT USAGE ON SCHEMA linguagrow_private TO authenticated;
GRANT EXECUTE ON FUNCTION linguagrow_private.get_learning_state() TO authenticated;
GRANT EXECUTE ON FUNCTION linguagrow_private.commit_learning_state(jsonb, integer, uuid) TO authenticated;
CREATE FUNCTION public.get_learning_state() RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$ SELECT linguagrow_private.get_learning_state() $$;
CREATE FUNCTION public.commit_learning_state(p_state jsonb, p_expected_revision integer, p_request_id uuid) RETURNS jsonb
LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path = ''
AS $$ SELECT linguagrow_private.commit_learning_state(p_state, p_expected_revision, p_request_id) $$;
REVOKE ALL ON FUNCTION public.get_learning_state() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.commit_learning_state(jsonb, integer, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_learning_state() TO authenticated;
GRANT EXECUTE ON FUNCTION public.commit_learning_state(jsonb, integer, uuid) TO authenticated;
COMMIT;
