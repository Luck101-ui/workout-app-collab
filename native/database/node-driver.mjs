import { DatabaseSync } from 'node:sqlite';

export class NodeDriver {
  constructor(path = ':memory:') {
    this.db = new DatabaseSync(path);
    this.db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
  }
  async query(sql, values = []) { return this.db.prepare(sql).all(...values); }
  async execute(sql) { this.db.exec(sql); }
  async batch(statements) {
    for (const { statement, values = [] } of statements) this.db.prepare(statement).run(...values);
  }
  close() { this.db.close(); }
}
