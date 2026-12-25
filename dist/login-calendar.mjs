// The rules of the Ledger, the daily login calendar: what day it is for a player, which squares can be
// claimed, how long their streak is and what a claim changes. No storage and no clock of its own: the
// server passes in its time, so the browser never decides what day it is. No imports.

/** Days of the month that pay a choice of three. */
export const BIG_DAYS=[7,14,21,28];
/** Claimed days in one month that win its grand prize. */
export const GRAND_DAYS=24;
/** Consecutive days that pay a small bonus. */
export const STREAK_MARKS=[3,7,14,30];
/** How far back a missed square can still be made up, one a week. */
export const MAKE_UP_DAYS=6;
const ZONE_WAIT_DAYS=30,KEPT_DAYS=62,DAY_MS=86400000;

export const ledgerProblem=(code,message)=>Object.assign(Error(message),{code});

export function validZone(zone){
  if(typeof zone!=='string'||!zone||zone.length>64)return false;
  try{new Intl.DateTimeFormat('en-US',{timeZone:zone});return true;}catch{return false;}
}

const formats=new Map();
/** The calendar date, as YYYY-MM-DD, that a moment falls on in a time zone. */
export function dayIn(zone,now){
  let format=formats.get(zone);
  if(!format)formats.set(zone,format=new Intl.DateTimeFormat('en-US',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}));
  const part=Object.fromEntries(format.formatToParts(new Date(now)).map(entry=>[entry.type,entry.value]));
  return part.year+'-'+part.month+'-'+part.day;
}

const stamp=date=>Date.parse(date+'T00:00:00Z');
export const addDays=(date,days)=>new Date(stamp(date)+days*DAY_MS).toISOString().slice(0,10);
const between=(from,to)=>Math.round((stamp(to)-stamp(from))/DAY_MS);
export const daysInMonth=month=>new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),0)).getUTCDate();
const dateOf=(month,day)=>month+'-'+String(day).padStart(2,'0');

/** The first moment of the next local day: midnight, whatever daylight saving does to the length of today. */
export function nextReset(zone,now){
  const today=dayIn(zone,now);
  let low=now,high=now+2*DAY_MS;
  while(high-low>1000){
    const middle=Math.floor((low+high)/2);
    if(dayIn(zone,middle)===today)low=middle;else high=middle;
  }
  return high;
}

export const emptyLedger=()=>({zone:null,zoneAt:null,first:null,days:[],carry:0,madeUpOn:null,total:0,cosmetics:[]});

/** The unbroken run of claimed days that holds `date`: where it starts and how long it is. */
function run(record,date){
  const has=new Set(record.days);
  if(!has.has(date))return {start:date,length:0};
  let start=date,end=date;
  while(has.has(addDays(start,-1)))start=addDays(start,-1);
  while(has.has(addDays(end,1)))end=addDays(end,1);
  // Days older than the ones kept are remembered only as a count.
  return {start,length:between(start,end)+1+(start===record.days[0] ? record.carry??0 : 0)};
}

/** Consecutive days up to today. Today not yet claimed does not break it. */
export function streakOn(record,today){
  return run(record,record.days.includes(today) ? today : addDays(today,-1)).length;
}

/** Keeps the recent dates and folds older ones of an unbroken run into a count. */
function trim(days,carry){
  while(days.length>KEPT_DAYS){
    carry=days[1]===addDays(days[0],1) ? carry+1 : 0;
    days.shift();
  }
  return {days,carry};
}

const claimedIn=(record,month)=>record.days.filter(date=>date.startsWith(month+'-')).map(date=>Number(date.slice(8)));

/** The missed days of this month that could be made up today. */
function missedDays(record,today){
  if(!record.first||record.madeUpOn&&between(record.madeUpOn,today)<7)return [];
  const month=today.slice(0,7),has=new Set(record.days),days=[];
  for(let back=MAKE_UP_DAYS;back>0;back--){
    const date=addDays(today,-back);
    if(date.startsWith(month+'-')&&date>record.first&&!has.has(date))days.push(Number(date.slice(8)));
  }
  return days;
}

/** Everything a window needs to draw the calendar. `zone` is only used before one has been saved. */
export function ledgerView(record,now,zone){
  const saved=record.zone??(validZone(zone) ? zone : 'UTC');
  const today=dayIn(saved,now),month=today.slice(0,7),claimed=claimedIn(record,month);
  return {
    zone:saved,zoneSaved:Boolean(record.zone),today,month,day:Number(today.slice(8)),daysInMonth:daysInMonth(month),
    claimed,canClaim:!record.days.includes(today),missed:missedDays(record,today),
    streak:streakOn(record,today),total:record.total??0,
    grand:{need:GRAND_DAYS,have:claimed.length,won:claimed.length>=GRAND_DAYS},
    nextAt:nextReset(saved,now),
    zoneChangeFrom:record.zoneAt ? record.zoneAt+ZONE_WAIT_DAYS*DAY_MS : null,
  };
}

/**
 * One claim of a day of the current month. Returns the record as it will be, the date claimed, and what
 * it earns: the day's square, any streak bonus it reaches and the month's grand prize.
 */
export function planClaim(record,{now,zone,day}){
  const view=ledgerView(record,now,zone);
  if(!Number.isInteger(day)||day<1||day>view.daysInMonth)throw ledgerProblem('day','Choose a day of this month.');
  if(day>view.day)throw ledgerProblem('future','That day has not arrived yet.');
  const date=dateOf(view.month,day),madeUp=day<view.day;
  if(record.days.includes(date))throw ledgerProblem('claimed','You already claimed that day.');
  if(madeUp&&!view.missed.includes(day))throw ledgerProblem('missed',
    record.madeUpOn&&between(record.madeUpOn,view.today)<7 ? 'You have already made up a day this week.' : 'That day can no longer be made up.');
  // The longest run either side, before the two are joined: a bonus already paid is not paid again.
  const before=Math.max(run(record,addDays(date,-1)).length,run(record,addDays(date,1)).length);
  const kept=trim([...record.days,date].sort(),record.carry??0);
  const next={...record,...kept,zone:view.zone,zoneAt:record.zoneAt??now,
    first:record.first&&record.first<date ? record.first : date,
    madeUpOn:madeUp ? view.today : record.madeUpOn??null,total:(record.total??0)+1};
  const length=run(next,date).length;
  const sources=['day',...STREAK_MARKS.filter(mark=>mark>before&&mark<=length).map(mark=>'streak-'+mark)];
  if(claimedIn(next,view.month).length===GRAND_DAYS)sources.push('grand');
  return {record:next,date,month:view.month,day,madeUp,sources};
}

/** Moves the player's midnight, at most once in thirty days, so it cannot be used to claim early. */
export function planZone(record,zone,now){
  if(!validZone(zone))throw ledgerProblem('zone','That time zone is not recognised.');
  if(record.zone===zone)return record;
  if(record.zone&&record.zoneAt&&now-record.zoneAt<ZONE_WAIT_DAYS*DAY_MS)
    throw ledgerProblem('zone-wait','Your time zone can be changed once a month.');
  return {...record,zone,zoneAt:now};
}
