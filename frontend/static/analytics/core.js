/* Completed-workout overview using the shared rolling/calendar period. */
(()=>{'use strict';
function overview(sessions,days=7,now=Date.now()){
 const period=window.WorkoutTimePeriods.range(window.WorkoutTimePeriods.normalize(days,'7'),now);days=period.key;
 const rows=(sessions||[]).filter(s=>s.status==='completed'&&(!s.import_source||s.import_source.date_confirmed)&&Number.isFinite(Date.parse(s.started_at))&&window.WorkoutTimePeriods.contains(period,s.started_at)).sort((a,b)=>Date.parse(b.started_at)-Date.parse(a.started_at));let seconds=0,missingDurations=0,sets=0;
 for(const s of rows){const from=Date.parse(s.started_at),to=Date.parse(s.ended_at);if((!s.import_source||s.import_source.duration_confirmed)&&Number.isFinite(to)&&to>=from&&to<=now)seconds+=(to-from)/1000;else missingDurations++;for(const e of s.exercises||[])for(const set of e.sets||[])if(window.WorkoutBasicAnalytics?window.WorkoutBasicAnalytics.eligible(set):set.completed&&set.type!=='warmup')sets++;}
 return {days,start:Number.isFinite(period.start)?new Date(period.start).toISOString():null,workouts:rows.length,seconds,sets,missingDurations,recent:rows.slice(0,5)};
}
function weekly(sessions,now=Date.now()){
 const A=window.WorkoutAnalytics,end=Date.parse(A.monday(now)+'T12:00:00Z');
 const bins=Array.from({length:12},(_,i)=>({date:new Date(end-(11-i)*7*A.day).toISOString().slice(0,10),count:0}));
 for(const s of sessions||[]){const time=Date.parse(s.started_at);if(s.status!=='completed'||s.import_source&&!s.import_source.date_confirmed||!Number.isFinite(time)||time>now)continue;const bin=bins.find(b=>b.date===A.monday(time));if(bin)bin.count++;}return bins;
}
function weeklyScale(bins,preferred=7){const n=Number(preferred),minimum=Number.isInteger(n)&&n>=7&&n<=52?n:7;return Math.max(minimum,...bins.map(b=>b.count));}
function weeklyMarkup(sessions,preferred=7,now=Date.now()){
 const bins=weekly(sessions,now),max=weeklyScale(bins,preferred),step=24,top=16,bottom=top+max*step,height=bottom+34;
 const grid=Array.from({length:max+1},(_,n)=>{const y=bottom-n*step;return `<g class="weekly-grid-row" data-weekly-tick="${n}"><path class="analytics-axis" d="M32 ${y}H348"/><text x="24" y="${y+4}" text-anchor="end">${n}</text></g>`;}).join('');
 const bars=bins.map((b,i)=>`<g class="weekly-bar" data-week="${b.date}" data-count="${b.count}"><title>Week of ${b.date}: ${b.count} completed workouts</title>${Array.from({length:b.count},(_,n)=>`<rect class="weekly-segment" x="${39+i*26}" y="${bottom-(n+1)*step+2}" width="16" height="${step-4}" rx="1"/>`).join('')}</g>`).join('');
 return `<div class="weekly-workout-chart"><svg class="analytics-chart" viewBox="0 0 360 ${height}" role="img" aria-label="Completed workouts per week. One segment per workout. Scale zero to ${max}."><desc>${bins.map(b=>`Week of ${b.date}: ${b.count} workouts`).join('; ')}</desc>${grid}${bars}<text x="32" y="${bottom+27}">${bins[0].date}</text><text x="348" y="${bottom+27}" text-anchor="end">${bins.at(-1).date}</text></svg></div>`;
}
function layoutWeeklyCharts(root){
 for(const chart of root.querySelectorAll('.dashboard-module>.basic-weekly>.weekly-workout-chart')){
  const svg=chart.querySelector('svg'),box=chart.getBoundingClientRect();if(!svg||!box.width||!box.height)continue;
  const ticks=[...svg.querySelectorAll('[data-weekly-tick]')],max=ticks.length-1;
  if(chart.closest('.dashboard-size-small')){
   // Use the tile's pixel dimensions so the chart stays compact at every width.
   const width=box.width,height=box.height,left=24,right=width-8,bottom=height-20,step=(bottom-8)/max,slot=(right-left)/12;
   const gap=step>=3?Math.min(2,step*.2):0,visibleTicks=new Set([0,Math.round(max/2),max]);
   svg.setAttribute('viewBox',`0 0 ${width} ${height}`);
   for(const tick of ticks){const n=Number(tick.dataset.weeklyTick),y=bottom-n*step;tick.style.display=visibleTicks.has(n)?'':'none';tick.querySelector('path').setAttribute('d',`M${left} ${y}H${right}`);tick.querySelector('text').setAttribute('x',left-6);tick.querySelector('text').setAttribute('y',y+4);}
   [...svg.querySelectorAll('.weekly-bar')].forEach((bar,index)=>[...bar.querySelectorAll('rect')].forEach((rect,i)=>{rect.setAttribute('x',left+index*slot+slot*.18);rect.setAttribute('width',slot*.64);rect.setAttribute('y',bottom-(i+1)*step+gap/2);rect.setAttribute('height',step-gap);rect.setAttribute('rx',Math.min(1,(step-gap)/2));}));
   [...svg.querySelectorAll(':scope>text')].forEach((label,i)=>{label.setAttribute('x',i?right:left);label.setAttribute('y',bottom+18);});
   continue;
  }
  const height=Math.max(50+max*24,box.height*360/box.width),bottom=height-34,step=(bottom-16)/max;
  const viewBox=`0 0 360 ${height}`;if(svg.getAttribute('viewBox')===viewBox)continue;
  svg.setAttribute('viewBox',viewBox);
  for(const tick of ticks){const y=bottom-Number(tick.dataset.weeklyTick)*step;tick.querySelector('path').setAttribute('d',`M32 ${y}H348`);tick.querySelector('text').setAttribute('y',y+4);}
  for(const bar of svg.querySelectorAll('.weekly-bar'))[...bar.querySelectorAll('rect')].forEach((rect,i)=>{rect.setAttribute('y',bottom-(i+1)*step+2);rect.setAttribute('height',step-4);});
  for(const label of svg.querySelectorAll(':scope>text'))label.setAttribute('y',bottom+27);
 }
}
window.WorkoutCoreAnalytics={overview,weekly,weeklyScale,weeklyMarkup,layoutWeeklyCharts};})();
