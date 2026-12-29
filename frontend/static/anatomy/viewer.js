import * as THREE from './vendor/build/three.module.js';
import {OrbitControls} from './vendor/examples/jsm/controls/OrbitControls.js';
import {prepare} from './resources.js';
import {createExplorerFocus} from './focus.js';
import {anatomicalInventory,searchAnatomy,SUPERFICIAL_REGION} from './inventory.js';
import {exerciseHighlights} from './metrics.js';
import {recoveryColor,recoveryWeights,recoveryLabels,latestWork,workAgeLabel,recentGroupWork} from './recovery.js';
import {historyRange,historyMetrics,setColor,greenScale} from './history.js';
import {createRangePicker} from './range-picker.js';
import {inspectionGroups,inspectGroup,createGroupInspector} from './group-inspection.js';
import {bindHorizontalSwipe} from './horizontal-swipe.js';
import {bindRotationMomentum} from './rotation-momentum.js';
import {bindPinchZoom} from './pinch-zoom.js';
const asset=name=>new URL(name,import.meta.url).href;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const palette={neutral:0xb9bec1,bone:0xc2c1b9,direct:0xf26042,assisting:0xe8b65d,stabilizing:0x799bc0,volume:0x42bd8c};
function groupModel(meshes){
 const group=new THREE.Group();for(const data of meshes){const geometry=new THREE.BufferGeometry();for(const [key,a] of Object.entries(data.attributes))geometry.setAttribute(key,new THREE.BufferAttribute(a.array,a.itemSize,a.normalized));if(data.index)geometry.setIndex(new THREE.BufferAttribute(data.index,1));
 const material=new THREE.MeshStandardMaterial({color:data.userData.layer==='skeleton'?palette.bone:palette.neutral,roughness:.74,metalness:.03,vertexColors:!!geometry.getAttribute('color')}),mesh=new THREE.Mesh(geometry,material);mesh.userData=data.userData;group.add(mesh);}return group;
}
export async function mount(root,{getData,subscribe,exerciseId=null,initialMode=null,dashboard=false,prepared=null}={}){
 let interactive=!dashboard,readyToReveal=false,revealed=false;
 const abort=new AbortController();let disposed=false,renderer,controls,observer,group,unsubscribe,frame=0,ticker,revealFrame=0,revealTimer=0;
 const preferences=()=>window.WorkoutPreferences?.get()||window.WorkoutAnatomySettings.normalize({});
 const state={mode:exerciseId?'exercise':window.WorkoutAnatomySettings.views.some(([key])=>key===initialMode)?initialMode:preferences().anatomyViewOrder[0],target:'rectus femoris',query:'',region:'',includeTissues:false,layers:{'superficial muscles':true,'deep muscles':true,skeleton:true},isolate:false,exercise:exerciseId||'',role:'total',period:'last7',rangeOptions:{},estimates:true,reveal:false};
 const preview=root.querySelector('[data-anatomy-preview]');
 if(!preview)root.innerHTML='<p class="sheet-note" role="status" data-anatomy-loading>Preparing model…</p>';
 root.setAttribute('aria-busy','true');
 const dispose=()=>{disposed=true;abort.abort();clearInterval(ticker);cancelAnimationFrame(frame);cancelAnimationFrame(revealFrame);clearTimeout(revealTimer);observer?.disconnect();unsubscribe?.();controls?.dispose();group?.traverse(m=>{m.geometry?.dispose();m.material?.dispose();});renderer?.dispose();renderer?.forceContextLoss();};
 root.anatomyDispose=dispose;
 try{
  const {mapping,structures,meshes}=await (prepared||prepare());if(disposed)return dispose;
  const anatomy=anatomicalInventory(structures),anatomyById=new Map(anatomy.map(s=>[s.id,s]));if(!anatomyById.has(state.target))state.target=anatomy[0].id;
  const targets=mapping.targets,byId=new Map(targets.map(t=>[t.entity_id,t])),pickGroups=inspectionGroups(window.WorkoutTaxonomy?.groups||[],targets);
  let inspector=null,selectedGroup=null;
  root.innerHTML=`<div class="anatomy-controls"><label>View<select data-anatomy-mode><option value="explore">Explore muscles</option><option value="exercise">Exercise mapping</option><option value="recent">Recent muscle work</option><option value="volume">Estimated sets</option></select></label><div data-anatomy-target-label><label>Search muscles<input type="search" data-anatomy-search placeholder="Name or group · e.g. quads, rotator cuff" aria-label="Search muscles"></label><div class="anatomy-pickers"><label><span class="sr-only">Region</span><select data-anatomy-region aria-label="Region"><option value="${SUPERFICIAL_REGION}">Visible muscles</option><option value="">All regions</option>${[...new Set(anatomy.filter(s=>s.kind!=='Associated tissue').map(s=>s.region))].map(r=>`<option>${esc(r)}</option>`).join('')}</select></label><label><span class="sr-only">Muscle</span><select data-anatomy-target aria-label="Muscle"></select></label></div><p class="anatomy-result-count" data-anatomy-count></p><details class="anatomy-browse"><summary>Browse and isolate</summary><div class="anatomy-camera"><button type="button" data-anatomy-step="-1">Previous</button><button type="button" data-anatomy-step="1">Next</button></div><label class="anatomy-reveal"><input type="checkbox" data-anatomy-isolate>Isolate selected muscle</label><label class="anatomy-reveal"><input type="checkbox" data-anatomy-tissues>Include tendons and other tissues</label></details></div><label data-anatomy-exercise-label hidden>Exercise<button type="button" class="focus-lift-select" data-anatomy-exercise aria-label="Choose exercise" aria-haspopup="dialog">Choose an exercise</button></label></div><fieldset class="anatomy-layers"><legend>Visible layers</legend>${[['superficial muscles','Superficial'],['deep muscles','Deep'],['skeleton','Skeleton']].map(([id,label])=>`<label><input type="checkbox" data-anatomy-layer="${id}" checked>${label}</label>`).join('')}</fieldset><div class="anatomy-stage"><canvas aria-label="Rotatable anatomical muscle model" tabindex="0"></canvas><p class="anatomy-loading" role="status">Loading model…</p></div><div class="anatomy-camera" aria-label="Model camera"><button type="button" data-anatomy-camera="front">Front</button><button type="button" data-anatomy-camera="back">Back</button><button type="button" data-anatomy-camera="left">Side</button><button type="button" data-anatomy-camera="reset">Reset</button></div><label class="anatomy-reveal"><input type="checkbox" data-anatomy-reveal>Reveal hidden target muscles</label><div class="anatomy-metric-controls" hidden><label>Exposure<select data-anatomy-role><option value="total">Estimated sets</option><option value="direct">Direct</option><option value="assisting">Indirect</option></select></label><p class="anatomy-range" data-anatomy-range></p></div><p class="anatomy-legend" data-anatomy-legend></p><p class="anatomy-status" data-anatomy-status role="status" aria-live="polite"></p><details class="anatomy-details"><summary>Mapping detail</summary><div data-anatomy-detail></div></details><details class="anatomy-details"><summary>Model credits and limitations</summary><p>Écorché by Charleeh, based on BodyParts3D © Database Center for Life Science and Z-Anatomy by Gauthier Kervyn. Model: <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>. Three.js: MIT.</p><p>Display changes: neutral shading, target colours and grouped rendering. Geometry and anatomical names come from the source model. Some neck structures are absent; collections can be partially represented. A highlight is not a measurement of individual muscle stimulus.</p><p><a href="${asset('assets/ecorche.glb')}" download>Download source model</a> · <a href="${asset('assets/ATTRIBUTION.md')}" target="_blank" rel="noopener">Full attribution</a> · <a href="https://github.com/Charleeh/ecorche" target="_blank" rel="noopener noreferrer">Source project</a></p></details>`;
  const $=s=>root.querySelector(s),canvas=$('canvas'),stage=$('.anatomy-stage');
  if(preview){preview.classList.remove('anatomy-stage');preview.classList.add('is-overlay');stage.append(preview);}
  // Move controls without replacing the canvas or its OrbitControls.
  const modeSelect=$('[data-anatomy-mode]');modeSelect.parentElement.hidden=true;
  const menu=document.createElement('details');menu.className='anatomy-menu';
  menu.innerHTML='<summary aria-label="Viewer options" title="Viewer options"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18"><circle cx="4" cy="9" r="1.4" fill="currentColor"/><circle cx="9" cy="9" r="1.4" fill="currentColor"/><circle cx="14" cy="9" r="1.4" fill="currentColor"/></svg></summary><div class="anatomy-menu-content"><h3>Viewer mode</h3><div class="anatomy-view-tabs" role="group" aria-label="Viewer mode"></div><section class="anatomy-display-options"><h3>Display options</h3></section><details class="anatomy-selection-options"><summary>Selection options</summary></details></div>';
  stage.append(menu);const viewbar=menu.querySelector('.anatomy-view-tabs');
  function orderTabs(){viewbar.innerHTML=preferences().anatomyViewOrder.map(key=>{const label=window.WorkoutAnatomySettings.views.find(v=>v[0]===key)[1];return `<button type="button" data-anatomy-view="${key}" aria-pressed="${state.mode===key}">${label}</button>`;}).join('');}
  orderTabs();
  const display=menu.querySelector('.anatomy-display-options');display.append($('.anatomy-layers'),$('[data-anatomy-reveal]').parentElement);
  display.insertAdjacentHTML('afterbegin','<label><input type="checkbox" data-setting="anatomyAutoReveal" data-anatomy-auto>Auto-reveal selected muscle</label>');
  const selection=menu.querySelector('.anatomy-selection-options');selection.append($('[data-anatomy-search]').parentElement,$('[data-anatomy-isolate]').parentElement,$('[data-anatomy-tissues]').parentElement,$('[data-anatomy-count]'));
  menu.querySelectorAll('input[type="checkbox"]').forEach(input=>{const label=input.parentElement,text=label.textContent;label.className='anatomy-switch-row';label.textContent='';const title=document.createElement('span');title.textContent=text;const control=document.createElement('span');control.className='core-switch';input.setAttribute('role','switch');const track=document.createElement('span');track.className='core-switch-track';track.setAttribute('aria-hidden','true');control.append(input,track);label.append(title,control);});
  const cameraBar=$('.anatomy-camera[aria-label="Model camera"]');cameraBar.insertBefore(cameraBar.querySelector('[data-anatomy-camera="left"]'),cameraBar.querySelector('[data-anatomy-camera="back"]'));cameraBar.setAttribute('role','group');stage.append(cameraBar);
  const panel=document.createElement('section');panel.className='anatomy-view-options';panel.setAttribute('aria-label','Selected view options');root.append(panel);
  panel.innerHTML='<h3 class="sr-only" data-view-heading>Explore muscles</h3>';
  const steps=$('.anatomy-browse .anatomy-camera');steps.className='anatomy-muscle-steps';
  steps.querySelectorAll('button').forEach(b=>{b.setAttribute('aria-label',b.dataset.anatomyStep==='-1'?'Previous muscle':'Next muscle');b.title=b.getAttribute('aria-label');b.textContent=b.dataset.anatomyStep==='-1'?'‹':'›';});
  $('.anatomy-pickers').append(steps);$('.anatomy-browse').remove();
  panel.append($('.anatomy-controls'));
  const context=document.createElement('section');context.className='anatomy-context-options';context.setAttribute('aria-label','Current view options');menu.querySelector('.anatomy-menu-content').insertBefore(context,display);
  context.append($('[data-anatomy-exercise-label]'),$('.anatomy-metric-controls'));
  const accountingNote=document.createElement('p');accountingNote.className='anatomy-accounting-note';panel.append(accountingNote);
  const viewOptions=document.createElement('button');viewOptions.type='button';viewOptions.className='anatomy-context-button';viewOptions.hidden=true;viewOptions.innerHTML='<span></span><span aria-hidden="true">Options ›</span>';panel.append(viewOptions);
  viewOptions.addEventListener('click',()=>{menu.open=true;$('[data-anatomy-exercise]').focus({preventScroll:true});context.scrollIntoView({block:'nearest'});},{signal:abort.signal});
  $('[data-anatomy-exercise-label]').insertAdjacentHTML('beforeend','<button type="button" class="text-button" data-action="review-attributions">Review muscle mappings</button>');
  const scale=document.createElement('div');scale.className='anatomy-fatigue-scale';scale.hidden=true;scale.setAttribute('aria-label','Recent-work starting colour intensity');panel.append(scale);
  const volumeScale=document.createElement('div');volumeScale.className='anatomy-volume-scale';volumeScale.hidden=true;volumeScale.setAttribute('aria-label','Estimated set colour scale');panel.append(volumeScale);
  const historyControls=document.createElement('label');historyControls.className='anatomy-history-controls';historyControls.hidden=true;historyControls.innerHTML='<span>Include estimated mappings</span><span class="core-switch"><input type="checkbox" role="switch" aria-label="Include estimated mappings" data-anatomy-estimates checked><span class="core-switch-track" aria-hidden="true"></span></span>';context.append(historyControls);
  context.append($('[data-anatomy-status]'),$('[data-anatomy-legend]'));
  const recoveryDetails=document.createElement('details');recoveryDetails.className='anatomy-recovery-details';recoveryDetails.hidden=true;
  recoveryDetails.innerHTML='<summary>Muscle group work details</summary><label>Muscle group<select data-recovery-muscle aria-label="Muscle group work detail"></select></label><div data-recovery-explanation></div><button type="button" class="text-button" data-recovery-reveal>Reveal coloured muscles</button>';
  context.insertBefore(recoveryDetails,$('[data-anatomy-status]')); 
  recoveryDetails.addEventListener('change',()=>update(),{signal:abort.signal});
  recoveryDetails.querySelector('[data-recovery-reveal]').addEventListener('click',()=>{
   state.reveal=true;$('[data-anatomy-reveal]').checked=true;
   for(const layer of ['superficial muscles','deep muscles']){state.layers[layer]=true;$(`[data-anatomy-layer="${layer}"]`).checked=true;}
   update();closeMenu(true);
  },{signal:abort.signal});
  root.querySelectorAll(':scope > .anatomy-details').forEach(el=>el.remove());
  function closeMenu(focus=false){menu.open=false;if(focus)menu.querySelector(':scope > summary').focus({preventScroll:true});}
  document.addEventListener('pointerdown',e=>{if(menu.open&&!menu.contains(e.target))closeMenu();},{signal:abort.signal});
  menu.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();closeMenu(true);}},{signal:abort.signal});
  const overlay=document.createElement('div');overlay.className='anatomy-navigation';overlay.innerHTML=`<label class="anatomy-pan-x"><span class="sr-only">Move model horizontally</span><input aria-label="Move model horizontally" type="range" min="-1" max="1" step=".01" value="0" data-camera-pan="x"></label><label class="anatomy-pan-y"><span class="sr-only">Move model vertically</span><input aria-label="Move model vertically" type="range" min="-1" max="1" step=".01" value="0" data-camera-pan="y"></label><div class="anatomy-zoom"><button type="button" data-camera-zoom="out" aria-label="Zoom out">−</button><button type="button" data-camera-zoom="in" aria-label="Zoom in">+</button></div>`;stage.append(overlay);
  if(dashboard){
   root.dataset.dashboardViewer='true';
   overlay.querySelector('.anatomy-pan-x').remove();
   const lift=overlay.querySelector('[data-camera-pan="y"]');lift.setAttribute('aria-label','Camera height');lift.setAttribute('aria-orientation','vertical');lift.parentElement.querySelector('span').textContent='Camera height';
   const zoom=overlay.querySelector('.anatomy-zoom');
   display.insertAdjacentHTML('beforeend','<h3>Zoom</h3>');
   const menuZoom=document.createElement('div');menuZoom.className='anatomy-menu-zoom';menuZoom.append(...zoom.children);display.append(menuZoom);
   zoom.innerHTML='<button type="button" data-camera-interactive aria-label="Interactive model" aria-pressed="false"><span>Interactive</span><small>Off</small></button>';
   zoom.append(cameraBar.querySelector('[data-anatomy-camera="reset"]'));cameraBar.remove();
  }
  let volumeBar=null,recentBar=null;
  if(dashboard){
   volumeBar=document.createElement('section');volumeBar.className='anatomy-dashboard-bar anatomy-volume-bar';volumeBar.hidden=true;volumeBar.setAttribute('aria-label','Estimated sets controls');
   const metricControls=$('.anatomy-metric-controls'),role=$('[data-anatomy-role]');role.parentElement.firstChild.replaceWith(Object.assign(document.createElement('span'),{className:'sr-only',textContent:'Set type'}));role.setAttribute('aria-label','Set type');role.options[0].textContent='Total';volumeBar.append(metricControls);
   recentBar=document.createElement('section');recentBar.className='anatomy-dashboard-bar anatomy-recent-bar';recentBar.hidden=true;recentBar.setAttribute('aria-label','Recent muscle work');
   const muscle=$('[data-recovery-muscle]'),label=muscle.parentElement;label.firstChild.replaceWith(Object.assign(document.createElement('span'),{className:'sr-only',textContent:'Muscle group'}));muscle.setAttribute('aria-label','Recent work muscle group');recentBar.append(label);
   recentBar.insertAdjacentHTML('beforeend','<output class="anatomy-work-age"><small>Last logged work</small><span data-work-age>No mapped work</span></output>');
   const groupSteps=document.createElement('div');groupSteps.className='anatomy-recent-steps';groupSteps.setAttribute('role','group');groupSteps.setAttribute('aria-label','Step through muscle groups');
   groupSteps.innerHTML='<button type="button" data-recovery-step="-1" data-help-id="attribute.recoveryMuscle" aria-label="Previous muscle group" title="Previous muscle group">‹</button><button type="button" data-recovery-step="1" data-help-id="attribute.recoveryMuscle" aria-label="Next muscle group" title="Next muscle group">›</button>';
   recentBar.append(groupSteps);
   groupSteps.addEventListener('click',event=>{const button=event.target.closest('[data-recovery-step]');if(!button||button.disabled||!muscle.options.length)return;muscle.selectedIndex=(muscle.selectedIndex+Number(button.dataset.recoveryStep)+muscle.options.length)%muscle.options.length;update();},{signal:abort.signal});
   root.append(volumeBar,recentBar);
  }
  const inspectButton=document.createElement('button');inspectButton.type='button';inspectButton.className='secondary full';inspectButton.dataset.inspectionOpen='';inspectButton.dataset.helpId='attribute.inspectionOpen';inspectButton.textContent='Inspect muscle group';inspectButton.hidden=!pickGroups.length;inspectButton.setAttribute('aria-haspopup','dialog');display.prepend(inspectButton);
  inspectButton.addEventListener('click',()=>{closeMenu();inspector?.open(selectedGroup?.id||pickGroups[0]?.id,menu.querySelector('summary'))},{signal:abort.signal});
  canvas.setAttribute('aria-description','Tap a muscle group for details. Taps also work when Interactive is Off. The Viewer options menu offers the same group details.');
  const rangePicker=createRangePicker(stage,{container:volumeBar||stage,compact:dashboard,signal:abort.signal,getPhases:()=>getData?.().phases||[],onOpen:()=>closeMenu(),onChange:value=>{state.period=value.key;state.rangeOptions=value;update();}});
  if(volumeBar)volumeBar.prepend(volumeBar.querySelector('.anatomy-range-rail'));
  menu.addEventListener('toggle',()=>{if(menu.open)rangePicker.close();},{signal:abort.signal});
  function populateAnatomy(){const list=searchAnatomy(anatomy,state.query,state.region,state.includeTissues),select=$('[data-anatomy-target]');select.innerHTML=list.length?[...new Set(list.map(s=>s.region))].map(region=>`<optgroup label="${esc(region)}">${list.filter(s=>s.region===region).map(s=>`<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}</optgroup>`).join(''):'<option value="">No matches — clear search or region</option>';if(list.length&&!list.some(s=>s.id===state.target))state.target=list[0].id;if(!list.length)state.target='';select.value=state.target;$('[data-anatomy-count]').textContent=`${list.length} matches · both sides selected together`;root.querySelectorAll('[data-anatomy-step]').forEach(b=>b.disabled=!list.length);return list;}

  populateAnatomy();$('[data-anatomy-region]').value=state.region;$('[data-anatomy-mode]').value=state.mode;$('[data-anatomy-target]').value=state.target;
  renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'low-power'});renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.75));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.25;
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(33,1,.05,20);scene.add(new THREE.HemisphereLight(0xe9f1ff,0x40474a,2.2));const key=new THREE.DirectionalLight(0xffffff,3.5);key.position.set(2,3,4);scene.add(key);const fill=new THREE.DirectionalLight(0xbfdcff,1.7);fill.position.set(-3,1,-3);scene.add(fill);
  controls=new OrbitControls(camera,canvas);controls.enableDamping=false;controls.minDistance=.6;controls.maxDistance=5;controls.maxPolarAngle=Math.PI*.96;controls.minPolarAngle=Math.PI*.04;controls.screenSpacePanning=true;controls.listenToKeyEvents(canvas);controls.touches.ONE=THREE.TOUCH.ROTATE;controls.touches.TWO=THREE.TOUCH.DOLLY_PAN;
  function render(){frame=0;if(!disposed&&root.isConnected&&!document.hidden){root.dataset.cameraPosition=camera.position.toArray().join(',');root.dataset.cameraTarget=controls.target.toArray().join(',');renderer.render(scene,camera);if(readyToReveal)showReady();}}
  function requestRender(){if(!frame&&!disposed)frame=requestAnimationFrame(render);}
  let panValues={x:0,y:0},focusEngine,focusResult=null,focusKey='',manualPose=null,horizontalSwipe,momentum,pinchZoom;
  const modelCenter=new THREE.Vector3(),rotationAxis=new THREE.Vector3(0,1,0);let modelYaw=0;
  function applyInteraction(){
   if(!dashboard)return;
   horizontalSwipe?.cancel();momentum?.cancel();pinchZoom?.cancel();
   controls.enabled=interactive;canvas.style.touchAction=interactive?'none':'pan-y';canvas.tabIndex=interactive?0:-1;
   root.dataset.interactive=String(interactive);
   const button=$('[data-camera-interactive]');button.setAttribute('aria-pressed',String(interactive));button.querySelector('small').textContent=interactive?'On':'Off';button.title=interactive?'Use horizontal rotation, pinch zoom, camera height and page scrolling':'Enable free rotation and two-finger panning';
  }
  applyInteraction();
  let fittedView=null;
  const manualCamera=()=>{manualPose=null;fittedView=null;};
  controls.addEventListener('start',manualCamera);
  canvas.addEventListener('keydown',event=>{if(controls.enabled&&['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key))manualCamera();},{signal:abort.signal});
  // Fit actual vertices, rather than a padded box, so the head and feet nearly
  // reach the card edges without cropping toes or projecting wider limbs out.
  function fitDashboard(direction,center){
   const right=new THREE.Vector3().crossVectors(camera.up,direction).normalize(),up=new THREE.Vector3().crossVectors(direction,right).normalize();
   const tanY=Math.tan(THREE.MathUtils.degToRad(camera.fov/2)),tanX=tanY*camera.aspect,point=new THREE.Vector3();
   const each=visit=>{for(const mesh of group.children){const position=mesh.geometry.attributes.position;for(let i=0;i<position.count;i++){point.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld).sub(center);visit(point.dot(right),point.dot(up),point.dot(direction));}}};
   let distance=0;
   for(let pass=0;pass<2;pass++){
    distance=controls.minDistance;
    each((x,y,z)=>{distance=Math.max(distance,Math.abs(y)/(tanY*.97)+z,Math.abs(x)/(tanX*.96)+z)});
    if(pass===0){let bottom=Infinity,top=-Infinity;each((x,y,z)=>{const projected=y/((distance-z)*tanY);bottom=Math.min(bottom,projected);top=Math.max(top,projected)});center.addScaledVector(up,(top+bottom)*.5*distance*tanY);}
   }
   return distance;
  }
  function setCamera(which){
   horizontalSwipe?.cancel();momentum?.cancel();pinchZoom?.cancel();
   if(dashboard&&which==='reset')which='front';
   manualCamera();panValues={x:0,y:0};root.querySelectorAll('[data-camera-pan]').forEach(el=>el.value='0');
   const box=group?new THREE.Box3().setFromObject(group):new THREE.Box3(new THREE.Vector3(-.4,0,-.2),new THREE.Vector3(.4,1.8,.2)),size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());
   const tangent=Math.tan(THREE.MathUtils.degToRad(camera.fov/2));let distance=1.1*Math.max(size.y/(2*tangent),Math.max(size.x,size.z)/(2*tangent*camera.aspect));
   const directions={front:[0,0,1],back:[0,0,-1],left:[1,0,0],reset:[.2,.04/distance,1]},direction=new THREE.Vector3(...(directions[which]||directions.front));
   if(dashboard&&group){direction.normalize();distance=fitDashboard(direction,center);fittedView=which;}
   controls.target.copy(center);camera.position.copy(center).addScaledVector(direction,distance);controls.update();requestRender();
  }
  let renderWidth=0,renderHeight=0;
  function resize(){
   const width=stage.clientWidth,height=stage.clientHeight;if(!width||!height)return;
   stage.classList.toggle('anatomy-stage-compact',height<274);stage.style.setProperty('--anatomy-stage-height',height+'px');stage.style.setProperty('--pan-track-length',Math.max(0,$('.anatomy-pan-y').clientHeight)+'px');rangePicker.layout();
   if(width===renderWidth&&height===renderHeight)return;
   momentum?.cancel();renderWidth=width;renderHeight=height;renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();
   if(dashboard&&group&&fittedView)setCamera(fittedView);
   // Resizing clears the canvas. Paint in this ResizeObserver turn, before the
   // browser can present an empty frame while its toolbar is moving.
   if(frame){cancelAnimationFrame(frame);frame=0;}render();
  }
  function applyRenderSettings(){momentum?.cancel();const prefs=window.WorkoutPreferences?.get()||{};renderer.toneMappingExposure=Number(prefs.anatomyLighting)||1.25;controls.rotateSpeed=(Number(prefs.anatomySensitivity)||1)*.9;requestRender();}
  applyRenderSettings();document.addEventListener('change',e=>{if(e.target.dataset.setting?.startsWith('anatomy'))applyRenderSettings();},{signal:abort.signal});
  function rotateModel(angle){
   modelYaw+=angle;
   camera.position.sub(modelCenter).applyAxisAngle(rotationAxis,angle).add(modelCenter);
   controls.target.sub(modelCenter).applyAxisAngle(rotationAxis,angle).add(modelCenter);
  }
  root.addEventListener('input',e=>{const axis=e.target.dataset.cameraPan;if(!axis)return;horizontalSwipe?.cancel();momentum?.cancel();pinchZoom?.cancel();manualCamera();const value=Number(e.target.value),delta=value-panValues[axis];panValues[axis]=value;
   if(dashboard&&axis==='y'){
    // Move the body with the slider: shift camera/target oppositely without changing angle or zoom.
    const lift=-delta*camera.position.distanceTo(controls.target)*.5;camera.position.y+=lift;controls.target.y+=lift;
   }else{
    const distance=camera.position.distanceTo(controls.target),direction=new THREE.Vector3();camera.updateMatrixWorld();direction.setFromMatrixColumn(camera.matrix,axis==='x'?0:1).multiplyScalar(-delta*distance*.5);camera.position.add(direction);controls.target.add(direction);
   }
   controls.update();requestRender();
  },{signal:abort.signal});
  root.addEventListener('click',e=>{if(dashboard&&e.target.closest('[data-camera-interactive]')){interactive=!interactive;applyInteraction();}const zoom=e.target.closest('[data-camera-zoom]');if(zoom){manualCamera();const offset=camera.position.clone().sub(controls.target),distance=THREE.MathUtils.clamp(offset.length()*(zoom.dataset.cameraZoom==='in'?.8:1.25),controls.minDistance,controls.maxDistance);camera.position.copy(controls.target).add(offset.setLength(distance));controls.update();requestRender();}const view=e.target.closest('[data-anatomy-view]');if(view){modeSelect.value=view.dataset.anatomyView;modeSelect.dispatchEvent(new Event('change',{bubbles:true}));closeMenu(true);}},{signal:abort.signal});
  observer=new ResizeObserver(resize);observer.observe(stage);resize();setCamera('front');controls.addEventListener('change',requestRender);
  canvas.addEventListener('webglcontextlost',event=>{momentum?.cancel();event.preventDefault();context.hidden=false;menu.open=true;$('[data-anatomy-status]').hidden=false;$('[data-anatomy-status]').textContent='The 3D view paused. Close and reopen it to reload; your workout data is unaffected.';},{signal:abort.signal});
  if(disposed)return dispose;group=groupModel(meshes);scene.add(group);group.updateMatrixWorld(true);new THREE.Box3().setFromObject(group).getCenter(modelCenter);root.dataset.modelCenter=modelCenter.toArray().join(',');focusEngine=createExplorerFocus(group);setCamera('front');$('.anatomy-loading').remove();root.dataset.renderGroups=String(group.children.length);
  function markInspectedGroup(value){
   selectedGroup=value;const names=new Set(value?.names||[]);
   for(const mesh of group.children){mesh.material.emissive.set(names.has(mesh.userData.name)?0x237ab3:0x000000);mesh.material.emissiveIntensity=names.has(mesh.userData.name)?.35:0;}
   root.dataset.inspectedGroup=value?.id||'';root.dataset.inspectedSurfaces=String(group.children.filter(m=>names.has(m.userData.name)).length);requestRender();
  }
  inspector=createGroupInspector({groups:pickGroups,signal:abort.signal,stage,anchor:menu.querySelector('summary'),onSelect:value=>{markInspectedGroup(value);const select=$('[data-recovery-muscle]');if(value&&state.mode==='recent'&&select.value!==value.id){select.value=value.id;update();}},read:selected=>{
   const data=getData?.()||{},now=Date.now();return inspectGroup(selected,targets,data,{now,kind:state.mode==='volume'?'volume':'fatigue',range:historyRange(state.period,now,{...state.rangeOptions,phase:(data.phases||[]).find(p=>p.id===state.rangeOptions.phaseId)}),includeEstimates:state.estimates&&(window.WorkoutBasicAnalyticsUI?.libraryDefaults()!==false),recoveryHours:preferences().anatomyRecoveryHours,mapper:window.WorkoutMapping,source:window.WorkoutBasicAnalyticsUI?.mappingSource()||'current',groups:window.WorkoutTaxonomy.groups});
  }});
  const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2(),pointers=new Set();let tap=null;
  if(dashboard)horizontalSwipe=bindHorizontalSwipe(canvas,{enabled:()=>!interactive,claim:()=>{if(tap)tap.cancelled=true;},rotate:delta=>{
   manualCamera();rotateModel(-delta/Math.max(1,canvas.clientWidth)*Math.PI*2*controls.rotateSpeed);
   controls.update();requestRender();
  },signal:abort.signal});
  if(dashboard)pinchZoom=bindPinchZoom(canvas,{enabled:()=>!interactive,signal:abort.signal,claim:()=>{horizontalSwipe?.cancel();momentum?.cancel();if(tap)tap.cancelled=true;},zoom:scale=>{
   manualCamera();const offset=camera.position.clone().sub(controls.target),distance=THREE.MathUtils.clamp(offset.length()*scale,controls.minDistance,controls.maxDistance);
   camera.position.copy(controls.target).add(offset.setLength(distance));controls.update();requestRender();
  }});
  const orbitOffset=new THREE.Vector3(),orbitAngles=new THREE.Spherical();
  momentum=bindRotationMomentum(canvas,{root,signal:abort.signal,
   mode:()=>dashboard&&!interactive?'yaw':controls.enabled?'orbit':null,
   yawDelta:(pixels,kind)=>-pixels/Math.max(1,kind==='yaw'?canvas.clientWidth:canvas.clientHeight)*Math.PI*2*controls.rotateSpeed,
   allowed:()=>!matchMedia('(prefers-reduced-motion: reduce)').matches&&document.documentElement.dataset.reducedMotion!=='true',
   read:kind=>{if(kind==='yaw')return [modelYaw,0];orbitAngles.setFromVector3(orbitOffset.copy(camera.position).sub(controls.target));return [orbitAngles.theta,orbitAngles.phi];},
   rotate:(yaw,pitch,kind)=>{
    if(kind==='yaw')rotateModel(yaw);
    else{orbitAngles.setFromVector3(orbitOffset.copy(camera.position).sub(controls.target));orbitAngles.theta+=yaw;orbitAngles.phi=THREE.MathUtils.clamp(orbitAngles.phi+pitch,controls.minPolarAngle,controls.maxPolarAngle);camera.position.copy(controls.target).add(orbitOffset.setFromSpherical(orbitAngles));}
    // Already inside the momentum RAF: draw this pose now, without a second
    // queued frame that can make fast rotation look uneven.
    controls.update();cancelAnimationFrame(frame);render();
   }
  });
  canvas.addEventListener('pointerdown',event=>{
   pointers.add(event.pointerId);if(pointers.size>1){if(tap)tap.cancelled=true;return;}if(event.button!==0)return;
   tap={id:event.pointerId,x:event.clientX,y:event.clientY,scrollX:window.scrollX,scrollY:window.scrollY,time:performance.now(),cancelled:false};
  },{capture:true,signal:abort.signal});
  canvas.addEventListener('pointermove',event=>{if(tap&&Math.hypot(event.clientX-tap.x,event.clientY-tap.y)>8)tap.cancelled=true;},{capture:true,passive:true,signal:abort.signal});
  window.addEventListener('pointercancel',event=>{pointers.delete(event.pointerId);tap=null;},{capture:true,signal:abort.signal});
  window.addEventListener('pointerup',event=>{
   pointers.delete(event.pointerId);const candidate=tap;tap=null;
   if(!candidate||candidate.id!==event.pointerId||candidate.cancelled||pointers.size||performance.now()-candidate.time>650||Math.hypot(event.clientX-candidate.x,event.clientY-candidate.y)>8||Math.abs(window.scrollY-candidate.scrollY)>4||Math.abs(window.scrollX-candidate.scrollX)>4)return;
   if(!canvas.contains(event.target))return;const x=event.clientX,y=event.clientY;
   queueMicrotask(()=>{if(disposed||inspector.isOpen())return;const box=canvas.getBoundingClientRect();pointer.set((x-box.left)/box.width*2-1,-(y-box.top)/box.height*2+1);camera.updateMatrixWorld();raycaster.setFromCamera(pointer,camera);
    const hit=raycaster.intersectObjects(group.children.filter(m=>m.visible&&m.material.opacity>.2),false)[0];if(!hit)return;
    const selected=pickGroups.find(g=>g.names.includes(hit.object.userData.name));if(selected){
     closeMenu();rangePicker.close();inspector.open(selected.id,canvas.tabIndex===0?canvas:menu.querySelector('summary'),{x,y});}
   });
  },{capture:true,signal:abort.signal});
  const exerciseTitle=exercise=>window.WorkoutExerciseIdentity?.displayName(exercise)||exercise?.name;
  function populateExercises(){const button=$('[data-anatomy-exercise]'),list=(getData?.().exercises||[]).filter(e=>!e.archived).sort((a,b)=>a.name.localeCompare(b.name)),exercise=list.find(e=>e.id===state.exercise);button.innerHTML=`<span>${esc(exerciseTitle(exercise)||'Choose an exercise')}</span><span aria-hidden="true">⌄</span>`;return list;}
  const surfaceOnly=()=>state.mode==='explore'&&state.region===SUPERFICIAL_REGION;
  function applyAutoReveal(){
   const enabled=preferences().anatomyAutoReveal===true,active=enabled&&state.mode==='explore'&&!!state.target;
   $('[data-anatomy-auto]').checked=enabled;$('[data-anatomy-auto]').closest('label').hidden=state.mode!=='explore';
   const nextKey=JSON.stringify([active,state.mode,state.region,state.target,state.layers,state.isolate,state.reveal]);
   if(nextKey!==focusKey){
    momentum?.cancel();focusKey=nextKey;focusResult=null;
    if(active){
     manualPose??={position:camera.position.clone(),target:controls.target.clone(),pan:{...panValues}};
     const names=anatomyById.get(state.target)?.names||[],targets=group.children.filter(m=>names.includes(m.userData.name));
     const started=performance.now();focusResult=focusEngine.plan({camera,orbitTarget:controls.target,targets,frontBackOnly:surfaceOnly()});root.dataset.autoFocusMs=String(Math.round(performance.now()-started));
     if(focusResult?.moved){fittedView=null;camera.position.copy(focusResult.position);controls.target.copy(focusResult.target);panValues={x:0,y:0};root.querySelectorAll('[data-camera-pan]').forEach(el=>el.value='0');controls.update();}
    }else if(manualPose){camera.position.copy(manualPose.position);controls.target.copy(manualPose.target);panValues=manualPose.pan;root.querySelectorAll('[data-camera-pan]').forEach(el=>el.value=String(panValues[el.dataset.cameraPan]));manualPose=null;controls.update();}
   }
   if(active&&focusResult&&!surfaceOnly()){for(const mesh of focusResult.targets)mesh.visible=true;for(const mesh of focusResult.blockers){mesh.material.transparent=true;mesh.material.opacity=.08;mesh.material.depthWrite=false;mesh.renderOrder=1;mesh.material.needsUpdate=true;}}
   root.dataset.autoFocus=active?'on':'off';root.dataset.autoRevealCount=String(active?focusResult?.blockers.size||0:0);root.dataset.cameraPosition=camera.position.toArray().join(',');
  }
  function update(){
   if(disposed)return;root.dataset.viewMode=state.mode;root.querySelectorAll('[data-anatomy-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.anatomyView===state.mode)));$('[data-view-heading]').textContent={explore:'Explore muscles',exercise:'Exercise mapping',recent:'Recent muscle work',volume:'Estimated sets'}[state.mode];const data=getData?.()||{},list=populateExercises(),metric=['recent','volume'].includes(state.mode),isExercise=state.mode==='exercise';let highlight={},surfaceHighlight={},detail='',status='',legend='',historyNote='',rangeNote='';
   $('[data-anatomy-reveal]').closest('label').hidden=surfaceOnly();
   selection.hidden=state.mode!=='explore';$('[data-anatomy-target-label]').hidden=isExercise||metric;$('[data-anatomy-exercise-label]').hidden=!isExercise;$('.anatomy-metric-controls').hidden=state.mode!=='volume';scale.hidden=state.mode!=='recent';volumeScale.hidden=state.mode!=='volume';historyControls.hidden=!metric;recoveryDetails.hidden=state.mode!=='recent';
   if(state.mode==='explore'){
    const t=anatomyById.get(state.target);if(t)for(const name of t.names)highlight[name]={role:'direct',intensity:1};
    status=t?`${t.name} · ${t.region}${t.layers.every(layer=>!state.layers[layer])&&!state.isolate&&(!preferences().anatomyAutoReveal||surfaceOnly())?' · selected layer is hidden':''}`:'No anatomical structures match your search.';
    detail=t?`<p>${esc(t.kind)} · source: ${esc(t.sources.join(', '))}</p><p>Matching left and right structures are highlighted together. Separately modelled heads remain selectable. Some source structures contain several muscles in one mesh and cannot be separated here.</p><p>Browse regions and familiar search terms are for finding anatomy only. Your exercise-attribution catalogue and training credits are unchanged.</p>`:'';
    legend='Red: selected anatomical structure · grey: other structures. No training attribution is changed.';
   }else if(isExercise){
    const ex=list.find(e=>e.id===state.exercise),info=exerciseHighlights(ex,targets);highlight=info.targets;status=!ex?'Choose an exercise to see its saved mapping.':info.status==='unmapped'?'This exercise has no saved muscle attribution.':info.status==='none'?'This exercise is explicitly saved with no attribution.':`${exerciseTitle(ex)} · saved exercise default`;
    legend=info.status==='groups'?'Group-level mapping · grey anatomy means individual contributions are unspecified.':'Red: main mover · amber: assisting · blue: stabilizer · grey: unassigned or unspecified. Actual execution may need a setup-specific override.';
    const groupDetails=info.groups?.length?'<p>Unspecified group contributions are listed without individual-muscle shading.</p><ul>'+info.groups.map(r=>`<li>${esc(window.WorkoutTaxonomy.groupFor(r.target_id)?.label||r.target_id)} — ${esc(window.WorkoutMapping.volumes[r.volume])} · portion unspecified</li>`).join('')+'</ul>':'';
    const specificDetails=Object.keys(highlight).length?'<ul>'+Object.entries(highlight).map(([id,r])=>`<li>${esc(byId.get(id).label)} — ${esc(r.role)}${byId.get(id).coverage==='partial'?' (partial model coverage)':byId.get(id).coverage==='unavailable'?' (not represented in this model)':''}</li>`).join('')+'</ul>':'';
    detail=(info.detailStatus?`<p>Anatomical detail: ${esc(info.detailStatus)}. Only reviewed detail is shaded; group accounting does not assign credit to each member.</p>`:'')+specificDetails+groupDetails||'<p>Use Edit Exercise or Review muscle mappings to save roles. Draft proposals are not applied here.</p>';
   }else{
    const prefs=preferences(),now=Date.now(),hours=prefs.anatomyRecoveryHours,range=historyRange(state.period,now,{...state.rangeOptions,phase:(data.phases||[]).find(p=>p.id===state.rangeOptions.phaseId)}),result=historyMetrics(data.sessions,targets,{now,range,kind:state.mode==='recent'?'fatigue':'volume',includeEstimates:state.estimates&&(window.WorkoutBasicAnalyticsUI?.libraryDefaults()!==false),recoveryHours:hours,exercises:data.exercises,mapper:window.WorkoutMapping,source:window.WorkoutBasicAnalyticsUI?.mappingSource()||'current',groups:window.WorkoutTaxonomy.groups}),format=h=>Number(h.toFixed(2));
    accountingNote.hidden=false;accountingNote.textContent=[state.mode==='recent'?'Recent exposure · not measured recovery':'Estimated sets · direct + ½ indirect',result.estimatedSets?result.estimatedSets+' sets use estimates':'',Object.keys(result.excluded).some(reason=>/Imported|Date/.test(reason))?'Unconfirmed records excluded':''].filter(Boolean).join(' · ');
    const coverage=`${result.mapped} of ${result.eligible} eligible logged sets mapped · ${result.estimatedSets} use estimates · ${result.unknown} unmapped${result.explicitNone?` · ${result.explicitNone} with no counting attribution`:''}.`;
    historyNote=`${state.estimates?'Library guidance can estimate missing mappings. Group-only sets shade the whole group; individual muscle allocation stays unspecified.':'Reviewed only: unreviewed, missing and group-only anatomy stays grey.'} Saved reviewed mappings take priority. Broad-group shading does not measure each member’s contribution. No workout records are changed.`;
    root.dataset.historyEligible=String(result.eligible);root.dataset.historyEstimated=String(result.estimatedSets);root.dataset.historyMapped=String(result.mapped);
    if(state.mode==='recent'){
     const grouped=recentGroupWork(pickGroups,result.surfaces,now,hours),groupById=new Map(pickGroups.map(g=>[g.id,g]));
     for(const [name,r] of Object.entries(result.surfaces))if(r.intensity>0)surfaceHighlight[name]={role:'direct',intensity:r.intensity,recovery:true};
     const active=Object.values(grouped).filter(r=>r.recoveryState==='active').length;
     status=`${active} muscle groups within the ${hours}-hour window · direct, indirect and involvement-only work. ${coverage}`;
     legend=`Instructive beta based on logged exercise involvement and time since training, not measured recovery. Each contribution fades independently; the strongest remaining red wins. Grey means window elapsed or no usable mapping, not confirmed recovery. ${state.estimates?'Includes estimated mappings.':'Reviewed mappings only.'}`;
     scale.innerHTML=[...Object.entries(recoveryWeights).map(([id,value])=>[id,id==='involvement'?'Involved':recoveryLabels[id],value]),['elapsed','Elapsed',0]].map(([id,label,value])=>`<div><span class="fatigue-swatch" style="background:#${recoveryColor(value).toString(16).padStart(6,'0')}"></span><strong>${label}</strong><small>${value?value*100+'%':'Grey'}</small></div>`).join('')+`<small class="recovery-scale-caption">Starting intensity · fades over ${hours}h</small>`;
     const explain=r=>{
      const stateText=r.recoveryState==='unknown'?'No usable mapped exposure. This can mean no logged work or missing/excluded mapping; grey does not establish recovery.':r.recoveryState==='elapsed'?'Window elapsed. Grey does not confirm recovery.':`${Math.round(r.intensity*100)}% red intensity · strongest remaining contribution: ${recoveryLabels[r.dominant.role]}.`;
      const clocks=Object.entries(recoveryLabels).filter(([role])=>r.exposures[role]).map(([role,label])=>{const e=r.exposures[role],age=(now-e.time)/3600000;return `<li>${label}: ${esc(e.exercise||'Logged exercise')} · ${format(age)}h ago · ${age>=hours?'window elapsed':format(hours-age)+'h left'}${e.estimated?' · estimated mapping':''}</li>`;}).join('');
      return `<p>${stateText}</p>${clocks?'<ul>'+clocks+'</ul>':''}`;
     };
     const select=$('[data-recovery-muscle]'),previous=select.value,entries=Object.entries(result.targets);
     const options=[...pickGroups].sort((a,b)=>a.label.localeCompare(b.label)).map(g=>`<option value="${esc(g.id)}">${esc(g.label)}</option>`).join('');
     if(select.innerHTML!==options)select.innerHTML=options;
     if(grouped[previous])select.value=previous;
     $('[data-recovery-explanation]').innerHTML=select.value?'<p>Both sides and all mapped areas in this group. Tap the model for individual areas and contributing exercises.</p>'+explain(grouped[select.value]):'<p>No muscle groups available.</p>';
     if(recentBar){
      recentBar.querySelectorAll('[data-recovery-step]').forEach(button=>button.disabled=select.options.length<2);
      const latest=latestWork(grouped[select.value]?.exposures,now),age=workAgeLabel(latest?.time,now),output=recentBar.querySelector('output'),name=groupById.get(select.value)?.label||'Selected muscle group';
      output.querySelector('small').textContent=latest?.estimated?'Last work · estimated':'Last logged work';
      $('[data-work-age]').textContent=age;output.dataset.lastWork=latest?new Date(latest.time).toISOString():'';
      output.title=latest?`${new Date(latest.time).toLocaleString()} · ${latest.exercise||'Logged exercise'}${latest.estimated?' · estimated mapping':''}`:'No usable mapped work for this muscle group in the available history.';
      output.setAttribute('aria-label',`${name}: ${age}${latest?.estimated?' · estimated mapping':''}`);root.dataset.recentTarget=select.value;
     }

     detail='<ul class="fatigue-targets">'+entries.map(([id,r])=>`<li data-recovery-target="${esc(id)}" data-recovery-state="${r.recoveryState}" data-recovery-intensity="${r.intensity}"><strong>${esc(byId.get(id).label)}</strong>${explain(r)}</li>`).join('')+'</ul><p>100% / 60% / 30% are visual weights, not fatigue ratios. Contributions use separate clocks and never add together. Warm-ups, unchecked sets and future timestamps are excluded. Completed sets in active workouts count. Set count, load and effort do not amplify the colour.</p>';
    }else{
     const field=state.role==='assisting'?'indirect':state.role,count=r=>r[field],max=Math.max(0,...Object.values(result.volumeSurfaces).map(count)),label={total:'Estimated sets',direct:'Direct',assisting:'Indirect'}[state.role];
     for(const [name,r] of Object.entries(result.volumeSurfaces))if(count(r)>0)surfaceHighlight[name]={role:'direct',intensity:count(r)/max,volume:true,count:count(r),max};
     rangePicker.update(true,range);root.dataset.rangeStart=String(range.start);root.dataset.rangeEnd=String(range.end);root.dataset.volumeMaximum=String(max);$('[data-anatomy-range]').textContent=range.description;$('[data-anatomy-range]').hidden=true;rangeNote=range.description;
     const hex=n=>'#'+n.toString(16).padStart(6,'0');
     volumeScale.innerHTML=max?`<div class="volume-scale-zero"><span style="background:${hex(greenScale.neutral)}"></span>0</div><div class="volume-scale-positive"><div style="background:${max===1?hex(greenScale.high):`linear-gradient(90deg,${hex(greenScale.low)},${hex(greenScale.high)})`}"></div><p><span>0.5 sets</span><span>${max} ${max===1?'set':'sets'} · most</span></p></div>`:`<div class="volume-scale-zero"><span style="background:${hex(greenScale.neutral)}"></span>0</div><p>No mapped sets in this range.</p>`;
     status=coverage;
     legend=`${label} · ${range.label}. ${state.role==='total'?'Direct × 1 + indirect × 0.5, counted once per set on each model area. ':''}Pale to dark green shows fewer to more sets; darkest = ${max}. The scale recalibrates for this range and exposure. Whole-group shading shows group totals, not each muscle’s allocation. ${state.estimates?'Includes estimated mappings.':'Reviewed mappings only.'}`;
     const rows=Object.entries(result.targets).filter(([,r])=>r.total);detail=rows.length?'<ul>'+rows.map(([id,r])=>`<li data-volume-target="${esc(id)}" data-direct="${r.direct}" data-indirect="${r.indirect}" data-total="${r.total}">${esc(byId.get(id).label)}: ${r.direct} direct · ${r.indirect} indirect · ${r.total} estimated sets${r.estimated?` · ${r.estimated} with estimated mapping`:''}</li>`).join('')+'</ul>':Object.keys(result.volumeGroups).length?'<p>Sets are mapped to whole groups; individual muscle allocation is unspecified.</p>':'<p>No mapped volume in this window.</p>';
     const groupRows=Object.entries(result.volumeGroups);if(groupRows.length)detail+='<h4>Whole-group estimates · area split unspecified</h4><ul>'+groupRows.map(([id,r])=>`<li data-volume-group="${esc(id)}" data-total="${r.total}">${esc(window.WorkoutTaxonomy.groupFor(id)?.label||id)}: ${r.direct} direct · ${r.indirect} indirect · ${r.total} estimated sets</li>`).join('')+'</ul>';
     detail+='<p>A set contributes once per target/model area; overlapping collections and their members are deduplicated on each surface. Counts across different muscles must not be summed into a workout total. Zero/grey does not establish recovery or absence of training.</p>';
    }
    $('[data-anatomy-estimates]').dataset.helpContext=JSON.stringify([coverage,historyNote]);
    $('[data-anatomy-role]').dataset.helpContext=JSON.stringify([rangeNote,legend].filter(Boolean));
    detail=`<p>${coverage}</p>${Object.keys(result.excluded||{}).length?'<p>Excluded: '+Object.entries(result.excluded).map(([reason,n])=>n+' · '+esc(reason)).join('; ')+'.</p>':''}<p>${historyNote}</p><p>${result.fallbackSets} sets use current-library estimates because their historical mapping is missing; ${result.proposedSets} use library/proposed estimates; ${result.groupSets} have group-level attribution. Group-only volume does not assign numbers to individual muscles. Current-library estimates may change when mappings are edited.</p>`+detail;
   }
   // Dashboard history modes use compact bars; full viewers retain their scales and notes.
   if(volumeBar)volumeBar.hidden=state.mode!=='volume';if(recentBar)recentBar.hidden=state.mode!=='recent';
   panel.hidden=dashboard&&metric;
   if(!metric)accountingNote.hidden=true;if(state.mode!=='volume')rangePicker.update(false);
   context.hidden=state.mode==='explore'&&!!state.target;viewOptions.hidden=!isExercise;cameraBar.hidden=metric;
   viewOptions.querySelector('span').textContent=$('[data-view-heading]').textContent;viewOptions.setAttribute('aria-label',$('[data-view-heading]').textContent+' options');
   $('[data-anatomy-legend]').hidden=metric||state.mode==='explore';$('[data-anatomy-status]').hidden=metric||state.mode==='explore'&&!!state.target;$('[data-anatomy-legend]').textContent=legend;$('[data-anatomy-status]').textContent=status;
   const help=[['Current view',status],['Date range',rangeNote],['How to read it',legend],['How history is mapped',historyNote],['More detail','Settings → Core plugins → Muscle Visualizer contains the Viewer guide, Current view data and recovery-window settings.']].filter(([,text])=>text);
   root.anatomyInfo={heading:$('[data-view-heading]').textContent,context:esc(status),legend:esc(legend),range:esc(rangeNote),detail,help};
   for(const mesh of group.children){
    const matches=(metric?[surfaceHighlight[mesh.userData.name]]:state.mode==='explore'?[highlight[mesh.userData.name]]:mesh.userData.targets.map(id=>highlight[id])).filter(Boolean),h=matches.sort((a,b)=>b.intensity-a.intensity||(a.role==='direct'?-1:1))[0],m=mesh.material;
    mesh.visible=state.mode==='explore'&&state.isolate?!!h:!!state.layers[mesh.userData.layer];
    m.color.set(mesh.userData.layer==='skeleton'?palette.bone:palette.neutral);if(h?.volume)m.color.set(setColor(h.count,h.max));else if(h?.recovery)m.color.set(recoveryColor(h.intensity));else if(h)m.color.lerp(new THREE.Color(h.volume?palette.volume:palette[h.role]),h.intensity);
    const ghost=state.reveal&&!surfaceOnly()&&!h&&mesh.userData.layer!=='skeleton';m.transparent=ghost;m.opacity=ghost?.1:1;m.depthWrite=!ghost;mesh.renderOrder=ghost?1:0;m.needsUpdate=true;
   }
   applyAutoReveal();
   if(selectedGroup)markInspectedGroup(selectedGroup);inspector?.refresh();
   root.dataset.historyColored=String(Object.keys(surfaceHighlight).length);root.dataset.selectedStructure=state.mode==='explore'?state.target:'';root.dataset.highlightedStructures=String(group.children.filter(m=>m.visible&&state.mode==='explore'&&anatomyById.get(state.target)?.names.includes(m.userData.name)).length);requestRender();
  }
  root.addEventListener('input',event=>{if(event.target.matches('[data-anatomy-search]')){state.query=event.target.value;populateAnatomy();update();}},{signal:abort.signal});
  root.addEventListener('change',event=>{const e=event.target;if(e.matches('[data-anatomy-auto]'))return;if(e.matches('[data-anatomy-region]')){state.region=e.value;populateAnatomy();}if(e.matches('[data-anatomy-tissues]')){state.includeTissues=e.checked;populateAnatomy();}if(e.matches('[data-anatomy-layer]'))state.layers[e.dataset.anatomyLayer]=e.checked;if(e.matches('[data-anatomy-isolate]'))state.isolate=e.checked;if(e.matches('[data-anatomy-mode]'))state.mode=e.value;if(e.matches('[data-anatomy-target]'))state.target=e.value;if(e.matches('[data-anatomy-role]'))state.role=e.value;if(e.matches('[data-anatomy-estimates]'))state.estimates=e.checked;if(e.matches('[data-anatomy-reveal]'))state.reveal=e.checked;update();},{signal:abort.signal});
  $('[data-anatomy-exercise]').addEventListener('click',()=>{const parent=window.WorkoutExercisePicker.parent();if(parent?.type==='anatomy')parent.exerciseId=state.exercise;window.WorkoutExercisePicker.open({singleSelect:true,selected:state.exercise?[state.exercise]:[],returnTo:parent,restoreSelector:'[data-anatomy-exercise]',onSelect:exercise=>{state.exercise=exercise.id;if(parent?.type==='anatomy')parent.exerciseId=exercise.id;if(!disposed)update();}});},{signal:abort.signal});
  root.addEventListener('click',event=>{const step=event.target.closest('[data-anatomy-step]');if(step){const list=populateAnatomy();if(list.length){state.target=list[(list.findIndex(s=>s.id===state.target)+Number(step.dataset.anatomyStep)+list.length)%list.length].id;populateAnatomy();update();}}const e=event.target.closest('[data-anatomy-camera]');if(e)setCamera(e.dataset.anatomyCamera);},{signal:abort.signal});
  document.addEventListener('workout-preferences-changed',()=>{if(!disposed){applyRenderSettings();orderTabs();update();}},{signal:abort.signal});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)update();},{signal:abort.signal});unsubscribe=subscribe?.(update);ticker=setInterval(()=>{if(!document.hidden&&['recent','volume'].includes(state.mode))update();},60000);update();
  function showReady(){
   if(revealed)return;revealed=true;root.dataset.state='ready';root.setAttribute('aria-busy','false');
   if(!preview)return;
   const reveal=()=>{preview.classList.add('is-ready');revealTimer=setTimeout(()=>preview.remove(),180);};
   if(matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.dataset.reducedMotion==='true')preview.remove();
   else revealFrame=requestAnimationFrame(reveal);
  }
  // Readiness means an actual frame has drawn. If hidden, the visibility handler
  // renders and reveals on return; the rest of the app never waits for this.
  readyToReveal=true;if(frame){cancelAnimationFrame(frame);frame=0;}render();
  return dispose;
 }catch(error){if(!disposed){dispose();root.dataset.state='error';root.setAttribute('aria-busy','false');root.innerHTML=window.WorkoutAnatomy.placeholder({dashboard,initialMode,exerciseId});const status=root.querySelector("[data-anatomy-loading]");status.setAttribute("role","alert");status.textContent="The 3D model could not load. Reopen this view while connected to retry.";console.warn('Anatomy viewer:',error.message);}return dispose;}
}
