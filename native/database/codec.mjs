import { encodeProvenance, decodeProvenance } from './provenance.mjs';
/* Explicit relational mapping for the existing UI contract. No JSON-valued columns. */
export const kinds = { exercise: 'exercises', gym: 'gyms', equipment: 'equipment', phase: 'phases', template: 'templates', plan: 'plans', session: 'sessions', weekly_plan: 'weekly_plans', bodyweight: 'bodyweights' };
const fields = (input, names) => Object.fromEntries(names.split(' ').filter(Boolean).map(k => [k, input?.[k] ?? null]));
// An explicit null suppresses the default. Omission permits a suggestion.
const encodeMovement = e => ({movement_family:e.movement_family??null,movement_present:Number(e.movement_family!==undefined)});
const decodeMovement = r => r.movement_present===0 && r.movement_family==null ? {} : {movement_family:r.movement_family??null};
// The reviewed seed uses legacy:upper_back with a human-readable name.
// Older local writes can also use the legacy.upper_back identifier.
const basicKey = target => /^legacy[:.]([a-z_]+)$/.exec(target.target_id)?.[1] ?? target.name;
const common = 'name notes version updated_at';
const bool = value => value == null ? null : Number(!!value);
const textValue = value => typeof value === 'number' ? { numeric_value: value, text_value: null } : { numeric_value: null, text_value: value ?? null };
const scalar = row => row.numeric_value ?? row.text_value;
export const emptyState = () => ({ ...Object.fromEntries(Object.values(kinds).map(k => [k, []])), nutrition: { schema_version: 1, entries: [], targets: {}, snapshots: [] }, journal: { schema_version: 1, checkins: [], measurements: [] }, history_imports: [], outbox: [], conflict: null, recovery: [], initialized: true });

