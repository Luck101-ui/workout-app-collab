-- Base relacional SQLite. Ejecutar sobre una base vacía.
-- Todas las relaciones son columnas SQL; no hay documentos JSON.
PRAGMA foreign_keys = ON;
BEGIN;

-- 1. Usuarios y catálogos
CREATE TABLE users (
    user_id TEXT PRIMARY KEY NOT NULL,
    display_name TEXT NOT NULL,
    email TEXT UNIQUE
);
CREATE TABLE body_parts (
    body_part TEXT PRIMARY KEY NOT NULL
);
CREATE TABLE exercise_categories (
    category TEXT PRIMARY KEY NOT NULL
);
CREATE TABLE measurement_types (
    measurement TEXT PRIMARY KEY NOT NULL
);
CREATE TABLE anatomical_targets (
    target_id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    target_type TEXT NOT NULL CHECK(target_type IN ('legacy','muscle-group','muscle','region','collection'))
);
CREATE TABLE muscle_roles (
    role TEXT PRIMARY KEY NOT NULL
);
CREATE TABLE stimulus_types (
    stimulus TEXT PRIMARY KEY NOT NULL
);

-- 2. Mapas musculares. Un mapa puede incluir grupos y regiones.
-- Los mapas actuales del catálogo son independientes por ejercicio.
-- Los mapas históricos deben conservarse: crear uno nuevo para registrar cambios.
CREATE TABLE muscle_maps (
    map_id INTEGER PRIMARY KEY,
    map_kind TEXT NOT NULL CHECK(map_kind IN ('basic','advanced')),
    source TEXT,
    catalogue_id TEXT,
    catalogue_version TEXT,
    proposal_id TEXT,
    proposal_version TEXT,
    group_status TEXT,
    mapping_version INTEGER,
    reviewed_at TEXT,
    anatomy_status TEXT,
    anatomy_schema_version INTEGER,
    anatomy_assumptions TEXT,
    anatomy_proposal_id TEXT,
    anatomy_basis_version TEXT,
    anatomy_proposal_version TEXT,
    anatomy_reviewed_at TEXT,
    resolution_groups TEXT,
    resolution_anatomy TEXT,
    resolution_equipment_id TEXT REFERENCES equipment(equipment_id)
);
CREATE TABLE muscle_map_targets (
    map_id INTEGER NOT NULL REFERENCES muscle_maps(map_id) ON DELETE CASCADE,
    scope TEXT NOT NULL CHECK(scope IN ('basic','group','anatomy')),
    target_id TEXT NOT NULL REFERENCES anatomical_targets(target_id),
    role TEXT NOT NULL REFERENCES muscle_roles(role),
    stimulus TEXT REFERENCES stimulus_types(stimulus),
    PRIMARY KEY (map_id, scope, target_id, role)
);
CREATE TABLE muscle_map_emphasis (
    emphasis_id INTEGER PRIMARY KEY,
    map_id INTEGER NOT NULL REFERENCES muscle_maps(map_id) ON DELETE CASCADE,
    target_id TEXT NOT NULL REFERENCES anatomical_targets(target_id),
    level TEXT,
    confidence TEXT,
    note TEXT
);
CREATE TABLE emphasis_comparisons (
    emphasis_id INTEGER NOT NULL REFERENCES muscle_map_emphasis(emphasis_id) ON DELETE CASCADE,
    relative_target_id TEXT NOT NULL REFERENCES anatomical_targets(target_id),
    PRIMARY KEY(emphasis_id, relative_target_id)
);
CREATE TABLE emphasis_evidence (
    emphasis_id INTEGER NOT NULL REFERENCES muscle_map_emphasis(emphasis_id) ON DELETE CASCADE,
    evidence_id TEXT NOT NULL,
    PRIMARY KEY(emphasis_id, evidence_id)
);
CREATE TABLE muscle_map_resolution_adjustments (
    map_id INTEGER NOT NULL REFERENCES muscle_maps(map_id) ON DELETE CASCADE,
    adjustment_id TEXT NOT NULL,
    unit TEXT NOT NULL,
    numeric_value REAL,
    text_value TEXT,
    CHECK(numeric_value IS NULL OR text_value IS NULL),
    PRIMARY KEY(map_id,adjustment_id)
);
CREATE TABLE mapping_reviews (
    review_id INTEGER PRIMARY KEY,
    status TEXT,
    updated_at TEXT,
    draft_map_id INTEGER REFERENCES muscle_maps(map_id)
);

