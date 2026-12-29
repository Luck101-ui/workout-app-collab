import { emptyState,kinds } from './database/codec.mjs';
import { localAdditions } from './database/exercise-identity.mjs';
import { validateState } from './database/validation.mjs';
// First-transfer import only. Restoring over an active profile needs an explicit
// reconciliation workflow; it must never discard local work or an outbox.
export function prepareBackupImport(current,backup,identity){
  if(!['workout-device-backup-v1','workout-export'].includes(backup?.format))throw Error('Choose a Workout device backup or server export.');
  if(backup.outbox?.length||backup.conflict)throw Error('This backup has unsynchronised edits or a conflict. Resolve them in the original app before transferring.');
  if(current.outbox?.length||current.conflict||Object.keys(current.exercise_display_labels||{}).length||['exercise_collections','sessions','templates','gyms','equipment','plans','phases','weekly_plans','bodyweights'].some(k=>current[k]?.length)||current.nutrition?.entries?.length||current.journal?.checkins?.length||current.journal?.measurements?.length)throw Error('This app already has personal data. Export it first and use a reviewed merge; importing will not overwrite it.');
  const next=emptyState();for(const list of Object.values(kinds)){if(!Array.isArray(backup[list]))throw Error('Backup is missing '+list);next[list]=structuredClone(backup[list]);}
  for(const feature of ['nutrition','journal','history_imports'])if(backup[feature])next[feature]=structuredClone(backup[feature]);
  if(Object.hasOwn(backup,'exercise_display_labels'))next.exercise_display_labels=structuredClone(backup.exercise_display_labels);
  if(Object.hasOwn(backup,'exercise_collections'))next.exercise_collections=structuredClone(backup.exercise_collections);
  validateState(next);
  if(next.exercise_collections?.length===0)delete next.exercise_collections;
  // An older transfer replaces the fresh library after its edition was installed.
  if(identity)next.exercises.push(...localAdditions(identity,next.exercises));
  return next;
}
