-- Upgrade the standalone v1 volume in place. The API never searches the
-- unscoped tables for reads. Only the registry and explicit writes use them.
\set ON_ERROR_STOP on
BEGIN;
SELECT pg_advisory_xact_lock(85031702);
SELECT NOT EXISTS (SELECT FROM workout.schema_migrations WHERE version=2) AS install_api \gset
\if :install_api
-- Match the nullable fields supplied by the Python exercise validator.
-- Only built-in seeds are normalized. Never modify existing account data.
UPDATE workout.exercise_catalogue
SET snapshot = '{"default_setup":null,"muscle_roles":null}'::jsonb || snapshot
WHERE NOT (snapshot ?& ARRAY['default_setup','muscle_roles']);
CREATE SCHEMA workout_api;
REVOKE ALL ON SCHEMA workout_api FROM PUBLIC;
GRANT USAGE ON SCHEMA workout_api TO workout_app;
SET LOCAL search_path TO workout_api, pg_catalog;

-- Scope exists only inside a database transaction. Missing scope returns no rows.
CREATE VIEW scoped_entities AS
 SELECT id,kind,version,snapshot,coalesce((snapshot->>'archived')::boolean,false) AS archived
 FROM workout.entities
 WHERE account_id=current_setting('workout.account',true)
   AND generation=nullif(current_setting('workout.generation',true),'')::integer;

CREATE VIEW exercises AS SELECT * FROM scoped_entities WHERE kind='exercise';
CREATE VIEW templates AS SELECT * FROM scoped_entities WHERE kind='template';
CREATE VIEW weekly_plans AS SELECT * FROM scoped_entities WHERE kind='weekly_plan';
CREATE VIEW plans AS SELECT * FROM scoped_entities WHERE kind='plan';
CREATE VIEW phases AS SELECT *,snapshot->>'start_date' AS start_date,snapshot->>'end_date' AS end_date
 FROM scoped_entities WHERE kind='phase';
CREATE VIEW equipment AS SELECT * FROM scoped_entities WHERE kind='equipment';
CREATE VIEW gyms AS SELECT * FROM scoped_entities WHERE kind='gym';
CREATE VIEW bodyweights AS SELECT * FROM scoped_entities WHERE kind='bodyweight';
CREATE VIEW sessions AS SELECT *,snapshot->>'started_at' AS started_at,snapshot->>'status' AS status
 FROM scoped_entities WHERE kind='session';
CREATE VIEW session_exercises AS
 SELECT id,exercise_id,position,session_id,snapshot->>'name' AS name,snapshot->>'measurement' AS measurement
 FROM workout.session_exercises
 WHERE account_id=current_setting('workout.account',true)
   AND generation=nullif(current_setting('workout.generation',true),'')::integer;
CREATE VIEW session_sets AS
 SELECT session_id,exercise_instance_id,position,snapshot->>'type' AS type,
   (snapshot->>'weight')::float8 AS weight,(snapshot->>'reps')::integer AS reps,
   (snapshot->>'duration')::float8 AS duration,(snapshot->>'distance')::float8 AS distance,
   (snapshot->>'completed')::boolean AS completed,snapshot->>'completed_at' AS completed_at,
   snapshot#>>'{effort,scale}' AS effort_scale,(snapshot#>>'{effort,value}')::float8 AS effort_value
 FROM workout.session_sets
 WHERE account_id=current_setting('workout.account',true)
   AND generation=nullif(current_setting('workout.generation',true),'')::integer;
CREATE VIEW mutation_log AS
 SELECT op_id,payload_hash,kind,entity_id,applied_at,response FROM workout.mutation_log
 WHERE account_id=current_setting('workout.account',true)
   AND generation=nullif(current_setting('workout.generation',true),'')::integer;