-- 3. Gimnasios, máquinas y ajustes concretos
CREATE TABLE gyms (
    gym_id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL REFERENCES users(user_id),
    name TEXT NOT NULL,
    notes TEXT,
    archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1)),
    version INTEGER CHECK(version > 0),
    updated_at TEXT
);
CREATE TABLE equipment (
    equipment_id TEXT PRIMARY KEY NOT NULL,
    gym_id TEXT NOT NULL REFERENCES gyms(gym_id),
    name TEXT NOT NULL,
    label TEXT,
    notes TEXT,
    archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1)),
    version INTEGER CHECK(version > 0),
    updated_at TEXT
);
CREATE TABLE equipment_adjustments (
    equipment_id TEXT NOT NULL REFERENCES equipment(equipment_id),
    adjustment_id TEXT NOT NULL,
    label TEXT NOT NULL,
    unit TEXT NOT NULL,
    PRIMARY KEY (equipment_id, adjustment_id)
);
CREATE TABLE equipment_setups (
    setup_id INTEGER PRIMARY KEY,
    equipment_id TEXT NOT NULL REFERENCES equipment(equipment_id),
    recorded_equipment_name TEXT NOT NULL,
    confirmed INTEGER NOT NULL CHECK(confirmed IN (0,1)),
    execution_style TEXT,
    mapping_policy TEXT
);
-- Etiqueta/unidad registrados históricamente, no necesariamente los actuales.
CREATE TABLE setup_adjustments (
    setup_id INTEGER NOT NULL REFERENCES equipment_setups(setup_id) ON DELETE CASCADE,
    adjustment_id TEXT NOT NULL,
    recorded_label TEXT NOT NULL,
    recorded_unit TEXT NOT NULL,
    numeric_value REAL,
    text_value TEXT,
    CHECK(numeric_value IS NULL OR text_value IS NULL),
    PRIMARY KEY (setup_id, adjustment_id)
);

-- 4. Ejercicios
CREATE TABLE exercises (
    exercise_id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    body_part TEXT NOT NULL REFERENCES body_parts(body_part),
    category TEXT NOT NULL REFERENCES exercise_categories(category),
    measurement TEXT NOT NULL REFERENCES measurement_types(measurement),
    notes TEXT,
    archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1)),
    version INTEGER CHECK(version > 0),
    updated_at TEXT,
    basic_map_id INTEGER REFERENCES muscle_maps(map_id),
    advanced_map_id INTEGER REFERENCES muscle_maps(map_id),
    default_setup_id INTEGER REFERENCES equipment_setups(setup_id),
    review_id INTEGER REFERENCES mapping_reviews(review_id)
);
CREATE TABLE exercise_setup_mappings (
    exercise_setup_mapping_id INTEGER PRIMARY KEY,
    exercise_id TEXT NOT NULL REFERENCES exercises(exercise_id),
    setup_id INTEGER NOT NULL REFERENCES equipment_setups(setup_id),
    map_id INTEGER REFERENCES muscle_maps(map_id),
    review_id INTEGER REFERENCES mapping_reviews(review_id)
);
CREATE TABLE exercise_mapping_history (
    event_id TEXT PRIMARY KEY NOT NULL,
    exercise_id TEXT NOT NULL REFERENCES exercises(exercise_id),
    action TEXT NOT NULL,
    occurred_at TEXT,
    setup_id INTEGER REFERENCES equipment_setups(setup_id),
    previous_map_id INTEGER REFERENCES muscle_maps(map_id),
    previous_review_id INTEGER REFERENCES mapping_reviews(review_id)
);

