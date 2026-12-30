-- PostgreSQL 17. Initial schema for a new instance. No existing database is modified.
BEGIN;
CREATE SCHEMA IF NOT EXISTS workout;
REVOKE ALL ON SCHEMA workout FROM PUBLIC;
SET search_path TO workout, public;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version integer PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS accounts (
  id text PRIMARY KEY CHECK (id ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$'),
  name text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('owner','real','developer','demo')),
  generation integer NOT NULL DEFAULT 1 CHECK (generation > 0),
  active boolean NOT NULL DEFAULT true,
  token_hash text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  setup jsonb, consent jsonb, device_state jsonb,
  last_seen timestamptz, release text, pending integer
);
-- Generations isolate resets and keep earlier data available for recovery.
CREATE TABLE IF NOT EXISTS workspaces (
  account_id text NOT NULL REFERENCES accounts(id),
  generation integer NOT NULL CHECK (generation > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account_id, generation)
);
-- Complete validated application snapshots preserve nested sets, mappings,
-- plans, historical context and fields added by newer clients.
CREATE TABLE IF NOT EXISTS entities (
  account_id text NOT NULL,
  generation integer NOT NULL,
  kind text NOT NULL CHECK (kind IN ('exercise','template','session','plan',
    'phase','equipment','weekly_plan','gym','bodyweight')),
  id text NOT NULL CHECK (id ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$'),
  version bigint NOT NULL CHECK (version > 0),
  updated_at timestamptz NOT NULL,
  snapshot jsonb NOT NULL CHECK (jsonb_typeof(snapshot) = 'object'),
  PRIMARY KEY (account_id, generation, kind, id),
  FOREIGN KEY (account_id, generation) REFERENCES workspaces(account_id, generation),
  CHECK (jsonb_typeof(snapshot->'id')='string' AND (snapshot->>'id') IS NOT DISTINCT FROM id),
  CHECK (kind NOT IN ('bodyweight','plan') OR
         (snapshot->>'date' IS NOT NULL AND snapshot->>'date' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')),
  CHECK (kind <> 'bodyweight' OR COALESCE(
           jsonb_typeof(snapshot->'weight_kg')='number'
           AND (snapshot->>'weight_kg')::numeric > 0
           AND (snapshot->>'weight_kg')::numeric <= 1000, false)),
  CHECK (snapshot ? 'version' AND jsonb_typeof(snapshot->'version') = 'number'
    AND snapshot->>'version' = version::text)
);
CREATE UNIQUE INDEX IF NOT EXISTS one_per_day
  ON entities(account_id,generation,kind,(snapshot->>'date')) WHERE kind IN ('bodyweight','plan');
CREATE INDEX IF NOT EXISTS entities_recent ON entities(account_id,generation,kind,updated_at DESC);
CREATE INDEX IF NOT EXISTS sessions_started ON entities(account_id,generation,((snapshot->>'started_at')))
  WHERE kind='session';

-- Deduplicate retried offline writes. The API must lock/check version and write
-- the entity and log in the same transaction.
CREATE TABLE IF NOT EXISTS mutation_log (
  account_id text NOT NULL, generation integer NOT NULL,
  op_id text NOT NULL, payload_hash text NOT NULL,
  kind text NOT NULL, entity_id text NOT NULL,
  applied_at timestamptz NOT NULL DEFAULT now(), response jsonb NOT NULL,
  PRIMARY KEY (account_id,generation,op_id),
  FOREIGN KEY (account_id,generation) REFERENCES workspaces(account_id,generation)
);
CREATE TABLE IF NOT EXISTS history_imports (
  account_id text NOT NULL, generation integer NOT NULL, id text NOT NULL,
  updated_at timestamptz NOT NULL, snapshot jsonb NOT NULL,
  PRIMARY KEY (account_id,generation,id),
  FOREIGN KEY (account_id,generation) REFERENCES workspaces(account_id,generation)
);
CREATE TABLE IF NOT EXISTS account_events (
  id text PRIMARY KEY, account_id text NOT NULL REFERENCES accounts(id),
  kind text NOT NULL, occurred_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(), detail jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  occurred_at timestamptz NOT NULL DEFAULT now(), action text NOT NULL,
  account_id text REFERENCES accounts(id), actor text
);
CREATE TABLE IF NOT EXISTS exercise_catalogue (
  id text PRIMARY KEY, snapshot jsonb NOT NULL CHECK (jsonb_typeof(snapshot)='object')
);
-- Run only for a newly provisioned workspace. Never overwrite user edits.
CREATE OR REPLACE FUNCTION seed_workspace(p_account text, p_generation integer)
RETURNS void LANGUAGE sql SET search_path=workout,public AS $$
  INSERT INTO entities(account_id,generation,kind,id,version,updated_at,snapshot)
  SELECT p_account,p_generation,'exercise',id,1,now(),
    snapshot || jsonb_build_object('version',1,'updated_at',
      to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
  FROM exercise_catalogue
  ON CONFLICT (account_id,generation,kind,id) DO NOTHING;
$$;

-- Read-only reporting views. Array positions are zero based like the web API.
CREATE OR REPLACE VIEW sessions AS
 SELECT account_id,generation,id,version,updated_at,snapshot,
   snapshot->>'name' AS name, snapshot->>'status' AS status,
   snapshot->>'started_at' AS started_at, snapshot->>'ended_at' AS ended_at
 FROM entities WHERE kind='session';
CREATE OR REPLACE VIEW session_exercises AS
 SELECT s.account_id,s.generation,s.id AS session_id,
   e.value->>'id' AS id, e.value->>'exercise_id' AS exercise_id,
   e.ordinality-1 AS position, e.value AS snapshot
 FROM sessions s CROSS JOIN LATERAL jsonb_array_elements(
   CASE WHEN jsonb_typeof(s.snapshot->'exercises')='array'
     THEN s.snapshot->'exercises' ELSE '[]'::jsonb END) WITH ORDINALITY e(value,ordinality);
CREATE OR REPLACE VIEW session_sets AS
 SELECT e.account_id,e.generation,e.session_id,e.id AS exercise_instance_id,
   t.value->>'id' AS id,t.ordinality-1 AS position,t.value AS snapshot
 FROM session_exercises e CROSS JOIN LATERAL jsonb_array_elements(
   CASE WHEN jsonb_typeof(e.snapshot->'sets')='array'
     THEN e.snapshot->'sets' ELSE '[]'::jsonb END) WITH ORDINALITY t(value,ordinality);
CREATE OR REPLACE VIEW completed_workout_sets AS
 SELECT s.account_id,s.generation,s.id AS session_id,s.name AS workout_name,
   s.started_at,s.ended_at,e.snapshot->>'exercise_id' AS exercise_id,
   e.snapshot->>'name' AS exercise_name,e.position AS exercise_position,
   t.id AS set_id,t.position AS set_position,t.snapshot->>'type' AS set_type,
   e.snapshot->>'body_part' AS body_part,e.snapshot->>'category' AS category,
   e.snapshot->>'measurement' AS measurement,
   (t.snapshot->>'weight')::double precision AS weight,(t.snapshot->>'reps')::integer AS reps,
   (t.snapshot->>'duration')::double precision AS duration,
   (t.snapshot->>'distance')::double precision AS distance,
   t.snapshot#>>'{effort,scale}' AS effort_scale,
   (t.snapshot#>>'{effort,value}')::numeric AS effort_value,
   t.snapshot#>>'{target_effort,scale}' AS target_effort_scale,
   (t.snapshot#>>'{target_effort,value}')::numeric AS target_effort_value,
   t.snapshot->>'completed_at' AS completed_at
 FROM sessions s JOIN session_exercises e ON s.account_id=e.account_id
   AND s.generation=e.generation AND s.id=e.session_id
 JOIN session_sets t ON t.account_id=e.account_id AND t.generation=e.generation
   AND t.session_id=e.session_id AND t.exercise_instance_id=e.id
 WHERE s.status='completed' AND t.snapshot->'completed'='true'::jsonb;

CREATE OR REPLACE VIEW completed_workout_setup_values AS
 SELECT c.account_id,c.generation,c.session_id,c.set_id,c.exercise_id,c.exercise_name,
        c.started_at,c.ended_at,c.weight,c.reps,
        t.snapshot#>>'{setup,equipment_id}' AS equipment_id,
        t.snapshot#>>'{setup,equipment_name}' AS equipment_name,
        (t.snapshot#>>'{setup,confirmed}')::boolean AS confirmed,
        a.value->>'id' AS adjustment_id,a.value->>'label' AS adjustment_label,
        a.value->>'unit' AS unit,a.value->'value' AS value
 FROM completed_workout_sets c JOIN session_sets t ON c.account_id=t.account_id
   AND c.generation=t.generation AND c.session_id=t.session_id AND c.set_id=t.id
 CROSS JOIN LATERAL jsonb_array_elements(
   CASE WHEN jsonb_typeof(t.snapshot#>'{setup,adjustments}')='array'
     THEN t.snapshot#>'{setup,adjustments}' ELSE '[]'::jsonb END) AS a(value);

-- Social identities belong to one generation. Venue leases stay in memory.
CREATE TABLE IF NOT EXISTS presence_people (
  id text PRIMARY KEY, account_id text NOT NULL, generation integer NOT NULL,
  name text NOT NULL, enabled boolean NOT NULL DEFAULT false, last_active timestamptz,
  FOREIGN KEY (account_id,generation) REFERENCES workspaces(account_id,generation),
  UNIQUE(account_id,generation)
);
CREATE TABLE IF NOT EXISTS presence_links (
  owner_id text REFERENCES presence_people(id), viewer_id text REFERENCES presence_people(id),
  PRIMARY KEY(owner_id,viewer_id), CHECK(owner_id<>viewer_id)
);
CREATE TABLE IF NOT EXISTS presence_invites (
  digest text PRIMARY KEY, owner_id text NOT NULL REFERENCES presence_people(id),
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS presence_devices (
  owner_id text REFERENCES presence_people(id), device text, session_id text,
  seen_at timestamptz NOT NULL, PRIMARY KEY(owner_id,device)
);
-- Social records. Authorization and visibility checks belong in the API.
CREATE TABLE IF NOT EXISTS social_preferences (
  person_id text PRIMARY KEY REFERENCES presence_people(id),
  inbox boolean NOT NULL DEFAULT true, venues boolean NOT NULL DEFAULT false,
  counts boolean NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS social_rules (
  owner_id text NOT NULL REFERENCES presence_people(id), peer_id text NOT NULL REFERENCES presence_people(id),
  muted boolean NOT NULL DEFAULT false, blocked boolean NOT NULL DEFAULT false,
  PRIMARY KEY(owner_id,peer_id), CHECK(owner_id<>peer_id)
);
CREATE TABLE IF NOT EXISTS training_partner_choices (
  owner_id text PRIMARY KEY REFERENCES presence_people(id), peer_id text NOT NULL REFERENCES presence_people(id),
  CHECK(owner_id<>peer_id)
);
CREATE TABLE IF NOT EXISTS social_items (
  id text PRIMARY KEY, sender text NOT NULL REFERENCES presence_people(id),
  recipient text NOT NULL REFERENCES presence_people(id), created_at timestamptz NOT NULL DEFAULT now(),
  card jsonb NOT NULL, opened boolean NOT NULL DEFAULT false,
  saved boolean NOT NULL DEFAULT false, hidden boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS social_received ON social_items(recipient,created_at DESC);
CREATE TABLE IF NOT EXISTS social_replies (
  id text PRIMARY KEY, sender text NOT NULL REFERENCES presence_people(id),
  recipient text NOT NULL REFERENCES presence_people(id), created_at timestamptz NOT NULL DEFAULT now(),
  body text NOT NULL, quote jsonb, nonce text NOT NULL,
  opened boolean NOT NULL DEFAULT false, hidden boolean NOT NULL DEFAULT false,
  UNIQUE(sender,nonce)
);
CREATE INDEX IF NOT EXISTS replies_received ON social_replies(recipient,sender,created_at DESC);
CREATE TABLE IF NOT EXISTS social_reports (
  id text PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now(),
  reporter text NOT NULL REFERENCES presence_people(id), subject text NOT NULL REFERENCES presence_people(id),
  item text, reason text, decision text, decided_at timestamptz, reviewer text
);
INSERT INTO schema_migrations(version) VALUES (1) ON CONFLICT DO NOTHING;
COMMIT;
