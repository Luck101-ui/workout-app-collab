import test from 'node:test';
import assert from 'node:assert/strict';
import { NativeDriver } from '../database/capacitor-driver.mjs';
import { prepareBackupImport } from '../import-backup.mjs';
import { emptyState } from '../database/codec.mjs';
test('iOS SQLite column metadata is removed and batches include parameter arrays',async()=>{
  let captured;const bridge={query:async()=>({values:[{ios_columns:['version']},{version:4}]}),executeSet:async options=>{captured=options;}};
  const driver=new NativeDriver(bridge,'test');assert.deepEqual(await driver.query('SELECT version'),[{version:4}]);await driver.batch([{statement:'DELETE FROM temporary_rows'}]);assert.deepEqual(captured.set[0].values,[]);assert.equal(captured.transaction,false);
});
test('first-transfer import refuses existing or unsynced personal data',()=>{
  const backup={...emptyState(),format:'workout-device-backup-v1'};assert.equal(prepareBackupImport(emptyState(),backup).sessions.length,0);
  assert.throws(()=>prepareBackupImport({...emptyState(),sessions:[{}]},backup),/already has personal data/);
  assert.throws(()=>prepareBackupImport(emptyState(),{...backup,outbox:[{}]}),/unsynchronised/);
});