-- 5. Fases y planificación
-- Se conservan revisiones históricas de fases en la misma tabla.
CREATE TABLE phases (
    phase_id INTEGER PRIMARY KEY,
    original_id TEXT NOT NULL,
    user_id TEXT NOT NULL REFERENCES users(user_id),
    name TEXT NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    notes TEXT,
    archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1)),
    version INTEGER CHECK(version > 0),
    updated_at TEXT,
    is_historical INTEGER NOT NULL DEFAULT 0 CHECK(is_historical IN (0,1)),
    CHECK(end_date >= start_date)
);
CREATE UNIQUE INDEX phases_current_id ON phases(original_id) WHERE is_historical=0;
CREATE TABLE phase_muscle_rules (
    phase_id INTEGER NOT NULL REFERENCES phases(phase_id) ON DELETE CASCADE,
    target_id TEXT NOT NULL REFERENCES anatomical_targets(target_id),
    effort_enabled INTEGER CHECK(effort_enabled IN (0,1)),
    effort_min REAL,
    effort_max REAL,
    effort_scale TEXT,
    frequency_enabled INTEGER CHECK(frequency_enabled IN (0,1)),
    frequency INTEGER,
    spacing_enabled INTEGER CHECK(spacing_enabled IN (0,1)),
    spacing_hours INTEGER,
    volume_enabled INTEGER CHECK(volume_enabled IN (0,1)),
    volume_min INTEGER,
    volume_max INTEGER,
    PRIMARY KEY (phase_id,target_id)
);

