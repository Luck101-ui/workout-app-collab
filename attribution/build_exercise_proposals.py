"""Author the 2026-12-08 audit. Profiles are drafting aids, never runtime dependencies.

The published JSON contains independent exact-identity exercise proposals. Re-run
with --check after publication; a changed scientific meaning needs a new version.
"""
from pathlib import Path
from copy import deepcopy
import argparse, json

P=Path(__file__).parent
OLD=json.loads((P/'portion_proposals.json').read_text())
SOURCES=deepcopy(OLD['sources'])
SOURCES.update({
 'elbow':{'label':'Kleiber et al. (2015) · Elbow flexion and hand position','url':'https://www.frontiersin.org/journals/physiology/articles/10.3389/fphys.2015.00215/full','kind':'Acute EMG study','summary':'Hand position alters elbow-flexor coordination. Activation is not a measured hypertrophy coefficient.'},
 'elbow2026':{'label':'2026 · Elbow angle and forearm rotation','url':'https://www.frontiersin.org/journals/physiology/articles/10.3389/fphys.2026.1741384/full','kind':'Acute torque and EMG study','summary':'Grip-dependent activation varies with task and angle; pronation is not proof of universally greater brachioradialis stimulus.'},
 'incline':{'label':'Chaves et al. (2020) · Horizontal and incline bench training','url':'https://pubmed.ncbi.nlm.nih.gov/32922646/','kind':'Training study','summary':'Regional chest responses differed at one measured site. This does not establish isolated heads or universal angle-specific set weights.'},
 'backextension':{'label':'2017 · Loading during different back-extension executions','url':'https://pmc.ncbi.nlm.nih.gov/articles/PMC5404334/','kind':'Kinematics, kinetics and EMG study','summary':'Hip-dominant and spine-dominant execution change the mechanical task. Exercise name alone cannot identify the version performed.'},
 'fractional':{'label':'Pelland et al. (2025) · Resistance-training dose response','url':'https://doi.org/10.1007/s40279-025-02344-w','kind':'Systematic review and meta-regression','summary':'Fractional indirect-set counting fitted these data better, but the authors describe the coefficient as a heuristic rather than a universal measured value.'}
})

def g(name):return 'muscle-group.'+name
FRONT='region.deltoid.anterior';SIDE='region.deltoid.lateral';REAR='region.deltoid.posterior'
UPPER='region.trapezius.upper';MID='region.trapezius.middle';LOWER='region.trapezius.lower';RHOM='collection.rhomboids'
BR='muscle.brachioradialis';WF='collection.wrist_flexors';WE='collection.wrist_extensors'
GM='muscle.gluteus_maximus';MED='muscle.gluteus_medius';MIN='muscle.gluteus_minimus';AM='muscle.adductor_magnus'
VASTI='collection.vasti';RF='muscle.rectus_femoris';GAST='muscle.gastrocnemius'
CLAV='region.pectoralis_major.clavicular';STERN='region.pectoralis_major.sternocostal'

def replace(p,old,targets):
 rows=p['roles'];found=[r for r in rows if r['target_id']==old]
 if not found:return
 r=found[0];p['roles']=[x for x in rows if x['target_id']!=old]+[{**r,'target_id':t} for t in targets]
def put(p,id,role='direct',volume='direct',why=None,anatomy='high',accounting='moderate',sources=None):
 p['roles']=[r for r in p['roles'] if r['target_id']!=id]+[{'target_id':id,'role':role,'volume':volume}]
 if why:p['reasons'][id]=why
 p['confidence'][id]={'anatomy':anatomy,'accounting':accounting,'evidence_ids':sources or p['sources']}
def remove(p,*ids):p['roles']=[r for r in p['roles'] if r['target_id'] not in ids]
def note(p,text):p['exercise_note']+=' '+text
def attention(p,text):p['attention']=' '.join(x for x in [p.get('attention',''),text] if x)
def refs(p,*ids):p['sources']=list(dict.fromkeys(p['sources']+list(ids)))

