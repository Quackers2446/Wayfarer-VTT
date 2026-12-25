import assert from 'node:assert/strict';
const {emptyLedger,ledgerView,planClaim,planZone,dayIn,nextReset,addDays,daysInMonth,GRAND_DAYS}=await import('../dist/login-calendar.mjs');

const NY='America/New_York';
// Noon, New York, on a date.
const noon=date=>Date.parse(date+'T17:00:00Z');
const claim=(record,date,day=Number(date.slice(8)))=>planClaim(record,{now:noon(date),zone:NY,day});
/** Claims each listed date on that day. */
const claimed=(dates,record=emptyLedger())=>dates.reduce((now,date)=>claim(now,date).record,record);
const span=(from,count)=>Array.from({length:count},(_,i)=>addDays(from,i));
const code=expected=>error=>error.code===expected;

// The day is the player's, not the server's: just after midnight in London it is still yesterday in New York.
const instant=Date.parse('2026-12-24T00:30:00Z');
assert.equal(dayIn('Europe/London',instant),'2026-12-24');
assert.equal(dayIn(NY,instant),'2026-12-23');
assert.equal(dayIn('Asia/Tokyo',instant),'2026-12-24');
// Midnight comes 23 or 25 hours apart when the clocks change.
const spring=Date.parse('2026-03-08T05:00:00Z'),autumn=Date.parse('2026-11-01T04:00:00Z');
assert.equal(Math.round((nextReset(NY,spring)-spring)/36e5),23);
assert.equal(Math.round((nextReset(NY,autumn)-autumn)/36e5),25);
assert.equal(dayIn(NY,nextReset(NY,spring)),'2026-03-09');
assert.equal(dayIn(NY,nextReset(NY,spring)-2000),'2026-03-08');

// A first look, before anything is saved.
let view=ledgerView(emptyLedger(),noon('2026-12-24'),NY);
assert.deepEqual([view.today,view.day,view.daysInMonth,view.canClaim,view.streak,view.zoneSaved],['2026-12-24',24,31,true,0,false]);
assert.deepEqual(view.missed,[],'a new player has nothing to make up');
assert.equal(ledgerView(emptyLedger(),noon('2026-12-24'),'Nowhere/Town').zone,'UTC');

// Claiming saves the time zone and stamps the day; twice is refused, and so is tomorrow.
let first=claim(emptyLedger(),'2026-12-10');
assert.deepEqual(first.sources,['day']);
assert.equal(first.record.zone,NY);
assert.throws(()=>claim(first.record,'2026-12-10'),code('claimed'));
assert.throws(()=>claim(first.record,'2026-12-10',11),code('future'));
assert.throws(()=>claim(first.record,'2026-12-10',0),code('day'));
assert.throws(()=>claim(first.record,'2026-12-10',32),code('day'));
// Once saved, the browser's idea of the zone no longer counts: at 03:00 UTC it is still the 10th.
assert.throws(()=>planClaim(first.record,{now:Date.parse('2026-12-11T03:00:00Z'),zone:'Asia/Tokyo',day:10}),code('claimed'));

// Streaks count consecutive days, and a gap starts again.
let record=claimed(span('2026-12-01',2));
let third=claim(record,'2026-12-03');
assert.deepEqual(third.sources,['day','streak-3']);
assert.equal(ledgerView(third.record,noon('2026-12-03'),NY).streak,3);
assert.equal(ledgerView(third.record,noon('2026-12-04'),NY).streak,3,'today unclaimed does not break it');
assert.equal(ledgerView(third.record,noon('2026-12-05'),NY).streak,0);

// One missed day a week can be made up, within the last six, and it mends the streak.
record=claimed(['2026-12-01','2026-12-02','2026-12-03','2026-12-05','2026-12-06']);
view=ledgerView(record,noon('2026-12-07'),NY);
assert.deepEqual(view.missed,[4]);
const mended=planClaim(record,{now:noon('2026-12-07'),zone:NY,day:4});
assert.ok(mended.madeUp);
assert.deepEqual(mended.sources,['day'],'joining two runs does not pay the three-day bonus again');
assert.equal(ledgerView(mended.record,noon('2026-12-07'),NY).streak,6);
assert.deepEqual(claim(mended.record,'2026-12-07').sources,['day','streak-7']);
// Only one a week.
record=claimed(['2026-12-01','2026-12-02','2026-12-05','2026-12-08']);
const once=planClaim(record,{now:noon('2026-12-08'),zone:NY,day:7}).record;
assert.deepEqual(ledgerView(once,noon('2026-12-08'),NY).missed,[]);
assert.throws(()=>planClaim(once,{now:noon('2026-12-08'),zone:NY,day:6}),/already made up/);
assert.deepEqual(ledgerView(once,noon('2026-12-15'),NY).missed,[9,10,11,12,13,14],'a week later another is allowed');
assert.throws(()=>planClaim(once,{now:noon('2026-12-15'),zone:NY,day:6}),code('missed'),'too long ago');
// Nothing from before a player's first claim.
assert.deepEqual(ledgerView(claimed(['2026-12-20']),noon('2026-12-21'),NY).missed,[]);
assert.throws(()=>planClaim(claimed(['2026-12-20']),{now:noon('2026-12-21'),zone:NY,day:19}),code('missed'));

// A new month is a fresh page, but the streak runs on; last month cannot be made up.
record=claimed(span('2026-11-28',3));
view=ledgerView(record,noon('2026-12-01'),NY);
assert.deepEqual([view.month,view.claimed,view.daysInMonth,view.streak],['2026-12',[],31,3]);
assert.deepEqual(ledgerView(claimed(['2026-11-27','2026-11-29']),noon('2026-12-01'),NY).missed,[]);
assert.deepEqual(claim(record,'2026-12-01').sources,['day']);
assert.equal(daysInMonth('2026-02'),28);
assert.equal(daysInMonth('2028-02'),29);

// The grand prize comes with the twenty-fourth day claimed in a month, once.
record=claimed(span('2026-12-01',GRAND_DAYS-1));
const won=claim(record,'2026-12-24');
assert.ok(won.sources.includes('grand'));
assert.ok(!claim(won.record,'2026-12-25').sources.includes('grand'));

// A streak longer than the dates kept is still counted.
record=claimed(span('2026-01-01',100));
assert.equal(record.days.length,62);
assert.equal(ledgerView(record,noon(addDays('2026-01-01',99)),NY).streak,100);
assert.equal(record.total,100);
assert.ok(!claim(record,addDays('2026-01-01',100)).sources.some(source=>source.startsWith('streak')),'each mark pays once a run');

// The time zone moves once a month, and moving it cannot hand out a day twice.
record=claimed(['2026-12-10']);
assert.throws(()=>planZone(record,'Europe/Paris',noon('2026-12-20')),code('zone-wait'));
assert.throws(()=>planZone(record,'Mars/Olympus',noon('2027-02-01')),code('zone'));
assert.equal(planZone(record,NY,noon('2026-12-11')),record);
const moved=planZone(record,'Pacific/Auckland',noon('2027-01-20'));
assert.equal(moved.zone,'Pacific/Auckland');
// West again, so that "today" is a day already claimed, and a later one already is.
const eastern=planClaim({...emptyLedger(),zone:'Pacific/Auckland'},{now:noon('2026-12-10'),day:11}).record;
const west={...eastern,zone:NY};
assert.ok(ledgerView(west,noon('2026-12-10'),NY).canClaim);
assert.throws(()=>planClaim(west,{now:noon('2026-12-10'),day:11}),code('future'));
console.log('login calendar ok');