-- 6. Contenido de entrenamientos: un mismo modelo para rutinas,
-- planes y sesiones, sin duplicar el esquema de ejercicios y series.
CREATE TABLE workout_contents (
    content_id INTEGER PRIMARY KEY,
    content_kind TEXT NOT NULL CHECK(content_kind IN ('template','session','plan','weekly_template_history','session_plan_history'))
);
CREATE TABLE templates (
    template_id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL REFERENCES users(user_id),
    content_id INTEGER NOT NULL UNIQUE REFERENCES workout_contents(content_id),
    name TEXT NOT NULL,
    folder TEXT,
    notes TEXT,
    pinned INTEGER NOT NULL DEFAULT 0 CHECK(pinned IN (0,1)),
    archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1)),
    deleted INTEGER NOT NULL DEFAULT 0 CHECK(deleted IN (0,1)),
    version INTEGER CHECK(version > 0),
    updated_at TEXT
);
CREATE TABLE plans (
    plan_id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL REFERENCES users(user_id),
    content_id INTEGER NOT NULL UNIQUE REFERENCES workout_contents(content_id),
    name TEXT NOT NULL,
    date TEXT NOT NULL,
    time TEXT,
    utc_offset_minutes INTEGER,
    notes TEXT,
    archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1)),
    version INTEGER CHECK(version > 0),
    updated_at TEXT,
    UNIQUE(user_id,date)
);
CREATE TABLE sessions (
    session_id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL REFERENCES users(user_id),
    content_id INTEGER NOT NULL UNIQUE REFERENCES workout_contents(content_id),
    template_id TEXT REFERENCES templates(template_id),
    source_plan_id TEXT REFERENCES plans(plan_id),
    name TEXT NOT NULL,
    started_at TEXT NOT NULL,
    ended_at TEXT,
    status TEXT NOT NULL,
    notes TEXT,
    version INTEGER CHECK(version > 0),
    updated_at TEXT
);
CREATE TABLE weekly_plans (
    weekly_plan_id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL REFERENCES users(user_id),
    phase_id INTEGER REFERENCES phases(phase_id),
    name TEXT NOT NULL,
    week_start TEXT,
    notes TEXT,
    pinned INTEGER NOT NULL DEFAULT 0 CHECK(pinned IN (0,1)),
    archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1)),
    deleted INTEGER NOT NULL DEFAULT 0 CHECK(deleted IN (0,1)),
    version INTEGER CHECK(version > 0),
    updated_at TEXT
);
-- La rutina en un plan semanal podía diferir de su versión actual.
CREATE TABLE weekly_plan_slots (
    weekly_plan_id TEXT NOT NULL REFERENCES weekly_plans(weekly_plan_id) ON DELETE CASCADE,
    slot_id TEXT NOT NULL,
    weekday INTEGER NOT NULL CHECK(weekday BETWEEN 0 AND 7),
    position INTEGER NOT NULL,
    template_id TEXT REFERENCES templates(template_id),
    historical_content_id INTEGER UNIQUE REFERENCES workout_contents(content_id),
    recorded_template_name TEXT,
    recorded_folder TEXT,
    recorded_notes TEXT,
    recorded_pinned INTEGER CHECK(recorded_pinned IN (0,1)),
    recorded_archived INTEGER CHECK(recorded_archived IN (0,1)),
    recorded_deleted INTEGER CHECK(recorded_deleted IN (0,1)),
    PRIMARY KEY (weekly_plan_id,slot_id)
);
CREATE TABLE session_plan_history (
    session_id TEXT PRIMARY KEY NOT NULL REFERENCES sessions(session_id) ON DELETE CASCADE,
    content_id INTEGER NOT NULL UNIQUE REFERENCES workout_contents(content_id),
    original_plan_id TEXT REFERENCES plans(plan_id),
    phase_id INTEGER REFERENCES phases(phase_id),
    recorded_name TEXT NOT NULL,
    recorded_date TEXT NOT NULL,
    recorded_time TEXT,
    utc_offset_minutes INTEGER,
    notes TEXT,
    archived INTEGER CHECK(archived IN (0,1))
);
CREATE TABLE workout_exercises (
    workout_exercise_id INTEGER PRIMARY KEY,
    content_id INTEGER NOT NULL REFERENCES workout_contents(content_id) ON DELETE CASCADE,
    original_instance_id TEXT NOT NULL,
    exercise_id TEXT NOT NULL REFERENCES exercises(exercise_id),
    position INTEGER NOT NULL CHECK(position >= 0),
    notes TEXT,
    rest_seconds INTEGER,
    superset_id TEXT,
    -- Valores registrados en ese momento, para evitar reescribir el historial al editar el catálogo.
    recorded_name TEXT,
    recorded_body_part TEXT REFERENCES body_parts(body_part),
    recorded_category TEXT REFERENCES exercise_categories(category),
    recorded_measurement TEXT REFERENCES measurement_types(measurement),
    basic_map_id INTEGER REFERENCES muscle_maps(map_id),
    advanced_map_id INTEGER REFERENCES muscle_maps(map_id),
    setup_id INTEGER REFERENCES equipment_setups(setup_id),
    UNIQUE(content_id, original_instance_id),
    UNIQUE(content_id, position)
);
CREATE TABLE workout_sets (
    workout_set_id INTEGER PRIMARY KEY,
    workout_exercise_id INTEGER NOT NULL REFERENCES workout_exercises(workout_exercise_id) ON DELETE CASCADE,
    original_set_id TEXT NOT NULL,
    position INTEGER NOT NULL CHECK(position >= 0),
    type TEXT NOT NULL,
    weight REAL,
    reps INTEGER,
    duration REAL,
    distance REAL,
    completed INTEGER NOT NULL DEFAULT 0 CHECK(completed IN (0,1)),
    completed_at TEXT,
    effort_scale TEXT,
    effort_value REAL,
    target_effort_scale TEXT,
    target_effort_value REAL,
    target_reps_min INTEGER,
    target_reps_max INTEGER,
    tempo TEXT,
    focus_control TEXT,
    focus_range TEXT,
    focus_pulses INTEGER CHECK(focus_pulses IN (0,1)),
    focus_note TEXT,
    setup_id INTEGER REFERENCES equipment_setups(setup_id),
    advanced_map_id INTEGER REFERENCES muscle_maps(map_id),
    UNIQUE (workout_exercise_id, original_set_id),
    UNIQUE (workout_exercise_id, position)
);