# Short original editorial rationales. These describe the proposed accounting,
# not a measured distribution of external load or proven individual hypertrophy.
REASONS={
 FRONT:'Shoulder flexion and forward pressing can load the anterior deltoid. The proposal is specific to front delts; it does not spread credit to rear delts.',
 SIDE:'Arm elevation against resistance supports a lateral-deltoid assignment. The exact scapular plane and machine path can change emphasis.',
 REAR:'Pulling the upper arm behind or across the torso loads posterior-deltoid actions. Elbow path determines whether this is a principal task or assistance.',
 UPPER:'Scapular elevation or upward rotation involves the upper trapezius. This does not imply the middle and lower portions receive the same dose.',
 MID:'Scapular retraction supports middle-trapezius involvement. Credit assumes the shoulder blades move under resistance rather than being held fixed.',
 LOWER:'Scapular upward rotation and control can involve lower trapezius. This is supporting participation, not proof of a measured regional growth dose.',
 RHOM:'Rhomboids participate in scapular retraction. They are kept as a collection because the exercise does not establish different major/minor contributions.',
 BR:'Brachioradialis contributes to elbow flexion. This forearm contribution is distinct from wrist flexion and gripping; no universal grip multiplier is inferred.',
 WF:'The named wrist flexors produce wrist flexion or stabilize the wrist, depending on the task. Stabilization alone is recorded without dynamic wrist-curl credit.',
 WE:'The wrist extensors extend or stabilize the wrist. Holding the wrist steady does not automatically receive a wrist-extension working set.',
 GM:'The resisted hip-extension task supports gluteus-maximus attribution. It does not automatically credit gluteus medius or minimus as equally trained.',
 MED:'Gluteus medius contributes to hip abduction and pelvic control. Dynamic abduction and single-leg stabilization receive separate accounting decisions.',
 MIN:'Gluteus minimus contributes to hip abduction and pelvic control. Its assignment is a biomechanical inference, not isolated growth evidence for this exercise.',
 AM:'Adductor magnus contributes to hip extension as well as adduction. This assignment avoids granting the same hip-extension credit to every adductor.',
 VASTI:'The vasti extend the knee. Keeping this collection separate avoids assuming the biarticular rectus femoris receives the same contribution in combined hip/knee extension.',
 RF:'Rectus femoris crosses the hip and knee. Its role and growth response can differ from the vasti, so the proposed credit depends on the exercise.',
 GAST:'Gastrocnemius contributes to plantarflexion and crosses the knee. Knee position changes its operating length; the current taxonomy does not include soleus.',
 CLAV:'The clavicular pectoralis contributes to pressing and upward arm movement. Incline evidence supports regional emphasis, not exclusive loading or a fixed percentage.',
 STERN:'The sternocostal pectoralis remains involved in pressing and adduction. Selecting the clavicular region does not establish that this region is inactive.',
 'muscle.biceps_brachii':'Biceps brachii contributes to elbow flexion and supination. Forearm position changes its mechanics without making it inactive in other grips.',
 'muscle.brachialis':'Brachialis contributes to elbow flexion independent of forearm rotation. The proposed contribution is not a separately measured growth coefficient.',
 'muscle.infraspinatus':'External rotation against resistance supports infraspinatus involvement. If the movement has no resisted rotation, reduce this to stabilizing participation.',
 'muscle.teres_minor':'External rotation can involve teres minor. This is an anatomical inference and does not quantify its share of the external-rotation load.',
}

