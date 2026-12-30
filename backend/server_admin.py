"""Read-only, scoped PostgreSQL metrics. Never fetch workout or message contents."""
from accounts import ADMIN_KINDS
from backup_report import protection_status
from database import APIError, StorageUnavailable, now_iso


def allowed(accounts, actor, row):
    # A demo opened by an administrator is still a demo, including on iOS.
    return bool(getattr(accounts, "postgres", False) and actor and row
                and actor["kind"] in ADMIN_KINDS and actor["active"]
                and actor["id"] == row["id"] and row["kind"] == actor["kind"])


# Keep historical generations in the storage figures after a demo reset.
# Completed counts and the last mutation refer to the current generation only.
# Aggregate each source separately to avoid multiplying bytes across joins.
USAGE = """
WITH visible AS MATERIALIZED (
  SELECT id, name, kind, active, generation, last_seen, pending,
         (coalesce(pg_column_size(setup),0)::bigint +
          coalesce(pg_column_size(consent),0) + coalesce(pg_column_size(device_state),0)) AS profile
  FROM workout.accounts WHERE ? OR kind IN ('real','demo')
), training AS (
  SELECT e.account_id, sum(pg_column_size(e.snapshot)) AS bytes,
         count(*) FILTER (WHERE e.generation=a.generation AND e.kind='session'
                          AND e.snapshot->>'status'='completed') AS completed
  FROM workout.entities e JOIN visible a ON a.id=e.account_id GROUP BY e.account_id
), imports AS (
  SELECT i.account_id, sum(pg_column_size(i.snapshot)) AS bytes
  FROM workout.history_imports i JOIN visible a ON a.id=i.account_id GROUP BY i.account_id
), mutations AS (
  SELECT m.account_id, sum(pg_column_size(m.response)) AS bytes,
         max(m.applied_at) FILTER (WHERE m.generation=a.generation) AS last_change
  FROM workout.mutation_log m JOIN visible a ON a.id=m.account_id GROUP BY m.account_id
), activity AS (
  SELECT e.account_id, sum(pg_column_size(e.detail)) AS bytes
  FROM workout.account_events e JOIN visible a ON a.id=e.account_id GROUP BY e.account_id
), people AS (
  SELECT p.id, p.account_id FROM workout.presence_people p JOIN visible a ON a.id=p.account_id
), social AS (
  SELECT p.account_id, sum(s.bytes) AS bytes FROM people p JOIN (
    SELECT person, pg_column_size(document) AS bytes FROM workout.community_preferences
    UNION ALL SELECT owner, pg_column_size(document) FROM workout.community_groups
    UNION ALL SELECT author, pg_column_size(document) FROM workout.community_posts
    UNION ALL SELECT author, pg_column_size(document) FROM workout.community_goals
    UNION ALL SELECT person, pg_column_size(document) FROM workout.community_progress
    UNION ALL SELECT person, pg_column_size(result) FROM workout.community_operations
    UNION ALL SELECT sender, pg_column_size(card) FROM workout.social_items
    UNION ALL SELECT sender, pg_column_size(body) FROM workout.social_replies
  ) s ON p.id=s.person GROUP BY p.account_id
)
SELECT a.id, a.name, a.kind, a.active, a.last_seen, a.pending, m.last_change,
       coalesce(t.completed,0) AS workouts,
       coalesce(t.bytes,0)+coalesce(i.bytes,0) AS training_bytes,
       coalesce(m.bytes,0)+coalesce(e.bytes,0) AS sync_bytes,
       a.profile AS profile_bytes, coalesce(s.bytes,0) AS social_bytes
FROM visible a
LEFT JOIN training t ON t.account_id=a.id
LEFT JOIN imports i ON i.account_id=a.id
LEFT JOIN mutations m ON m.account_id=a.id
LEFT JOIN activity e ON e.account_id=a.id
LEFT JOIN social s ON s.account_id=a.id
ORDER BY a.id
"""


def overview(accounts, actor, row, release):
    if not allowed(accounts, actor, row):
        raise APIError(403, "admin", "Open your administrator profile.")
    owner = actor["kind"] == "owner"
    with accounts.connect() as con:
        con.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
        # Recheck access inside the same snapshot used for all the totals.
        if not con.execute("""SELECT 1 FROM workout.accounts
                WHERE id=? AND kind=? AND active AND token_hash=? AND generation=?""",
                (actor["id"], actor["kind"], actor["token_hash"], row["generation"])).fetchone():
            raise APIError(403, "admin", "Administrator access changed.")
        version = con.execute("SELECT max(version) FROM workout.schema_migrations").fetchone()[0]
        if version != 3:
            raise StorageUnavailable()
        result = {"scope": "owner" if owner else "managed", "schema": version,
                  "release": release, "accounts": list(con.execute(USAGE, (owner,)))}
        if owner:
            result["database_bytes"] = con.execute(
                "SELECT pg_database_size(current_database())").fetchone()[0]
    result.update(protection_status(), checked_at=now_iso())
    return result
