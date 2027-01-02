const assert=require('node:assert/strict');
const test=require('node:test');
const calendar=require('../frontend/static/axo-calendar.js');
const names=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const day=86400000;
const iso=ms=>new Date(ms).toISOString().slice(0,10);
const now=new Date(2027,0,2,12);

test('every source weekday resolves all seven named targets in both directions and this calendar week',()=>{
 const monday=Date.UTC(2026,11,28,12);
 for(let current=0;current<7;current++)for(let target=0;target<7;target++){
  const base=iso(monday+current*day),name=names[target],delta=target-current;
  for(const [phrase,offset] of [['next '+name,delta<=0?delta+7:delta],['last '+name,delta>=0?delta-7:delta],
    ['this '+name,delta],['what was planned on '+name,delta>0?delta-7:delta],['what is planned on '+name,delta<0?delta+7:delta]]){
   assert.equal(calendar.parseDate(phrase,base).date,iso(monday+(current+offset)*day),base+' '+phrase);
  }
  assert.equal(calendar.parseDate('this '+name.slice(0,3)+'.',base).date,iso(monday+target*day));
 }
 for(const [input,index] of [['Tues.',1],['Weds',2],['Thur',3],['Thurs.',3]])assert.deepEqual(calendar.weekdayTokens(input),[index]);
});

test('dates map to the right weekday through a leap year and round-trip with the displayed weekday',()=>{
 const start=Date.UTC(2027,0,1,12);
 for(let i=0;i<731;i++){
  const date=iso(start+i*day),weekday=(4+i)%7;
  assert.equal(calendar.weekdayOf(date),weekday);
  assert.equal(calendar.parseDate(names[weekday]+', '+date,'2027-01-02').date,date);
 }
 const examples=['29 February 2028','February 29th, 2028','Feb 29,2028','29th of Feb. 2028','29/2/2028','2/29/2028','2028-02-29'];
 for(const text of examples)assert.equal(calendar.query('What day does '+text+' fall on?',now).date,'2028-02-29',text);
 for(const bad of ['31 April 2027','February 29, 2027','03/04/2027','01/15/27','2027-02-30','Tuesday and Friday','Friday, 4 Jan 2027'])
  assert.equal(calendar.parseDate(bad,'2027-01-02').kind,'clarify',bad);
 assert.deepEqual(calendar.query('Does 29 February 2028 fall on Tuesday?',now),{kind:'match',date:'2028-02-29',matches:true});
 assert.equal(calendar.query('Is 4 January 2027 a Sunday?',now).matches,false);
});

test('date math crosses month, year and leap-day boundaries; future and past phrases use the supplied clock',()=>{
 for(const [phrase,date] of [['What is the date today?','2027-01-02'],['What day is it in two weeks?','2027-01-16'],
  ['What date is one month after January 31, 2028?','2028-02-29'],['What date is one year after February 29, 2028?','2029-02-28'],
  ['What day was it two days ago?','2026-12-31'],['What day was December 31st?','2026-12-31'],['What is 2 weeks before 2027-01-04?','2026-12-21']]){
  assert.equal(calendar.query(phrase,now).date,date,phrase);
 }
 assert.equal(calendar.query('How many days between 28 February 2028 and 1 March 2028?',now).days,2);
 assert.equal(calendar.query('How long until Friday?',now).days,6);
 assert.equal(calendar.query('How many days until Jan 1?',now).end,'2028-01-01');
 assert.equal(calendar.query('How many days until Feb 29?',now).end,'2028-02-29');
 assert.equal(calendar.query('What day is the 20th of next month?',now).date,'2027-02-20');
 assert.equal(calendar.parseDate('Friday last week', '2027-01-02').date,'2026-12-25');
});

test('clock and duration arithmetic supports units, midnight rollover, and explicit dates',()=>{
 const midnight=new Date(2027,0,3,0,15);
 for(const phrase of ['What time is 45 minutes after 11:30 pm?','11:30 pm + 45m',
  'If I start my workout at 11:30 pm and train for 45 minutes, when will I finish?'])
  assert.equal(calendar.query(phrase,now).ms,+midnight,phrase);
 assert.equal(calendar.query('What time will it be in 1h 15m 30s?',now).ms,+now+4530000);
 assert.equal(calendar.query('How long from 11:45 pm to 12:15 am?',now).seconds,1800);
 assert.equal(calendar.query('How many minutes between Monday at noon and Tuesday at noon?',now).seconds,86400);
 assert.equal(calendar.describe(calendar.query('How many minutes in 60 seconds?',now)),'1 minute.');
 assert.equal(calendar.query('1h 30min minus 15 minutes',now).seconds,4500);
 assert.equal(calendar.parseDuration('90 minutes something else'),null);
 assert.equal(calendar.query('What time will it be in two days?',now).ms,+new Date(2027,0,4,12));
 assert.equal(calendar.query('What time is 10 minutes after 29:00?',now).kind,'clarify');
 assert.equal(calendar.query('How long should I rest between sets?',now),null);
});

test('elapsed-time calculations cross DST gaps and overlaps; calendar-day counts remain whole days',()=>{
 const previous=process.env.TZ;
 try{
  process.env.TZ='America/New_York';
  const spring=new Date(2027,2,14,1,30),fall=new Date(2027,10,7,0,30);
  assert.equal(new Date(calendar.query('in 1 hour',spring).ms).getHours(),3);
  assert.equal(calendar.query('How many hours from March 13, 2027 at noon to March 14, 2027 at noon?',spring).seconds,23*3600);
  assert.equal(calendar.query('How many hours from November 6, 2027 at noon to November 7, 2027 at noon?',fall).seconds,25*3600);
  assert.equal(calendar.daysBetween('2027-03-13','2027-03-14'),1);
  assert.equal(calendar.query('1 hour after March 14, 2027 at 2:30 am',spring).kind,'clarify');
  assert.equal(calendar.query('1 hour after November 7, 2027 at 1:30 am',fall).kind,'clarify');
 }finally{if(previous===undefined)delete process.env.TZ;else process.env.TZ=previous;}
});
