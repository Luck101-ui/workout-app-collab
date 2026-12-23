-- Completed Workout App recordings; stable source IDs, separate from Toggl.
CREATE TABLE workout_time_sessions (
 workout_id TEXT PRIMARY KEY,
 name TEXT NOT NULL,
 started_at_utc INTEGER NOT NULL,
 ended_at_utc INTEGER NOT NULL,
 source_version INTEGER NOT NULL CHECK(source_version>0),
 source_updated_at TEXT NOT NULL,
 CHECK(ended_at_utc>=started_at_utc)
);
CREATE INDEX workout_time_interval ON workout_time_sessions(started_at_utc,ended_at_utc);
-- Raw recorded duration, clipped at collection and split at Perth midnight.
-- Shared interval accounting removes overlaps before contributing to coverage.
CREATE VIEW daily_workout_time AS
WITH RECURSIVE slices(workout_id,name,start_s,end_s) AS (
 SELECT workout_id,name,max(started_at_utc,unixepoch((SELECT value FROM settings WHERE key='go_live_utc'))),ended_at_utc
 FROM workout_time_sessions
 WHERE ended_at_utc>max(started_at_utc,unixepoch((SELECT value FROM settings WHERE key='go_live_utc')))
 UNION ALL
 SELECT workout_id,name,((start_s+28800)/86400+1)*86400-28800,end_s
 FROM slices WHERE ((start_s+28800)/86400+1)*86400-28800<end_s
)
SELECT workout_id,name,date(start_s,'unixepoch','+8 hours') AS date,
 min(end_s,((start_s+28800)/86400+1)*86400-28800)-start_s AS duration_seconds FROM slices;