CREATE VIEW history_imports AS
 SELECT id,updated_at,snapshot FROM workout.history_imports
 WHERE account_id=current_setting('workout.account',true)
   AND generation=nullif(current_setting('workout.generation',true),'')::integer
 WITH LOCAL CHECK OPTION;
GRANT SELECT ON ALL TABLES IN SCHEMA workout_api TO workout_app;
GRANT UPDATE ON history_imports TO workout_app;

-- Expose the same columns used by the private account and sharing services.
-- These simple views are updatable. Their base tables retain the foreign keys.
CREATE VIEW spaces AS
 SELECT id,name,kind,generation,active,token_hash,created_at AS created,setup,consent,
        last_seen,release,pending,device_state FROM workout.accounts;
CREATE VIEW events AS
 SELECT id,account_id AS space,kind,occurred_at AS occurred,received_at AS received,detail
 FROM workout.account_events;
CREATE VIEW audit AS SELECT id,occurred_at AS occurred,action,account_id AS space,actor FROM workout.audit;
CREATE VIEW presence_people AS
 SELECT id,account_id AS space,generation,name,enabled,last_active FROM workout.presence_people;
CREATE VIEW presence_invites AS SELECT digest,owner_id AS owner,expires_at AS expires FROM workout.presence_invites;
CREATE VIEW presence_links AS SELECT owner_id AS owner,viewer_id AS viewer FROM workout.presence_links;
CREATE VIEW presence_devices AS
 SELECT owner_id AS owner,device,session_id AS session,seen_at AS seen FROM workout.presence_devices;
CREATE VIEW social_rules AS SELECT owner_id AS owner,peer_id AS peer,muted,blocked FROM workout.social_rules;
CREATE VIEW social_preferences AS SELECT person_id AS person,inbox,venues,counts FROM workout.social_preferences;
CREATE VIEW training_partner_choices AS SELECT owner_id AS owner,peer_id AS peer FROM workout.training_partner_choices;
ALTER TABLE workout.social_items ADD COLUMN rowid bigint GENERATED ALWAYS AS IDENTITY;
CREATE UNIQUE INDEX social_items_cursor ON workout.social_items(rowid);
CREATE VIEW social_items AS
 SELECT id,sender,recipient,created_at AS created,card,opened,saved,hidden,rowid FROM workout.social_items;
CREATE VIEW social_replies AS
 SELECT id,sender,recipient,created_at AS created,body,quote,nonce,opened,hidden FROM workout.social_replies;
CREATE VIEW social_reports AS
 SELECT id,created_at AS created,reporter,subject,item,reason,decision,decided_at AS decided,reviewer
 FROM workout.social_reports;
CREATE VIEW social_messages AS
 SELECT id,sender,recipient,created,opened,card,saved,NULL::text AS body,NULL::jsonb AS quote
 FROM social_items WHERE NOT hidden
 UNION ALL
 SELECT id,sender,recipient,created,opened,NULL::jsonb,false,body,quote FROM social_replies WHERE NOT hidden;
CREATE FUNCTION json_extract(card jsonb, path text) RETURNS text
 LANGUAGE sql IMMUTABLE STRICT AS $$ SELECT card ->> substr(path,3) $$;
GRANT SELECT,INSERT,UPDATE ON spaces TO workout_app;
GRANT SELECT,INSERT,DELETE ON events TO workout_app;
GRANT INSERT ON audit TO workout_app;
GRANT SELECT,INSERT,UPDATE,DELETE ON presence_people,presence_invites,presence_links,
 presence_devices,social_rules,social_preferences,training_partner_choices,social_items,
 social_replies,social_reports TO workout_app;
GRANT SELECT ON social_messages TO workout_app;
GRANT USAGE ON SEQUENCE workout.social_items_rowid_seq TO workout_app;
CREATE INDEX IF NOT EXISTS events_space ON workout.account_events(account_id,received_at DESC);
INSERT INTO workout.schema_migrations(version) VALUES (2);
\endif
COMMIT;
