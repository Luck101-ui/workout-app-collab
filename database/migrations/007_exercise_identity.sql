-- v6 lacked a way to tell an intentional null from an absent suggestion.
-- Retain existing nulls as explicit, including history and queued revisions.
-- The first reference install can safely recognise unchanged supplied entries.
ALTER TABLE exercises ADD COLUMN movement_present INTEGER NOT NULL DEFAULT 0 CHECK(movement_present IN (0,1,2));
-- 2 is a transitional v6 seed candidate. Even these decode as explicit
-- until the matching supplied identity has been verified in this profile.
UPDATE exercises SET movement_present=CASE
  WHEN version_id IS NULL AND version=1 AND updated_at IS NULL AND movement_family IS NULL
       AND archived=0 AND notes='' AND default_setup_id IS NULL AND review_id IS NULL
       AND disciplines_present=0 AND muscle_parent_id IS NULL
       AND NOT EXISTS (SELECT 1 FROM audit_events a WHERE a.entity_kind='exercise' AND a.entity_id=exercises.exercise_id)
       AND NOT EXISTS (SELECT 1 FROM entity_versions v WHERE v.entity_kind='exercise' AND v.entity_id=exercises.exercise_id)
    THEN 2 ELSE 1 END;
ALTER TABLE workout_exercises ADD COLUMN movement_present INTEGER NOT NULL DEFAULT 0 CHECK(movement_present IN (0,1));
UPDATE workout_exercises SET movement_present=1;

-- Versioned package data is independent of the profile's mutable library.
-- No FK to exercises, which also contains snapshots of pending operations.
CREATE TABLE exercise_catalogue_version (
    singleton INTEGER PRIMARY KEY CHECK(singleton=1),
    version INTEGER NOT NULL CHECK(version>0)
);
CREATE TABLE exercise_families (
    family_id TEXT PRIMARY KEY NOT NULL,
    label TEXT NOT NULL
);
CREATE TABLE exercise_implements (
    equipment_id TEXT PRIMARY KEY NOT NULL,
    label TEXT NOT NULL
);
CREATE TABLE exercise_catalogue (
    exercise_id TEXT PRIMARY KEY NOT NULL,
    canonical_name TEXT NOT NULL,
    family_id TEXT NOT NULL REFERENCES exercise_families(family_id),
    equipment_id TEXT NOT NULL REFERENCES exercise_implements(equipment_id),
    category TEXT NOT NULL,
    measurement TEXT NOT NULL
);
CREATE INDEX exercise_family_variants ON exercise_catalogue(family_id, equipment_id);
CREATE TABLE exercise_aliases (
    exercise_id TEXT NOT NULL REFERENCES exercise_catalogue(exercise_id),
    label TEXT NOT NULL,
    lookup_key TEXT NOT NULL,
    scope TEXT NOT NULL CHECK(scope IN ('display','search','historical','import')),
    locale TEXT NOT NULL,
    source TEXT NOT NULL CHECK(scope!='import' OR length(trim(source))>0),
    PRIMARY KEY (exercise_id, scope, locale, source, label)
);
-- The same search term may lead to several variants.
CREATE INDEX exercise_alias_lookup ON exercise_aliases(lookup_key, scope, locale, source);

-- Personal choices survive reference updates and transfer from a newer edition.
-- Only present a choice when its exercise and display alias still match.
CREATE TABLE exercise_display_labels (
    user_id TEXT NOT NULL REFERENCES users(user_id),
    exercise_id TEXT NOT NULL,
    label TEXT NOT NULL,
    PRIMARY KEY (user_id, exercise_id)
);
