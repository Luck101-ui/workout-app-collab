"""PostgreSQL adapter for the private Workout HTTP API.

SQLite stays available for the original development server and offline clients.
Each request uses fresh connections. Transaction-local settings select exactly
one account generation; the account registry has a separate query surface.
"""
from contextlib import contextmanager
from datetime import datetime, timezone
import re
import secrets
import threading

import psycopg
from psycopg.types.json import Jsonb

import device_sessions
from accounts import Accounts
from database import APIError, Database, SCHEMA_VERSION, StorageUnavailable, encode, now_iso


class Row(dict):
    """Support the shared repository's named and positional column access."""
    def __getitem__(self, key):
        if isinstance(key, int):
            return tuple(self.values())[key]
        return super().__getitem__(key)


def rows(cursor):
    columns = [field.name for field in (cursor.description or ())]
    # Preserve JSON text on the existing wire contract, including setup, card
    # and device preferences. A quoted message ID is a scalar string.
    json_fields = {field.name for field in (cursor.description or ())
                   if field.type_code == 3802 and field.name != "quote"}
    def build(values):
        row = Row(zip(columns, values))
        for name, value in row.items():
            if value is None:
                continue
            if name in json_fields:
                row[name] = encode(value)
            elif isinstance(value, datetime):
                if name in {"expires", "seen", "last_active", "decided", "published"} or (
                        name == "created" and "token_hash" not in columns):
                    row[name] = value.timestamp()
                else:
                    row[name] = value.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
        return row
    return build


class Queries:
    """Bind parameters for the shared, static qmark and named queries."""
    def __init__(self, connection):
        self.connection = connection

    def execute(self, statement, params=()):
        # The registry passes social timestamps as UNIX seconds. Workout
        # measurements are bound inside JSON, never as floating point params.
        def bind(value):
            return datetime.fromtimestamp(value, timezone.utc) if isinstance(value, float) else value

        if isinstance(params, dict):
            query = re.sub(r"(?<!:):([a-zA-Z_]\w*)", r"%(\1)s", statement)
            values = {key: bind(value) for key, value in params.items()}
        else:
            query = statement.replace("?", "%s")
            values = tuple(bind(value) for value in params)
        return self.connection.execute(query, values)


@contextmanager
def connection():
    # libpq takes credentials from PG* variables. Do not log a DSN or a query.
    try:
        with psycopg.connect(connect_timeout=5, row_factory=rows,
                options="-c search_path=workout_api,pg_catalog -c timezone=UTC "
                        "-c lock_timeout=10000 -c statement_timeout=60000") as conn:
            yield Queries(conn)
    except (psycopg.OperationalError, psycopg.errors.LockNotAvailable) as exc:
        raise StorageUnavailable() from exc
    except psycopg.errors.UniqueViolation as exc:
        raise APIError(409, "conflict", "This record already exists. Refresh before retrying.") from exc
    except (psycopg.DataError, psycopg.IntegrityError) as exc:
        raise APIError(400, "validation", "Invalid record or relationship.") from exc


class PostgresDatabase(Database):
    postgres = True

    def __init__(self, account_id, generation, *, admin_read=False):
        self.admin_read = admin_read
        self.scope = (account_id, generation)

    @contextmanager
    def transaction(self, write=False):
        with connection() as con:
            if not write:
                con.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
            # Serialize mutations and history imports per account. A contender
            # reads the winner's committed op_id and version after the lock.
            # Admin listings and inspections include suspended profiles.
            row = con.execute("SELECT generation,active FROM workout.accounts WHERE id=?" +
                              (" FOR UPDATE" if write else ""), (self.scope[0],)).fetchone()
            if (not row or row[0] != self.scope[1] or (not row["active"] and not self.admin_read)
                    or (write and self.admin_read)):
                raise APIError(409, "generation", "This workspace is inactive or was reset.")
            con.execute("SELECT set_config('workout.account',?,true),"
                        "set_config('workout.generation',?,true)", (self.scope[0], str(self.scope[1])))
            yield con

    def health(self):
        with self.transaction() as con:
            version = con.execute("SELECT max(version) FROM workout.schema_migrations").fetchone()[0]
            if version != 4 or not con.execute("SELECT 1 FROM exercises LIMIT 1").fetchone():
                raise StorageUnavailable()
            return {"ok": True, "storage": "postgresql", "storage_version": version,
                    "schema_version": SCHEMA_VERSION}

    def _write(self, con, kind, entity):
        con.execute("""INSERT INTO workout.entities
            (account_id,generation,kind,id,version,updated_at,snapshot)
            VALUES(?,?,?,?,?,?,?) ON CONFLICT(account_id,generation,kind,id)
            DO UPDATE SET version=excluded.version,updated_at=excluded.updated_at,snapshot=excluded.snapshot""",
            (*self.scope, kind, entity["id"], entity["version"], entity["updated_at"], Jsonb(entity)))

    def _record_mutation(self, con, values):
        con.execute("""INSERT INTO workout.mutation_log
            (account_id,generation,op_id,payload_hash,kind,entity_id,applied_at,response)
            VALUES(?,?,?,?,?,?,?,?)""", (*self.scope, *values))

    def save_import(self, con, batch_id, stamp, snapshot):
        con.execute("""INSERT INTO workout.history_imports(account_id,generation,id,updated_at,snapshot)
            VALUES(?,?,?,?,?) ON CONFLICT(account_id,generation,id)
            DO UPDATE SET updated_at=excluded.updated_at,snapshot=excluded.snapshot""",
            (*self.scope, batch_id, stamp, snapshot))


