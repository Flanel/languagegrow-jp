-- LinguaGrow-JP G1b — free personal Supabase/PostgreSQL learning data.
-- Run once in the SQL editor of your own Supabase project; no service key needed by the app.
BEGIN;

CREATE SCHEMA IF NOT EXISTS linguagrow_private;
REVOKE ALL ON SCHEMA linguagrow_private FROM PUBLIC, anon, authenticated;

-- Five canonical tables. State is exposed as one snapshot by RPC, not writable
-- directly by clients. Raw JSON preserves the pinned FSRS scheduler fields.
CREATE TABLE IF NOT EXISTS public.profiles (
  owner_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  revision integer NOT NULL DEFAULT 0 CHECK (revision BETWEEN 0 AND 1000000000),
  profile_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  sync_receipts jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE TABLE IF NOT EXISTS public.sessions (
  owner_id uuid PRIMARY KEY REFERENCES public.profiles(owner_id) ON DELETE CASCADE,
  session_id text NOT NULL,
  checkpoint jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE TABLE IF NOT EXISTS public.card_states (
  owner_id uuid NOT NULL REFERENCES public.profiles(owner_id) ON DELETE CASCADE,
  card_key text NOT NULL,
  card_state jsonb NOT NULL,
  due_at timestamptz NOT NULL,
  algorithm_version text NOT NULL,
  row_version integer NOT NULL CHECK (row_version >= 0),
  PRIMARY KEY (owner_id, card_key)
);
CREATE INDEX IF NOT EXISTS card_states_due_idx ON public.card_states(owner_id, due_at);

CREATE TABLE IF NOT EXISTS public.attempts (
  owner_id uuid NOT NULL REFERENCES public.profiles(owner_id) ON DELETE CASCADE,
  attempt_id text NOT NULL,
  ordinal integer NOT NULL CHECK (ordinal >= 0),
  session_id text NOT NULL,
  card_key text NOT NULL,
  classification text NOT NULL CHECK (classification IN ('learn','practice','assisted','cold')),
  correct boolean,
  event_data jsonb NOT NULL,
  PRIMARY KEY (owner_id, attempt_id),
  UNIQUE (owner_id, ordinal)
);

CREATE TABLE IF NOT EXISTS public.review_events (
  owner_id uuid NOT NULL REFERENCES public.profiles(owner_id) ON DELETE CASCADE,
  review_id text NOT NULL,
  attempt_id text NOT NULL,
  ordinal integer NOT NULL CHECK (ordinal >= 0),
  card_key text NOT NULL,
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 4),
  event_data jsonb NOT NULL,
  PRIMARY KEY (owner_id, review_id),
  UNIQUE (owner_id, ordinal),
  UNIQUE (owner_id, attempt_id),
  FOREIGN KEY (owner_id, attempt_id) REFERENCES public.attempts(owner_id, attempt_id) ON DELETE CASCADE
);

-- RLS is enabled on every learning table. There is no direct browser mutation.
-- The two RPCs below derive ownership only from auth.uid(), never client JSON.
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.card_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.review_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.profiles, public.sessions, public.card_states,
  public.attempts, public.review_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.profiles, public.sessions, public.card_states,
  public.attempts, public.review_events TO authenticated;

DROP POLICY IF EXISTS "read_own_profile" ON public.profiles;
CREATE POLICY "read_own_profile" ON public.profiles FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = owner_id);
DROP POLICY IF EXISTS "read_own_session" ON public.sessions;
CREATE POLICY "read_own_session" ON public.sessions FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = owner_id);
DROP POLICY IF EXISTS "read_own_cards" ON public.card_states;
CREATE POLICY "read_own_cards" ON public.card_states FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = owner_id);
DROP POLICY IF EXISTS "read_own_attempts" ON public.attempts;
CREATE POLICY "read_own_attempts" ON public.attempts FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = owner_id);
DROP POLICY IF EXISTS "read_own_reviews" ON public.review_events;
CREATE POLICY "read_own_reviews" ON public.review_events FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = owner_id);