FAMILY_NOTES={
 'press':'A supported horizontal or decline press combines shoulder adduction with elbow extension; chest remains unspecified unless the variation justifies a portion distinction.',
 'incline':'A moderate incline press combines shoulder flexion/adduction and elbow extension. Both pectoral regions remain involved; anterior delts are specified.',
 'pushup':'The arms press the body away from support while the scapulae can move. Trunk bracing is separated from the pressing muscles.',
 'closepress':'A close-hand press loads both shoulder and elbow extension tasks; triceps is a direct target without removing chest involvement.',
 'dip':'A dip combines elbow extension and shoulder motion from an extended position. Torso lean and machine geometry change chest/triceps emphasis.',
 'benchdip':'The bench-supported dip primarily resists elbow flexion; shoulder contributions remain secondary and setup-dependent.',
 'fly':'The principal resisted motion is shoulder adduction with relatively fixed elbow angle. Triceps is not credited merely for holding that angle.',
 'shoulder':'Overhead pressing loads anterior and lateral deltoid actions, with elbow extension and scapular upward rotation.',
 'landmine':'An angled press uses shoulder flexion, elbow extension and scapular motion. The bar angle determines the blend of chest and shoulder demand.',
 'lateral':'The exercise resists arm elevation to the side. Scapular upward rotators assist; cuff stabilization is accounted separately.',
 'front':'The exercise resists shoulder flexion. Anterior deltoid is distinguished from side and rear delts.',
 'reversefly':'Horizontal abduction loads rear delts, with scapular retractors when the scapulae move. Cuff stabilization alone does not imply rotation training.',
 'facepull':'The assumed rope pull includes retraction, horizontal abduction and a resisted external-rotation finish. Review that last assumption.',
 'upright':'The pull combines humeral elevation, scapular elevation and elbow flexion. Side delts and upper trapezius are the proposed direct targets.',
 'shrug':'A vertical shrug primarily elevates the scapulae. This is distinguished from a chest-supported retraction shrug.',
 'kelso':'A chest-supported retraction shrug moves the scapulae while elbow angle stays nearly fixed. It is not treated as a lat row or a vertical shrug.',
 'row':'A supported row combines humeral motion, scapular retraction and elbow flexion. Rear-delt credit depends on elbow flare.',
 'bentrow':'An unsupported row adds a trunk-holding task to humeral motion, scapular retraction and elbow flexion. Support can remove much of that trunk demand.',
 'widerow':'A high/wide-elbow row emphasizes horizontal abduction and retraction. Lats remain possible assistants rather than automatically the main target.',
 'pulldown':'Pulling the arm down combines shoulder adduction/extension and elbow flexion. Grip does not justify treating the movement as a wrist curl.',
 'straightpull':'Shoulder extension is resisted while elbow angle stays nearly fixed. Triceps participation here is not equivalent to an elbow-extension isolation set.',
 'dbpullover':'The dumbbell pullover resists shoulder extension from an overhead position. Chest versus lat emphasis depends on arm path and range.',
 'curl':'A supinated elbow curl is direct elbow-flexor work; brachioradialis assistance is distinguished from wrist stabilization.',
 'hammer':'Neutral or pronated elbow flexion directly loads elbow flexors. Brachioradialis and wrist stabilizers are distinguished rather than assigning one forearm role.',
 'wrist':'Wrist flexion and extension are opposite resisted actions and must receive different specific targets.',
 'extension':'Resisted elbow extension supports direct triceps attribution. The catalogue cannot currently split triceps heads.',
 'squat':'Combined hip/knee extension loads the vasti and gluteus maximus. Depth changes hip contribution; spinal bracing is a separate task.',
 'machinesquat':'A guided squat still combines hip/knee extension. Support and lever geometry change trunk loading without changing the exercise into knee extension alone.',
 'split':'Single-leg dominant knee/hip extension adds pelvic control. Gluteus maximus movement is separated from lateral-glute stabilization.',
 'lateralleg':'A lateral lunge/squat includes frontal-plane control and hip adduction as well as hip/knee extension. Adductors remain a group where relative contributions are uncertain.',
 'legpress':'Leg press evidence supports the vasti, gluteus maximus and adductor magnus. Rectus femoris and hamstring accounting require different treatment.',
 'legextension':'Resisted knee extension directly targets the quadriceps, including rectus femoris; it is distinguished from multi-joint pressing.',
 'kneesquat':'Knee-dominant leaning with the hip relatively extended loads knee extensors. Rectus femoris is included without claiming head isolation.',
 'hinge':'A hip hinge loads hip extensors while the trunk is held. Hamstrings remain grouped because the current catalogue cannot separate biceps femoris heads.',
 'goodmorning':'A bar-supported hip hinge loads hip extensors and requires spinal extensor support. The bar is not held as a hand-loaded pulling exercise.',
 'deadlift':'The floor pull combines hip and knee extension with sustained trunk support. Knee bend and range alter hamstring versus quadriceps demand.',
 'sumo':'The floor pull combines hip and knee extension. Sumo and trap-bar mechanics are reviewed separately rather than assumed identical.',
 'thrust':'Bent-knee hip extension directly targets gluteus maximus. Hamstring assistance is not assumed equivalent to a leg curl or long-length hinge.',
 'kickback':'The machine/cable resists hip extension. Knee position influences hamstring assistance; upper-body motion should not supply the movement.',
 'legcurl':'Resisted knee flexion directly loads hamstrings. Hip position changes their lengths but does not remove knee-flexor participation.',
 'gluteham':'Knee flexion is combined with holding or extending the hip; the exact glute contribution depends on whether the hip moves.',
 'abduction':'Resisted hip abduction targets lateral hip musculature. External rotation variants need a different emphasis from pure abduction.',
 'adduction':'Resisted hip adduction targets the adductor group. The exercise does not justify precise credit among every member.',
 'calf':'Plantarflexion with a relatively extended knee loads gastrocnemius. Missing soleus is recorded as a taxonomy limitation.',
 'seatedcalf':'Bent-knee plantarflexion substantially changes gastrocnemius length and contribution. Soleus is an important target missing from this taxonomy.',
 'tibialis':'Dorsiflexion targets tibialis anterior, which has no current target or group. An empty proposal means a taxonomy gap, not absence of muscle work.',
 'backextension':'Hip-dominant and spine-dominant back extensions are different tasks. The default here assumes a Roman-chair hip hinge with a relatively fixed spine.',
 'crunch':'Spinal/pelvic flexion is the intended resisted task. Hip motion alone should not be counted as an abdominal crunch.',
 'situp':'The movement combines trunk flexion with hip flexion. Abdominal work is recorded without pretending the missing hip-flexor group is represented.',
 'legraise':'A leg/knee raise can be mostly hip flexion or include posterior pelvic tilt. Abdominal accounting depends on whether the pelvis actually curls.',
 'flutter':'The abdominals hold the trunk while the hip flexors raise or hold the legs. Isometric contribution depends on challenge and position.',
 'rotation':'Trunk rotation or lateral flexion loads the obliques. Hip/arm-driven movement would change that interpretation.',
 'antirotation':'Resisting trunk rotation is the deliberate loaded task. A stabilizing anatomical role can still receive direct credit when it is the exercise target.',
 'plank':'Resisting trunk extension is the deliberate task. These are isometric training sets, not merely incidental stabilization during another lift.',
 'abwheel':'The rollout increases the trunk-extension moment to resist; shoulder motion can involve lats. Range must be controlled for that interpretation.',
 'sideplank':'Resisting lateral trunk flexion is the central task, with hip and shoulder support. Supporting tissues do not all earn direct hypertrophy credit.',
 'birddog':'Contralateral limb reach is primarily a controlled stabilization task. Ordinary low-load repetitions do not establish full hypertrophy-set equivalence.',
 'shouldertap':'Removing one support requires antirotation and antiextension. The abdominal wall is a deliberate isometric target.',
 'jump':'Jumping uses hip/knee/ankle extension, but a power or conditioning bout is not automatically a resistance-training working set.',
 'swing':'A hip-driven kettlebell swing uses ballistic hip extension. A hard resistance set and a conditioning interval are not assumed interchangeable.',
 'pushpress':'Leg drive assists an overhead press. A push press and a full-squat thruster therefore need different lower-body accounting.',
 'burpee':'A burpee may combine a squat, plank, push-up and jump. Variant and conditioning dose prevent automatic hypertrophy-set equivalence.',
 'walk':'Locomotion involves repeated lower-body work; duration-based activity is recorded as involvement without automatic resistance-set credit.',
 'bike':'Cyclic leg work is conditioning by default. Muscle participation does not establish a comparable hypertrophy dose per logged interval.',
 'rowerg':'Rowing combines leg drive, trunk support and an upper-body pull. The logged interval remains conditioning involvement.',
 'skierg':'A ski-erg stroke uses shoulder/trunk motion with lower-body assistance. Technique and cadence vary; intervals do not become resistance sets.',
 'airbike':'A fan bike combines cyclic leg and arm efforts. The proposal records participation without invented dose equivalence.',
 'ropes':'Rope waves use arm motion and trunk support. Wave pattern and duration prevent a single exact shoulder-portion dose assignment.',
 'mountain':'Alternating knee drives under a plank involve hip flexion and trunk control. Conditioning repetitions do not automatically earn hypertrophy sets.',
 'ambiguous':'The name does not specify one resistance movement well enough to issue a defensible muscle-contribution proposal.'
}
assert set(FAMILY_NOTES)==set(OLD['profiles'])

