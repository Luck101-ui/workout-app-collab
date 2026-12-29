const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../static/group-proposals.js');
const M = require('../static/mapping.js');
const seeds = require('../seed_exercises.json');
const baseline = require('../attribution/exercise_proposals_v3.json');
const extra = Object.keys(G.supplement.exercises);
const exercise = id => seeds.find(e=>e.id===id);

test('review prompts cover every flagged entry while original evidence stays intact',()=>{
  assert.deepEqual(G.currentProposals,baseline);
  const deferred=[], prompts=[];
  for (const e of seeds) {
    const p=G.proposal(e);
    assert.ok(p,e.id);
    assert.deepEqual(G.evidence(p.reference),p);
    if (!p.roles.length) deferred.push(e.id);
    const check=G.reviewCheck(p);
    if (p.reference.version==='3.0.0' && p.attention) {
      assert.ok(check.text.length>20);
      for(const source of check.sources) assert.match(source.url,/^https:\/\//);
      prompts.push(e.id);
    }
  }
  assert.equal(prompts.length,53);
  assert.deepEqual(deferred.sort(),['ex-aerobics','ex-around-the-world','ex-swimming','ex-tibialis-raise']);
  assert.equal(G.reviewCheck(G.evidence({id:'ex-leg-press',version:'2.1.0'}))?.text,
    G.evidence({id:'ex-leg-press',version:'2.1.0'}).attention);
});

test('fourteen exercise-specific proposals retain separate versions, confidence, credit and identity',()=>{
  assert.equal(extra.length,14);
  let involvement=0;
  for (const id of extra) {
    const e=exercise(id), p=G.proposal(e), draft=M.draft(e);
    assert.equal(e.name,p.name);
    assert.equal(p.reference.version,'3.1.0');
    assert.equal(G.evidence({id,version:'3.0.0'}),null);
    assert.equal(G.proposal({...e,id:'personal'}),null);
    assert.equal(G.proposal({...e,category:'Another'}),null);
    assert.equal(G.proposal({...e,name:'My other movement'}),null);
    assert.equal(G.parent({id:'custom',muscle_parent_id:id}).id,id);
    assert.deepEqual(G.proposal({id:'custom',muscle_parent_id:id}).reference,p.reference);
    assert.equal(p.roles.length>0,true);
    for(const r of p.roles){
      const a=p.assessments[r.target_id];
      assert.ok(a.basis && p.justifications[r.target_id]);
      assert.ok(a.evidence_ids.every(key=>p.sources.some(s=>s.id===key)));
    }
    M.validate(draft);
    assert.deepEqual(M.accountingRows(draft),[]);
    assert.equal(draft.group_status,'proposed');
    assert.equal(draft.anatomy.status,'proposed');
    if (p.roles.every(r=>r.volume==='none')) {
      involvement++;
      assert.ok(draft.roles.every(r=>r.volume==='none'));
      assert.match(G.reviewCheck(p).text,/power work/);
    }
    const accepted=M.change(e,null,draft);
    assert.deepEqual(M.draft(accepted).basis_proposal,p.reference);
    assert.equal(M.proposalUpdate(accepted),null);
    const prior=M.change(e,null,{...draft,roles:[],basis_proposal:undefined});
    assert.deepEqual(M.draft(prior).roles,[]);
    assert.equal(M.proposalUpdate(prior).reference.id,id);
  }
  assert.equal(involvement,6);
  assert.equal(G.evidence({id:'ex-leg-press',version:'3.1.0'}),null);
  assert.equal(G.evidence({id:'__proto__',version:'3.1.0'}),null);
});

test('existing parent guidance remains selected and entry IDs cannot create inheritance loops',()=>{
  const e=exercise('ex-romanian-deadlift-cable');
  const child={...e,muscle_parent_id:'ex-romanian-deadlift'};
  assert.equal(G.proposal(child).inherited_from.id,child.muscle_parent_id);
  assert.equal(G.proposal(child).reference.version,'3.0.0');
  assert.equal(G.parent({...e,muscle_parent_id:'ex-snatch'}),null);
  assert.equal(G.parent({...e,muscle_parent_id:e.id}),null);
  assert.equal(G.proposal({...child,muscle_parent_id:null}).reference.version,'3.1.0');
});