-- One query reconstructs a consistent revision + snapshot under PostgreSQL MVCC.
CREATE OR REPLACE FUNCTION linguagrow_private.read_snapshot(p_owner uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT pg_catalog.jsonb_build_object(
    'state', CASE WHEN p.revision = 0 THEN NULL ELSE p.metadata ||
      pg_catalog.jsonb_build_object(
        'profile', p.profile_data,
        'cards', COALESCE((
          SELECT pg_catalog.jsonb_object_agg(c.card_key, c.card_state)
          FROM public.card_states AS c WHERE c.owner_id = p_owner
        ), '{}'::jsonb),
        'attempts', COALESCE((
          SELECT pg_catalog.jsonb_agg(a.event_data ORDER BY a.ordinal)
          FROM public.attempts AS a WHERE a.owner_id = p_owner
        ), '[]'::jsonb),
        'reviews', COALESCE((
          SELECT pg_catalog.jsonb_agg(r.event_data ORDER BY r.ordinal)
          FROM public.review_events AS r WHERE r.owner_id = p_owner
        ), '[]'::jsonb),
        'session', (
          SELECT s.checkpoint FROM public.sessions AS s WHERE s.owner_id = p_owner
        ),
        'revision', p.revision
      ) END,
    'revision', p.revision
  )
  FROM public.profiles AS p WHERE p.owner_id = p_owner;
$$;
REVOKE ALL ON FUNCTION linguagrow_private.read_snapshot(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_learning_state()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE owner_uid uuid := auth.uid();
BEGIN
  IF owner_uid IS NULL THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'error', 'AUTH_REQUIRED');
  END IF;
  RETURN pg_catalog.jsonb_build_object('ok', true) || COALESCE(
    linguagrow_private.read_snapshot(owner_uid),
    '{"state":null,"revision":0}'::jsonb
  );
END;
$$;

-- Authenticated compare-and-swap with per-owner row lock, an append-only event
-- history, and 256 recent idempotency receipts. A receipt older than the window
-- becomes a safe revision conflict; it can never reapply the stale mutation.
CREATE OR REPLACE FUNCTION public.commit_learning_state(
  p_state jsonb,
  p_expected_revision integer,
  p_request_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  owner_uid uuid := auth.uid();
  current_rev integer;
  next_rev integer;
  receipts jsonb;
  receipt jsonb;
  request_hash text;
  normalized jsonb;
  canonical jsonb;
  card_count integer;
BEGIN
  IF owner_uid IS NULL THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'error', 'AUTH_REQUIRED');
  END IF;
  IF p_request_id IS NULL OR p_expected_revision IS NULL
    OR p_expected_revision NOT BETWEEN 0 AND 999999999
    OR p_state IS NULL OR pg_catalog.jsonb_typeof(p_state) <> 'object'
    OR pg_catalog.octet_length(p_state::text) > 1500000
    OR pg_catalog.jsonb_typeof(p_state->'profile') IS DISTINCT FROM 'object'
    OR pg_catalog.jsonb_typeof(p_state->'cards') IS DISTINCT FROM 'object'
    OR pg_catalog.jsonb_typeof(p_state->'attempts') IS DISTINCT FROM 'array'
    OR pg_catalog.jsonb_typeof(p_state->'reviews') IS DISTINCT FROM 'array'
    OR COALESCE(pg_catalog.jsonb_typeof(p_state->'session'), '') NOT IN ('null','object')
  THEN
    RETURN '{"ok":false,"error":"INVALID_STATE"}'::jsonb;
  END IF;

  IF pg_catalog.jsonb_typeof(p_state->'profile'->'name') IS DISTINCT FROM 'string'
    OR COALESCE(pg_catalog.length(p_state->'profile'->>'name'), 0) > 160
    OR COALESCE(p_state->'profile'->>'minutes','') !~ '^([1-9]|[1-9][0-9]|1[01][0-9]|120)$'
    OR COALESCE(p_state->'profile'->>'newCap','') !~ '^([0-9]|[1-4][0-9]|50)$'
    OR pg_catalog.jsonb_typeof(p_state->'profile'->'theme') IS DISTINCT FROM 'string'
    OR COALESCE(pg_catalog.length(p_state->'profile'->>'theme'), 0) > 30
    OR pg_catalog.jsonb_array_length(p_state->'attempts') > 20000
    OR pg_catalog.jsonb_array_length(p_state->'reviews') > 20000
  THEN
    RETURN '{"ok":false,"error":"INVALID_STATE"}'::jsonb;
  END IF;
  SELECT pg_catalog.count(*) INTO card_count FROM pg_catalog.jsonb_object_keys(p_state->'cards');
  IF card_count > 5000 THEN RETURN '{"ok":false,"error":"INVALID_STATE"}'::jsonb; END IF;
  IF pg_catalog.jsonb_typeof(p_state->'session') = 'object' THEN
    IF pg_catalog.jsonb_typeof(p_state->'session'->'steps') IS DISTINCT FROM 'array'
      OR COALESCE(p_state->'session'->>'id', '') = ''
      OR COALESCE(pg_catalog.length(p_state->'session'->>'id'), 0) > 160
      OR COALESCE(p_state->'session'->>'index','') !~ '^[0-9]{1,3}$'
      OR COALESCE(p_state->'session'->>'status','') NOT IN ('active','complete')
    THEN RETURN '{"ok":false,"error":"INVALID_STATE"}'::jsonb; END IF;
    IF pg_catalog.jsonb_array_length(p_state->'session'->'steps') > 256
      OR (p_state->'session'->>'index')::integer > pg_catalog.jsonb_array_length(p_state->'session'->'steps')
    THEN RETURN '{"ok":false,"error":"INVALID_STATE"}'::jsonb; END IF;
  END IF;

  next_rev := p_expected_revision + 1;
  normalized := pg_catalog.jsonb_set(p_state, '{revision}', pg_catalog.to_jsonb(next_rev), true);
  request_hash := pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(normalized::text, 'UTF8')), 'hex');

  -- For first-time users the row has no committed state until revision 1.
  INSERT INTO public.profiles (owner_id)
    VALUES (owner_uid) ON CONFLICT (owner_id) DO NOTHING;
  SELECT p.revision, p.sync_receipts
    INTO current_rev, receipts FROM public.profiles AS p
    WHERE p.owner_id = owner_uid FOR UPDATE;

  receipt := receipts->p_request_id::text;
  IF receipt IS NOT NULL THEN
    canonical := linguagrow_private.read_snapshot(owner_uid);
    IF (receipt->>'expected')::integer = p_expected_revision AND receipt->>'hash' = request_hash THEN
      RETURN '{"ok":true,"replayed":true}'::jsonb || canonical;
    END IF;
    RETURN '{"ok":false,"error":"REQUEST_ID_CONFLICT"}'::jsonb || canonical;
  END IF;
  IF current_rev <> p_expected_revision THEN
    RETURN '{"ok":false,"error":"REVISION_CONFLICT"}'::jsonb || linguagrow_private.read_snapshot(owner_uid);
  END IF;

  -- Existing events must remain at their original positions with identical JSON.
  -- Cards cannot disappear, and changed card states must have a newer revision.
  IF EXISTS (
    SELECT 1 FROM public.attempts a WHERE a.owner_id = owner_uid
      AND (p_state->'attempts'->a.ordinal) IS DISTINCT FROM a.event_data
  ) OR EXISTS (
    SELECT 1 FROM public.review_events r WHERE r.owner_id = owner_uid
      AND (p_state->'reviews'->r.ordinal) IS DISTINCT FROM r.event_data
  ) OR EXISTS (
    SELECT 1 FROM public.card_states c WHERE c.owner_id = owner_uid
      AND NOT ((p_state->'cards') ? c.card_key)
  ) THEN
    RETURN '{"ok":false,"error":"INVALID_STATE"}'::jsonb;
  END IF;

  -- Reject malformed records and duplicate append-only event IDs.
  IF EXISTS (
    SELECT 1 FROM pg_catalog.jsonb_each(p_state->'cards') AS c(k,v)
    WHERE pg_catalog.jsonb_typeof(v) IS DISTINCT FROM 'object'
      OR pg_catalog.length(k) NOT BETWEEN 1 AND 160
      OR COALESCE(v->>'cardKey','') <> k
      OR COALESCE(v->>'algorithmVersion','') = ''
      OR COALESCE(v->>'rowVersion','') !~ '^[0-9]{1,8}$'
      OR COALESCE(v->>'dueAt','') !~ '^\d{4}-\d{2}-\d{2}T'
      OR pg_catalog.jsonb_typeof(v->'fullCardState') IS DISTINCT FROM 'object'
  ) OR EXISTS (
    SELECT 1 FROM pg_catalog.jsonb_array_elements(p_state->'attempts') a(v)
    WHERE pg_catalog.jsonb_typeof(v) IS DISTINCT FROM 'object'
      OR COALESCE(pg_catalog.length(v->>'id'),0) NOT BETWEEN 1 AND 160
      OR COALESCE(pg_catalog.length(v->>'sessionId'),0) NOT BETWEEN 1 AND 160
      OR COALESCE(pg_catalog.length(v->>'cardKey'),0) NOT BETWEEN 1 AND 160
      OR COALESCE(v->>'classification','') NOT IN ('learn','practice','assisted','cold')
      OR COALESCE(pg_catalog.jsonb_typeof(v->'correct'),'') NOT IN ('boolean','null')
  ) OR EXISTS (
    SELECT 1 FROM pg_catalog.jsonb_array_elements(p_state->'reviews') r(v)
    WHERE pg_catalog.jsonb_typeof(v) IS DISTINCT FROM 'object'
      OR COALESCE(pg_catalog.length(v->>'id'),0) NOT BETWEEN 1 AND 160
      OR COALESCE(pg_catalog.length(v->>'attemptId'),0) NOT BETWEEN 1 AND 160
      OR COALESCE(pg_catalog.length(v->>'cardKey'),0) NOT BETWEEN 1 AND 160
      OR COALESCE(v->>'rating','') !~ '^[1-4]$'
  ) THEN RETURN '{"ok":false,"error":"INVALID_STATE"}'::jsonb; END IF;

  IF EXISTS (
    SELECT 1 FROM pg_catalog.jsonb_array_elements(p_state->'attempts') a(v)
    GROUP BY v->>'id' HAVING pg_catalog.count(*) > 1
  ) OR EXISTS (
    SELECT 1 FROM pg_catalog.jsonb_array_elements(p_state->'reviews') r(v)
    GROUP BY v->>'id' HAVING pg_catalog.count(*) > 1
  ) OR EXISTS (
    SELECT 1 FROM pg_catalog.jsonb_array_elements(p_state->'reviews') r(v)
    GROUP BY v->>'attemptId' HAVING pg_catalog.count(*) > 1
  ) OR EXISTS (
    SELECT 1 FROM public.card_states c
      JOIN pg_catalog.jsonb_each(p_state->'cards') v(k,j) ON v.k = c.card_key
      WHERE c.owner_id = owner_uid AND c.card_state IS DISTINCT FROM v.j
        AND (v.j->>'rowVersion')::integer <= c.row_version
  ) THEN RETURN '{"ok":false,"error":"INVALID_STATE"}'::jsonb; END IF;

  IF EXISTS (
    SELECT 1 FROM pg_catalog.jsonb_array_elements(p_state->'reviews') r(v)
    WHERE NOT EXISTS (
      SELECT 1 FROM pg_catalog.jsonb_array_elements(p_state->'attempts') a(v)
      WHERE a.v->>'id' = r.v->>'attemptId'
        AND a.v->>'classification' = 'cold'
        AND a.v->>'cardKey' = r.v->>'cardKey'
    )
  ) THEN RETURN '{"ok":false,"error":"INVALID_STATE"}'::jsonb; END IF;

  -- A transaction enclosing this function covers every table and receipt.
  INSERT INTO public.card_states (owner_id,card_key,card_state,due_at,algorithm_version,row_version)
    SELECT owner_uid,k,v,(v->>'dueAt')::timestamptz,v->>'algorithmVersion',(v->>'rowVersion')::integer
    FROM pg_catalog.jsonb_each(p_state->'cards') c(k,v)
    ON CONFLICT (owner_id,card_key) DO UPDATE SET
      card_state=EXCLUDED.card_state,due_at=EXCLUDED.due_at,
      algorithm_version=EXCLUDED.algorithm_version,row_version=EXCLUDED.row_version
    WHERE public.card_states.card_state IS DISTINCT FROM EXCLUDED.card_state;

  INSERT INTO public.attempts (owner_id,attempt_id,ordinal,session_id,card_key,classification,correct,event_data)
    SELECT owner_uid,v->>'id',(ord-1)::integer,v->>'sessionId',v->>'cardKey',
      v->>'classification',(v->>'correct')::boolean,v
    FROM pg_catalog.jsonb_array_elements(p_state->'attempts') WITH ORDINALITY a(v,ord)
    ON CONFLICT (owner_id,attempt_id) DO NOTHING;

  INSERT INTO public.review_events (owner_id,review_id,attempt_id,ordinal,card_key,rating,event_data)
    SELECT owner_uid,v->>'id',v->>'attemptId',(ord-1)::integer,v->>'cardKey',(v->>'rating')::integer,v
    FROM pg_catalog.jsonb_array_elements(p_state->'reviews') WITH ORDINALITY r(v,ord)
    ON CONFLICT (owner_id,review_id) DO NOTHING;

  IF pg_catalog.jsonb_typeof(p_state->'session') = 'object' THEN
    INSERT INTO public.sessions(owner_id,session_id,checkpoint,updated_at)
      VALUES(owner_uid,p_state->'session'->>'id',p_state->'session',pg_catalog.now())
      ON CONFLICT(owner_id) DO UPDATE SET session_id=EXCLUDED.session_id,
        checkpoint=EXCLUDED.checkpoint,updated_at=EXCLUDED.updated_at;
  ELSE
    DELETE FROM public.sessions WHERE owner_id = owner_uid;
  END IF;

  receipts := receipts || pg_catalog.jsonb_build_object(p_request_id::text,
    pg_catalog.jsonb_build_object('expected',p_expected_revision,'hash',request_hash,'revision',next_rev));
  SELECT COALESCE(pg_catalog.jsonb_object_agg(k,v),'{}'::jsonb) INTO receipts
  FROM (
    SELECT k,v FROM pg_catalog.jsonb_each(receipts) as e(k,v)
    ORDER BY (v->>'revision')::integer DESC LIMIT 256
  ) kept;

  UPDATE public.profiles SET revision = next_rev, profile_data = p_state->'profile',
    metadata = p_state - 'profile' - 'session' - 'cards' - 'attempts' - 'reviews' - 'revision',
    sync_receipts = receipts, updated_at = pg_catalog.now()
    WHERE owner_id = owner_uid;
  RETURN '{"ok":true,"replayed":false}'::jsonb || linguagrow_private.read_snapshot(owner_uid);

EXCEPTION WHEN data_exception OR integrity_constraint_violation THEN
  -- PostgreSQL rolls back every write in this subtransaction on validation error.
  RETURN '{"ok":false,"error":"INVALID_STATE"}'::jsonb;
END;
$$;

REVOKE ALL ON FUNCTION public.get_learning_state() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.commit_learning_state(jsonb, integer, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_learning_state() TO authenticated;
GRANT EXECUTE ON FUNCTION public.commit_learning_state(jsonb, integer, uuid) TO authenticated;

COMMIT;