class PostgresAccounts(Accounts):
    postgres = True

    def __init__(self):
        self.lock = threading.RLock()
        self.owner_db = PostgresDatabase("owner", 1)
        with self.connect() as con:
            version = con.execute("SELECT max(version) FROM workout.schema_migrations").fetchone()[0]
            if version != 4:
                raise RuntimeError("Run the PostgreSQL setup script before starting Workout.")
            # No default password. Only the local setup command can issue a code.
            created = con.execute("""INSERT INTO workout.accounts(id,name,kind)
                VALUES('owner','My profile','owner') ON CONFLICT(id) DO NOTHING RETURNING id""").fetchone()
            if created:
                self._workspace(con, "owner", 1)
            elif not con.execute("SELECT 1 FROM spaces WHERE id='owner' AND kind='owner' AND active AND generation=1").fetchone():
                raise RuntimeError("Unexpected owner account. Check the database before continuing.")

    @contextmanager
    def connect(self):
        with connection() as con:
            yield con

    def lookup_access(self, token, pairing):
        if token.startswith((device_sessions.SESSION, device_sessions.PAIR)):
            return device_sessions.resolve(self, token, pairing)
        return super().lookup_access(token, pairing)

    def sync_id(self, row):
        with self.connect() as con:
            found = con.execute("SELECT sync_id::text FROM workout.workspaces WHERE account_id=? AND generation=?",
                                (row["id"],row["generation"])).fetchone()
            if not found:
                raise APIError(409,"generation","Reopen the current profile.")
            return found[0]

    def context(self, actor, row):
        result = super().context(actor,row)
        if actor["id"] == row["id"] and row["kind"] != "demo":
            result["sync_id"] = self.sync_id(row)
            result["device_sessions"] = True
            result["community"] = row["kind"]=="owner" or bool(row["consent"])
            with self.connect() as con:
                # An upgraded profile may not yet have all new catalogue rows.
                result["catalogue_ids"] = [r[0] for r in con.execute("""
                    SELECT e.id FROM workout.entities e
                    JOIN workout.exercise_catalogue c ON c.id=e.id
                    WHERE e.account_id=? AND e.generation=? AND e.kind='exercise'""",
                    (row["id"],row["generation"]))]
        return result

    def issue_initial_code(self):
        with self.connect() as con:
            token = secrets.token_urlsafe(32)
            row = con.execute("""UPDATE spaces SET token_hash=? WHERE id='owner'
                               AND token_hash IS NULL RETURNING id""", (self.digest(token),)).fetchone()
            if row:
                con.execute("INSERT INTO audit(occurred,action,space,actor) VALUES(?,?,?,?)",
                            (now_iso(), "initial-owner-access", "owner", "owner"))
                return token

    @staticmethod
    def _workspace(con, account_id, generation):
        con.execute("INSERT INTO workout.workspaces(account_id,generation) VALUES(?,?)", (account_id,generation))
        con.execute("SELECT workout.seed_workspace(?,?)", (account_id,generation))

    def _insert(self, con, id, name, kind):
        token = super()._insert(con, id, name, kind)
        self._workspace(con, id, 1)
        return token

    def database(self, row, *, admin_read=False):
        return PostgresDatabase(row["id"], row["generation"], admin_read=admin_read)

    def admin(self,actor,payload):
        if any(str(payload.get(k,'')).startswith('social-') for k in ('id','source')):
            raise APIError(403,'bridge','Manage this profile in the private Workout app.')
        result=super().admin(actor,payload)
        if payload.get('action')=='list':
            result['accounts']=[row for row in result['accounts'] if not row['id'].startswith('social-')]
        return result

    def reset_demo(self, id):
        with self.connect() as con:
            row = con.execute("""UPDATE spaces SET generation=generation+1,setup=NULL,consent=NULL,
                last_seen=NULL,release=NULL,pending=NULL,device_state=NULL WHERE id=? AND kind='demo'
                RETURNING generation""", (id,)).fetchone()
            self._workspace(con, id, row[0])

    def copy_demo(self, con, source, target):
        # Replace only the just-created demo's seed in this transaction.
        con.execute("DELETE FROM workout.entities WHERE account_id=? AND generation=1", (target,))
        con.execute("SELECT id FROM spaces WHERE id=? FOR UPDATE", (source["id"],))
        for table, columns in (
            ("entities", "kind,id,version,updated_at,snapshot"),
            ("history_imports", "id,updated_at,snapshot"),
            ("mutation_log", "op_id,payload_hash,kind,entity_id,applied_at,response"),
        ):
            con.execute(f"""INSERT INTO workout.{table}(account_id,generation,{columns})
                SELECT ?,1,{columns} FROM workout.{table} WHERE account_id=? AND generation=?""",
                (target,source["id"],source["generation"]))
