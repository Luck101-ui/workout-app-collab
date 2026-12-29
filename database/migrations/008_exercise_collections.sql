-- A collection belongs to this profile. Its positions preserve creation order.
-- Name equivalence (NFKC, whitespace and case) is checked by the shared editor
-- and by native validation before a transaction or backup transfer.
CREATE TABLE exercise_collections (
    collection_id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL REFERENCES users(user_id),
    name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 80),
    position INTEGER NOT NULL CHECK(position >= 0),
    version INTEGER NOT NULL CHECK(version > 0),
    UNIQUE(user_id, position)
);

-- Keep stable library IDs even when an exercise is archived or temporarily
-- unavailable. A foreign key to a mutable exercise row would lose this link.
CREATE TABLE exercise_collection_members (
    collection_id TEXT NOT NULL REFERENCES exercise_collections(collection_id) ON DELETE CASCADE,
    exercise_id TEXT NOT NULL CHECK(length(trim(exercise_id)) > 0),
    position INTEGER NOT NULL CHECK(position >= 0),
    PRIMARY KEY (collection_id, exercise_id),
    UNIQUE (collection_id, position)
);