def build_entry(id,entry):
 family=entry['profile_id'];old=OLD['profiles'][family];name=entry['name'];n=name.lower()
 p=deepcopy(old);p.update(name=name,label=name,reviewed_on='2026-12-08',basis=FAMILY_NOTES[family],exercise_note=name+': '+FAMILY_NOTES[family],reasons={},confidence={},attention='')
 p.pop('note',None)
 p['limits']='These are proposed accounting decisions. Anatomy, acute activation and training outcomes are different evidence types. No muscle-force percentage, personal recovery estimate or exercise-specific fractional coefficient is measured here. Unselected targets are unspecified, not proven inactive.'
 p['assumptions']=old['assumptions']+' Use the recorded setup when reviewing; numbered machine settings are not converted into angles or joint paths.'
 p['sources']=list(old['sources'])
 # Relevant portions are selected; other groups remain unspecified on purpose.
 if family in {'press','incline','pushup','closepress','dip','benchdip','fly','landmine'}:replace(p,g('deltoids'),[FRONT])
 if family in {'shoulder','pushpress'}:
  replace(p,g('deltoids'),[FRONT,SIDE]);replace(p,g('upper_back'),[UPPER,LOWER]);refs(p,'shoulder')
 if family in {'lateral','front'}:replace(p,g('upper_back'),[UPPER,LOWER])
 if family in {'row','bentrow','widerow','reversefly','facepull','kelso'}:replace(p,g('upper_back'),[MID,RHOM])
 if family=='shrug':replace(p,g('upper_back'),[UPPER])
 if family=='upright':replace(p,g('upper_back'),[UPPER]);replace(p,g('deltoids'),[SIDE])
 if family in {'shoulder','lateral','upright'}:
  remove(p,g('rotator_cuff'))
  put(p,'muscle.supraspinatus','assisting','indirect',why='Supraspinatus assists humeral elevation as well as joint control. Indirect credit is proposed separately from the other cuff muscles, not inferred from stabilization alone.',sources=['upper','shoulder'])
  for cuff in ['muscle.infraspinatus','muscle.teres_minor','muscle.subscapularis']:
   put(p,cuff,'stabilizing','none',why='Joint-centering and rotational control are recorded as stabilization here; this is not a resisted external/internal-rotation exercise.',sources=['upper'])
 if family=='pulldown':replace(p,g('deltoids'),[REAR])
 if family in {'row','bentrow','widerow','pulldown','curl','hammer'}:
  replace(p,g('forearms'),[BR]);put(p,WE,'stabilizing','none');refs(p,'elbow','elbow2026')
 if family in {'shrug','kelso','hinge','deadlift','sumo','swing'}:
  replace(p,g('forearms'),[WF,WE])
 if family in {'squat','machinesquat','split','lateralleg','legpress','deadlift','sumo','pushpress'}:replace(p,g('quads'),[VASTI])
 if family in {'squat','machinesquat','split','legpress'}:
  put(p,RF,'assisting','none',why='Rectus femoris participates in knee extension, but simultaneous hip motion and available training evidence do not justify assuming the same direct credit as the vasti.',accounting='low',sources=['lower','legpress'])
 if family in {'legextension','kneesquat'}:replace(p,g('quads'),[VASTI,RF])
 if family in {'squat','machinesquat','split','lateralleg','legpress','hinge','goodmorning','deadlift','sumo','thrust','kickback','gluteham','backextension','swing','pushpress'}:replace(p,g('glutes'),[GM])
 if family in {'squat','machinesquat','split','legpress','hinge','goodmorning','deadlift','sumo','thrust'}:replace(p,g('adductors'),[AM])
 if family in {'calf','seatedcalf','legcurl'}:replace(p,g('calves'),[GAST])
 # Exercise-level departures from the shared starting point.
 if family=='incline':
  replace(p,g('chest'),[CLAV,STERN]);refs(p,'incline')
  note(p,'A moderate incline is assumed. Both chest regions receive direct credit; no arbitrary ratio is used to express the likely clavicular emphasis.')
  attention(p,'Check incline: a steep shoulder-press-like angle may need a different chest/delt decision. A bench position number alone does not establish degrees.')
 if family=='fly' and any(x in n for x in ['incline','low to high','high to low','decline']):
  refs(p,'incline');note(p,'The named angle changes the line of pull, but chest stays unspecified because regional fly training evidence is insufficient to assign a defensible split here.')
 if family=='press' and 'standing cable' in n:
  put(p,g('serratus'),'assisting','indirect',why='The standing press permits scapular protraction; review whether the scapula actually moves rather than treating it like a fixed bench press.',sources=['upper','serratus']);put(p,g('abdominals'),'stabilizing','none');put(p,g('obliques'),'stabilizing','none');refs(p,'serratus')
 if name=='Diamond Push Up':
  put(p,g('serratus'),'assisting','indirect');put(p,g('abdominals'),'stabilizing','none');put(p,g('obliques'),'stabilizing','none');note(p,'Unlike the close-grip bench variant, this bodyweight version has mobile scapulae and a plank support demand.')
 if family=='pushup':note(p,'The ordinary push-up is assumed, not a separate loaded push-up-plus protraction exercise.')
 if family=='landmine':note(p,'The diagonal press remains front-delt focused; the exercise name does not establish the precise bar inclination.')
 if family=='facepull':
  replace(p,g('rotator_cuff'),['muscle.infraspinatus','muscle.teres_minor']);replace(p,g('forearms'),[WE])
  attention(p,'External-rotator credit assumes a resisted rotation finish. A rope row without it should use involvement-only cuff accounting.')
 if family=='row' or family=='bentrow':note(p,'Assumes elbows relatively close to the torso and visible scapular retraction. A high, flared-elbow execution may warrant direct rear-delt credit and less lat credit.')
 if family=='widerow':attention(p,'Confirm the high/wide elbow path. A high-row machine pulled toward the hip may behave more like a lat-focused row.')
 if name=='Chest Supported T Bar Row':note(p,'Chest support removes the deliberate unsupported trunk-holding demand. Rear delts are indirect under the tucked-elbow assumption; middle traps/rhomboids are direct.')
 if family=='kelso':note(p,'The support is on the chest and the elbows stay nearly fixed. Lats and elbow flexors are not automatically credited with a row set.')
 if name=='Row (Dumbbell)':
  put(p,g('lower_back'),'stabilizing','none',why='A hand/knee-supported row is assumed. Unsupported bent-over execution may warrant additional spinal-extensor accounting.',accounting='low',sources=['back'])
  attention(p,'Support is not specified by this name. Review the lower-back contribution if you perform the row unsupported.')
 if name in {'Inverted Row','Ring Row'}:put(p,g('abdominals'),'stabilizing','none');put(p,g('obliques'),'stabilizing','none');note(p,'The torso is held as a bodyweight bridge; the exercise is not chest-supported despite sharing upper-body pulling actions.')
 if name in {'Single Arm Cable Row','Standing Cable Row'}:
  put(p,g('lower_back'),'stabilizing','none');note(p,'Upright torso support is assumed. A bent-over or deliberately torso-driven variation needs a setup-specific revision.')
 if family=='pulldown':
  note(p,'Rear-delt assistance depends on shoulder-extension range. Grip and unilateral execution do not justify inventing separate lower-lat or upper-lat targets.')
  if any(x in n for x in ['chin up','reverse grip']):note(p,'The supinated grip can increase the relevance of biceps brachii, but elbow-flexor work remains indirect in this compound pulling proposal.')
 if family in {'straightpull','dbpullover'}:
  put(p,g('triceps'),'assisting','none',why='The long head can assist shoulder extension while the elbow is held. This is not treated as a direct or fractional elbow-extension set by default.',accounting='low',sources=['upper'])
  attention(p,'Chest/lat emphasis depends on arm path. The triceps long-head distinction cannot be represented by the current head-unspecified target.')
 if family=='curl':
  note(p,'Biceps remains grouped: both biceps brachii and brachialis flex the elbow, and the name alone does not establish a useful split in set credit.')
  if any(x in n for x in ['preacher','spider','concentration']):note(p,'The supported upper arm changes the resistance/length context, but no isolated biceps-head or regional-growth claim is made.')
  if any(x in n for x in ['incline','bayesian']):note(p,'The shoulder-behind-torso position is acknowledged without introducing tempo, stretch weighting or unrepresented biceps-head coefficients.')
 if family=='hammer':
  replace(p,g('biceps'),['muscle.biceps_brachii','muscle.brachialis'])
  if 'reverse curl' in n:
   put(p,'muscle.biceps_brachii','assisting','indirect',why='The pronated grip changes biceps mechanics; reduced credit is an explicit conservative accounting proposal, not evidence that biceps is inactive.',accounting='low',sources=['upper','elbow','elbow2026'])
   note(p,'A pronated grip with a steady wrist is assumed. Brachioradialis and brachialis receive direct credit; wrist extensors are stabilization only.')
  elif 'zottman' in n:note(p,'Supinated lifting and pronated lowering are assumed. Both phases belong to one set; the set is not counted twice.')
  else:note(p,'A neutral grip is assumed. Brachioradialis is a direct elbow-flexion target; this does not prove it is isolated or maximally stimulated.')
 if family=='wrist':
  replace(p,g('forearms'),[WE if 'reverse' in n else WF]);note(p,'The wrist moves through '+('extension' if 'reverse' in n else 'flexion')+' while the forearm is supported; this is distinct from a reverse elbow curl.')
 if family=='extension':
  if 'overhead' in n:
   refs(p,'triceps');note(p,'The overhead position changes long-head length. The study used cable extensions; applying it to this equipment is an inference. Heads remain unspecified because the current taxonomy has no separate triceps-head IDs.')
  if name=='JM Press':
   put(p,g('chest'),'assisting','indirect',why='A JM press can include a short pressing component. This secondary credit is conditional on shoulder movement; a strict elbow-only version should remove it.',accounting='low',sources=['upper']);put(p,FRONT,'assisting','none');attention(p,'Confirm the hybrid press/extension path; this name covers several executions.')
  if name=='Bodyweight Tricep Extension':put(p,g('abdominals'),'stabilizing','none');note(p,'The body is held straight while elbow extension moves it away from the support.')
 if family in {'split','lateralleg'} or any(x in n for x in ['single leg romanian','single leg hip thrust','single leg glute bridge']):
  put(p,MED,'stabilizing','none');note(p,'Pelvic stabilization is recorded separately from dynamic hip extension and does not automatically add an abduction set.')
 if family in {'squat','machinesquat','split','lateralleg'}:note(p,'Hip range and stance can materially change glute/adductor demand; no equal credit for every quadriceps or gluteal member is inferred.')
 if family=='machinesquat':
  if name in {'Squat (Smith Machine)','Front Squat (Smith Machine)','Belt Squat'}:put(p,g('lower_back'),'stabilizing','none');put(p,g('abdominals'),'stabilizing','none')
 if family=='legpress':
  put(p,g('hamstrings'),'assisting','indirect',why='A training study found modest hamstring growth, mainly associated with biceps femoris long head. Indirect credit is a low-confidence convention; it does not establish half a curl set or all-member growth.',accounting='low',sources=['legpress','lower'])
  attention(p,'Hamstring credit is uncertain and modest. Long/short biceps femoris heads are not separate targets here; review the group-level indirect decision.')
  note(p,'Direct targets are the vasti, gluteus maximus and adductor magnus. Rectus femoris is involvement only; this differs from isolated knee extension.')
 if family in {'hinge','goodmorning'}:
  note(p,'The hip-spanning hamstrings are the intended direct targets. The short head of biceps femoris does not cross the hip; group-level credit must not be interpreted as equal credit to every head.')
 if name=='Cable Pull Through':remove(p,WF,WE);note(p,'The cable is held for resistance transfer; grip is not the intended training target.')
 if name=='Trap Bar Deadlift':note(p,'Trap-bar handles and knee travel are evaluated as their own configuration, not as evidence for a wide sumo stance. Handle height can materially change the range.')
 if name=='Sumo Deadlift':note(p,'A wide stance is assumed; this does not establish that all adductor members have identical roles or growth stimulus.')
 if family=='thrust':
  put(p,g('hamstrings'),'assisting','none',why='Bent-knee hip extension permits hamstring assistance, but this proposal does not grant hypertrophy-set credit by default. Longer-knee bridge variants need review.',accounting='low',sources=['hip','lower'])
  note(p,'Gluteus maximus is direct. Hamstrings retain anatomical participation without automatic fractional set credit.')
 if family=='kickback':attention(p,'A bent versus straight knee can change hamstring assistance; review this against your machine/cable setup.')
 if family=='legcurl':
  if 'seated' in n:note(p,'Hip flexion lengthens the hip-spanning hamstrings; the seated/prone trial supports this context without assigning separate numerical member weights.')
  elif 'nordic' in n:note(p,'The Nordic is knee-flexion work with a different resistance curve; seated-versus-prone curl findings are not a direct Nordic comparison.')
  else:note(p,'Hamstrings stay grouped because knee flexion involves several members; no equal regional growth response is implied.')
 if family=='abduction':
  if name=='Clamshell (Resistance Band)':
   replace(p,g('glutes'),[GM,MED]);note(p,'Hip external rotation with bent knees is assumed. Gluteus minimus is not assigned direct external-rotation credit from an abduction template.');attention(p,'External-rotation emphasis is inferred from a conventional clamshell; regional gluteal and deep-rotator targets are incomplete.')
  else:replace(p,g('glutes'),[MED,MIN]);note(p,'The proposed direct targets are gluteus medius and minimus. TFL and deep hip targets are not currently represented; this is not a complete inventory of active tissue.')
 if family in {'calf','seatedcalf'}:
  attention(p,'Taxonomy gap: soleus is not available. The displayed calf contribution covers gastrocnemius only, not the full plantarflexor dose.')
  if family=='seatedcalf':note(p,'Gastrocnemius receives low-confidence indirect credit. This does not substitute for the missing direct soleus assignment.')
 if family=='tibialis':attention(p,'Taxonomy gap: tibialis anterior has no target. Choose Later rather than interpreting an empty proposal as no involvement.')
 if family=='backextension':
  p['assumptions']='A Roman-chair hip hinge with the spine held relatively fixed. A pelvis-fixed spinal-extension machine is a different setup and needs a revised mapping.'
  put(p,g('lower_back'),'stabilizing','indirect',why='Under the hip-hinge assumption the spinal extensors hold the spine rather than dynamically extend it. Indirect credit is an adjustable accounting choice.',accounting='low',sources=['backextension','back'])
  put(p,GM,'direct','direct');put(p,g('hamstrings'),'direct','direct');refs(p,'backextension')
  attention(p,'Check execution: this proposal assumes a hip-hinge Roman-chair extension. A pelvis-fixed spinal-extension machine needs direct lower-back and reduced hip-extensor contributions.')
 if family in {'situp','legraise','flutter','mountain'}:
  attention(p,'Taxonomy gap: iliopsoas/hip flexors are not represented. Abdominal entries do not substitute for them.')
 if family=='legraise':
  p['assumptions']='A deliberate posterior pelvic tilt/pelvic curl accompanies the leg or knee raise. If only the hip moves, review abdominal credit as stabilization instead. Recorded setup is retained without guessed angles.'
  put(p,g('abdominals'),'direct','direct',why='Direct credit assumes active pelvic/trunk flexion. Raising the thigh alone uses hip flexors and does not prove dynamic abdominal work.',accounting='low',sources=['trunk','lower'])
 if family in {'plank','flutter','antirotation','sideplank','shouldertap'}:
  for r in p['roles']:
   if r['volume']=='direct' and r['target_id'] in {g('abdominals'),g('obliques')}:r['role']='stabilizing'
  note(p,'Direct credit denotes the deliberate isometric target and assumes a challenging set. It does not imply that every brief hold equals a hard dynamic set.')
 if family=='sideplank':replace(p,g('glutes'),[MED]);replace(p,g('deltoids'),[SIDE]);attention(p,'Quadratus lumborum is not represented. Shoulder/hip credit is setup-dependent supporting work.')
 if name=='Side Bend (Dumbbell)':attention(p,'Taxonomy gap: quadratus lumborum is not available; oblique credit does not fully represent lateral trunk flexion.')
 if family=='birddog':
  for r in p['roles']:r['volume']='none'
  replace(p,g('glutes'),[GM]);replace(p,g('deltoids'),[FRONT]);note(p,'No automatic working-set credit is proposed for a conventional low-load motor-control drill. Loaded variants require an explicit decision.')
 if family=='shouldertap':replace(p,g('deltoids'),[FRONT])
 if family in {'jump','burpee'}:
  for r in p['roles']:r['volume']='none'
  note(p,'All listed participation is involvement only by default. Deliberately programmed hard resistance sets can be reviewed separately.')
 if name=='Jump Rope':
  p['roles']=[];put(p,GAST,'direct','none');put(p,g('quads'),'assisting','none');put(p,GM,'assisting','none');put(p,g('forearms'),'assisting','none');attention(p,'Soleus is missing. A rope interval is not equivalent to a calf-raise working set.')
 if family=='swing':attention(p,'Ballistic resistance sets and conditioning intervals differ. Current direct credits assume the former; use involvement only for conditioning accounting.')
 if name=='Push Press':
  for id in [VASTI,GM]:put(p,id,'assisting','indirect',why='Brief leg drive assists the overhead lift; it is not assumed equivalent to a full squat set.',accounting='low',sources=['lower'])
  note(p,'This is a dip-and-drive press, not a full squat thruster.')
 if name=='Thruster (Dumbbell)':note(p,'A full squat followed by the press is assumed, supporting direct lower-body credit unlike a short push-press dip.')
 if family in {'walk','bike','rowerg','skierg','airbike','ropes','mountain'}:
  note(p,'The activity remains involvement-only under the app resistance-volume convention, even when it feels strenuous. This is not a claim of zero training benefit.')
 if family=='ambiguous':
  attention(p,{'Aerobics':'Specify the actual activity and whether it is conditioning or resistance work.','Swimming':'Stroke and training format are unspecified; no single resistance-set mapping is justified.','Around the World':'This name can mean different shoulder/chest or kettlebell paths. Specify the equipment and movement before assigning targets.'}[name])
 # Equipment/identity audit: no unknown names are mapped by fuzzy matching.
 equipment='band' if 'resistance band' in n else 'cable' if 'cable' in n else 'machine' if any(x in n for x in ['machine','pec deck','leg press','t bar']) else 'smith' if 'smith' in n else 'free weight' if any(x in n for x in ['dumbbell','barbell','kettlebell','ez bar']) else None
 if equipment:note(p,{'band':'Band tension changes through the movement; no constant-tension assumption is used.','cable':'Cable height and direction must match the intended joint action; a pulley label alone does not fix it.','machine':'The machine lever and support must match the stated action. Seat or handle positions do not establish a universal joint angle.','smith':'The fixed bar path changes balance/support requirements; it does not automatically create a different muscle target.','free weight':'Gravity and the recorded body position determine the resistance direction; no unrecorded angle is inferred.'}[equipment])
 if any(x in n for x in ['single arm','single leg','alternating']):note(p,'Unilateral/alternating execution does not double the underlying set or create a new anatomical identity. Use the existing setup and logging convention.')
 if '(assisted)' in n or '(weighted)' in n:note(p,'Assistance or added resistance changes demand; it does not by itself change the anatomical assignment or earn a fixed stimulus multiplier.')
 # Finalize independent evidence records, preserving target-specific rationales.
 original=p.get('justifications',{});justifications={};assessments={}
 for r in p['roles']:
  id=r['target_id'];why=p['reasons'].get(id) or REASONS.get(id) or original.get(id)
  if not why:
   label=id.split('.')[-1].replace('_',' ')
   why=f'{label.capitalize()} participation follows the stated joint action and support demand. The role and set credit are separate proposed decisions.'
  if r['role']=='stabilizing' and r['volume']=='none':why+=' This supporting role receives involvement-only accounting.'
  if r['volume']=='none' and family in {'jump','burpee','walk','bike','rowerg','skierg','airbike','ropes','mountain','birddog'}:why+=' This activity is not automatically converted into a resistance working set.'
  c=p['confidence'].get(id,{'anatomy':'moderate' if r['role']=='stabilizing' else 'high','accounting':'low' if r['volume']=='indirect' else 'moderate','evidence_ids':p['sources']})
  c['basis']='Biomechanical interpretation informed by the linked evidence; the accounting category is not directly measured.'
  justifications[id]=why;assessments[id]=c
 return {k:v for k,v in {**p,'justifications':justifications,'assessments':assessments}.items() if k not in {'reasons','confidence'}}