export class Encoder {
  constructor({ userId, identifiers = [], references = {} }) {
    this.userId = userId; this.rows = {}; this.references = references;
    this.ids = new Map(identifiers.map(r => [r.namespace + '\0' + r.natural_key, r.local_id]));
    this.next = new Map();
    for (const r of identifiers) this.next.set(r.namespace, Math.max(this.next.get(r.namespace) || 0, r.local_id));
    for (const table of ['body_parts', 'exercise_categories', 'measurement_types', 'anatomical_targets', 'muscle_roles', 'stimulus_types']) {
      for (const row of references[table] || []) this.add(table, row);
    }
  }
  add(table, row) {
    for (const [key, value] of Object.entries(row)) {
      if (value !== null && typeof value === 'object') throw Error(`Non-scalar value for ${table}.${key}`);
      if (typeof value === 'number' && !Number.isFinite(value)) throw Error(`Non-finite value for ${table}.${key}`);
    }
    (this.rows[table] ||= []).push(row); return row;
  }
  ref(table, key, value, extra = {}) {
    if (value == null) return;
    if (!(this.rows[table] || []).some(r => r[key] === value)) this.add(table, { [key]: value, ...extra });
  }
  id(namespace, naturalKey) {
    const key = namespace + '\0' + naturalKey;
    if (!this.ids.has(key)) { const id = (this.next.get(namespace) || 0) + 1; this.next.set(namespace, id); this.ids.set(key, id); }
    return this.ids.get(key);
  }
  target(id, name, type) {
    this.ref('anatomical_targets', 'target_id', id, { name: name || id.split('.').at(-1).replaceAll('_', ' '), target_type: type || (id.startsWith('muscle-group.') ? 'muscle-group' : id.startsWith('muscle.') ? 'muscle' : id.startsWith('region.') ? 'region' : 'legacy') });
    return id;
  }
  basic(value, key) {
    if (!Array.isArray(value)) return null;
    const id = this.id('muscle_maps', key);
    this.add('muscle_maps', { map_id: id, map_kind: 'basic' });
    for (const r of value) {
      const candidates = (this.rows.anatomical_targets || []).filter(x => x.target_type === 'legacy' && basicKey(x) === r.muscle);
      const existing = candidates.length < 2 ? candidates[0] : candidates.find(x =>
        this.references.muscle_map_targets?.some(t => t.map_id===id && t.scope==='basic' && t.target_id===x.target_id)) || candidates[0];
      const target = this.target(existing?.target_id || 'legacy.' + r.muscle, r.muscle, 'legacy');
      this.ref('muscle_roles', 'role', r.role);
      this.add('muscle_map_targets', { map_id: id, scope: 'basic', target_id: target, role: r.role, stimulus: null });
    }
    return id;
  }
  mapping(value, key) {
    if (!value) return null;
    const id = this.id('muscle_maps', key), a = value.anatomy, resolution = value.setup_resolution;
    let setupKey = null;
    if (resolution?.setup_key && resolution.setup_key !== 'default') {
      setupKey = JSON.parse(resolution.setup_key); // API transport only; expanded into rows below.
      if (!Array.isArray(setupKey) || typeof setupKey[0] !== 'string') throw Error('Invalid equipment resolution key');
    }
    this.add('muscle_maps', {
      map_id: id, map_kind: 'advanced', anatomy_review_origin: a?.review_origin ?? null, proposal_kind: value.proposal ? 'proposal' : 'basis_proposal', ...fields(value, 'source catalogue_id catalogue_version group_status mapping_version reviewed_at'),
      proposal_id: value.basis_proposal?.id ?? null, proposal_version: value.basis_proposal?.version ?? null, original_proposal_id:value.proposal?.id??null, original_proposal_version:value.proposal?.version??null,
      anatomy_review_map_id:value.anatomy_review?this.mapping({anatomy:value.anatomy_review.draft},key+':deferred-anatomy'):null, anatomy_review_updated_at:value.anatomy_review?.updated_at??null,
      anatomy_status: a?.status ?? null, anatomy_schema_version: a?.schema_version ?? null,
      anatomy_assumptions: typeof a?.assumptions === 'string' ? a.assumptions : null,
      anatomy_proposal_id: a?.basis_proposal?.id ?? null, anatomy_basis_version: a?.basis_proposal?.version ?? null,
      anatomy_proposal_version: a?.proposal_version ?? null, anatomy_reviewed_at: a?.reviewed_at ?? null,
      resolution_groups: resolution?.groups ?? null, resolution_anatomy: resolution?.anatomy ?? null,
      resolution_equipment_id:setupKey?.[0]==='execution-only'?null:setupKey?.[0]??null,resolution_context_only:Number(setupKey?.[0]==='execution-only'), resolution_execution_style: setupKey?.[2]?.[1] ?? null, resolution_execution_label:setupKey?.[2]?.[2]??null, resolution_execution_has_label:Number((setupKey?.[2]?.length||0)>2),
      has_anatomy: Number(!!a), assumptions_are_list: Number(Array.isArray(a?.assumptions))
    });
    for (const [scope, rows] of [['group', value.roles], ['anatomy', a?.roles]]) for (const r of rows || []) {
      this.ref('muscle_roles', 'role', r.role); this.ref('stimulus_types', 'stimulus', r.volume);
      this.add('muscle_map_targets', { map_id: id, scope, target_id: this.target(r.target_id), role: r.role, stimulus: r.volume ?? null });
    }
    if (Array.isArray(a?.assumptions)) a.assumptions.forEach((assumption, position) => this.add('muscle_map_assumptions', { map_id: id, position, assumption }));
    for (const [position, e] of (a?.emphasis || []).entries()) {
      const emphasis = this.id('muscle_map_emphasis', key + ':' + position);
      this.add('muscle_map_emphasis', { emphasis_id: emphasis, map_id: id, target_id: this.target(e.target_id), ...fields(e, 'level confidence note') });
      for (const t of e.relative_to || []) this.add('emphasis_comparisons', { emphasis_id: emphasis, relative_target_id: this.target(t) });
      for (const evidence_id of e.evidence_ids || []) this.add('emphasis_evidence', { emphasis_id: emphasis, evidence_id });
    }
    for (const [adjustment_id, unit, value] of setupKey?.[1] || []) this.add('muscle_map_resolution_adjustments', { map_id: id, adjustment_id, unit, ...textValue(value) });
    return id;
  }
  review(value, key) {
    if (!value) return null;
    const id = this.id('mapping_reviews', key);
    this.add('mapping_reviews', { review_id: id, ...fields(value, 'status updated_at'), draft_map_id: this.mapping(value.draft, key + ':draft') });
    return id;
  }
  setup(value, key) {
    if (!value) return null;
    const id = this.id('equipment_setups', key);
    this.add('equipment_setups', { setup_id: id, equipment_id: value.equipment_id==='execution-only'?null:value.equipment_id, context_only:value.equipment_id==='execution-only'?1:bool(value.context_only), execution_label:value.execution?.label??null, recorded_equipment_name: value.equipment_name, confirmed: Number(!!value.confirmed), execution_style: value.execution?.style ?? null, mapping_policy: value.mapping_policy ?? null });
    for (const a of value.adjustments || []) this.add('setup_adjustments', { setup_id: id, adjustment_id: a.id, recorded_label: a.label, recorded_unit: a.unit, ...textValue(a.value) });
    return id;
  }
  content(value, kind, key) {
    const id = this.id('workout_contents', key);
    this.add('workout_contents', { content_id: id, content_kind: kind });
    for (const [position, x] of (value.exercises || []).entries()) {
      const xkey = key + ':' + x.id, xid = this.id('workout_exercises', xkey);
      for (const [table, field] of [['body_parts', 'body_part'], ['exercise_categories', 'category'], ['measurement_types', 'measurement']]) this.ref(table, field, x[field]);
      this.add('workout_exercises', { workout_exercise_id: xid, content_id: id, original_instance_id: x.id, exercise_id: x.exercise_id, position,
        ...fields(x, 'notes rest_seconds superset_id'), ...encodeMovement(x), recorded_name: x.name ?? null, recorded_body_part: x.body_part ?? null, recorded_category: x.category ?? null, recorded_measurement: x.measurement ?? null,
        basic_map_id: this.basic(x.muscle_roles, xkey + ':basic'), advanced_map_id: this.mapping(x.muscle_attribution, xkey + ':advanced'), setup_id: this.setup(x.setup, xkey + ':setup') });
      this.provenance(x.import_source, xkey);
      for (const [position, s] of (x.sets || []).entries()) {
        const skey = xkey + ':' + s.id; this.provenance(s.import_source, skey);
        this.add('workout_sets', { workout_set_id: this.id('workout_sets', skey), workout_exercise_id: xid, original_set_id: s.id, position,
          ...fields(s, 'type weight reps duration distance completed_at tempo'), completed: Number(!!s.completed),
          effort_scale: s.effort?.scale ?? null, effort_value: s.effort?.value ?? null, effort_status: s.effort?.status ?? null,
          target_effort_scale: s.target_effort?.scale ?? null, target_effort_value: s.target_effort?.value ?? null,
          target_reps_min: s.target_reps?.min ?? null, target_reps_max: s.target_reps?.max ?? null,
          focus_control: s.execution_focus?.control ?? null, focus_range: s.execution_focus?.range ?? null, focus_pulses: bool(s.execution_focus?.pulses), focus_note: s.execution_focus?.note ?? null,
          setup_id: this.setup(s.setup, skey + ':setup'), advanced_map_id: this.mapping(s.muscle_attribution, skey + ':advanced') });
      }
    }
    return id;
  }
  phase(value, key, historical = false, versionId = null) {
    if (!value) return null;
    this.provenance(value.import_source,key);
    const id = this.id('phases', key);
    this.add('phases', { phase_id: id, original_id: value.id, user_id: this.userId, ...fields(value, common + ' start_date end_date'), archived: Number(!!value.archived), is_historical: Number(historical), version_id: versionId });
    for (const [target, rule] of Object.entries(value.rules || {})) {
      const existing = (this.rows.anatomical_targets || []).find(x => x.target_type === 'legacy' && x.name === target);
      const row = { phase_id: id, target_id: this.target(existing?.target_id || 'legacy.' + target, target, 'legacy'), ...fields(rule, 'effort_min effort_max effort_scale frequency spacing_hours volume_min volume_max') };
      for (const f of ['effort_enabled', 'frequency_enabled', 'spacing_enabled', 'volume_enabled']) row[f] = bool(rule[f]);
      this.add('phase_muscle_rules', row);
    }
    return id;
  }
  provenance(value,key) { if(value!==undefined)encodeProvenance(key,value,row=>this.add('import_provenance',row)); }
  adaptive(value,key) {
    if(!value)return null;
    this.add('adaptive_configs',{config_key:key,...fields(value,'algorithm targets')});
    value.source_template_ids.forEach((template_id,position)=>this.add('adaptive_sources',{config_key:key,position,template_id}));
    value.weekdays.forEach((weekday,position)=>this.add('adaptive_weekdays',{config_key:key,position,weekday}));return key;
  }
  entity(kind, e, versionId = null) {
    const key = versionId ? 'revision:' + versionId : kind + ':' + e.id;
    if(kind!=='phase')this.provenance(e.import_source,key);
    const storageId = versionId ? 'revision:' + versionId : e.id;
    const row = { ...fields(e, common), archived: Number(!!e.archived), version_id: versionId };
    if (!['exercise','equipment'].includes(kind)) row.user_id = this.userId;
    if (kind === 'exercise') {
      for (const [table, field] of [['body_parts','body_part'],['exercise_categories','category'],['measurement_types','measurement']]) this.ref(table, field, e[field]);
      this.add('exercises', { ...row, exercise_id: storageId, ...fields(e, 'body_part category measurement muscle_parent_id'), ...encodeMovement(e), disciplines_present: e.disciplines===undefined?0:e.disciplines===null?1:2, basic_map_id: this.basic(e.muscle_roles, key + ':basic'), advanced_map_id: this.mapping(e.muscle_attribution, key + ':advanced'), default_setup_id: this.setup(e.default_setup, key + ':default'), review_id: this.review(e.mapping_review, key + ':review') });
      for(const [position,discipline]of(e.disciplines||[]).entries())this.add('exercise_disciplines',{exercise_id:storageId,position,discipline,role:e.discipline_roles?.[discipline]??null});
      for (const [i, m] of (e.setup_mappings || []).entries()) this.add('exercise_setup_mappings', { exercise_setup_mapping_id: this.id('exercise_setup_mappings', key + ':' + i), exercise_id: storageId, setup_id: this.setup(m.setup, key + ':setup:' + i), map_id: this.mapping(m.muscle_attribution, key + ':setup-map:' + i), review_id: this.review(m.mapping_review, key + ':setup-review:' + i) });
      for (const h of e.mapping_history || []) this.add('exercise_mapping_history', { event_id: versionId ? versionId + ':' + h.id : h.id, exercise_id: storageId, action: h.action, occurred_at: h.at ?? null, setup_id: this.setup(h.setup, key + ':history-setup:' + h.id), previous_map_id: this.mapping(h.before?.muscle_attribution, key + ':history-map:' + h.id), previous_review_id: this.review(h.before?.mapping_review, key + ':history-review:' + h.id), original_event_id: h.id });
    } else if (kind === 'gym') this.add('gyms', { ...row, gym_id: storageId });
    else if (kind === 'equipment') {
      this.add('equipment', { ...row, equipment_id: storageId, gym_id: e.gym_id, label: e.label ?? null });
      for (const a of e.adjustments || []) this.add('equipment_adjustments', { equipment_id: storageId, adjustment_id: a.id, label: a.label, unit: a.unit });
    } else if (kind === 'phase') this.phase(e, key, false, versionId);
    else if (['template','plan','session'].includes(kind)) {
      const content_id = this.content(e, kind, key);
      if (kind === 'template') this.add('templates', { ...row, template_id: storageId, content_id, adaptive_config_key:this.adaptive(e.adaptive,key+':adaptive'), folder: e.folder ?? '', pinned: Number(!!e.pinned), deleted: Number(!!e.deleted) });
      if (kind === 'plan') this.add('plans', { ...row, plan_id: storageId, content_id, ...fields(e, 'date time utc_offset_minutes') });
      if (kind === 'session') {
        delete row.archived;
        this.add('sessions', { ...row, session_id: storageId, content_id, ...fields(e, 'template_id source_plan_id started_at ended_at status') });
        if(e.adaptive_snapshot){const a=e.adaptive_snapshot;this.add('adaptive_history',{session_id:storageId,...fields(a,'algorithm template_id template_name source_template_id source_name generated_at planned_date'),config_key:this.adaptive(a.config,key+':adaptive'),content_id:this.content(a,'template',key+':adaptive-content')});
          (a.reasons||[]).forEach((reason,position)=>this.add('adaptive_reasons',{session_id:storageId,position,reason}));
          (a.history_session_ids||[]).forEach((historical_session_id,position)=>this.add('adaptive_history_sessions',{session_id:storageId,position,historical_session_id}));}
        if (e.plan_snapshot?.plan) {
          const p = e.plan_snapshot.plan,w=e.plan_snapshot.weekly_plan;this.provenance(p.import_source,key+':plan');
          this.add('session_plan_history', { session_id: storageId, content_id: this.content(p, 'session_plan_history', key + ':plan'), original_plan_id: p.id ?? null, recorded_version:p.version??null,recorded_updated_at:p.updated_at??null,weekly_plan_id:w?.id??null,weekly_plan_name:w?.name??null,weekly_plan_weekday:w?.weekday??null,weekly_plan_template_id:w?.template_id??null,
            phase_id: this.phase(e.plan_snapshot.phase, key + ':phase', true), recorded_name: p.name, recorded_date: p.date, recorded_time: p.time ?? null, utc_offset_minutes: p.utc_offset_minutes ?? null, notes: p.notes ?? '', archived: bool(p.archived) });
        }
      }
    } else if (kind === 'weekly_plan') {
      this.add('weekly_plans', { ...row, weekly_plan_id: storageId, phase_id: e.phase_id ? this.id('phases', 'phase:' + e.phase_id) : null, week_start: e.week_start ?? null, pinned: Number(!!e.pinned), deleted: Number(!!e.deleted) });
      for (const [position, s] of (e.slots || []).entries()) {
        const t = s.template;this.provenance(t?.import_source,key+':slot:'+s.id);
        this.add('weekly_plan_slots', { weekly_plan_id: storageId, slot_id: s.id, position, weekday: s.weekday, template_id: s.template_id ?? null,
          historical_content_id: t ? this.content(t, 'weekly_template_history', key + ':slot:' + s.id) : null,
          recorded_template_name: t?.name ?? null, recorded_version:t?.version??null,recorded_updated_at:t?.updated_at??null, recorded_folder: t?.folder ?? null, recorded_notes: t?.notes ?? null,
          recorded_pinned: bool(t?.pinned), recorded_archived: bool(t?.archived), recorded_deleted: bool(t?.deleted) });
      }
    } else if (kind === 'bodyweight') this.add('bodyweights', { ...row, bodyweight_id: storageId, ...fields(e, 'date weight_kg') });
    else throw Error('Unsupported entity kind: ' + kind);
  }
  encode(state, revisions = []) {
    for (const [kind, list] of Object.entries(kinds)) for (const entity of state[list] || []) this.entity(kind, entity);
    for (const revision of revisions) { this.add('entity_versions', fields(revision, 'version_id user_id entity_kind entity_id created_at')); this.entity(revision.entity_kind, revision.entity, revision.version_id); }
    for(const [exercise_id,label] of Object.entries(state.exercise_display_labels||[]))
      this.add('exercise_display_labels',{user_id:this.userId,exercise_id,label});
    for(const [position,collection] of (state.exercise_collections||[]).entries()){
      const {id:collection_id,name,version,exercise_ids}=collection;
      this.add('exercise_collections',{collection_id,user_id:this.userId,name,version,position});
      for(const [index,exercise_id] of exercise_ids.entries())
        this.add('exercise_collection_members',{collection_id,exercise_id,position:index});
    }
    this.provenance(state.history_imports||[], 'history-imports');
    const n = state.nutrition || {}, j = state.journal || {};
    for (const e of n.entries || []) this.add('nutrition_entries', { entry_id: e.id, user_id: this.userId, ...fields(e, 'date name calories protein carbs fat source version created_at updated_at'), calories_estimated: Number(!!e.calories_estimated) });
    for (const [nutrient, amount] of Object.entries(n.targets || {})) this.add('nutrition_targets', { user_id: this.userId, nutrient, amount });
    for (const s of n.snapshots || []) this.add('nutrition_provider_totals', { user_id: this.userId, ...fields(s, 'provider_id provider_name date captured_at'), ...fields(s.totals, 'calories protein carbs fat') });
    for (const e of j.checkins || []) this.add('journal_checkins', { checkin_id: e.id, user_id: this.userId, ...fields(e, 'date note energy sleep soreness version updated_at') });
    for (const e of j.measurements || []) this.add('body_measurements', { measurement_id: e.id, user_id: this.userId, ...fields(e, 'date note site cm version updated_at') });
    this.rows.native_identifiers = [...this.ids].map(([key, local_id]) => { const [namespace, natural_key] = key.split('\0'); return { namespace, natural_key, local_id }; });
    return this.rows;
  }
}

