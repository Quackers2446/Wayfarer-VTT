// What the Ledger pays: supplies, a trickle of coin, cosmetics and one Potion of Healing a month.
// Each month has a theme with its own cosmetics, so nothing here needs the database. No imports.

/** Gifts are marked so the quartermaster will not buy them back, and stack apart from bought gear. */
const gift=(key,item)=>({...item,instanceId:'ledger:'+key,unsellable:true});
export const ledgerItems={
  torch:gift('torch',{name:'Torch',reference:'torch|phb',weight:1}),
  rations:gift('rations',{name:'Rations (1 day)',reference:'rations (1 day)|phb',weight:2}),
  oil:gift('oil',{name:'Oil (flask)',reference:'oil (flask)|phb',weight:1}),
  arrows:gift('arrows',{name:'Arrow',reference:'arrow|phb',weight:.05}),
  bolts:gift('bolts',{name:'Crossbow Bolt',reference:'crossbow bolt|phb',weight:.075}),
  rope:gift('rope',{name:'Hempen Rope (50 feet)',reference:'hempen rope (50 feet)|phb',weight:10}),
  kit:gift('kit',{name:"Healer's Kit",weight:3}),
  potion:gift('potion',{name:'Potion of Healing',reference:'potion of healing|dmg',magic:true,formula:'2d4+2'}),
};

/** name, title, frame colour, then the dice: body, shade, edge and ink, and their pattern. */
const MONTHS=[
  ['Deep Frost','Frostwalker','#a9dcff',['#6c9fc4','#1c3f5c','#d6f4ff','#f2fcff'],'crystal'],
  ['Hearthside','Keeper of the Hearth','#e08a4a',['#b4573a','#511d14','#ffc890','#fff2df'],'sun'],
  ['First Thaw','Thawbreaker','#8fd0c2',['#4f9187','#173f3c','#bdf0e2','#effffa'],'gem'],
  ['Spring Rains','Rainstrider','#7ea6e0',['#4a6ba8','#1d2a52','#b8d4ff','#f0f6ff'],'crystal'],
  ['Bloomtide','Friend of the Grove','#e59ac4',['#a8588a','#451f3d','#ffcde8','#fff1f9'],'wood'],
  ['Midsummer','Sunchaser','#f2cf5b',['#c29a34','#5c3f10','#ffedae','#fffaea'],'sun'],
  ['Emberfall','Emberborn','#f0713c',['#b84426','#4d140b','#ffb27a','#fff0e2'],'rune'],
  ['Harvest Home','Harvester','#c7a548',['#8f7630','#3d3010','#ead78c','#fff9e0'],'wood'],
  ['Tidewatch','Tidewatcher','#4fc0c8',['#2f8890','#0d3a42','#a6eef0','#ecffff'],'steel'],
  ['Hollow Night','Lantern-Bearer','#a478e0',['#6d479f','#24123f','#d3b3ff','#f8f0ff'],'rune'],
  ['Long Lantern','Lamplighter','#d9b36a',['#8d6b35','#352308','#f4d79a','#fff6e0'],'steel'],
  ['Midwinter','Hollyheart','#4aa85a',['#2f7a43','#0f3320','#e2525a','#fff4ea'],'gem'],
];

/** Every cosmetic there is, by id. */
export const ledgerCosmetics=Object.fromEntries(MONTHS.flatMap(([theme,title,frame,dice,pattern],index)=>{
  const n=String(index+1).padStart(2,'0');
  return [
    ['title-'+n,{id:'title-'+n,slot:'title',name:title}],
    ['frame-'+n,{id:'frame-'+n,slot:'frame',name:theme+' token frame',color:frame}],
    ['dice-'+n,{id:'dice-'+n,slot:'dice',name:theme+' dice',colors:dice,pattern}],
  ];
}));

const item=(key,quantity=1)=>({kind:'item',item:key,quantity});
const coin=cp=>({kind:'coin',cp});
const cosmetic=id=>({kind:'cosmetic',id});
const choice=(...options)=>({kind:'choice',options});

/** The supplies of an ordinary square, in turn. */
const SUPPLIES=[item('torch',5),item('rations',2),item('arrows',10),item('oil',2),item('bolts',10),item('rations',3),item('kit'),item('torch',8),item('rope')];

/** One month's page: what each square, streak bonus and the grand prize pay. `month` is YYYY-MM. */
export function monthPlan(month){
  const n=month.slice(5,7),[theme]=MONTHS[Number(n)-1];
  const days={};
  let supply=0;
  for(let day=1;day<=31;day++)days[day]=[SUPPLIES[supply++%SUPPLIES.length]];
  for(const [day,cp] of [[3,20],[10,25],[17,30],[24,35]])days[day]=[coin(cp)];
  days[5]=[cosmetic('title-'+n)];
  days[19]=[cosmetic('frame-'+n)];
  days[7]=[choice(item('arrows',20),item('rations',5),coin(40))];
  days[14]=[item('potion'),choice(item('kit'),item('oil',4),coin(50))];
  days[21]=[choice(item('bolts',20),item('torch',12),coin(50))];
  days[28]=[choice(cosmetic('dice-'+n),item('kit',2),coin(50))];
  return {
    theme,days,
    streak:{3:item('torch',3),7:item('rations',3),14:item('kit'),30:coin(50)},
    grand:[cosmetic('dice-'+n),{kind:'badge',id:'badge-'+month,name:theme+' '+month.slice(0,4)}],
  };
}

/** A square the player owns already pays this instead. */
const DUPLICATE=item('torch',6);

export function rewardName(reward){
  if(reward.kind==='item')return (reward.quantity>1 ? reward.quantity+' × ' : '')+ledgerItems[reward.item].name;
  if(reward.kind==='coin')return reward.cp+' cp a level';
  if(reward.kind==='cosmetic')return ledgerCosmetics[reward.id].name;
  if(reward.kind==='badge')return reward.name+' badge';
  return 'Your choice of three';
}

/** The options of a day's choice, if it has one. */
export const choiceOptions=(month,day)=>monthPlan(month).days[day]?.find(reward=>reward.kind==='choice')?.options ?? null;

/**
 * What a claim pays: `sources` come from the calendar's rules, `choice` picks on a day with a choice and
 * `owned` is the player's cosmetics, so none is paid twice.
 */
export function resolveRewards(month,day,sources,{choice:picked,owned=[]}={}){
  const plan=monthPlan(month),have=new Set(owned),out=[];
  for(const source of sources){
    const list=source==='day' ? plan.days[day] : source==='grand' ? plan.grand : [plan.streak[Number(source.slice(7))]];
    list.forEach((entry,index)=>{
      let reward=entry;
      if(entry.kind==='choice'){
        reward=entry.options[picked];
        if(!reward)throw Object.assign(Error('Choose one of the three rewards.'),{code:'choice'});
      }
      if(reward.kind==='cosmetic'&&have.has(reward.id))reward=DUPLICATE;
      if(reward.kind==='cosmetic'||reward.kind==='badge')have.add(reward.id);
      out.push({...reward,source:list.length>1 ? source+'.'+index : source,name:rewardName(reward)});
    });
  }
  return out;
}