def main():
 parser=argparse.ArgumentParser();parser.add_argument('--check',action='store_true');a=parser.parse_args()
 entries={id:build_entry(id,e) for id,e in OLD['exercises'].items()}
 out={'schema_version':2,'version':'3.0.0','catalogue_id':OLD['catalogue_id'],'catalogue_version':OLD['catalogue_version'],'taxonomy_version':OLD['taxonomy_version'],'reviewed_on':'2026-12-08','policy':{'review':'Exact exercise identity; independent proposals; manual acceptance only.','specificity':'Groups by default; selective specific targets where relevant; unselected targets remain unspecified.','accounting':'Direct/indirect/involvement only; optional fractional math stays separate.','confidence':'Qualitative editorial confidence in anatomy and accounting, not a measured probability.','history':'No automatic migration, acceptance or historical backfill.'},'sources':SOURCES,'exercises':entries}
 text=json.dumps(out,ensure_ascii=False,indent=2)+'\n';dest=P/'exercise_proposals_v3.json'
 if a.check:assert dest.read_text()==text,'Exercise proposal audit differs; issue a new version after publication.'
 else:
  assert not dest.exists() or dest.read_text()==text,'Do not overwrite a different versioned proposal bundle.'
  dest.write_text(text)
 print(f'{len(entries)} independent exercise proposals; {len(SOURCES)} sources; version 3.0.0')
if __name__=='__main__':main()
