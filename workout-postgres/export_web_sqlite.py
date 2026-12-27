#!/usr/bin/env python3
"""Export one schema-8 web SQLite database as a new PostgreSQL workspace.

Writes SQL to stdout. Never modifies the source or connects to a server.
Account registry, social data and device-local stores are not included.
"""
import argparse
import json
import re
import sqlite3
import sys
from pathlib import Path

KINDS = {
    "exercise": "exercises", "template": "templates", "session": "sessions",
    "plan": "plans", "phase": "phases", "equipment": "equipment",
    "weekly_plan": "weekly_plans", "gym": "gyms", "bodyweight": "bodyweights",
}
ID = re.compile(r"^[a-z0-9][a-z0-9-]{0,127}$")


def literal(value):
    if not isinstance(value, str) or "\x00" in value:
        raise ValueError("Invalid SQL text")
    return "'" + value.replace("'", "''") + "'"


def document(value):
    parsed = json.loads(value)
    return parsed, literal(json.dumps(parsed, ensure_ascii=False, allow_nan=False)) + "::jsonb"


def export(path, account, name):
    if account == "owner" or not ID.fullmatch(account):
        raise ValueError("Invalid account ID")
    # Only accept a standalone, offline backup. Apple's SQLite may require
    # writable sidecars even for mode=ro on a clean WAL-mode backup.
    path = path.resolve(strict=True)
    for suffix in ("-wal", "-journal"):
        sidecar = Path(str(path) + suffix)
        if sidecar.exists() and sidecar.stat().st_size:
            raise ValueError("Use a standalone SQLite backup, not a live database with a journal")
    con = sqlite3.connect(path.as_uri() + "?mode=ro&immutable=1", uri=True)
    con.row_factory = sqlite3.Row
    try:
        con.execute("PRAGMA query_only=ON")
        con.execute("BEGIN")
        versions = [r[0] for r in con.execute("SELECT version FROM schema_migrations")]
        if sorted(versions) != list(range(1, 9)):
            raise ValueError("Only web SQLite schema 8 is supported")
        if con.execute("PRAGMA quick_check").fetchone()[0] != "ok":
            raise ValueError("SQLite integrity check failed")
        if con.execute("PRAGMA foreign_key_check").fetchone():
            raise ValueError("SQLite foreign key check failed")
        lines = ["\\set ON_ERROR_STOP on", "BEGIN;", "SET LOCAL standard_conforming_strings=on;",
                 "SET LOCAL search_path TO workout,public;",
                 f"INSERT INTO accounts(id,name,kind,active) VALUES({literal(account)},{literal(name)},'real',false);",
                 f"INSERT INTO workspaces(account_id,generation) VALUES({literal(account)},1);"]
        for kind, table in KINDS.items():
            for row in con.execute(f"SELECT id,version,updated_at,snapshot FROM {table} ORDER BY id"):
                obj, payload = document(row["snapshot"])
                if obj.get("id") != row["id"] or obj.get("version") != row["version"]:
                    raise ValueError("Snapshot identity mismatch")
                lines.append("INSERT INTO entities(account_id,generation,kind,id,version,updated_at,snapshot) VALUES("
                             f"{literal(account)},1,{literal(kind)},{literal(row['id'])},"
                             f"{int(row['version'])},{literal(row['updated_at'])},{payload});")
        for row in con.execute("SELECT id,updated_at,snapshot FROM history_imports ORDER BY id"):
            _, payload = document(row["snapshot"])
            lines.append("INSERT INTO history_imports(account_id,generation,id,updated_at,snapshot) VALUES("
                         f"{literal(account)},1,{literal(row['id'])},{literal(row['updated_at'])},{payload});")
        for row in con.execute("SELECT op_id,payload_hash,kind,entity_id,applied_at,response FROM mutation_log ORDER BY op_id"):
            _, payload = document(row["response"])
            lines.append("INSERT INTO mutation_log(account_id,generation,op_id,payload_hash,kind,entity_id,applied_at,response) VALUES("
                         f"{literal(account)},1,{literal(row['op_id'])},{literal(row['payload_hash'])},"
                         f"{literal(row['kind'])},{literal(row['entity_id'])},{literal(row['applied_at'])},{payload});")
        lines.append("COMMIT;")
        return "\n".join(lines) + "\n"
    finally:
        con.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sqlite", type=Path)
    parser.add_argument("--account", required=True, help="New, unused PostgreSQL account ID")
    parser.add_argument("--name", required=True, help="Display name for the new account")
    args = parser.parse_args()
    try:
        result = export(args.sqlite, args.account, args.name)
    except (ValueError, OSError, sqlite3.Error, TypeError, AttributeError) as exc:
        print(f"Export failed: {type(exc).__name__}: {exc}", file=sys.stderr)
        return 1
    sys.stdout.write(result)
    return 0


if __name__ == "__main__":
    sys.exit(main())
