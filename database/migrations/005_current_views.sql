-- Reporting views exclude immutable operation revisions to avoid double counting.
DROP VIEW exercise_muscles;
DROP VIEW session_exercises;
DROP VIEW session_sets;
DROP VIEW template_exercises;
DROP VIEW template_sets;
DROP VIEW plan_exercises;
DROP VIEW plan_sets;
DROP VIEW session_set_setups;
CREATE VIEW exercise_muscles AS
SELECT e.exercise_id, e.name AS exercise_name, m.map_kind, t.scope,
       t.target_id, a.name AS target_name, a.target_type, t.role, t.stimulus,
       m.group_status, m.anatomy_status
FROM exercises e
JOIN muscle_maps m ON m.map_id = e.basic_map_id OR m.map_id = e.advanced_map_id
JOIN muscle_map_targets t ON t.map_id = m.map_id
JOIN anatomical_targets a ON a.target_id = t.target_id WHERE e.version_id IS NULL;

CREATE VIEW session_exercises AS
SELECT s.session_id, x.workout_exercise_id, x.original_instance_id,
       x.exercise_id, x.position, COALESCE(x.recorded_name,e.name) AS name,
       COALESCE(x.recorded_body_part,e.body_part) AS body_part,
       COALESCE(x.recorded_category,e.category) AS category,
       COALESCE(x.recorded_measurement,e.measurement) AS measurement,
       x.notes, x.rest_seconds, x.superset_id, x.setup_id,
       x.basic_map_id,x.advanced_map_id
FROM sessions s JOIN workout_exercises x ON x.content_id=s.content_id
JOIN exercises e ON e.exercise_id=x.exercise_id WHERE s.version_id IS NULL;

CREATE VIEW session_sets AS
SELECT x.session_id, x.exercise_id, x.name AS exercise_name, w.*
FROM session_exercises x JOIN workout_sets w ON w.workout_exercise_id=x.workout_exercise_id;

CREATE VIEW template_exercises AS
SELECT t.template_id, x.*, COALESCE(x.recorded_name,e.name) AS exercise_name
FROM templates t JOIN workout_exercises x ON x.content_id=t.content_id
JOIN exercises e ON e.exercise_id=x.exercise_id WHERE t.version_id IS NULL;

CREATE VIEW template_sets AS
SELECT x.template_id, x.exercise_id, x.exercise_name, w.*
FROM template_exercises x
JOIN workout_sets w ON w.workout_exercise_id=x.workout_exercise_id;

CREATE VIEW plan_exercises AS
SELECT p.plan_id, x.*, COALESCE(x.recorded_name,e.name) AS exercise_name
FROM plans p JOIN workout_exercises x ON x.content_id=p.content_id
JOIN exercises e ON e.exercise_id=x.exercise_id WHERE p.version_id IS NULL;

CREATE VIEW plan_sets AS
SELECT x.plan_id, x.exercise_id, x.exercise_name, w.*
FROM plan_exercises x
JOIN workout_sets w ON w.workout_exercise_id=x.workout_exercise_id;

CREATE VIEW session_set_setups AS
SELECT s.session_id,s.original_set_id AS set_id,s.workout_set_id,s.setup_id,
       e.equipment_id,e.recorded_equipment_name,e.confirmed,e.execution_style,e.mapping_policy
FROM session_sets s JOIN equipment_setups e ON e.setup_id=s.setup_id;