-- 7. Progreso
CREATE TABLE bodyweights (
    bodyweight_id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL REFERENCES users(user_id),
    name TEXT NOT NULL,
    date TEXT NOT NULL,
    weight_kg REAL NOT NULL CHECK(weight_kg > 0 AND weight_kg <= 1000),
    notes TEXT,
    archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1)),
    version INTEGER CHECK(version > 0),
    updated_at TEXT,
    UNIQUE(user_id,date)
);
CREATE INDEX workout_exercises_catalog ON workout_exercises(exercise_id);
CREATE INDEX sessions_user_date ON sessions(user_id,started_at);
CREATE INDEX muscle_map_target_lookup ON muscle_map_targets(target_id);

-- Vistas de lectura para usar SELECT y JOIN sin navegar todas las relaciones.
CREATE VIEW exercise_muscles AS
SELECT e.exercise_id, e.name AS exercise_name, m.map_kind, t.scope,
       t.target_id, a.name AS target_name, a.target_type, t.role, t.stimulus,
       m.group_status, m.anatomy_status
FROM exercises e
JOIN muscle_maps m ON m.map_id = e.basic_map_id OR m.map_id = e.advanced_map_id
JOIN muscle_map_targets t ON t.map_id = m.map_id
JOIN anatomical_targets a ON a.target_id = t.target_id;

CREATE VIEW session_exercises AS
SELECT s.session_id, x.workout_exercise_id, x.original_instance_id,
       x.exercise_id, x.position, COALESCE(x.recorded_name,e.name) AS name,
       COALESCE(x.recorded_body_part,e.body_part) AS body_part,
       COALESCE(x.recorded_category,e.category) AS category,
       COALESCE(x.recorded_measurement,e.measurement) AS measurement,
       x.notes, x.rest_seconds, x.superset_id, x.setup_id,
       x.basic_map_id,x.advanced_map_id
FROM sessions s JOIN workout_exercises x ON x.content_id=s.content_id
JOIN exercises e ON e.exercise_id=x.exercise_id;

CREATE VIEW session_sets AS
SELECT x.session_id, x.exercise_id, x.name AS exercise_name, w.*
FROM session_exercises x JOIN workout_sets w ON w.workout_exercise_id=x.workout_exercise_id;

CREATE VIEW template_exercises AS
SELECT t.template_id, x.*, COALESCE(x.recorded_name,e.name) AS exercise_name
FROM templates t JOIN workout_exercises x ON x.content_id=t.content_id
JOIN exercises e ON e.exercise_id=x.exercise_id;

CREATE VIEW template_sets AS
SELECT x.template_id, x.exercise_id, x.exercise_name, w.*
FROM template_exercises x
JOIN workout_sets w ON w.workout_exercise_id=x.workout_exercise_id;

CREATE VIEW plan_exercises AS
SELECT p.plan_id, x.*, COALESCE(x.recorded_name,e.name) AS exercise_name
FROM plans p JOIN workout_exercises x ON x.content_id=p.content_id
JOIN exercises e ON e.exercise_id=x.exercise_id;

CREATE VIEW plan_sets AS
SELECT x.plan_id, x.exercise_id, x.exercise_name, w.*
FROM plan_exercises x
JOIN workout_sets w ON w.workout_exercise_id=x.workout_exercise_id;

CREATE VIEW session_set_setups AS
SELECT s.session_id,s.original_set_id AS set_id,s.workout_set_id,s.setup_id,
       e.equipment_id,e.recorded_equipment_name,e.confirmed,e.execution_style,e.mapping_policy
FROM session_sets s JOIN equipment_setups e ON e.setup_id=s.setup_id;

COMMIT;
