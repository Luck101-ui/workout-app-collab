# Customized hypertrophy attribution catalogue

## Exercise guidance 3.1.0

29 December 2026. [Olympic lifts](guidance/olympic.json) and [eight variants](guidance/variants.json) add 14 independent proposals and 108 assessed target roles. All 356 supplied IDs now have descriptions. Of those, 355 have a movement suggestion, 352 have a muscle proposal with roles and four await clarification or a supported target. Around the World remains unclassified until the movement is known. The new movement keys are `jump`, `hip_external_rotation`, `hip_extension` and `ankle_dorsiflexion`. Existing labels, IDs, movement selections and explicit clears stay intact.

Each proposal lists its assumptions, limits and sources, including the type of evidence and how far it transfers. The six Olympic lift entries separate the pull, reception, drive and recovery where relevant. The [NSCA position statement](https://www.nsca.com/globalassets/about/position-statements/weighlifting-for-sports-performance.pdf) and [clean receiving comparison](https://pubmed.ncbi.nlm.nih.gov/23442272/) inform that distinction. The proposed set credit is an editorial choice. Skill and power work defaults to involvement only. A reviewer can change a volume choice separately from the mechanical role. For cable and trap-bar Romanian deadlifts the [barbell study](https://pmc.ncbi.nlm.nih.gov/articles/PMC8835508/) offers indirect evidence. Each variation describes its own setup.

[Review checks](guidance/checks.json) tie 53 existing cautions to prompts and supporting references. During review, compare arm path, support, resistance, position and work type against the proposal. [Bench angle](https://pubmed.ncbi.nlm.nih.gov/33049982/) and [hip and knee position](https://pubmed.ncbi.nlm.nih.gov/34496710/) can affect which muscles contribute. An equipment setting alone cannot establish either. Retain the exercise-specific decisions for leg press and other variable movements. The evidence does not justify a universal set multiplier.

Twelve entries flag incomplete soleus coverage, twelve flag missing hip flexor coverage and three flag quadratus lumborum. The [UAMS lower limb](https://medicine.uams.edu/neuroscience/education/medical-school-courses/human-structure-module/anatomy-tables/muscle-tables/muscles-of-the-lower-limb/) and [abdominal anatomy](https://medicine.uams.edu/neuroscience/education/medical-school-courses/human-structure-module/anatomy-tables/muscle-tables/muscles-of-the-abdominal-region/) tables support distinguishing those actions. A gastrocnemius entry represents only part of calf work, particularly for [seated versus standing raises](https://www.frontiersin.org/journals/physiology/articles/10.3389/fphys.2023.1272106/full). The four deferred entries remain Aerobics, Swimming, Around the World and Tibialis Raise. Leave them open when the activity, stroke, arm path or tibialis anterior target is unavailable. A missing target never implies zero participation.

The old 3.0.0 file is immutable. The original group mapping release below identifies Kelso Shrugs and Single Arm Preacher Curl as two custom entries. Retain their historical references without creating built-in exercises. The 3.1.0 supplement uses separate IDs and the same mixed target catalogue 1.3.0, taxonomy 1.0.0 and mapping format 2. A saved parent on a previously uncovered exercise still wins. New parent choices cannot form chains within the supplement. Match references by both ID and version. The review prompts are presentation notes and leave earlier evidence unchanged.

Run `python3 -B build_group_proposals.py`, `python3 -B build_classification.py` and `python3 -B build_exercise_descriptions.py` after source changes. `npm run test:web` checks all three outputs. Keep released proposal editions immutable. Deploy compatible movement and proposal validation before publishing clients that can queue those values. Retain the validator on rollback to accept previously saved or pending records.

## Independent training disciplines — 29 December 2026

`disciplines.json` v1.1.0 classifies exercise browsing independently of movement patterns, equipment and muscle guidance. Its supplied exercise defaults, explicit imported-variant entries, stable discipline IDs, search aliases and optional competition/assistance roles are validated by `build_disciplines.py` and bundled for offline use. There is no inference from `muscle_parent_id`.

The exercise editor, search and filters offer Olympic lifting, Powerlifting, Calisthenics and Cardio. Collections also includes the HIIT and Plyometrics starter lists. Exercises outside these groups remain available in the full library. A record with only the retired Bodybuilding classification appears under Not assigned. Its stored classification survives edits and exports for compatibility with older clients. New custom selections never inherit this hidden value from catalogue defaults. Training goals are independent.

Exercise snapshots optionally store `disciplines` plus `discipline_roles`. Null/omission follows catalogue defaults; an empty list explicitly clears membership. Custom selections override defaults. The pair survives older-client omission and import re-review. Native export materialises effective selections and includes catalogue definitions/version; library editing leaves workout snapshots unchanged. The six new barbell weightlifting identities have movement suggestions but no invented muscle proposal or inherited muscle coefficients.

The [IWF](https://iwf.sport/weightlifting_/the-two-lifts/) and [IPF](https://www.powerlifting.sport/fileadmin/ipf/data/rules/technical-rules/english/2026_IPF_Technical_Rulebook__effective_01_March_2026__v3.pdf) define competition lift families. Other catalogue membership is editable browsing guidance. See the app runbook for controls, storage/export details, verification, publication and recovery.


## Explicit parent guidance — 11 December 2026

Custom exercises may store `muscle_parent_id` pointing to a supplied root exercise with existing guidance. Curated import rules supply 27 links; no fuzzy runtime inference or custom-parent chains are used. Current analytics follows reviewed parent default layers where available, otherwise the parent’s supplied proposal, and labels the child contribution as inherited/estimated. Child overrides, explicit empty choices, deferral/reset and setup applicability win. Recorded snapshots never inherit retrospectively. Mapping review shows the parent’s catalogue proposal and evidence; accepting it creates an independent child decision. An accepted child does not automatically follow later parent changes.

The link changes neither identity nor performance comparisons. Generic family inheritance is an approximation with the parent’s assumptions, not variant-specific scientific validation. External Rotation (Cable) remains without a suitable supplied parent. Existing account data is not globally migrated; see the app runbook for the authorised demo backfill, tests, publication and recovery.


## Alpha muscle accounting — 11 December 2026

Release `20261211-alpha-attribution-2` uses `static/muscle-accounting.js` as the shared, read-only selection/eligibility/credit contract for Basic Analytics and optional 3D history. Direct = 1 and indirect = 0.5 estimated set equivalents; involvement-only does not add volume. Current mapping is the UI default. Curated exact-exercise proposals can fill otherwise unmapped, default-inheriting contexts as explicitly labelled estimates without being saved or approved. Reviewed overrides, deferred/empty choices, resets and setup review requirements take precedence. Unknown custom movements stay unknown. Recorded mode retains historical snapshots; neither source rewrites them. Individual anatomy remains separate from broad-group accounting, and unspecified group credit is never divided into fabricated individual volume.

The Basic Advanced library-estimate preference also gates the viewer's estimate switch; mapping source is shared. Set/workout completion, imported date/comparison/measurement uncertainty, future dates and warm-up eligibility share one implementation. Volume uses completed workouts and includes only effort-rated warm-ups. Recent muscle work also accepts completed working sets in an active workout and excludes all warm-ups. It is an elapsed-exposure illustration, not measured recovery or readiness. Its existing 100/60/30 visual intensity convention remains separate from the volume coefficients.

Imported variation labels are stored in the existing setup/execution structure: reserved `equipment_id: execution-only`, `context_only: true`, no adjustments or equipment-library record, unconfirmed suggestion, custom execution label and default inheritance. Database validation derives the context flag for older clients, and rejects physical adjustments on this reserved context. Exact execution labels produce distinct mapping scope keys. Chest and triceps dips can share a movement ID without sharing scoped overrides. Emphasis is descriptive; it does not introduce numeric muscle multipliers. Source names/rows/values and comparison consent are preserved. No schema, taxonomy, proposal coefficients or source geometry changes.

New tests: `test_alpha_attribution.cjs`, `test_alpha_variations.py`, `test_alpha_attribution_browser.cjs`. Existing mapping, setup/backend, analytics, anatomy and import checks cover compatibility. Main README records publication, demo-only review, verification and recovery. Older dated sections below describe prior behavior where it differs from this contract.


## Recovery estimate beta — 10 December 2026

The recovery display now uses direct/indirect/involvement-only visual weights of 1 / 0.6 / 0.3, with independent clocks and the strongest remaining intensity. `volume: none` contributes to this beta display only; it still earns no volume credit. An explicit empty mapping stays empty. These weights are not physiological coefficients. Reviewed and proposed anatomical status, evidence references, setup scopes, snapshots, group accounting and detailed volume remain unchanged. Estimated coverage is labelled and switchable. The canonical Workout App guide's Recovery estimate beta section owns the complete formula, controls, validation, deployment and rollback. This supersedes the earlier elapsed-time stage/assisting-opt-in display contract.


## Distribution projection from reviewed mappings — 8 December 2026

`20261208-distribution-mapping-1` makes Basic Analytics muscle distribution use current accepted library/setup mappings by default, joined by stable exercise ID. The chart setting can instead use recorded workout-time snapshots. Both modes are read-only; completed attribution snapshots and review decisions remain unchanged. Legacy equipment-only setups without execution/applicability or a scoped decision can use the reviewed exercise default as an explicitly counted analysis assumption. Specified execution and modern applicability are respected; proposals and deferred-only decisions are excluded. Group review does not certify anatomical detail. No scientific assignments, taxonomy, coefficients or proposal versions change. See the canonical app guide for exact eligibility, scope, verification and recovery.


## Execution-aware mapping scopes — 8 December 2026

Core release `20261208-setup-mapping-1` extends setup snapshots with explicit execution and default applicability. Equipment/adjustment identity plus specified execution selects the scoped mapping. New setups require review unless the user explicitly keeps default groups or both default levels. Reviewed exact overrides take priority per level; inherited status is displayed separately. Group acceptance cannot approve scoped anatomy, and anatomical acceptance cannot approve scoped groups. `setup_resolution` records the source for each level on new snapshots. Completed attribution snapshots remain unchanged.

No proposal, taxonomy, scientific coefficient or target is regenerated. Back-extension hip-hinge/spinal-extension choices describe execution only; users must inspect/edit the proposal against that execution. Existing group/anatomy evidence and qualitative emphasis remain independent. See the canonical Workout App guide's Execution-specific setup mapping section for workflow, validation, publication and recovery; this additive reader must remain available after new snapshots are saved.


## Independent group and anatomical review — 8 December 2026

Release `20261208-layered-mapping-2` separates group accounting from detailed anatomy in one versioned mapping. The default **Muscle groups** card shows one classification per group (for example Quads → Direct); it no longer concatenates Direct and Involvement only beside a group. Deltoid/forearm details remain compact context with an explicit review state. **Anatomical detail** has its own tab, editor and Accept/Later actions. The mapping-home **Review level** selector applies Needs review, Deferred, Mapped, My exercises, search and the existing queue navigation to the selected level. Basic group acceptance never approves proposed anatomy.

Format `mapping_version: 2` retains catalogue 1.3.0 and taxonomy 1.0.0. Top-level `roles` contains groups only, with `group_status` proposed/reviewed. `anatomy` contains schema version 1, its own proposed/reviewed status, target roles and volume classes, execution assumptions, immutable evidence reference and structured qualitative `emphasis` entries. Each emphasis records target, preferential/less-emphasized/unspecified level, within-group comparison targets, explanation, confidence and evidence IDs. Contribution and emphasis are independent: emphasis does not multiply sets or imply a force percentage. Existing per-target rationale and confidence resolve from the original proposal reference. Editing emphasis clears its original emphasis source IDs, identifying the edited statement as the user's judgment.

The 344 proposal identities and immutable 3.0.0 contribution definitions are retained. `attribution/anatomy_emphasis.json` 1.0.0 separately codifies the existing leg-press vasti-versus-rectus-femoris explanation, referencing the original study. Other emphases remain unspecified until explicitly supplied; absence is not equal emphasis or inactivity. No new muscle/head IDs, inferred kilogram shares or extra movement-profile taxonomy are introduced. Missing anatomical targets remain existing taxonomy limitations.

Anatomy acceptance is independent, including before group review. `anatomy_review` retains deferred edits separately from the last reviewed anatomy; Later never replaces accepted detailed contributions. Group review also preserves those accepted/deferred detail records. On explicit review, older mappings are represented as group totals plus their retained detail; accepted legacy specific targets retain their reviewed status, with the original date or `review_origin: legacy_mapping` where no date existed. Group-only legacy records do not imply reviewed specific anatomy. Opening a card does not save a conversion. Setup scopes, revision history, Undo and stale-record guards remain. Updated-proposal preview compares group and anatomical changes separately; Keep current/Close writes nothing, and loading a draft alone does not accept it.

Basic group/body-region totals use reviewed group decisions. Specific-target accounting, Programming and 3D shading use reviewed anatomical contributions only, with no redistribution of unspecified group credit. Detailed entries do not roll up again into the group totals. The existing advanced-volume view lists group accounting and separately reviewed targets; a new advanced emphasis dashboard is not part of this release. The 3D exercise view reports detail state; fatigue and volume use saved snapshots and do not apply qualitative emphasis as an intensity multiplier. Completed history remains unchanged; accepted changes affect future snapshots and the existing uncompleted-active-set refresh only.

Backend validation is additive; SQL schema remains 6. New outbox operations include `mapping_format: 2` at enqueue time, preserving retry fingerprints for already queued operations. Older clients cannot silently replace a layered mapping with a legacy payload; the API asks them to Update App. Omitted fields remain preserved, and explicit reset/compatible Undo/restore remain supported. Keep the compatible reader after any layered records have been saved.

See the main runbook for verification, publication and recovery.


## Independent exercise proposals 3.0.0 — 8 December 2026

Release `20261208-reproposals-1` uses `exercise_proposals_v3.json`: 344 exact-identity, independent exercise proposals, 284 assignment revisions, 268 entries with specific targets and 18 reference sources. The mixed target catalogue remains 1.3.0 and taxonomy 1.0.0. Every target has a rationale, source IDs and separate qualitative confidence in anatomical participation and set accounting. These are editorial confidence labels and biomechanical interpretations, not measured probabilities, muscle forces or exercise-specific fractional coefficients. Sources distinguish anatomy, acute EMG/kinematics and training outcomes. Activity without set credit is not an assertion of zero training benefit.

`build_exercise_proposals.py` reuses old profiles solely as drafting inputs, applies exercise/variation decisions and produces independent records. The application has no new movement-profile taxonomy or review step. `exercise_proposals.py` validates every record and resolves new evidence references. Historical proposal JSON files retain their original bytes/meaning; the frontend and backend can resolve 1.0.0/2.0.0/2.1.0/3.0.0. Older clients can still submit older decisions. No stored mapping is migrated merely by loading the bundle.

Specificity is selective: deltoid portions, middle/upper/lower trapezius where relevant, rhomboids as a collection, brachioradialis versus wrist flexors/extensors, gluteus maximus versus lateral glutes, vasti/rectus femoris and adductor magnus. Specific targets roll up once per group/set; group-unspecified credit never spreads to individual members. Hinge hamstrings and triceps heads retain explicit limitations when the taxonomy cannot express the distinction. Calf coverage omits soleus; other gaps include anterior shin, hip flexors, some deep hip/trunk muscles and detailed finger-flexor/grip coverage. These are taxonomy limitations, not inactive-muscle claims. Four ambiguous/gap entries remain empty and should be deferred.

Scientific examples supporting the editorial review include [forearm-position coordination](https://www.frontiersin.org/journals/physiology/articles/10.3389/fphys.2015.00215/full) and a [newer angle/rotation study](https://www.frontiersin.org/journals/physiology/articles/10.3389/fphys.2026.1741384/full); their task differences argue against universal grip multipliers. [Leg press versus knee extension](https://pmc.ncbi.nlm.nih.gov/articles/PMC13215645/) motivates differentiated quadriceps and hip-extensor proposals. [Standing/seated calf training](https://www.frontiersin.org/journals/physiology/articles/10.3389/fphys.2023.1272106/full) makes the missing-soleus limitation relevant. [Back-extension execution research](https://pmc.ncbi.nlm.nih.gov/articles/PMC5404334/) supports an explicit hip-versus-spine assumption. These references do not establish every equipment variant's dose.

Saved and deferred decisions remain the initial card. Preview updated proposal compares group-organized contributions; Use proposal in card changes only the draft. Accept/Later remains explicit, and setup-specific records and completed history retain their existing protection. Evidence/confidence is collapsed for ordinary review. See the main runbook for browser/backend checks, publication and recovery. After publication, use `python3 -B attribution/build_exercise_proposals.py --check`; do not edit the immutable JSON to change existing scientific meaning.

## My exercises review filter — 8 December 2026

Release `20261208-my-exercises-1` adds a completed-history view to mapping review. `WorkoutMapping.myRows` derives stable exercise IDs from completed sets in completed sessions, then applies the existing current-library/default/setup list and search. Archived/missing library records remain excluded. **Not yet mapped** includes unaccepted deferred drafts and old role-only mappings; **Mapped** includes accepted volume mappings even when a subsequent draft is deferred. History determines membership, while current scope attribution determines review status. Filtering does not change historical mappings or attribution versions. Review next and arrows follow this filtered queue. Reset remains whole-library with its existing explicit warning. Validation, release operation and recovery are in the app runbook.

## Reset and review navigation — 8 December 2026

Release `20261208-mapping-navigation-1` adds confirmed whole-library reset and previous/next card arrows. Reset clears saved default/setup attribution and deferred drafts, retaining setup metadata and previous decisions as `reset` revisions (latest 50 per exercise). Archived exercises are included but remain archived. Legacy broad roles and all workout/template/plan snapshots remain unchanged. The device reset is atomic and stale-confirmation guarded; queued server sync retains existing per-record retries/conflicts. There is no bulk Undo; retained individual revisions remain restorable.

Card navigation follows the current list/search queue, retains unsaved edits only during the visit, and makes no mapping writes. Existing saved decisions remain until explicitly edited/reset. The proposal-replacement link and redundant contributions heading are removed; Edit mapping and evidence remain. Backend validation accepts the new history action without changing schema, catalogue or proposal versions. See the app runbook for tests, publication, native-device limits and recovery.

## Pinned review actions — 8 December 2026

Release `20261208-review-footer-1` places Accept, Undo and Later in the fixed review-sheet footer, ordered left/centre/right. Undo is disabled until a review is available. First-review Undo explicitly clears absent mapping fields and lists so sync cannot preserve the decision being undone. Taxonomy, evidence bundles and contribution semantics are unchanged. The existing browser workflow covers first-review Undo after sync; deployment, layout checks and recovery are in the app runbook.

## Optional portions in muscle mapping — 8 December 2026

Release `20261208-mapping-portions-1` retains the 18 muscle groups as review-card headings and adds **Specify portion / Edit portions**. A group can remain **Portion unspecified**, or contain selected targets from the existing 79-target taxonomy. Front, Side and Rear delts are friendly labels for the stable anterior/lateral/posterior IDs. Selected portions each have independent anatomical role and volume contribution. **Use group unspecified** deliberately replaces the selected portions with one group contribution, retaining the strongest volume classification. Selecting a parent/collection or its descendant replaces overlapping choices; unrelated portions/groups remain unchanged. A group and its portions cannot be saved together. Role and volume controls for portions are full-width for phone legibility.

The important preservation fix is in `WorkoutMapping.draft`: accepted/deferred 1.0.0/1.1.0 specific IDs are copied into the review draft rather than collapsed into group IDs. Existing roles/volume and evidence references remain, with volume explicitly proposed for old role-only records. Accept/Later saves only after a user decision. Earlier group-only 1.2.0 decisions stay unspecified; previous detail is not guessed from revision history. Use a previous revision or **Use researched proposal** explicitly when appropriate. Setup-specific drafts retain their portions when switching scope. Completed set snapshots and other workouts are not rewritten; uncompleted active-workout sets can receive an accepted mapping through the existing batch save.

`attribution/portion_catalogue.json` **1.3.0** defines the union of existing group and specific targets; it does not alter taxonomy membership or earlier catalogue meanings. `attribution/portion_proposals.json` **2.1.0** preserves 344 exact exercise identities and adds deltoid portions to the supported/seated row, unsupported row, wide/high row, reverse fly, face pull, lateral raise and front raise profiles. Chest Supported T Bar Row proposes **Deltoids → Rear delts → Indirect**, adjustable independently of anatomical role. These are movement-family biomechanical interpretations supported by the existing evidence, not measured set-equivalence coefficients or proof that unselected portions are inactive. Other proposals can stay at group level. The prior 1.2.0 group catalogue, 2.0.0 group proposals, 1.1.0 anatomical catalogue and 1.0.0 references remain immutable and readable. `attribution/portion_proposals.py` validates the new definitions; `build_group_proposals.py` embeds both old/new evidence bundles into the existing offline asset.

API and client validation accept the mixed 1.3.0 record format and reject duplicate, parent/member and group/portion overlaps. Default/setup mappings, deferred drafts, revision history, per-set snapshots and sync retain it without a schema migration. Volume and Basic Analytics count each set once per group/body region, with direct precedence over indirect, without distributing unspecified contribution to every member. Specific target totals remain separate. Programming retains the existing 18 group plus 79 anatomical targets. The optional 3D release with the same ID shades only saved specific targets; mixed mappings list remaining unspecified groups separately. Fatigue includes detailed direct/indirect contributions according to its existing setting and reports sets containing unspecified group contributions separately from unknown mappings. It does not infer front-delt or whole-group shading from rear-delt attribution.

Validation and deployment/recovery evidence are in the main README. Relevant checks: `test_mapping_portions.cjs`, `test_mapping_portions_backend.py`, `test_mapping_portions_browser.cjs` and `build_group_proposals.py --check`. Existing 1.2.0/2.0.0 JSON files must not be edited to change published meanings.


## Muscle-group proposals — 8 December 2026

Release `20261208-group-mapping-1` changes **Settings → Data management → Muscle mapping** review cards to the 18 muscle groups in taxonomy 1.0.0. It packages exact-ID/name proposals for all 344 exercises present in the audited library: 342 built-ins and two custom entries (Kelso Shrugs and Single Arm Preacher Curl). Seventy shared movement-family profiles supply proposed anatomical role, independent direct/indirect/involvement-only volume classification, per-group reasoning, execution assumptions, uncertainty and linked source summaries. Four entries deliberately have no group assignment: Aerobics, Swimming and Around the World require execution detail; Tibialis Raise lacks a group. Seated calf raises and hip-flexion movements flag incomplete taxonomy coverage. No new taxonomy groups or anatomical memberships are invented.

The green **Accept** saves a reviewed decision; red **Later** persists a deferred draft. **Edit mapping** exposes group rows. **Why this group?** explains the proposed contribution; **Scientific justification & sources** separates anatomy, acute EMG and training studies. These are family-level editorial proposals, not validated set-equivalence coefficients for every equipment variation. No bulk acceptance occurs. Exact identity matching avoids silently applying a built-in proposal to renamed/new exercises. Existing equipment/setup records remain the source of execution overrides.

`attribution/group_catalogue.json` version **1.2.0** snapshots taxonomy group IDs and membership. `attribution/group_proposals.json` version **2.0.0** is immutable evidence; `attribution/group_proposals.py` validates it; `build_group_proposals.py` generates offline `static/group-proposals.js` from `attribution/group-proposals.template.js`. Preserve old versions/references when changing published meaning. Catalogue 1.0.0, review catalogue 1.1.0 and original proposals 1.0.0 remain readable. Saved accepted mappings and deferred drafts are not migrated on load: a card groups the previous decision in memory, preserving strongest volume per group. Accept/Later writes only after the user decides, retaining the preceding default/setup decision in revision history. **Use researched proposal** explicitly replaces that in-memory draft; it does not write until Accept/Later. Completed set snapshots never change from an exercise review. Uncompleted active-workout sets can receive the new accepted mapping.

Group snapshots feed reviewed volume, Basic Analytics, muscle-group filters and Programming. Per-set rollups deduplicate within a group; direct wins over indirect, then involvement. Older individual targets still roll up; new group decisions do not expand into individual-muscle credits. Basic Analytics labels a **Group only · members unspecified** row alongside historical specific targets. Programming includes 18 group targets plus the existing 79 anatomical targets. Optional 3D release `20261208-group-mapping-1` lists group mappings/volume without inventing member shading; Fatigue explicitly reports group-only sets as lacking individual detail, separately from unmapped sets. Grey is not proof of recovery. Existing detailed snapshots still shade normally.

Validation: `python3 -B build_group_proposals.py --check`, `python3 -B -m unittest test_group_mapping_backend test_mapping_backend test_attribution_catalogue test_attribution_proposals`, and `node --test test_group_mapping.cjs test_mapping.cjs test_basic_analytics.cjs test_planner.cjs`. Runtime deployment/recovery and browser verification are recorded in the main README. This section supersedes earlier “future attributor” descriptions only for explicitly implemented group review; the original catalogue remains immutable.


Component: `workout-app`. Catalogue `workout.hypertrophy.luck101`, version `1.0.0`, schema `1`.

## Shared reporting hierarchy — 7 December 2026

`taxonomy.json` version 1.0.0 owns Body region → Muscle group → Specific muscle/recorded target navigation. `build_taxonomy.py --check` verifies exact coverage of all 79 review/fallback targets and generates `static/taxonomy.js`. Anatomical IDs, collection membership and 1.0.0/1.1.0 attribution catalogue meanings are unchanged. Do not overwrite historical `display_group` or `reporting_groups` definitions to rename the new hierarchy. Old reporting-group identifiers remain compatible; current UI uses taxonomy muscle groups.

The six main regions are Arms, Back, Chest, Core, Legs and Shoulders; Neck remains supplementary. Chest has one Chest group, so dependent search selects it automatically. Lower-back/erector targets report under Back; forearms under Arms; serratus under Core; rotator cuff under Shoulders. These are navigation/reporting choices, not anatomical redefinitions. Collections and parent/fallback targets remain explicit and never imply member-level data. Current review, original attribution editor, programming, Advanced Search and reviewed-volume presentation consume the hierarchy. See the main app README for the full group table and Basic Analytics counting/persistence rules.

## Implementation status

Current review/volume implementation: `20261207-mapping-1`. Settings → Data management → Muscle mapping owns the shared card workflow, with green Accept and red Later (defer). The original 1.0.0 catalogue/proposals remain valid. `review_catalogue.json` 1.1.0 enables detailed members and serratus/cuff targets, with separate anatomical role and volume classification, explicit setup overrides, persisted drafts, and 50-entry revision history. Logging stores per-set snapshots; accepted changes apply to uncompleted/future sets and never silently backfill completed history. See the current canonical README release section for persistence, reporting, offline/conflict, verification and rollback contracts. Historical sections below describe earlier stages.

## Ownership and inputs/outputs

`catalogue.json` is the original 1.0.0 configuration; `review_catalogue.json` owns 1.1.0 review targets and explicit reporting memberships. User selections determine active targets; anatomical references establish identities, not stimulus coefficients. `catalogue.py` provides a standard-library-only loader and validator. No network, credentials, scheduled jobs or runtime dependencies. Python consumers use `from attribution import load_catalogue`; The browser consumes the same JSON through `build_classification.py` and its generated `static/classification.js`, included in the immutable offline release. `movements.json` owns movement IDs; `movement_defaults.json` owns exact-ID/name built-in suggestions. Run the generator before packaging, or use `--check` to detect drift.

Entities describe muscles, regions and collections. `part_of` describes anatomical containment; collection `members` list actual IDs. Profile targets enable attribution independently of anatomy. `display_group` is navigation only, never an additive aggregate. Inactive entries are deliberate exclusions; unlisted structures are unselected, not zero exposure. The catalogue is intentionally not a complete anatomical atlas.

## Selected targets

| Area | Target | Stable ID | Anatomical scope |
| --- | --- | --- | --- |
| Chest | Pectoralis major — clavicular | `region.pectoralis_major.clavicular` | Part of Pectoralis major |
| Chest | Pectoralis major — sternocostal | `region.pectoralis_major.sternocostal` | Part of Pectoralis major |
| Shoulders | Anterior deltoid | `region.deltoid.anterior` | Part of Deltoid |
| Shoulders | Lateral deltoid | `region.deltoid.lateral` | Part of Deltoid |
| Shoulders | Posterior deltoid | `region.deltoid.posterior` | Part of Deltoid |
| Back | Upper trapezius | `region.trapezius.upper` | Part of Trapezius |
| Back | Middle trapezius | `region.trapezius.middle` | Part of Trapezius |
| Back | Lower trapezius | `region.trapezius.lower` | Part of Trapezius |
| Back | Rhomboids | `collection.rhomboids` | Rhomboid major; Rhomboid minor |
| Back | Latissimus dorsi (lats) | `muscle.latissimus_dorsi` | Whole muscle |
| Back | Teres major | `muscle.teres_major` | Whole muscle |
| Arms | Biceps brachii | `muscle.biceps_brachii` | Whole muscle |
| Arms | Brachialis | `muscle.brachialis` | Whole muscle |
| Arms | Brachioradialis | `muscle.brachioradialis` | Whole muscle |
| Arms | Triceps brachii | `muscle.triceps_brachii` | Whole muscle |
| Forearms | Wrist flexors | `collection.wrist_flexors` | Flexor carpi radialis; Flexor carpi ulnaris; Palmaris longus |
| Forearms | Wrist extensors | `collection.wrist_extensors` | Extensor carpi radialis longus; Extensor carpi radialis brevis; Extensor carpi ulnaris |
| Trunk | Rectus abdominis | `muscle.rectus_abdominis` | Whole muscle |
| Trunk | Obliques | `collection.obliques` | External oblique; Internal oblique |
| Trunk | Erector spinae | `collection.erector_spinae` | Iliocostalis; Longissimus; Spinalis |
| Glutes | Gluteus maximus | `muscle.gluteus_maximus` | Whole muscle |
| Glutes | Gluteus medius | `muscle.gluteus_medius` | Whole muscle |
| Glutes | Gluteus minimus | `muscle.gluteus_minimus` | Whole muscle |
| Quadriceps | Rectus femoris | `muscle.rectus_femoris` | Whole muscle |
| Quadriceps | Vasti | `collection.vasti` | Vastus lateralis; Vastus medialis; Vastus intermedius |
| Hamstrings | Biceps femoris | `muscle.biceps_femoris` | Whole muscle |
| Hamstrings | Semitendinosus | `muscle.semitendinosus` | Whole muscle |
| Hamstrings | Semimembranosus | `muscle.semimembranosus` | Whole muscle |
| Adductors | Hip adductors | `collection.hip_adductors` | Adductor magnus; Adductor longus; Adductor brevis; Gracilis; Pectineus |
| Calves | Gastrocnemius (both heads) | `muscle.gastrocnemius` | Whole muscle |
| Neck | Neck flexors | `collection.neck_flexors` | Sternocleidomastoid; Longus colli; Longus capitis; Rectus capitis anterior; Anterior scalene; Middle scalene; Posterior scalene |
| Neck | Neck extensors | `collection.neck_extensors` | Splenius capitis; Splenius cervicis; Semispinalis capitis; Semispinalis cervicis; Longissimus capitis; Longissimus cervicis; Spinalis capitis; Spinalis cervicis; Rectus capitis posterior major; Rectus capitis posterior minor; Obliquus capitis superior |

## Confirmed choices and boundaries

Triceps, biceps brachii and biceps femoris are whole-muscle targets. No invented triceps short head is present. Pectoralis major, deltoid and trapezius use the selected regions. Rhomboids, obliques, erector spinae, vasti and hip adductors use defined collections. Gastrocnemius includes both heads; soleus is explicitly inactive. Rotator-cuff constituents, levator scapulae, serratus anterior and coracobrachialis are inactive. Left/right will be a separate observation attribute.

Wrist collections intentionally exclude finger/thumb muscles, pronators and supinator: they do not measure all grip/forearm exposure. Neck collections are practical functional definitions, not mutually exclusive actions. Membership does not imply equal recruitment or equal hypertrophy. Neck extensor cervical longissimus/spinalis parts overlap the erector-spinae collection; anatomical links preserve this overlap. Upper trapezius remains separate. Grouped neck attribution should not distribute credits among every member.

## Future attributor contract

Use the existing exercise and performed setup snapshots as inputs; do not add competing angle or equipment fields here. A future attribution must retain original set ID, target ID, role, catalogue version, mapping/evidence provenance and any manual override. This catalogue supplies eligible targets, not exercise mappings, set-credit coefficients, tissue forces, predicted growth or injury risk.

For region targets, `fallback_entity_id` permits whole-muscle, region-unspecified attribution; never split it among children. Do not add parent and child credits together. Deduplicate underlying sets when reporting overlapping parent/collection exposures. Store direct and assisting exposure separately until a versioned accounting policy is explicitly implemented.

Existing 14-label roles remain a separate legacy vocabulary. No automatic expansion of chest, upper_back, forearms, quads, hamstrings, glutes, calves or core into new targets; even compatible labels need an explicit versioned integration. Do not rewrite historical snapshots from current library mappings. Exercise editor, API validation, offline queue and immutable release integration are implemented. New workout exercise instances snapshot the current library attribution in release `20261203-anatomy-1`, and the 3D viewer consumes these snapshots without rewriting old workouts. Per-set/setup-specific attribution and integration into the legacy planner/Analytics Beta remain future work. See `../anatomy/README.md`.

## Modification and validation

Preserve IDs when changing display labels. Changing anatomical scope or collection membership requires a new catalogue version and retained old meaning for historical attribution. Enable/disable targets through the profile; do not delete referenced entities. Before a future engine records v1 attributions, retain this version as an immutable registry entry. Validate changes and inspect the readable table against the JSON; the table is explanatory, not executable configuration.

From the app directory:

```sh
python3 -B -m unittest -v test_attribution_catalogue.py
python3 -B -c 'from attribution import load_catalogue; c=load_catalogue(); print(c["catalogue_version"], len(c["profile"]["targets"]))'
```

Five tests cover selected targets, whole-muscle fallbacks, independent loads, explicit overlap, and six malformed-configuration cases. Failures reject the catalogue; do not fall back silently to an empty target list. Restore the last validated catalogue if editing breaks validation. Once manual mappings have been saved, keep a backend that preserves the additive fields. Roll back presentation through a new immutable release; never restore old SQL over newer data.

Anatomical source links are stored in the JSON. Native GPV overview: `System/Documentation/Workout Muscle Catalogue.md`.

## Manual persistence contract

`movement_family`: absent permits an exact built-in suggestion; null explicitly means unclassified; otherwise a stable movement ID. Movement suggestions are not muscle mappings. The existing `category` remains equipment metadata and `body_part` remains navigation.

`muscle_attribution`: absent/null means unmapped. A manual record has `catalogue_id`, `catalogue_version`, `source: "manual"`, and `roles: [{target_id, role}]`. Empty roles explicitly means no attribution. Roles accept direct/assisting only, reject inactive/unlisted IDs, duplicates and a region alongside its unspecified parent. Current library edits never overwrite `muscle_roles` or past workout snapshots.

Run `python3 -B -m unittest test_classification_backend.py test_attribution_catalogue.py`, `node --test test_classification.cjs`, and `node test_classification_browser.cjs`. Browser tests use a disposable loopback database and isolated Chrome; they require the existing Playwright installation and permission to bind localhost. GPV's catalogue note remains the readable target list.

## Body-region navigation

Release `20261203-region-filters-1` scopes the browsing muscle dropdown through `optionsForBody` in `static/classification.js`. Changing Body Region clears a selected target only when it no longer belongs to that region. Unknown/custom, Other and Full Body remain broad; the unmapped option always remains. This mapping affects menu visibility, not anatomical membership, exercise attribution, or the full attribution editor. Back and Core can both expose erector spinae without adding any exposure credit.

## Reviewed proposals (version 1.0.0)

`proposals.json` contains 16 reusable profiles, 105 exact-ID/name exercise proposals and an explicit deferred Back Extension entry. `proposals.py` validates roles against active/fallback targets, parent-child exclusivity, references and evidence metadata. This file is a curated allowlist, not runtime name-keyword matching. New/custom exercises without a listed identity and original name require manual review. A saved incompatible movement also suppresses a proposal. Existing mappings, including explicit none, always take precedence. The selected Body Region remains a browsing filter and is never used to infer roles.

Use **Exercises → Review muscle mappings**. The default view is recent completed exercises (rolling 30 days) when any remain unmapped, otherwise available proposals. Counts and ordering use this device's local history. Every selection is initially off. The user reviews assumptions and optional evidence/limits, selects up to 100, then applies them; switching views/search retains selected entries. Edit manually opens the full exercise editor and returns to the queue. Back Extension stays deferred because execution varies. The incline profile intentionally keeps pectoralis major region-unspecified. No setup field is read as a measured angle and no conflicting setup model is added.

Roles are editable accounting choices: direct identifies an intended principal training target; assisting records a contributing synergist. Neither is a quantified biological contribution, and they must not silently become 1.0/0.5 set credits. Both may be based on mechanical inference. Evidence fields distinguish anatomy, longitudinal support and extrapolation; lack of a role is not evidence of inactivity. Group roles do not distribute equal credit to their members.

Accepted records add `source: "reviewed_proposal"` and `proposal: {"id": "ex-leg-press", "version": "1.0.0"}` to the existing catalogue/roles object. The proposal ID identifies the original exercise proposal and can remain attached to a renamed/copied saved mapping. Server validation checks that the referenced version exists and roles match its immutable definition; it is provenance, not a guarantee that the actual execution matched the assumption. Altered roles must save as `manual` without `proposal`. The editor preserves reviewed provenance when roles are unchanged, including changes only to name, notes or equipment. Older clients omitting the entire attribution field preserve it under the existing compatibility rule.

`proposalBatch` validates selection versions and current eligibility before passing records to the existing atomic local `saveBatch`; per-record server sync may stop on a conflict. `undoProposalBatch` restores only prior attribution (unknown for accepted candidates), and refuses any record changed since that batch. The shortcut retains only the latest batch in page memory; reload or another acceptance replaces it. Normal editing is the durable correction path. Deployment itself writes no mappings. Current legacy `muscle_roles`, completed workouts, setup snapshots and analytics stay untouched.

Never edit a used version's semantics in place. To revise a proposal, add a versioned definition and extend the loader/API registry to retain the old reference and role validation, then regenerate the bundle and publish a new immutable release. A UI rollback must retain a backend that accepts/preserves reviewed records. No additional dependencies, credentials, network inference or schedules.

Verification: `python3 -B -m unittest test_attribution_proposals.py test_classification_backend.py test_attribution_catalogue.py`; `node --test test_attribution_proposals.cjs test_classification.cjs`; `python3 -B build_classification.py --check`; `python3 -B build_shell.py --check`; and `node test_attribution_review_browser.cjs`. The browser test uses isolated Chrome, a disposable SQL database and synthetic history. It checks offline reopen/sync, provenance, undo after sync, concurrent-change rejection, manual overrides, protected explicit-none and mobile layout. Native phone receipt requires separate observation.

## Programming rule catalogue

Release `20261203-programming-catalogue-1` uses the existing 32 selected targets and three unspecified-region fallbacks as rule keys, alongside the retained legacy keys in `phase.rules`. The catalogue and anatomical explorer remain independent. No catalogue definitions or versions change. A rule applies to its exact target; parent/child and overlapping collections are not automatically summed or distributed. Bulk editing replaces all four rule types for the checked targets only, and phase Save uses normal offline synchronization. Existing weekly coverage and Analytics Beta remain legacy; see the operating guide for the rollout boundary and verification.

## Review catalogue 1.1.0

`build_mapping.py` bundles the review catalogue into `static/mapping.js`. It retains the original anatomical IDs and memberships, enables 76 review targets plus three fallbacks, and lists reporting groups explicitly. Child membership is never inferred from display labels. Volume is unknown until explicitly reviewed; a proposed direct/indirect default is not a saved classification. Stabilizing role and volume can differ. Review sources describe the original proposal, not every subsequent manual edit. Deferred drafts do not replace accepted mappings. A setup override matches the existing equipment/adjustment identity. No proposal, anatomy browser selection or deployment mutates exercise mappings.

Tests: `node --test test_mapping.cjs`; `python3 -B -m unittest test_mapping_backend.py`; `node test_mapping_browser.cjs`. The shared browser test supersedes the former batch-review UI fixture; legacy proposal validation tests remain applicable.