export class Decoder {
  constructor(rows) { this.rows = rows; }
  all(table, key, value) { return (this.rows[table] || []).filter(r => key === undefined || r[key] === value); }
  one(table, key, value) { return this.all(table, key, value)[0]; }
  targetName(id) { return this.one('anatomical_targets', 'target_id', id)?.name || id; }
  basicMuscle(id) { const target=this.one('anatomical_targets','target_id',id); return target ? basicKey(target) : id; }
  basic(id) { return id == null ? null : this.all('muscle_map_targets', 'map_id', id).filter(r => r.scope === 'basic').map(r => ({ muscle: this.basicMuscle(r.target_id), role: r.role })); }
  mapping(id) {
    const m = this.one('muscle_maps', 'map_id', id); if (!m) return null;
    const roles = scope => this.all('muscle_map_targets', 'map_id', id).filter(r => r.scope === scope).map(r => ({ target_id: r.target_id, role: r.role, volume: r.stimulus }));
    const value = { ...fields(m, 'source catalogue_id catalogue_version'), roles: roles('group') };
    for (const f of ['group_status','mapping_version','reviewed_at']) if (m[f] != null) value[f] = m[f];
    if (m.proposal_id) value.basis_proposal = { id: m.proposal_id, version: m.proposal_version };
    if(m.original_proposal_id)value.proposal={id:m.original_proposal_id,version:m.original_proposal_version};
    if(m.anatomy_review_map_id)value.anatomy_review={draft:this.mapping(m.anatomy_review_map_id)?.anatomy,updated_at:m.anatomy_review_updated_at};
    if (m.has_anatomy || m.anatomy_status || m.anatomy_schema_version || roles('anatomy').length) {
      const a = { status: m.anatomy_status, schema_version: m.anatomy_schema_version, assumptions: m.assumptions_are_list ? this.all('muscle_map_assumptions','map_id',id).sort((a,b)=>a.position-b.position).map(r=>r.assumption) : m.anatomy_assumptions, roles: roles('anatomy'), emphasis: [] };
      if (m.anatomy_review_origin) a.review_origin=m.anatomy_review_origin;
      if (m.anatomy_proposal_id) a.basis_proposal = { id: m.anatomy_proposal_id, version: m.anatomy_basis_version };
      if (m.anatomy_proposal_version) a.proposal_version = m.anatomy_proposal_version;
      if (m.anatomy_reviewed_at) a.reviewed_at = m.anatomy_reviewed_at;
      a.emphasis = this.all('muscle_map_emphasis','map_id',id).map(e => ({ ...fields(e,'target_id level confidence note'), relative_to: this.all('emphasis_comparisons','emphasis_id',e.emphasis_id).map(r=>r.relative_target_id), evidence_ids: this.all('emphasis_evidence','emphasis_id',e.emphasis_id).map(r=>r.evidence_id) }));
      value.anatomy = a;
    }
    if (m.resolution_groups != null || m.resolution_anatomy != null || m.resolution_equipment_id || m.resolution_context_only) {
      const key = m.resolution_equipment_id||m.resolution_context_only ? [m.resolution_context_only?'execution-only':m.resolution_equipment_id, this.all('muscle_map_resolution_adjustments','map_id',id).map(r=>[r.adjustment_id,r.unit,scalar(r)]).sort((a,b)=>a[0].localeCompare(b[0]))] : null;
      if (key && m.resolution_execution_style) key.push(['execution', m.resolution_execution_style,...(m.resolution_execution_has_label?[m.resolution_execution_label]:[])]);
      value.setup_resolution = { groups: m.resolution_groups, anatomy: m.resolution_anatomy, setup_key: key ? JSON.stringify(key) : 'default' };
    }
    return value;
  }
  review(id) { const r = this.one('mapping_reviews','review_id',id); return r ? { ...fields(r,'status updated_at'), draft: this.mapping(r.draft_map_id) } : null; }
  setup(id) {
    const r = this.one('equipment_setups','setup_id',id); if (!r) return null;
    return { equipment_id: r.context_only?'execution-only':r.equipment_id,...(r.context_only==null?{}:{context_only:!!r.context_only}), equipment_name: r.recorded_equipment_name, confirmed: !!r.confirmed, execution: r.execution_style ? { style: r.execution_style,...(r.execution_label==null?{}:{label:r.execution_label}) } : null, mapping_policy: r.mapping_policy,
      adjustments: this.all('setup_adjustments','setup_id',id).map(a=>({ id:a.adjustment_id,label:a.recorded_label,unit:a.recorded_unit,value:scalar(a) })) };
  }
  provenance(key){const value=decodeProvenance(this.rows.import_provenance||[],key);return value===undefined?{}:{import_source:value};}
  naturalKey(namespace,id){return this.one('native_identifiers','namespace',namespace)&&this.all('native_identifiers','namespace',namespace).find(r=>r.local_id===id)?.natural_key;}
  adaptive(key){const r=this.one('adaptive_configs','config_key',key);return r?{...fields(r,'algorithm targets'),source_template_ids:this.all('adaptive_sources','config_key',key).sort((a,b)=>a.position-b.position).map(r=>r.template_id),weekdays:this.all('adaptive_weekdays','config_key',key).sort((a,b)=>a.position-b.position).map(r=>r.weekday)}:null;}
  content(id) {
    return this.all('workout_exercises','content_id',id).sort((a,b)=>a.position-b.position).map(x => {
      const e = this.one('exercises','exercise_id',x.exercise_id) || {};
      return { id:x.original_instance_id,exercise_id:x.exercise_id,...fields(x,'notes rest_seconds superset_id'),...decodeMovement(x),...this.provenance(this.naturalKey('workout_exercises',x.workout_exercise_id)),name:x.recorded_name??e.name,body_part:x.recorded_body_part??e.body_part,category:x.recorded_category??e.category,measurement:x.recorded_measurement??e.measurement,
        muscle_roles:this.basic(x.basic_map_id),muscle_attribution:this.mapping(x.advanced_map_id),setup:this.setup(x.setup_id),
        sets:this.all('workout_sets','workout_exercise_id',x.workout_exercise_id).sort((a,b)=>a.position-b.position).map(s=>({id:s.original_set_id,...this.provenance(this.naturalKey('workout_sets',s.workout_set_id)),...fields(s,'type weight reps duration distance completed_at tempo'),completed:!!s.completed,
          effort:s.effort_scale||s.effort_status?{...(s.effort_scale?{scale:s.effort_scale,value:s.effort_value}:{}),...(s.effort_status?{status:s.effort_status}:{})}:null,
          target_effort:s.target_effort_scale?{scale:s.target_effort_scale,value:s.target_effort_value}:null,target_reps:s.target_reps_min!=null||s.target_reps_max!=null?{min:s.target_reps_min,max:s.target_reps_max}:null,
          execution_focus:s.focus_control!=null||s.focus_range!=null||s.focus_pulses!=null||s.focus_note!=null?{control:s.focus_control,range:s.focus_range,pulses:!!s.focus_pulses,note:s.focus_note}:null,
          setup:this.setup(s.setup_id),muscle_attribution:this.mapping(s.advanced_map_id)})) };
    });
  }
  phase(id) {
    const r=this.one('phases','phase_id',id);if(!r)return null;
    return {id:r.original_id,...this.provenance(this.naturalKey('phases',id)),...fields(r,common+' start_date end_date'),archived:!!r.archived,rules:Object.fromEntries(this.all('phase_muscle_rules','phase_id',id).map(x=>[this.targetName(x.target_id),{...fields(x,'effort_min effort_max effort_scale frequency spacing_hours volume_min volume_max'),...Object.fromEntries(['effort_enabled','frequency_enabled','spacing_enabled','volume_enabled'].map(f=>[f,!!x[f]]))}]))};
  }
  entity(kind,r) {
    if(kind==='phase')return {...this.phase(r.phase_id),...this.provenance(r.version_id?'revision:'+r.version_id:'phase:'+r.original_id)};
    const primary=kind+'_id',original=r.version_id?this.one('entity_versions','version_id',r.version_id)?.entity_id:r[primary];
    const e={id:original,...this.provenance(r.version_id?'revision:'+r.version_id:kind+':'+original),...fields(r,common),archived:!!r.archived};
    if(kind==='exercise')Object.assign(e,fields(r,'body_part category measurement muscle_parent_id'),decodeMovement(r),{muscle_roles:this.basic(r.basic_map_id),muscle_attribution:this.mapping(r.advanced_map_id),default_setup:this.setup(r.default_setup_id),mapping_review:this.review(r.review_id),
      setup_mappings:this.all('exercise_setup_mappings','exercise_id',r.exercise_id).map(m=>({setup:this.setup(m.setup_id),muscle_attribution:this.mapping(m.map_id),mapping_review:this.review(m.review_id)})),
      mapping_history:this.all('exercise_mapping_history','exercise_id',r.exercise_id).map(h=>({id:h.original_event_id||h.event_id,action:h.action,at:h.occurred_at,setup:this.setup(h.setup_id),before:{muscle_attribution:this.mapping(h.previous_map_id),mapping_review:this.review(h.previous_review_id)}}))});
    if(kind==='exercise'&&r.disciplines_present){const ds=this.all('exercise_disciplines','exercise_id',r.exercise_id).sort((a,b)=>a.position-b.position);e.disciplines=r.disciplines_present===1?null:ds.map(d=>d.discipline);e.discipline_roles=r.disciplines_present===1?null:Object.fromEntries(ds.filter(d=>d.role!==null).map(d=>[d.discipline,d.role]));}
    if(kind==='equipment')Object.assign(e,fields(r,'gym_id label'),{adjustments:this.all('equipment_adjustments','equipment_id',r.equipment_id).map(a=>({id:a.adjustment_id,...fields(a,'label unit')}))});
    if(['template','plan','session'].includes(kind))e.exercises=this.content(r.content_id);
    if(kind==='template')Object.assign(e,{adaptive:this.adaptive(r.adaptive_config_key),folder:r.folder,pinned:!!r.pinned,deleted:!!r.deleted});
    if(kind==='plan')Object.assign(e,fields(r,'date time utc_offset_minutes'));
    if(kind==='session'){
      delete e.archived;Object.assign(e,fields(r,'template_id source_plan_id started_at ended_at status'));
      const a=this.one('adaptive_history','session_id',r.session_id);if(a)e.adaptive_snapshot={...fields(a,'algorithm template_id template_name source_template_id source_name generated_at planned_date'),config:this.adaptive(a.config_key),reasons:this.all('adaptive_reasons','session_id',r.session_id).sort((a,b)=>a.position-b.position).map(r=>r.reason),history_session_ids:this.all('adaptive_history_sessions','session_id',r.session_id).sort((a,b)=>a.position-b.position).map(r=>r.historical_session_id),exercises:this.content(a.content_id)};
      const h=this.one('session_plan_history','session_id',r.session_id);
      e.plan_snapshot=h?{plan:{id:h.original_plan_id,...this.provenance(this.naturalKey('workout_contents',h.content_id)),version:h.recorded_version,updated_at:h.recorded_updated_at,name:h.recorded_name,date:h.recorded_date,time:h.recorded_time,utc_offset_minutes:h.utc_offset_minutes,notes:h.notes,archived:!!h.archived,exercises:this.content(h.content_id)},phase:this.phase(h.phase_id),...(h.weekly_plan_id?{weekly_plan:{id:h.weekly_plan_id,name:h.weekly_plan_name,weekday:h.weekly_plan_weekday,template_id:h.weekly_plan_template_id}}:{})}:null;
    }
    if(kind==='weekly_plan')Object.assign(e,{week_start:r.week_start,phase_id:this.one('phases','phase_id',r.phase_id)?.original_id??null,pinned:!!r.pinned,deleted:!!r.deleted,slots:this.all('weekly_plan_slots','weekly_plan_id',r.weekly_plan_id).sort((a,b)=>a.position-b.position).map(s=>({id:s.slot_id,weekday:s.weekday,template_id:s.template_id,template:s.historical_content_id?{id:s.template_id,...this.provenance(this.naturalKey('workout_contents',s.historical_content_id)),version:s.recorded_version,updated_at:s.recorded_updated_at,name:s.recorded_template_name,folder:s.recorded_folder,notes:s.recorded_notes,pinned:!!s.recorded_pinned,archived:!!s.recorded_archived,deleted:!!s.recorded_deleted,exercises:this.content(s.historical_content_id)}:null}))});
    if(kind==='bodyweight')Object.assign(e,fields(r,'date weight_kg'));
    return e;
  }
  decode(userId) {
    const state=emptyState(),revisions=[];
    for(const [kind,table] of Object.entries(kinds)) for(const r of this.all(table)) {
      if(kind==='phase'&&r.is_historical)continue;
      if(r.version_id){const metadata=this.one('entity_versions','version_id',r.version_id);if(metadata?.user_id===userId)revisions.push({...metadata,entity:this.entity(kind,r)});}
      else if(kind==='exercise'||r.user_id===userId||(kind==='equipment'&&this.one('gyms','gym_id',r.gym_id)?.user_id===userId))state[table].push(this.entity(kind,r));
    }
    const labels=this.all('exercise_display_labels','user_id',userId);
    if(labels.length)state.exercise_display_labels=Object.fromEntries(labels.map(r=>[r.exercise_id,r.label]));
    const collections=this.all('exercise_collections','user_id',userId);
    if(collections.length){
      const byPosition=(a,b)=>a.position-b.position;
      state.exercise_collections=collections.sort(byPosition).map(({collection_id:id,name,version})=>({
        id,name,version,exercise_ids:this.all('exercise_collection_members','collection_id',id).sort(byPosition).map(m=>m.exercise_id)
      }));
    }
    state.history_imports=decodeProvenance(this.rows.import_provenance||[],'history-imports')||[];
    state.nutrition.entries=this.all('nutrition_entries','user_id',userId).map(r=>({id:r.entry_id,...fields(r,'date name calories protein carbs fat source version created_at updated_at'),calories_estimated:!!r.calories_estimated}));
    state.nutrition.targets=Object.fromEntries(this.all('nutrition_targets','user_id',userId).map(r=>[r.nutrient,r.amount]));
    state.nutrition.snapshots=this.all('nutrition_provider_totals','user_id',userId).map(r=>({schema_version:1,...fields(r,'provider_id provider_name date captured_at'),totals:fields(r,'calories protein carbs fat')}));
    state.journal.checkins=this.all('journal_checkins','user_id',userId).map(r=>({id:r.checkin_id,...fields(r,'date note energy sleep soreness version updated_at')}));
    state.journal.measurements=this.all('body_measurements','user_id',userId).map(r=>({id:r.measurement_id,...fields(r,'date note site cm version updated_at')}));
    const revision=id=>revisions.find(r=>r.version_id===id)?.entity??null;
    state.outbox=this.all('sync_operations','user_id',userId).sort((a,b)=>a.position-b.position).map(o=>({op_id:o.op_id,setup_format:1,mapping_format:2,kind:o.entity_kind,base_version:o.base_version,entity:revision(o.version_id)}));
    const c=this.all('sync_conflicts')[0];state.conflict=c?{kind:c.entity_kind,id:c.entity_id,op_id:c.op_id,current:revision(c.server_version_id),message:c.message}:null;
    state.recovery=this.all('recovery_records').sort((a,b)=>Number(a.recovery_id)-Number(b.recovery_id)).map(r=>({saved_at:r.saved_at,kind:r.entity_kind,reason:r.reason,local:revision(r.local_version_id),server:revision(r.server_version_id)}));
    return {state,revisions};
  }
}
