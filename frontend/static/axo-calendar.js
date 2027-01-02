// Local calendar dates use the planner's Monday-based week. Elapsed time uses instants.
(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./planner.js'));
 else root.WorkoutAxoCalendar=factory(root.WorkoutPlanner);
})(globalThis,function(planner){
 'use strict';
 const weekdays=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
 const aliases=[['monday','mon'],['tuesday','tues','tue'],['wednesday','weds','wed'],['thursday','thurs','thur','thu'],['friday','fri'],['saturday','sat'],['sunday','sun']];
 const weekdayIndex=new Map(aliases.flatMap((names,i)=>names.map(name=>[name,i])));
 const months='january february march april may june july august september october november december'.split(' ');
 const monthNumbers=new Map(months.flatMap((name,i)=>[[name,i+1],[name.slice(0,3),i+1]]));
 monthNumbers.set('sept',9);
 const monthPattern=Array.from(monthNumbers.keys()).sort((a,b)=>b.length-a.length).join('|');
 const weekdayPattern=aliases.flat().join('|');
 const weekdayNumber=name=>weekdayIndex.get(name)??weekdayIndex.get(name.replace(/s$/,''));
 const ordinal='\\d{1,2}(?:st|nd|rd|th)?';
 const namedPattern='(?:'+ordinal+'\\s+(?:of\\s+)?(?:'+monthPattern+')|(?:'+monthPattern+')\\.?\\s+'+ordinal+')(?:\\.?(?:\\s*,\\s*|\\s+)\\d{4})?';
 const monthDay='\\d{1,2}(?:st|nd|rd|th)(?:\\s+of\\s+(?:this|next|last)\\s+month)?';
 const dayOffset='(?:in\\s+\\d+\\s+(?:days?|weeks?|months?|years?)|\\d+\\s+(?:days?|weeks?|months?|years?)\\s+(?:ago|from now))';
 const tokenPattern=new RegExp('\\b(?:\\d{4}-\\d{1,2}-\\d{1,2}|\\d{1,2}[/-]\\d{1,2}(?:[/-]\\d{2,4})?|'+namedPattern+'|'+monthDay+'|day after tomorrow|day before yesterday|today|tomorrow|yesterday|'+dayOffset+'|(?:'+weekdayPattern+')s?)\\b','gi');
 const dayMillis=86400000;
 const clarify=message=>({kind:'clarify',message});
 const dateHelp='Which date do you mean? Use a weekday or write the month, day and year.';
 const numberWords=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve'];
 // A named week's possessive is often typed without its apostrophe. Leave
 // counted durations such as "two weeks" alone.
 function normalizeWeekPossessive(text){
  return String(text).replace(/\b((?:this|current|next|coming|last|previous|the|my)\s+(?:(?:training|workout)\s+)?week)(?:['’‘]s|s)(?=\s+[a-z])/gi,'$1');
 }
 function clean(text){
  return normalizeWeekPossessive(text).toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ').trim().replace(/[?!.]+$/,'')
   .replace(/\b(half an hour|quarter of an hour)\b/g,m=>m==='half an hour'?'30 minutes':'15 minutes')
   .replace(/\b(a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?=(?:seconds?|minutes?|hours?|days?|weeks?|months?|years?)\b)/g,(_,word)=>(word==='a'||word==='an'?1:numberWords.indexOf(word))+' ');
 }
 const iso=(year,month,day)=>[year,String(month).padStart(2,'0'),String(day).padStart(2,'0')].join('-');
 function dateResult(date){
  return planner.validDate(date)?{kind:'date',date}:clarify('That date does not exist. Which date did you mean?');
 }
 function shiftDate(date,days){
  if(!planner.validDate(date)||!Number.isSafeInteger(days)||Math.abs(days)>3652059)return clarify(dateHelp);
  const ms=Date.parse(date+'T12:00:00Z')+days*dayMillis;
  return dateResult(new Date(ms).toISOString().split('T')[0]);
 }
 // Month and year offsets keep the day when possible, otherwise use the destination month's last day.
 function calendarOffset(date,amount,unit){
  if(!planner.validDate(date)||!Number.isSafeInteger(amount))return clarify(dateHelp);
  if(unit==='day'||unit==='week')return shiftDate(date,unit==='week'?amount*7:amount);
  if(!['month','year'].includes(unit))return clarify(dateHelp);
  const [year,month,day]=date.split('-').map(Number);
  const index=year*12+month-1+amount*(unit==='year'?12:1);
  const y=Math.floor(index/12),m=index-y*12+1;
  if(y<1000||y>9999)return clarify(dateHelp);
  const last=new Date(Date.UTC(y,m,0)).getUTCDate();
  return dateResult(iso(y,m,Math.min(day,last)));
 }
 function daysBetween(start,end){
  if(!planner.validDate(start)||!planner.validDate(end))throw new RangeError('Expected two calendar dates.');
  return (Date.parse(end+'T12:00:00Z')-Date.parse(start+'T12:00:00Z'))/dayMillis;
 }
 function weekdayOf(date){
  if(!planner.validDate(date))throw new RangeError('Expected a calendar date.');
  return (new Date(date+'T12:00:00Z').getUTCDay()+6)%7;
 }
 function weekdayTokens(text){return Array.from(clean(text).matchAll(new RegExp('\\b(?:'+weekdayPattern+')s?\\b','g')),m=>weekdayNumber(m[0]));}
 function resolveWeekday(token,query,today,past){
  const offset=weekdayNumber(token)-weekdayOf(today);
  if(/\b(last|previous) week\b/.test(query))return shiftDate(today,offset-7);
  if(/\b(?:next|coming) week\b/.test(query))return shiftDate(today,offset+7);
  if(/\b(?:this )?coming\b/.test(query))return shiftDate(today,offset<0?offset+7:offset);
  if(/\b(?:this|current week)\b/.test(query))return shiftDate(today,offset);
  if(/\b(last|previous)\b/.test(query))return shiftDate(today,offset>=0?offset-7:offset);
  if(/\bnext\b/.test(query))return shiftDate(today,offset<=0?offset+7:offset);
  return shiftDate(today,past&&offset>0?offset-7:!past&&offset<0?offset+7:offset);
 }
 function monthDate(year,month,day,today,direction){
  if(year)return dateResult(iso(year,month,day));
  let y=Number(today.slice(0,4)),date=iso(y,month,day);
  if(direction>0&&date<today||direction<0&&date>today)y+=direction;
  // February 29 can be eight years apart across a non-leap century.
  if(month===2&&day===29&&direction)while(!planner.validDate(iso(y,month,day))&&y>0&&y<10000)y+=direction;
  return dateResult(iso(y,month,day));
 }
 function concreteDate(token,today,direction){
  const relative={today:0,yesterday:-1,tomorrow:1,'day after tomorrow':2,'day before yesterday':-2};
  if(Object.hasOwn(relative,token))return shiftDate(today,relative[token]);
  const offset=token.match(/^(?:in )?(\d+) (day|week|month|year)s?(?: (ago|from now))?$/);
  if(offset)return calendarOffset(today,Number(offset[1])*(offset[3]==='ago'?-1:1),offset[2]);
  let parts=token.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if(parts)return dateResult(iso(parts[1],Number(parts[2]),Number(parts[3])));
  parts=token.match(/^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?$/);
  if(parts){
   const a=Number(parts[1]),b=Number(parts[2]),year=parts[3];
   if(year&&year.length!==4||a<=12&&b<=12&&a!==b)return clarify('That numeric date has more than one possible reading. Write the month name or use YYYY-MM-DD.');
   const month=a>12?b:a,day=a>12?a:b;
   return monthDate(year,month,day,today,direction);
  }
  const words=token.replace(/[.,]/g,' ').split(/\s+/),month=words.map(w=>monthNumbers.get(w)).find(Boolean);
  const day=parseInt(words.find(w=>/^\d{1,2}(?:st|nd|rd|th)?$/.test(w)),10);
  const year=words.find(w=>/^\d{4}$/.test(w));
  if(!month){
   const shift=words.includes('next')?1:words.includes('last')?-1:0;
   const first=calendarOffset(today.slice(0,8)+'01',shift,'month');
   return first.kind==='date'?dateResult(first.date.slice(0,8)+String(day).padStart(2,'0')):first;
  }
  return monthDate(year,month,day,today,direction);
 }
 function parseDate(text,today=planner.dateKey()){
  const query=clean(text);
  const offset=query.match(/\b(\d+) (days?|weeks?|months?|years?) (after|before|from) (.+)$/);
  if(offset){
   if(query.slice(0,offset.index).match(tokenPattern))return clarify('Which day should I look up? Give one date or weekday.');
   const base=parseDate(offset[4]==='now'?'today':offset[4],today);
   return base.kind==='date'?calendarOffset(base.date,Number(offset[1])*(offset[3]==='before'?-1:1),offset[2].replace(/s$/,'')):base.kind==='clarify'?base:clarify(dateHelp);
  }
  const matches=[...query.matchAll(tokenPattern)];
  if(!matches.length)return {kind:'none'};
  const week=matches.filter(m=>weekdayNumber(m[0])!==undefined),specific=matches.filter(m=>weekdayNumber(m[0])===undefined);
  if(week.length>1||specific.length>1)return {...clarify('Which day should I look up? Give one date or weekday.'),weekdays:specific.length?[]:week.map(m=>weekdayNumber(m[0]))};
  const past=/\b(was|were|had|did|supposed|since)\b/.test(query);
  const result=specific.length?concreteDate(specific[0][0],today,past?-1:/\b(until|till|will|upcoming|next)\b/.test(query)?1:0):resolveWeekday(week[0][0],query,today,past);
  if(week.length&&specific.length){
   const gap=query.slice(matches[0].index+matches[0][0].length,matches[1].index);
   if(!/^[\s,()]*((the|on)\s+)?$/.test(gap))return clarify('Which day should I look up? Give one date or weekday.');
   if(result.kind==='date'&&weekdayNumber(week[0][0])!==weekdayOf(result.date)){
    return {...clarify(formatDate(result.date)+' does not match '+weekdays[weekdayNumber(week[0][0])]+'. Which did you mean?'),date:result.date};
   }
  }
  return result;
 }
 // Only a date and its modifiers may complete a short conversational follow-up.
 function dateOnly(text){
  const rest=clean(text).replace(tokenPattern,' ').replace(/\b(?:and|what about|how about|show me|on|the|this|last|previous|next|week)\b/g,'').replace(/[\s,().]/g,'');
  return rest===''&&parseDate(text).kind!=='none';
 }
 function formatDate(date){return new Intl.DateTimeFormat(undefined,{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'));}
 function parseDuration(text){
  const words=clean(text).replace(/\band\b|,/g,' ').trim();
  const part=/(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)/gy;
  let seconds=0,pos=0;
  while(pos<words.length){
   part.lastIndex=pos;
   const match=part.exec(words);
   if(!match)return null;
   const unit=match[2][0];
   seconds+=Number(match[1])*(unit==='h'?3600:unit==='m'?60:1);
   pos=part.lastIndex;
   while(words[pos]===' ')pos++;
  }
  return words.length>0&&Number.isSafeInteger(seconds)&&seconds<=3155760000?seconds:null;
 }
 function addElapsed(instant,seconds){
  if(!Number.isFinite(instant)||!Number.isSafeInteger(seconds))throw new RangeError('Expected an instant and whole seconds.');
  const end=instant+seconds*1000;
  if(!Number.isFinite(new Date(end).getTime()))throw new RangeError('Time is outside the supported range.');
  return end;
 }
 function elapsedSeconds(start,end){
  if(!Number.isFinite(start)||!Number.isFinite(end))throw new RangeError('Expected two instants.');
  return (end-start)/1000;
 }
 function parseClock(text){
  const value=clean(text).replace(/\./g,'');
  if(value==='noon')return 720;
  if(value==='midnight')return 0;
  const m=value.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/);
  if(!m)return null;
  const hour=Number(m[1]),minute=Number(m[2]||0);
  if(minute>59||(m[3]?hour<1||hour>12:hour>23||!m[2]))return null;
  return (m[3]?hour%12+(m[3]==='pm'?12:0):hour)*60+minute;
 }
 const clockPattern='(?:noon|midnight|\\d{1,2}(?::\\d{2})?\\s*[ap]\\.?m\\.?|\\d{1,2}:\\d{2})';
 function wallInstant(date,minutes){
  const hh=String(Math.floor(minutes/60)).padStart(2,'0'),mm=String(minutes%60).padStart(2,'0');
  const wall=date+'T'+hh+':'+mm+':00',d=new Date(wall);
  if(planner.dateKey(d)!==date||d.getHours()*60+d.getMinutes()!==minutes)return clarify('That clock time is skipped by a local clock change. Choose another time.');
  // Local Date picks the earlier occurrence when the clocks move back.
  const difference=new Date(+d+dayMillis).getTimezoneOffset()-d.getTimezoneOffset();
  if(difference>0){
   const later=new Date(+d+difference*60000);
   if(planner.dateKey(later)===date&&later.getHours()*60+later.getMinutes()===minutes)return clarify('That clock time occurs twice locally. Choose an unambiguous time.');
  }
  return {kind:'instant',ms:+d};
 }
 function endpoint(text,now,defaultDate){
  const input=clean(text);
  if(input==='now')return {kind:'instant',ms:+now};
  const clocks=[...input.matchAll(new RegExp('\\b'+clockPattern+'\\b','gi'))];
  if(clocks.length!==1)return clarify('Give a local clock time such as 9:30 am or 14:00.');
  const minutes=parseClock(clocks[0][0]);
  if(minutes===null)return clarify('Give a valid local clock time.');
  const remainder=(input.slice(0,clocks[0].index)+' '+input.slice(clocks[0].index+clocks[0][0].length)).replace(/\b(at|on)\b/g,' ').replace(/^[\s,]+|[\s,]+$/g,'');
  const day=remainder?parseDate(remainder,planner.dateKey(now)):{kind:'date',date:defaultDate};
  if(remainder&&!dateOnly(remainder))return clarify('Use a date and a clock time in your device’s time zone.');
  if(day.kind!=='date')return day.kind==='clarify'?day:clarify(dateHelp);
  return {...wallInstant(day.date,minutes),undated:!remainder,minutes};
 }
 function query(text,now=new Date()){
  const q=clean(text).replace(/^(?:please |can you (?:tell me )?|tell me )/,'');
  const today=planner.dateKey(now),dateFor=s=>parseDate(s==='now'?'today':s,today);
  if(/^(?:what(?:'s| is) the (?:current )?time|what time is it)(?: (?:now|right now))?$/.test(q))return {kind:'instant',ms:+now};
  let m=q.match(/^(?:how many days|how long) (?:are there )?between (.+?) and (.+)$/);
  if(!m)m=q.match(/^how many days (?:are there )?from (.+?) (?:to|until) (.+)$/);
  if(m&&!new RegExp('\\b'+clockPattern+'\\b','i').test(q)){
   const a=dateFor(m[1]),b=dateFor(m[2]);
   if(a.kind==='date'&&b.kind==='date')return {kind:'days',days:Math.abs(daysBetween(a.date,b.date)),start:a.date,end:b.date};
   return a.kind==='clarify'?a:b.kind==='clarify'?b:clarify(dateHelp);
  }
  m=q.match(/^how many days (?:are there |is it )?(until|till|since) (.+)$/);
  if(m){
   const day=dateFor(m[1]+' '+m[2]);
   if(day.kind!=='date')return day.kind==='clarify'?day:clarify(dateHelp);
   return {kind:'days',days:Math.abs(daysBetween(today,day.date)),start:today,end:day.date};
  }
  const finish=q.match(/^if i (?:start|begin)(?: my (?:workout|session))? at (.+?) (?:and (?:train|work out)(?: for)?|for) (.+?),? (?:when|what time) (?:will|do|would) i (?:finish|end)$/);
  if(finish){
   const start=endpoint(finish[1],now,today),seconds=parseDuration(finish[2].replace(/,$/,''));
   if(start.kind!=='instant')return start;
   return seconds===null?clarify('Give a workout duration in hours, minutes or seconds.'):{kind:'instant',ms:addElapsed(start.ms,seconds)};
  }
  if(/\b(workout|session|plan|exercise|timer|training)\b/.test(q))return null;
  m=q.match(/^how long (until|since) (.+)$/);
  if(m&&dateOnly(m[2])){
   const day=dateFor(m[1]+' '+m[2]);
   return day.kind==='date'?{kind:'days',days:Math.abs(daysBetween(today,day.date)),start:today,end:day.date}:day;
  }
  m=q.match(/^how many (hours|minutes|seconds) (?:are (?:there )?in|in|is) (.+)$/);
  if(m){
   const seconds=parseDuration(m[2]);
   if(seconds!==null)return {kind:'duration',seconds,unit:m[1]};
  }
  m=q.replace(/^what(?:'s| is) /,'').match(/^(.+?)\s*(\+|plus|minus|-)\s*(.+)$/);
  if(m){
   const seconds=parseDuration(m[3]);
   if(seconds!==null){
    const delta=['-','minus'].includes(m[2])?-seconds:seconds,first=parseDuration(m[1]);
    if(first!==null){
     if(first+delta<0)return clarify('The result would be a negative duration.');
     return {kind:'duration',seconds:first+delta};
    }
    const start=endpoint(m[1],now,today);
    if(start.kind==='instant')return {kind:'instant',ms:addElapsed(start.ms,delta)};
   }
  }
  m=q.match(/^(?:what (?:day(?: of the week)?|date)(?: (?:will it be|is it|was it|is|was))? |what is )?(\d+)\s+(days?|weeks?|months?|years?)\s+(after|before|from) (.+)$/);
  if(m)return dateFor(q);
  if(/^what time (?:will it be|was it)\b/.test(q)&&new RegExp('\\b'+dayOffset+'\\b','i').test(q)){
   const date=dateFor(q);
   if(date.kind!=='date')return date;
   const clock=wallInstant(date.date,now.getHours()*60+now.getMinutes());
   return clock.kind==='instant'?{kind:'instant',ms:clock.ms+now.getSeconds()*1000+now.getMilliseconds()}:clock;
  }
  const clockQuery=q.replace(/^(?:what time (?:will it be|was it|is it|is|will it be at)|what(?:'s| is))\s+/,'');
  m=clockQuery.match(/^(?:in (.+)|(.+?) (from now|ago)|(.+?) (after|before|from) (.+))$/);
  if(m){
   const seconds=parseDuration(m[1]||m[2]||m[4]);
   if(seconds!==null){
    const anchor=m[6]?endpoint(m[6],now,today):{kind:'instant',ms:+now};
    if(anchor.kind!=='instant')return anchor;
    return {kind:'instant',ms:addElapsed(anchor.ms,seconds*(m[3]==='ago'||m[5]==='before'?-1:1))};
   }
  }
  m=q.match(/^(?:how long|how many (?:hours|minutes|seconds)) (?:is it |are there )?(?:between (.+?) and (.+)|from (.+?) (?:until|to) (.+)|until (.+))$/);
  if(m){
   const first=m[1]||m[3]||'now',last=m[2]||m[4]||m[5];
   const start=endpoint(first,now,today);
   if(start.kind!=='instant')return start;
   const date=planner.dateKey(new Date(start.ms));
   let end=endpoint(last,now,date);
   if(end.kind==='instant'&&end.undated&&end.ms<start.ms)end=wallInstant(planner.addDays(date,1),end.minutes);
   if(end.kind!=='instant')return end;
   if(end.ms<start.ms)return clarify('The end precedes the start. Which dates should I use?');
   const unit=q.match(/^how many (hours|minutes|seconds)/)?.[1];
   return {kind:'duration',seconds:elapsedSeconds(start.ms,end.ms),unit};
  }
  if(/^(is|was|does|did|will)\b/.test(q)&&weekdayTokens(q).length===1){
   const weekday=weekdayTokens(q)[0],withoutWeekday=q.replace(tokenPattern,token=>weekdayNumber(token)!==undefined?' ':token);
   const specified=dateFor(withoutWeekday);
   if(specified.kind==='date')return {kind:'match',date:specified.date,matches:weekdayOf(specified.date)===weekday};
  }
  const datePossessive=/^what(?:'s| is) (?:tomorrow|yesterday|today)'s (?:date|weekday)$/.test(q);
  const mapping=/^(?:(?:what|which) (?:day(?: of the week)?|weekday|date)\b|when is\b|(?:what(?:'s| is) (?:today's|the) date)\b)/;
  const bare=dateOnly(q);
  if(!mapping.test(q)&&!datePossessive&&!bare)return null;
  if(/\b(business|working) days?\b/.test(q))return clarify('I can count calendar days. Which calendar dates should I use?');
  if(!bare&&!new RegExp(tokenPattern.source,'i').test(q)&&!/^(?:what(?:'s| is) (?:today's|the) date|what (?:day(?: of the week)?|date) is it)$/.test(q))return null;
  const result=dateFor(q);
  return result.kind==='none'?dateResult(today):result;
 }
 function describe(result){
  if(result.kind==='clarify')return result.message;
  if(result.kind==='match')return (result.matches?'Yes. ':'No. ')+formatDate(result.date)+'.';
  if(result.kind==='date')return formatDate(result.date)+'.';
  if(result.kind==='days')return result.days+(result.days===1?' calendar day':' calendar days')+' between '+formatDate(result.start)+' and '+formatDate(result.end)+'.';
  if(result.kind==='instant')return new Intl.DateTimeFormat(undefined,{weekday:'long',year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit',timeZoneName:'short'}).format(new Date(result.ms))+'.';
  const count=(n,unit)=>new Intl.NumberFormat(undefined,{maximumFractionDigits:4}).format(n)+' '+(n===1?unit:unit+'s');
  if(result.unit){
   const n=result.seconds/({hours:3600,minutes:60,seconds:1}[result.unit]);
   return count(n,result.unit.slice(0,-1))+'.';
  }
  const seconds=Math.round(result.seconds),parts=[[Math.floor(seconds/3600),'hour'],[Math.floor(seconds%3600/60),'minute'],[seconds%60,'second']];
  return (parts.filter(([n])=>n).map(([n,u])=>count(n,u)).join(' ')||'0 seconds')+'.';
 }
 return Object.freeze({normalizeWeekPossessive,weekdays:Object.freeze(weekdays),weekdayTokens,weekdayOf,parseDate,dateOnly,shiftDate,calendarOffset,daysBetween,parseDuration,addElapsed,elapsedSeconds,query,describe});
});
