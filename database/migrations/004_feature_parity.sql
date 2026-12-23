ALTER TABLE exercises ADD COLUMN movement_family TEXT;
ALTER TABLE exercises ADD COLUMN muscle_parent_id TEXT;
ALTER TABLE exercises ADD COLUMN disciplines_present INTEGER NOT NULL DEFAULT 0;
ALTER TABLE workout_exercises ADD COLUMN movement_family TEXT;
ALTER TABLE muscle_maps ADD COLUMN anatomy_review_origin TEXT;
ALTER TABLE muscle_maps ADD COLUMN proposal_kind TEXT NOT NULL DEFAULT 'basis_proposal';
CREATE TABLE exercise_disciplines(exercise_id TEXT NOT NULL REFERENCES exercises(exercise_id), position INTEGER NOT NULL, discipline TEXT NOT NULL, role TEXT, PRIMARY KEY(exercise_id,discipline));
CREATE TABLE adaptive_configs(config_key TEXT PRIMARY KEY, algorithm TEXT NOT NULL CHECK(algorithm='rotation-v1'), targets TEXT NOT NULL CHECK(targets IN ('template','recent')));
CREATE TABLE adaptive_sources(config_key TEXT NOT NULL REFERENCES adaptive_configs(config_key), position INTEGER NOT NULL, template_id TEXT NOT NULL, PRIMARY KEY(config_key,position));
CREATE TABLE adaptive_weekdays(config_key TEXT NOT NULL REFERENCES adaptive_configs(config_key), position INTEGER NOT NULL, weekday INTEGER NOT NULL CHECK(weekday BETWEEN 0 AND 6), PRIMARY KEY(config_key,position));
ALTER TABLE templates ADD COLUMN adaptive_config_key TEXT REFERENCES adaptive_configs(config_key);
CREATE TABLE adaptive_history(session_id TEXT PRIMARY KEY REFERENCES sessions(session_id), algorithm TEXT NOT NULL, template_id TEXT NOT NULL, template_name TEXT NOT NULL, source_template_id TEXT NOT NULL, source_name TEXT NOT NULL, generated_at TEXT NOT NULL, planned_date TEXT NOT NULL, config_key TEXT NOT NULL REFERENCES adaptive_configs(config_key), content_id INTEGER NOT NULL REFERENCES workout_contents(content_id));
CREATE TABLE adaptive_reasons(session_id TEXT NOT NULL REFERENCES adaptive_history(session_id), position INTEGER NOT NULL, reason TEXT NOT NULL, PRIMARY KEY(session_id,position));
CREATE TABLE adaptive_history_sessions(session_id TEXT NOT NULL REFERENCES adaptive_history(session_id), position INTEGER NOT NULL, historical_session_id TEXT NOT NULL, PRIMARY KEY(session_id,position));
-- Imported provenance is immutable metadata with a variable source format.
-- Store each typed scalar/container separately; never store a JSON payload.
CREATE TABLE import_provenance(owner_key TEXT NOT NULL, path TEXT NOT NULL, parent_path TEXT, member_name TEXT, position INTEGER NOT NULL, value_type TEXT NOT NULL CHECK(value_type IN ('object','array','string','number','boolean','null')), text_value TEXT, number_value REAL, PRIMARY KEY(owner_key,path));
