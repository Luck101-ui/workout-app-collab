/* Browse existing records; collections never create or reclassify exercises. */
(function(root,factory){const api=factory(typeof module==='object'?require('./disciplines.js'):root.WorkoutDisciplines);if(typeof module==='object')module.exports=api;if(root)root.WorkoutExerciseCollections=api;})(typeof window!=='undefined'?window:null,function(D){
'use strict';
const definitions=[
 {id:'calisthenics',label:'Calisthenics',icon:'accessibility',discipline:'calisthenics',tagline:'Bodyweight strength & skill',intro:'Explore bodyweight movements, holds and their assisted or weighted variations.',direction:'Skill paths',idea:'A future skill view could connect foundations, variations and advanced skills, with prerequisites and practice milestones. For now, explore the exercises alphabetically; this is not a difficulty ranking.'},
 {id:'plyometrics',label:'Plyometrics',icon:'up',tagline:'Jumps & explosive movement',ids:['ex-box-jump','ex-jump-squat','ex-jump-rope'],intro:'A starter collection of jumping exercises from your library.',direction:'Movement families',idea:'A future view could organise jumps by movement pattern and training purpose, with technique guides alongside each family.'},
 {id:'hiit',label:'HIIT',icon:'timer',tagline:'Exercises for interval sessions',ids:['ex-air-bike','ex-battle-ropes','ex-burpee','ex-jump-rope','ex-mountain-climber','ex-rowing-machine','ex-stationary-bike'],intro:'A starter selection for interval sessions. HIIT is a workout format: the work, recovery and intensity define the session, rather than the exercise alone.',direction:'Session building',idea:'A future view could organise exercises by equipment and session format, then connect them to work and recovery intervals.'},
 {id:'powerlifting',label:'Powerlifting',icon:'dumbbell',discipline:'powerlifting',tagline:'Squat, bench press & deadlift',intro:'Browse the main lifts and the assistance exercises already classified in your library.',direction:'Lift-focused guides',idea:'A future view could connect each main lift to technical practice, assistance work and progress over time.'},
 {id:'olympic_weightlifting',label:'Olympic lifting',icon:'trophy',discipline:'olympic_weightlifting',tagline:'Snatch, clean & jerk',intro:'Explore the competition lifts, their variations and related assistance exercises.',direction:'Technique pathways',idea:'A future view could connect positions, lift variations and technical drills to the full lifts.'},
 {id:'bodybuilding',label:'Bodybuilding',icon:'anatomy',discipline:'bodybuilding',tagline:'Muscle-focused resistance training',intro:'Browse resistance exercises classified for bodybuilding in your library.',direction:'Muscle-focused browsing',idea:'A future view could organise exercises by target muscle, equipment and the role they play in a session.'},
 {id:'cardio',label:'Cardio',icon:'history',discipline:'cardio',tagline:'Endurance & conditioning',intro:'Explore the cardio exercises available in your library.',direction:'Training purpose',idea:'A future view could connect activities to different session purposes and duration-based plans.'}
];
function get(id){return definitions.find(d=>d.id===id)||null;}
function matches(e,id){
 const d=get(id);if(!d||e.archived||e.deleted)return false;
 if(d.discipline)return D.matches(e,d.discipline);
 // Explicit starter lists, not equipment/name guesses or saved discipline overrides.
 return d.ids.includes(e.id)&&D.catalogue.exercises[e.id]?.name===e.name;
}
function rows(exercises,id,query='',role=''){
 const d=get(id);return exercises.filter(e=>matches(e,id)&&D.matchesQuery(e,query)&&(!role||d.discipline&&D.matches(e,d.discipline,role))).sort((a,b)=>a.name.localeCompare(b.name));
}
return Object.freeze({definitions,get,matches,rows});
});
