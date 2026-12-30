import { kinds } from './database/codec.mjs';

export function destination({url,token}) {
  const link = new URL(url.trim());
  const opener = link.pathname === '/api/open-workout';
  const path = opener ? link.searchParams.get('space') || '/' : link.pathname;
  const match = path.match(/^\/space\/([a-z0-9-]+)\/(\d+)\/?$/);
  if (link.protocol !== 'https:' || link.username || link.password ||
      (link.search && !opener) || (path !== '/' && !match)) {
    throw Error('Use the private HTTPS address or your Workout invitation link.');
  }
  const code = token?.trim() || new URLSearchParams(link.hash.slice(1)).get('access');
  if (!code || /\s/.test(code)) throw Error('Enter your account access code.');
  return {base:link.origin, space:match?.[1] || 'owner', generation:match?.[2] || '1', code};
}

export function verifyAccount(context, target, previous) {
  const account = context?.account;
  if (!context?.sync_id || !account?.active || account.id !== target.space ||
      String(account.generation) !== target.generation || !['owner','real','developer'].includes(account.kind)) {
    throw Error('Check the private account link and update the PostgreSQL server.');
  }
  if (account.kind !== 'owner' && !account.consent) throw Error('Complete setup in your private web link first.');
  if (previous && previous !== context.sync_id) {
    throw Error('This phone already belongs to a different Workout profile.');
  }
}

// New installations and restored backups can have no pending operations at all.
// Queue the latest complete revision once. Keep an offline recovery export and
// all earlier immutable revisions, including any pending edits made pre-link.
export function initialQueue(state, catalogue) {
  if (state.conflict) throw Error('Resolve the current conflict first.');
  const seeds = new Set(catalogue);
  const queued = new Set(state.outbox.map(op=>op.kind+':'+op.entity.id));
  const result = [];
  // Transfer historical sessions before optional library configuration. A
  // conflict in a plan or archived gym must not hold up workout backfill.
  const order = ['exercise','session',...Object.keys(kinds).filter(k=>!['exercise','session'].includes(k))];
  for (const kind of order) {
    const list = kinds[kind];
    const rows = [...state[list]];
    if (kind === 'template') rows.sort((a,b)=>Number(!!a.adaptive)-Number(!!b.adaptive));
    for (const row of rows) {
      if (kind === 'exercise' && seeds.has(row.id) && (row.version ?? 1) <= 1 &&
          !queued.has('exercise:'+row.id)) continue;
      result.push({
        setup_format:1, mapping_format:2, op_id:'initial-'+crypto.randomUUID(),
        kind, base_version:0, entity:structuredClone(row)
      });
    }
  }
  const included = new Set(result.map(item=>item.kind+':'+item.entity.id));
  for (const op of state.outbox) {
    if (!included.has(op.kind+':'+op.entity.id)) {
      throw Error('A queued record needs review. Export a backup before connecting.');
    }
  }
  return result;
}

export async function prepareInitialSync(repo, binding, catalogue) {
  await repo.serial(async()=>{
    const prior = await repo.driver.query("SELECT value FROM native_settings WHERE setting='sync_initialized'");
    if (prior.length) {
      if (prior[0].value !== binding) throw Error('This profile is linked to another account.');
      return;
    }
    const next = structuredClone(repo.state);
    next.outbox = initialQueue(next,catalogue);
    const backup = JSON.stringify({format:'workout-device-backup-v1',exported_at:new Date().toISOString(),...repo.state});
    await repo.persist(next,{settings:{sync_before_link:backup,sync_initialized:binding}});
  });
}

// Operations for an entity are ordered. Never remove later offline edits
// made while this batch was in flight.
export function acknowledge(state, operations, replies) {
  if (replies.length !== operations.length) throw Error('Incomplete server response.');
  for (const [i,op] of operations.entries()) {
    const entity = replies[i]?.entity;
    if (replies[i]?.op_id !== op.op_id || entity?.id !== op.entity.id ||
        !Number.isSafeInteger(entity.version) || entity.version < 1) throw Error('Unexpected sync response.');
    const rows = state[kinds[op.kind]];
    const index = rows.findIndex(row=>row.id===entity.id);
    if (index < 0 || state.outbox[0]?.op_id !== op.op_id) throw Error('Sync queue changed.');
    state.outbox.shift();
    const pending = state.outbox.filter(o=>o.kind===op.kind && o.entity.id===entity.id);
    if (!pending.length) rows[index]=entity;
    else if (entity.version !== pending[0].base_version) {
      // The server may already have the identical workout at another version.
      // Rebase only unsent edits after that identical acknowledged snapshot.
      for (const [j,entry] of pending.entries()) {
        entry.op_id=crypto.randomUUID();
        entry.base_version=entity.version+j;
        entry.entity.version=entry.base_version+1;
      }
      rows[index].version=entity.version+pending.length;
    }
  }
}

export async function uploadInitial(state,request,transaction) {
  const operations=[];
  let size=0;
  for (const op of state.outbox) {
    if (!op.op_id.startsWith('initial-')) break;
    const bytes=new TextEncoder().encode(JSON.stringify(op)).length;
    if (operations.length && (operations.length>=32 || size+bytes>1500000)) break;
    size+=bytes;
    operations.push(op);
  }
  const response=await request('/api/native-import',{method:'POST',headers:{
    'Content-Type':'application/json','X-Workout-Client':'workout-web'
  },body:JSON.stringify({operations,review_duplicates:true})});
  if (!response.results?.length && !response.conflict) throw Error('Missing import results.');
  await transaction(next=>{
    acknowledge(next,operations.slice(0,response.results.length),response.results);
    if (response.conflict) {
      const op=next.outbox[0], conflict=response.conflict;
      const duplicate=conflict.error==='duplicate_candidate' && op?.kind==='session' &&
        conflict.kind==='session' && conflict.id===op.entity.id &&
        conflict.current?.id && conflict.current.id!==op.entity.id;
      if (!op || op.op_id!==conflict.op_id || (!duplicate && conflict.current?.id!==op.entity.id))
        throw Error('Unexpected conflict.');
      next.conflict=conflict;
    } else if (response.results.length!==operations.length) throw Error('Incomplete sync response.');
  });
}
