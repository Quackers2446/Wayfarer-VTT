import {loadBuilderData,newBuilderDraft,buildCharacter,builderProblems,availableBuilderClasses,availableOrigins,builderId,abilities,title,plain,describeEquipment,abilityIncreaseStep,speciesAbilityBonuses} from './character-builder-rules.mjs';
import {ABILITY_GUIDE,BACKGROUND_GUIDE,CLASS_GUIDE,KEY_ABILITIES,SPECIES_GUIDE,classGuideHTML,featureListHTML,originGuideHTML,subclassGuideHTML,subclassLine,termsHTML} from './builder-guide.mjs';
import {abilityNames,sizeNames} from './character-rules.mjs';
import {escape,signed} from './format.mjs';
import {formatEntries,hasArchive,primeSpell,restoreArchive} from './rules-library.mjs';
import {spellHasAutomation} from './combat.mjs';
import {loadSpellRules} from './spell-rule-store.mjs';
import {choiceFeedback,choiceOption,choiceSelect,choiceToolbar,longChoiceList,rememberChoicePickers,restoreChoicePickers} from './choice-picker.mjs';
import {keepPlace} from './keep-place.mjs';
import {backgroundDetailHTML,classDetailHTML,loadLore,openReader,speciesDetailHTML,subclassDetailHTML,withReprintedText} from './origin-reader.mjs';
const draftKey='wayfarer-character-builder-v1',steps=['Identity','Origins & class','Ability scores','Training & features','Equipment','Spells','Review'];
function normalizeDraft(saved){
 if(!saved?.baseScores)return newBuilderDraft();
 // Legacy drafts lacked visit tracking; only count steps the player has already reached.
 if(!Array.isArray(saved.visitedSteps))saved.visitedSteps=[...Array(Math.max(0,Number(saved.step)||0)+1).keys()];
 return saved;
}
function markStepVisited(step){
 const n=Number(step);
 if(!Array.isArray(draft.visitedSteps))draft.visitedSteps=[];
 if(!draft.visitedSteps.includes(n))draft.visitedSteps.push(n);
}
let draft;try{draft=normalizeDraft(JSON.parse(localStorage.getItem(draftKey)));}catch{draft=newBuilderDraft();}
let db,root,onCreate,onClose,maxLevel=1,uncapped=false,returnToParty=false,error='',saving=false;
let paintedStep=null,clicked=null;
const scrolls=new Map(),activeSpellTabs=new Map(),activeSpellFilters=new Map();
const schoolNames={A:'Abjuration',C:'Conjuration',D:'Divination',E:'Enchantment',V:'Evocation',I:'Illusion',N:'Necromancy',T:'Transmutation'};
const schoolOf=s=>schoolNames[s]??(typeof s==='string'&&s.length>1?s:'Magic');
const levelLabel=lvl=>lvl===0?'Cantrips':lvl===1?'1st Level':lvl===2?'2nd Level':lvl===3?'3rd Level':`${lvl}th Level`;
const spellTimeDisplay=time=>(!time||!time.length)?'1 action':time.map(t=>`${t.number?t.number+' ':''}${t.unit==='bonus'?'bonus action':t.unit}`).join(' / ');
const store=()=>{try{localStorage.setItem(draftKey,JSON.stringify(draft));}catch{error='This browser could not save the draft. Keep this page open until you finish.';}};
const option=(id,name,selected=false,disabled=false)=>`<option value="${escape(id)}" ${selected?'selected':''} ${disabled?'disabled':''}>${escape(name)}</option>`;
const classLabel=record=>record.name+' · '+({["artificer|efa"]:'Eberron (2024 rules)',["artificer|tce"]:'Tasha’s (2014 rules)'}[builderId(record)]??record.source);
function select(label,key,options){
 const attrs=`data-build="${escape(key)}"`;
 const markup=Array.isArray(options)?options.join(''):options;
 if(Array.isArray(options)&&longChoiceList(options.length))return choiceSelect(label,{key,options:markup,attrs,className:'builder-field'});
 return `<label class="builder-field">${escape(label)}<select ${attrs} aria-label="${escape(label)}">${markup}</select></label>`;
}
function increaseLabel(record,short=false){
 const abilityName=key=>short?key.toUpperCase():abilityNames[key];
 const fixed=abilities.filter(key=>Number.isFinite(record[key])&&record[key]!==0);
 const bonuses=fixed.length===6&&fixed.every(key=>record[key]===record[fixed[0]]) ?
   [`${signed(record[fixed[0]])} to all six abilities`] : fixed.map(key=>`${signed(record[key])} ${abilityName(key)}`);
 const choose=record.choose;
 if(!choose)return bonuses.join(' · ');
 const pool=(choose.weighted?.from??choose.from??abilities).filter(key=>abilities.includes(key));
 const weights=choose.weighted?.weights??Array(choose.count??1).fill(choose.amount??1);
 if(weights.length===1&&pool.length===1)return [...bonuses,`${signed(weights[0])} ${abilityName(pool[0])}`].join(' · ');
 const common=weights.every(weight=>weight===weights[0]);
 const amount=common?signed(weights[0]):weights.map(signed).join(' and ');
 const target=common ? (weights.length===pool.length ? 'each of' : `${weights.length} of`) : 'different abilities among';
 bonuses.push(`${amount} to ${target} ${pool.map(abilityName).join(', ')}`);
 return bonuses.join(' · ');
}

function bonusLabels(records,short=false){
 return [...new Set((records??[]).map(record=>increaseLabel(record,short)).filter(Boolean))];
}

function originOption(id,name,selected,bonuses,{variantOptions}={}){
 const rows=variantOptions?.length?variantOptions:[bonuses??[]];
 const labels=[...new Set(rows.map(records=>{
  const from=records[0]?.choose?.weighted?.from;
  if(from&&records.every(record=>abilities.every(key=>!record[key])&&record.choose?.weighted?.from?.join(',')===from.join(','))){
   return from.map(key=>key.toUpperCase()).join(' / ');
  }
  return bonusLabels(records,true).join(' or ');
 }))];
 const summary=labels.length>1?'Bonuses vary by variant':labels[0];
 return choiceOption(id,name+(summary?' · '+summary:''),{selected,search:rows.flatMap(records=>bonusLabels(records)).join(' ')});
}
function abilityIncreaseHTML(info){
 if(!(info.groups.length||info.alternatives?.length>1||Object.keys(info.fixed).length))return '';
 return `<section class="builder-choice builder-ability-increase" data-ability-increase="${escape(info.id)}"><h3>${escape(info.source.name)} · ability increases</h3>${info.alternatives?.length>1?select('Increase option','abilityOptions.'+info.id,info.alternatives.map((a,i)=>option(i,increaseLabel(a)||'Ability increase',info.option===i)).join('')):''}${Object.keys(info.fixed).length?`<p>Automatic: ${Object.entries(info.fixed).map(([a,n])=>a.toUpperCase()+' +'+n).join(', ')}</p>`:''}${info.groups.length?`<div class="builder-fields">${info.groups.map(g=>select(g.label,'allocations.'+g.id,option('','Choose ability',!draft.allocations[g.id])+g.from.map(a=>option(a,a.toUpperCase(),draft.allocations[g.id]===a)).join(''))).join('')}</div>`:''}</section>`;
}
function abilityInfoForChoice(choice,abilityInfo){
 const matched=[];
 for(const id of choice.selected){
  if(id==='asi'){const info=abilityInfo.find(i=>i.id==='asi:'+choice.id);if(info)matched.push(info);}
  else{const info=abilityInfo.find(i=>i.id==='feat:'+id);if(info)matched.push(info);}
 }
 return matched;
}
function scoreSummaryHTML(context){
 return `<div class="builder-abilities builder-abilities-summary" aria-label="Current ability scores">${abilities.map(a=>{const score=context.character.abilities.find(x=>x.abbr===a.toUpperCase()).score;return `<div class="builder-ability"><strong>${a.toUpperCase()}</strong><span><b>${score}</b></span><small>Modifier ${signed(context.mod[a])}</small></div>`;}).join('')}</div>`;
}
function spellChoiceHTML(c,rules){
  const selectedCount=c.selected.length,bad=c.selected.some(id=>c.options.some(o=>o.id===id&&o.disabled));
  const distinctLevels=[...new Set(c.options.map(o=>o.level??0))].sort((a,b)=>a-b);
  const currentTab=activeSpellTabs.has(c.id)&&distinctLevels.includes(activeSpellTabs.get(c.id))?activeSpellTabs.get(c.id):(distinctLevels[0]??0);
  if(!activeSpellTabs.has(c.id))activeSpellTabs.set(c.id,currentTab);
  const activeFilters=activeSpellFilters.get(c.id)??new Set();
  const presentSchools=[...new Set(c.options.map(o=>schoolOf(o.school)).filter(Boolean))].sort();
  const hasConcentration=c.options.some(o=>o.concentration),hasRitual=c.options.some(o=>o.ritual);
  const hasBonus=c.options.some(o=>o.castingCategory==='bonus'),hasAction=c.options.some(o=>o.castingCategory==='action'),hasReaction=c.options.some(o=>o.castingCategory==='reaction');
  const spellsInTab=c.options.filter(o=>(o.level??0)===currentTab);
  const automation=new Set(spellsInTab.filter(spell=>spellHasAutomation({...spell,castUsage:c.castUsage},rules)).map(spell=>spell.id));
  const visibleSpells=spellsInTab.filter(o=>{
    for(const tag of activeFilters){
      if(tag.startsWith('school:')){if(schoolOf(o.school)!==tag.slice(7))return false;}
      else if(tag==='prop:concentration'){if(!o.concentration)return false;}
      else if(tag==='prop:ritual'){if(!o.ritual)return false;}
      else if(tag==='prop:automated'){if(!automation.has(o.id))return false;}
      else if(tag.startsWith('time:')){if(o.castingCategory!==tag.slice(5))return false;}
    }
    return true;
  });
  return `<section class="builder-choice builder-spell-choice" data-choice-id="${escape(c.id)}" data-choice-picker="${escape(c.id)}">
    <header class="builder-spell-choice-header">
      <div>
        <h3>${escape(c.label)}</h3>
        <p class="builder-spell-choice-desc">${c.instruction?escape(c.instruction):(c.kind==='prepared'?'Prepare your daily spells grouped by spell level.':c.kind==='spellbook'?'Record starting spells in your spellbook by level.':'Choose spells for your adventurer.')}</p>
      </div>
      <span class="builder-count ${bad?'needs-choice':''}">${selectedCount} / ${c.count}${c.optional&&c.kind!=='prepared'?' optional':''}</span>
    </header>
    ${distinctLevels.length>1?`
      <div class="builder-spell-tabs" role="tablist" aria-label="Spell level tabs">
        ${distinctLevels.map(lvl=>{
          const inLvl=c.options.filter(o=>(o.level??0)===lvl),prepInLvl=inLvl.filter(o=>c.selected.includes(o.id)).length,isSelected=lvl===currentTab;
          return `<button type="button" role="tab" class="builder-spell-tab" data-spell-choice-id="${escape(c.id)}" data-spell-tab="${lvl}" aria-selected="${isSelected?'true':'false'}" id="tab-${escape(c.id)}-${lvl}">
            <span>${levelLabel(lvl)}</span>
            <span class="builder-tab-badge ${prepInLvl>0?'active':''}">${prepInLvl>0?prepInLvl+' prep':'('+inLvl.length+')'}</span>
          </button>`;
        }).join('')}
      </div>`:''}
    <div class="builder-spell-toolbar">
      ${choiceToolbar('Spells',{placeholder:'Search by name, school, or source'})}
      <div class="builder-spell-tags-bar" role="group" aria-label="Filter tags">
        <span class="builder-filter-label">Filter:</span>
        <button type="button" class="builder-filter-tag ${activeFilters.has('prop:automated')?'active':''}" data-spell-choice-id="${escape(c.id)}" data-spell-tag="prop:automated" aria-pressed="${activeFilters.has('prop:automated')}">In-game only</button>
        ${hasConcentration?`<button type="button" class="builder-filter-tag ${activeFilters.has('prop:concentration')?'active':''}" data-spell-choice-id="${escape(c.id)}" data-spell-tag="prop:concentration" aria-pressed="${activeFilters.has('prop:concentration')}">Concentration</button>`:''}
        ${hasRitual?`<button type="button" class="builder-filter-tag ${activeFilters.has('prop:ritual')?'active':''}" data-spell-choice-id="${escape(c.id)}" data-spell-tag="prop:ritual" aria-pressed="${activeFilters.has('prop:ritual')}">Ritual</button>`:''}
        ${hasBonus?`<button type="button" class="builder-filter-tag ${activeFilters.has('time:bonus')?'active':''}" data-spell-choice-id="${escape(c.id)}" data-spell-tag="time:bonus" aria-pressed="${activeFilters.has('time:bonus')}">Bonus Action</button>`:''}
        ${hasAction?`<button type="button" class="builder-filter-tag ${activeFilters.has('time:action')?'active':''}" data-spell-choice-id="${escape(c.id)}" data-spell-tag="time:action" aria-pressed="${activeFilters.has('time:action')}">Action</button>`:''}
        ${hasReaction?`<button type="button" class="builder-filter-tag ${activeFilters.has('time:reaction')?'active':''}" data-spell-choice-id="${escape(c.id)}" data-spell-tag="time:reaction" aria-pressed="${activeFilters.has('time:reaction')}">Reaction</button>`:''}
        ${presentSchools.map(sch=>`<button type="button" class="builder-filter-tag ${activeFilters.has('school:'+sch)?'active':''}" data-spell-choice-id="${escape(c.id)}" data-spell-tag="school:${escape(sch)}" aria-pressed="${activeFilters.has('school:'+sch)}">${escape(sch)}</button>`).join('')}
        ${activeFilters.size>0?`<button type="button" class="builder-filter-clear" data-spell-clear-filters="${escape(c.id)}">Reset filters</button>`:''}
      </div>
    </div>
    ${choiceFeedback}
    <div class="builder-options builder-spell-cards" data-choice-list role="tabpanel" id="panel-${escape(c.id)}-${currentTab}" aria-labelledby="tab-${escape(c.id)}-${currentTab}">
      ${visibleSpells.length?visibleSpells.map(o=>{
        const isChecked=c.selected.includes(o.id),isDisabled=o.disabled&&!isChecked,sch=schoolOf(o.school),timeStr=spellTimeDisplay(o.time);
        return `<div class="builder-option builder-spell-card ${isChecked?'is-prepared':''}" data-choice-name="${escape(o.name)}" data-choice-search-text="${escape([o.source,sch].filter(Boolean).join(' '))}">
          <label class="builder-spell-card-header">
            <input type="checkbox" data-build-choice="${escape(c.id)}" value="${escape(o.id)}" ${isChecked?'checked':''} ${isDisabled?'disabled':''}>
            <div class="builder-spell-title-col">
              <div class="builder-spell-name-row">
                <strong class="builder-spell-name">${escape(o.name)}</strong>
                ${isChecked?'<span class="builder-prepared-badge">Prepared ✓</span>':''}
              </div>
              <div class="builder-spell-tags">
                ${automation.has(o.id)?'<span class="builder-spell-meta-badge automated">In-game cast</span>':'<span class="builder-spell-meta-badge manual">Manual ruling</span>'}
                <span class="builder-spell-meta-badge school">${escape(sch)}</span>
                <span class="builder-spell-meta-badge time">${escape(timeStr)}</span>
                ${o.range?`<span class="builder-spell-meta-badge range">${escape(o.range)}</span>`:''}
                ${o.concentration?'<span class="builder-spell-meta-badge concentration">Conc.</span>':''}
                ${o.ritual?'<span class="builder-spell-meta-badge ritual">Ritual</span>':''}
                ${o.source?`<span class="builder-spell-meta-badge source">${escape(o.source)}</span>`:''}
              </div>
            </div>
          </label>
          ${o.requires?`<small class="builder-requirement">${escape(o.requires)}</small>`:''}
          <details class="builder-spell-details" data-choice-rules="${escape(c.id)}" data-option-rules="${escape(o.id)}"
            data-spell-name="${escape(o.name)}" data-spell-source="${escape(o.source)}"${o.entries?.length?' data-loaded="true"':''}>
            <summary>Read details</summary>
            <div class="builder-spell-rules-body">${o.entries?.length?formatEntries(o.entries)+formatEntries(o.entriesHigherLevel ?? []):''}</div>
          </details>
        </div>`;
      }).join(''):`<div class="builder-spells-empty"><p>No spells match the active filters for this level.</p>${activeFilters.size>0?`<button type="button" class="button outline small" data-spell-clear-filters="${escape(c.id)}">Reset filters</button>`:''}</div>`}
    </div>
  </section>`;
}
const isSpellChoice=c=>['prepared','spells','spellbook','granted-spells'].includes(c.kind)&&c.options.some(o=>o.level!=null);
function choicesHTML(choices,abilityInfo=[]){const rules=choices.some(isSpellChoice)?loadSpellRules():undefined;return choices.map(c=>{
  if(isSpellChoice(c))return spellChoiceHTML(c,rules);
  const selected=c.selected.length,bad=c.selected.some(id=>c.options.some(o=>o.id===id&&o.disabled));
  const increases=abilityInfoForChoice(c,abilityInfo);
  const long=c.kind!=='record'&&longChoiceList(c.options.length);
  return `<section class="builder-choice" data-choice-id="${escape(c.id)}"${long?` data-choice-picker="${escape(c.id)}"`:''}>
    <header><h3>${escape(c.label)}</h3><span class="builder-count ${bad?'needs-choice':''}">${selected} / ${c.count}${c.optional&&c.kind!=='prepared'?' optional':''}</span></header>
    ${c.instruction?`<p>${escape(c.instruction)}</p>`:''}
    ${c.kind==='record'?`<label class="builder-field">Your choice<input data-note="${escape(c.id)}" maxlength="300" value="${escape(c.note)}"></label>`:`
      ${long?choiceToolbar(c.label,{placeholder:'Search by name or source'})+choiceFeedback:''}
      <div class="builder-options" data-choice-list>${c.options.map(o=>{
        const checked=c.selected.includes(o.id);
        return `<div class="builder-option" data-choice-name="${escape(o.name)}" data-choice-search-text="${escape(o.source??'')}">
          <label><input type="checkbox" data-build-choice="${escape(c.id)}" value="${escape(o.id)}" ${checked?'checked':''} ${o.disabled&&!checked?'disabled':''}>
          <span><strong>${escape(o.name)}</strong>${o.source?`<small>${escape(o.source)}${o.level!=null?' · '+(o.level?'Level '+o.level:'Cantrip'):''}</small>`:''}</span></label>
          ${o.requires?`<small class="builder-requirement">${escape(o.requires)}</small>`:''}
          ${o.entries?`<details data-choice-rules="${escape(c.id)}" data-option-rules="${escape(o.id)}"><summary>Read rules</summary></details>`:''}
        </div>`;
      }).join('')}</div>`}
    ${increases.map(abilityIncreaseHTML).join('')}
  </section>`;
 }).join('');}

function originFacts(facts){
 const visible=facts.filter(([,value])=>value);
 return visible.length?`<dl class="builder-origin-facts">${visible.map(([label,value])=>
   `<div><dt>${escape(label)}</dt><dd>${escape(value)}</dd></div>`).join('')}</dl>${termsHTML(visible.map(([label])=>label))}`:'';
}

function originBonuses(records,empty){
 const labels=bonusLabels(records);
 return `<div class="builder-origin-bonuses"><strong>Ability score increases</strong>
  ${labels.length>1?`<ul aria-label="Choose one set of increases">${labels.map(label=>`<li>${escape(label)}</li>`).join('')}</ul>`:
   `<p>${escape(labels[0]??empty)}</p>`}
 </div>`;
}

const readButton=(kind,label)=>`<button type="button" class="button outline builder-read" data-read="${kind}">${escape(label)}</button>`;

function originRules(label,entries){
 return entries?.length ? `<details class="builder-origin-rules"><summary>${escape(label)}</summary>${formatEntries(entries)}</details>` : '';
}

function originsHTML(context){
 const {character,cls,species,background,abilityInfo,originTraining,primaryAbility}=context;
 const {classes,features}=character.rulesDetails.classDetails;
 const classDetails=classes[0];
 const abilityOptions=Object.fromEntries(abilityInfo.map(info=>[info.id,info.alternatives]));
 const speciesOptions=availableOrigins(db,'species',draft.edition).map(record=>{
  const variantOptions=record.subraces?.map(sub=>speciesAbilityBonuses(record,sub,draft.edition));
  return originOption(builderId(record),`${record.name} · ${record.source}`,draft.speciesId===builderId(record),
   speciesAbilityBonuses(record,null,draft.edition),{variantOptions});
 });
 const baseSpecies=db.species.find(record=>builderId(record)===draft.speciesId);
 const variants=(baseSpecies?.subraces??[]).map(sub=>originOption(sub.id,
  sub.name+(sub.source&&sub.source!==baseSpecies.source?' · '+sub.source:''),draft.subraceId===sub.id,
  speciesAbilityBonuses(baseSpecies,sub,draft.edition)));
 const backgrounds=availableOrigins(db,'backgrounds',draft.edition).map(record=>
  originOption(builderId(record),`${record.name} · ${record.source}`,draft.backgroundId===builderId(record),record.ability));
 // Some class entries carry a note, {proficiency, optional}, instead of a bare name.
 const proficiencyNames=values=>[...new Set((values??[]).map(value=>title((value.proficiency??value).split('|')[0])+(value.optional?' (optional)':'')))].join(', ');
 const classStats=(primaryAbility??[]).map(group=>abilities.filter(key=>group[key]).map(key=>abilityNames[key]).join(' and ')).join(' or ');
 const spellAbility=abilityNames[cls.spellcastingAbility];
 const sharedAbility=classStats===spellAbility;
 const backgroundFeats=(background.feats??[]).flatMap(group=>Object.entries(group)
  .filter(([,value])=>value===true).map(([ref])=>title(ref.split('|')[0].replace('; ',' · '))));
 const featChoice=context.choices.find(choice=>choice.id===`creation|${builderId(background)}|feats`);
 const speed=typeof species.speed==='number'?species.speed:species.speed?.walk;
 const size=(species.size??[]).includes(draft.size)?sizeNames[draft.size]:species.size?.map(code=>sizeNames[code]).filter(Boolean).join(' or ');
 const movement=[Number.isFinite(speed)?`${speed} ft walk`:'',...(character.rulesDetails.extraSpeeds??[])].filter(Boolean);
 // The full records carry the feature text the summary above leaves out.
 const record=db.features.classes.find(entry=>entry.name===cls.name&&entry.source===cls.source);
 const subclassRecords=classDetails.subclasses.map(sub=>({id:sub.id,record:record?.subclasses?.find(entry=>entry.name===sub.name&&entry.source===sub.source)??sub}));
 const found=subclassRecords.find(sub=>sub.id===draft.subclass)?.record;
 const chosenSubclass=found&&{...found,featureDetails:withReprintedText(db,cls.name,found)};
 const featureText=feature=>({...feature,entries:record?.featureDetails?.find(detail=>detail.name===feature.name&&detail.level===feature.level)?.entries});
 const unlocked=draft.level>=classDetails.subclassLevel;
 return `<h2>Choose your origins and class</h2><p class="builder-hint">New to this? Your <b>class</b> is your job and how you fight, your <b>species</b> is what you are, and your <b>background</b> is what you did before adventuring. Use the “Read about” buttons to see everything on each choice before you pick.</p><div class="builder-origins">
  <section class="builder-origin" aria-label="Class">
   <div class="builder-origin-picks">
    ${select('Class','classId',availableBuilderClasses(db,draft.edition).map(record=>option(builderId(record),classLabel(record),draft.classId===builderId(record))))}
    ${readButton('class','Read about every class')}
    ${draft.level>=classDetails.subclassLevel ? select(classDetails.subclassTitle,'subclass',[
      option('','Choose a subclass',!draft.subclass),...classDetails.subclasses.map(sub=>option(sub.id,`${sub.name} · ${sub.source}`,draft.subclass===sub.id))]) :
      Number.isFinite(classDetails.subclassLevel)?`<p>${escape(classDetails.subclassTitle)} unlocks at level ${classDetails.subclassLevel}. It is a specialty within your class.</p>`:''}
    ${readButton('subclass','Read about every '+classDetails.subclassTitle.toLowerCase())}
   </div>
   <div class="builder-origin-preview" data-origin-preview="class">
    ${classGuideHTML(cls.name)}
    ${unlocked?subclassGuideHTML(cls.name,chosenSubclass,draft.level):''}
    ${originFacts([
      [sharedAbility?'Primary & spellcasting':'Primary abilities',classStats],['Spellcasting ability',sharedAbility?'':spellAbility],['Hit die',cls.hitDie?`d${cls.hitDie}`:''],
      ['Saving throws',(cls.proficiency??[]).map(key=>abilityNames[key]).filter(Boolean).join(', ')],
      ['Armor training',proficiencyNames(cls.armor)],['Weapon training',proficiencyNames(cls.weapons)],
    ])}
    ${features.length?`<details class="builder-origin-rules"><summary>Class features through level ${draft.level}</summary>
      ${featureListHTML(features.map(featureText),draft.level)}</details>`:''}
   </div>
  </section>
  <section class="builder-origin" aria-label="Species and lineage">
   <div class="builder-origin-picks">
    ${select('Species / lineage','speciesId',speciesOptions)}
    ${readButton('species','Read about every species')}
    ${variants.length?select('Subrace / variant','subraceId',variants):''}
    ${species.size?.length>1?select('Character size','size',[option('','Choose size',!draft.size),
      ...species.size.map(code=>option(code,sizeNames[code]??code,draft.size===code))]):''}
   </div>
   <div class="builder-origin-preview" data-origin-preview="species">
    ${originGuideHTML(SPECIES_GUIDE,baseSpecies?.name??species.name)}
    ${originBonuses(abilityOptions.species,draft.edition==='2024'?'Your background sets these in the 2024 rules.':'This lineage grants no ability score increases.')}
    ${originFacts([
      ['Size',size],['Movement',movement.join(' · ')],['Darkvision',species.darkvision?`${species.darkvision} ft`:''],
      ['Skills',proficiencyNames(originTraining.species.skills)],['Resistances',proficiencyNames(species.resist?.filter(value=>typeof value==='string'))],
      ['Traits',species.traits?.join(', ')],
    ])}
    ${originRules(`${species.name} traits`,species.entries)}
   </div>
  </section>
  <section class="builder-origin" aria-label="Background">
   <div class="builder-origin-picks">${select('Background','backgroundId',backgrounds)}${readButton('background','Read about every background')}</div>
   <div class="builder-origin-preview" data-origin-preview="background">
    ${originGuideHTML(BACKGROUND_GUIDE,background.name)}
    ${originBonuses(abilityOptions.background,draft.edition==='2014'?'Ability score increases come from your species or lineage.':'This background has no listed ability score increases.')}
    ${originFacts([
      ['Skills',proficiencyNames(originTraining.background.skills)],['Tools',proficiencyNames(originTraining.background.tools)],
      ['Languages',proficiencyNames(originTraining.background.languages)],
      ['Feat',[...new Set(backgroundFeats),...(featChoice?[`Choose ${featChoice.count}`]:[])].join(' · ')],
    ])}
    ${originRules(`${background.name} background`,background.entries)}
   </div>
  </section>
 </div>`;
}

function content(context,problems){const {character,cls,species,background,equipment,abilityInfo}=context;
 switch(draft.step){
 case 0:return `<h2>Who will you play?</h2><p>Create a character from the local 5etools rules, then use the sheet in any adventure room.</p><div class="builder-fields"><label class="builder-field">Character name<input data-build="name" maxlength="80" value="${escape(draft.name)}" placeholder="Your character’s name" autocomplete="off"></label><label class="builder-field">Player name (optional)<input data-build="player" maxlength="60" value="${escape(draft.player)}"></label>${select('Rules edition','edition',[['2014','2014 · classic 5e'],['2024','2024 · revised 5e']].map(([id,label])=>option(id,label,draft.edition===id)).join(''))}${select('Starting level','level',Array.from({length:maxLevel},(_,i)=>option(i+1,'Level '+(i+1),draft.level===i+1)).join(''))}</div><p class="builder-hint">${uncapped?`Admin access: starting level is uncapped (levels 1–${maxLevel}).`:`Your current creation cap is level ${maxLevel}. It is half your highest level earned in play, rounded up.`}</p>`;
 case 1:return originsHTML(context);
 case 2:{const cost={8:0,9:1,10:2,11:3,12:4,13:5,14:7,15:9},spent=Object.values(draft.baseScores).reduce((n,s)=>n+(cost[s]??0),0),originIncreases=abilityInfo.filter(info=>abilityIncreaseStep(info,draft)===2);return `<h2>Assign ability scores</h2><p class="builder-hint">Set your base scores and origin increases here. Ability Score Improvements and feat bonuses are chosen on the next step, right where you pick them.</p>${select('Ability score method','method',[['standard','Standard array · 15, 14, 13, 12, 10, 8'],['point','27-point buy'],['manual','Rolled / manual scores']].map(([id,label])=>option(id,label,draft.method===id)).join(''))}${draft.method==='point'?`<p class="builder-points">${27-spent} / 27 points left · increases are added below</p>`:''}<div class="builder-abilities">${abilities.map(a=>`<label class="builder-ability"><strong>${a.toUpperCase()}</strong>${draft.method==='standard'?`<select aria-label="${a.toUpperCase()} base score" data-score="${a}">${[15,14,13,12,10,8].map(n=>option(n,n,draft.baseScores[a]===n)).join('')}</select>`:`<input type="number" aria-label="${a.toUpperCase()} base score" data-score="${a}" min="${draft.method==='point'?8:3}" max="${draft.method==='point'?15:18}" value="${draft.baseScores[a]}">`}<span>${draft.baseScores[a]} + ${context.scoreBonuses[a]} = <b>${character.abilities.find(x=>x.abbr===a.toUpperCase()).score}</b></span><small>Modifier ${signed(context.mod[a])}</small><small class="builder-ability-about">${ABILITY_GUIDE[a]}</small>${KEY_ABILITIES[context.cls.name]?.includes(a)?'<small class="builder-ability-key">Key for your class</small>':''}</label>`).join('')}</div>
 ${originIncreases.map(abilityIncreaseHTML).join('')}`;}
 case 3:{const fixed=character.rulesDetails,trainingChoices=context.choices.filter(c=>!['spells','spellbook','prepared','granted-spells','spell-branch','casting-ability'].includes(c.kind)),trainingIncreases=abilityInfo.filter(info=>abilityIncreaseStep(info,draft)===3),attached=new Set(trainingChoices.flatMap(c=>abilityInfoForChoice(c,trainingIncreases).map(i=>i.id))),orphanIncreases=trainingIncreases.filter(info=>!attached.has(info.id));return `<h2>Training and class choices</h2><p>Your fixed proficiencies are already included. Choose the remaining skills, tools, languages, feats, and class options. When a choice grants ability increases, assign them here.</p><div class="builder-grants"><p><strong>Languages:</strong> ${escape(fixed.languages.join(', ')||'None yet')}</p><p><strong>Skills:</strong> ${escape(fixed.skillTraining.join(', ')||'Choose below')}</p><p><strong>Armor:</strong> ${escape(fixed.armor.join(', ')||'None')}</p><p><strong>Weapons:</strong> ${escape(fixed.weapons.join(', ')||'None')}</p></div>${trainingIncreases.length?scoreSummaryHTML(context):''}${choicesHTML(trainingChoices,trainingIncreases)}${orphanIncreases.map(abilityIncreaseHTML).join('')}`;}
 case 4:return `<h2>Starting equipment</h2><p>Choose the packages offered by your class and background. Starting gold is included when the source grants it.</p>${equipment.groups.map(g=>`<section class="builder-choice"><h3>${escape(g.label)}</h3><div class="builder-packages">${g.options.map(o=>`<label><input type="radio" name="gear-${escape(g.id)}" data-package="${escape(g.id)}" value="${escape(o.id)}" ${g.selected===o.id?'checked':''}><span>${escape(o.entries.map(describeEquipment).join(' + '))}</span></label>`).join('')}</div></section>`).join('')}${equipment.selectors.map(s=>select(s.label,'gearChoices.'+s.id,[option('','Choose an item',!draft.gearChoices[s.id]),...s.options.map(i=>option(builderId(i),i.name,draft.gearChoices[s.id]===builderId(i)))])).join('')}
 <div class="builder-fields">${select('Worn armor','armor',[option('unarmored','No armor',draft.armor==='unarmored'),...context.armorItems.map((i,index)=>option(builderId(i),i.name,draft.armor===builderId(i)||!draft.armor&&index===0))])}${equipment.items.some(i=>i.type?.split('|')[0]==='S')?`<label class="builder-check"><input type="checkbox" data-build="shield" ${draft.shield?'checked':''}> Equip shield (+2 AC)</label>`:''}</div><h3>Your inventory · ${equipment.copper/100} gp</h3><ul class="builder-inventory">${equipment.items.map(i=>`<li>${i.quantity} × ${escape(i.name)}</li>`).join('')}</ul>`;
 case 5:{const choices=context.choices.filter(c=>['spells','spellbook','prepared','granted-spells','spell-branch','casting-ability'].includes(c.kind));return `<h2>Spells and preparation</h2><p>Spell choices are filtered by your class, subclass, edition, and available spell levels. A wizard chooses a spellbook first, then prepares spells from that book.</p>${choices.length?choicesHTML(choices):'<p class="builder-grants">Your current class and origin do not require spell selections at this level.</p>'}${character.spells.length?`<h3>Current spell list</h3><p>${character.spells.map(s=>escape(s.name)+(s.prepared?' ✓':'')).join(' · ')}</p>`:''}`;}
 case 6:return `<h2>Ready for adventure?</h2><p>${escape(draft.name||'Your character')} · level ${draft.level} ${escape(cls.name)} · ${escape(species.name)} · ${escape(background.name)}</p><div class="builder-review-stats"><span><b>${character.hp??character.maxHp}</b> HP</span><span><b>${character.ac??character.rulesDetails.baseAC}</b> AC</span><span><b>${escape(character.speed??'30')}</b> ft</span><span><b>+${character.proficiency}</b> proficiency</span></div><p>HP uses maximum at level 1 and the fixed average for later levels, with Constitution and selected toughness bonuses.</p>${problems.length?`<section class="builder-issues" role="status"><h3>${problems.length} choices to finish</h3>${problems.map(p=>`<button type="button" data-builder-step="${p.step}">${escape(p.message)}</button>`).join('')}</section>`:'<p class="builder-ready">All required choices are complete. Create the sheet to continue.</p>'}<h3>Equipment · ${equipment.copper/100} gp</h3><p>${equipment.items.map(i=>(i.quantity>1?i.quantity+' × ':'')+escape(i.name)).join(' · ')||'Starting gold package'}</p><h3>Features</h3><p>${[...new Set(character.rulesDetails.classDetails.features.map(f=>f.name))].map(escape).join(' · ')}</p><h3>Spells</h3><p>${character.spells.map(s=>escape(s.name)).join(' · ')||'None'}</p><h3>Languages</h3><p>${character.rulesDetails.languages.map(escape).join(', ')}</p>`;
 }}
function paint(used=null){if(!root?.isConnected||!db)return;let context;try{context=buildCharacter(draft,db);}catch(failure){root.innerHTML=`<h1>Character builder</h1><p class="builder-error" role="alert">${escape(failure.message)} Your saved draft has been kept.</p><button type="button" class="button outline" data-builder-action="close">Back to character sheets</button><button type="button" class="button outline" data-builder-action="reset">Start a new draft</button>`;return;}
 markStepVisited(draft.step);
 const problems=builderProblems(draft,context),active=document.activeElement,focusChoice=active?.dataset?.buildChoice,focusValue=active?.value,key=active?.getAttribute('data-build')??active?.getAttribute('data-score'),scroll=root.querySelector('.builder-body')?.scrollTop??0;
 const savedChoices=rememberChoicePickers(root),restorePlace=paintedStep===draft.step?keepPlace(root,used,'.character-builder-layout'):()=>{};paintedStep=draft.step;clicked=null;
 for(const c of root.querySelectorAll('[data-choice-id]'))scrolls.set(c.dataset.choiceId,c.querySelector('.builder-options')?.scrollTop??0);
 root.innerHTML=`<header class="page-heading"><div><h1>Character builder</h1><p>Draft saved in this browser · ${escape(db.version)}</p></div><button type="button" class="button outline" data-builder-action="close">${returnToParty ? "Return to party" : "Back to character sheets"}</button></header><div class="character-builder-layout"><nav class="builder-steps" aria-label="Character creation steps">${steps.map((name,i)=>{const seen=(draft.visitedSteps??[]).includes(i),done=seen&&!problems.some(p=>p.step===i);return `<button type="button" data-builder-step="${i}" aria-current="${i===draft.step?'step':'false'}"><small>${i+1}</small>${name}${done?'<span aria-label="Complete">✓</span>':'<span aria-label="Incomplete">○</span>'}</button>`;}).join('')}<button type="button" class="builder-reset" data-builder-action="reset">Start a new draft</button></nav><section class="builder-body panel" aria-label="${steps[draft.step]}">${content(context,problems)}${error?`<p class="builder-error" role="alert">${escape(error)}</p>`:''}<footer class="builder-footer"><button type="button" class="button outline" data-builder-action="back" ${draft.step===0?'disabled':''}>Back</button><span>Step ${draft.step+1} of ${steps.length}</span>${draft.step===6?`<button type="button" class="button primary" data-builder-action="create" ${problems.length||saving?'disabled':''}>${saving?'Saving…':'Create character'}</button>`:'<button type="button" class="button primary" data-builder-action="next">Next</button>'}</footer></section></div>`;
 for(const c of root.querySelectorAll('[data-choice-id]')){const options=c.querySelector('.builder-options');if(options)options.scrollTop=scrolls.get(c.dataset.choiceId)??0;}
 restoreChoicePickers(root,savedChoices);
 if(focusChoice){[...root.querySelectorAll('[data-build-choice]')].find(e=>e.dataset.buildChoice===focusChoice&&e.value===focusValue)?.focus({preventScroll:true});}
 if(key){const target=[...root.querySelectorAll('[data-build],[data-score]')].find(e=>(e.getAttribute('data-build')??e.getAttribute('data-score'))===key);target?.focus({preventScroll:true});}if(root.querySelector('.builder-body'))root.querySelector('.builder-body').scrollTop=scroll;
 restorePlace();
}
function update(event){const input=event.target;if(!root?.contains(input)||input.matches('[data-choice-search],[data-choice-sort]'))return;
 error='';const key=input.dataset.build;
 if(key){if(key==='name'||key==='player'){draft[key]=input.value;store();return;}const [group,...parts]=key.split('.');if(parts.length)draft[group][parts.join('.')]=input.value;else draft[key]=input.type==='checkbox'?input.checked:key==='level'?Number(input.value):input.value;
 if(['classId','level','edition'].includes(key)){draft.featureChoices={};draft.notes={};draft.subclass='';draft.equipment={};draft.gearChoices={};draft.armor='';draft.allocations=Object.fromEntries(Object.entries(draft.allocations).filter(([k])=>!k.startsWith('asi:')&&!k.startsWith('feat:')));activeSpellTabs.clear();activeSpellFilters.clear();}
 const revisedArtificer=key==='classId'&&draft.classId==='artificer|efa'&&draft.edition==='2014';
 if (key==='edition'||revisedArtificer) {
   if(revisedArtificer)draft.edition='2024';
   const source=draft.edition==='2024'?'xphb':'phb';
   if(!revisedArtificer)draft.classId='fighter|'+source;
   const origin=(kind,current,fallback)=>{
     if(!revisedArtificer)return fallback;
     const allowed=new Set(availableOrigins(db,kind,draft.edition).map(builderId));
     const equivalent=current.replace(/\|[^|]+$/,'|'+source);
     return [current,equivalent].find(id=>allowed.has(id))??fallback;
   };
   const species=origin('species',draft.speciesId,'human|'+source);
   if(species!==draft.speciesId||!revisedArtificer)draft.subraceId=draft.edition==='2024'?'':'standard';
   draft.speciesId=species;
   draft.backgroundId=origin('backgrounds',draft.backgroundId,'soldier|'+source);
   draft.allocations={};
   draft.abilityOptions={};
   delete draft.size;
 }
 if(['speciesId','backgroundId'].includes(key)){for(const id of Object.keys(draft.featureChoices))if(id.startsWith('creation|'))delete draft.featureChoices[id];draft.allocations={};draft.abilityOptions={};draft.equipment={};draft.gearChoices={};if(key==='speciesId'){const sp=db.species.find(s=>builderId(s)===draft.speciesId);draft.subraceId=sp?.subraces?.[0]?.id??'';}}
 if(key==='subraceId'){for(const id of Object.keys(draft.featureChoices))if(id.startsWith('creation|species')||id.startsWith('creation|ancestry'))delete draft.featureChoices[id];draft.allocations=Object.fromEntries(Object.entries(draft.allocations).filter(([k])=>!k.startsWith('species:')));delete draft.abilityOptions['species'];}
 if(key.startsWith('abilityOptions.')){const optId=key.split('.')[1];draft.allocations=Object.fromEntries(Object.entries(draft.allocations).filter(([k])=>!k.startsWith(optId+':')));}}else if(input.dataset.score)draft.baseScores[input.dataset.score]=Number(input.value);
 else if(input.dataset.package){draft.equipment[input.dataset.package]=input.value;draft.gearChoices={};draft.armor='';draft.shield=false;}
 else if(input.dataset.buildChoice){const id=input.dataset.buildChoice,ctx=buildCharacter(draft,db),choice=ctx.choices.find(c=>c.id===id);let values=(draft.featureChoices[id]??[]).filter(value=>choice.options.some(option=>option.id===value));if(input.checked){if(choice.count===1)values=[input.value];else if(values.length>=choice.count){error='Choose at most '+choice.count+' options for '+choice.label+'.';input.checked=false;}else values=[...values,input.value];}else values=values.filter(v=>v!==input.value);draft.featureChoices[id]=values;const live=buildCharacter(draft,db),liveIds=new Set(live.abilityInfo.map(info=>info.id)),liveGroups=new Set(live.abilityInfo.flatMap(info=>info.groups.map(g=>g.id)));draft.allocations=Object.fromEntries(Object.entries(draft.allocations).filter(([key])=>!(key.startsWith('asi:')||key.startsWith('feat:'))||liveGroups.has(key)));draft.abilityOptions=Object.fromEntries(Object.entries(draft.abilityOptions).filter(([key])=>!(key.startsWith('asi:')||key.startsWith('feat:'))||liveIds.has(key)));}
 else if(input.dataset.note){draft.notes[input.dataset.note]=input.value;store();return;}else return;store();paint(clicked??input);
}
function setChoice(key,value){const field=root?.querySelector('[data-build="'+key+'"]');if(field){field.value=value;field.dispatchEvent(new Event('change',{bubbles:true}));}}
// Opens the reader on whichever kind of choice was asked about.
async function readAbout(kind){
 const lore=await loadLore();
 if(!root?.isConnected||draft.step!==1)return;
 const {character,cls,species}=buildCharacter(draft,db),details=character.rulesDetails.classDetails.classes[0];
 const record=db.features.classes.find(entry=>entry.name===cls.name&&entry.source===cls.source);
 const fill=(key,id)=>{if(draft[key]!==id)setChoice(key,id);};
 if(kind==='class'){
  const records=availableBuilderClasses(db,draft.edition);
  openReader({title:'Classes',selected:draft.classId,
   items:records.map(entry=>({id:builderId(entry),name:entry.name,note:classLabel(entry).split(' · ')[1],line:CLASS_GUIDE[entry.name]?.[0]})),
   render:id=>classDetailHTML(db,db.features.classes.find(entry=>builderId(entry)===id),lore),
   choose:id=>fill('classId',id)});
 }else if(kind==='subclass'){
  const list=details.subclasses.map(sub=>({id:sub.id,record:record.subclasses.find(entry=>entry.name===sub.name&&entry.source===sub.source)??sub}));
  const unlocked=draft.level>=details.subclassLevel;
  openReader({title:cls.name+': '+details.subclassTitle,selected:draft.subclass,
   items:list.map(sub=>({id:sub.id,name:sub.record.name,note:sub.record.source,line:subclassLine(cls.name,sub.record)})),
   render:id=>subclassDetailHTML(db,record,list.find(sub=>sub.id===id).record,lore),
   choose:unlocked?id=>fill('subclass',id):null,blocked:unlocked?'':'You choose this at level '+details.subclassLevel+'.'});
 }else if(kind==='species'){
  const records=availableOrigins(db,'species',draft.edition),find=id=>records.find(entry=>builderId(entry)===id);
  openReader({title:'Species',selected:draft.speciesId,
   items:records.map(entry=>({id:builderId(entry),name:entry.name,note:entry.source,line:SPECIES_GUIDE[entry.name]})),
   render:id=>speciesDetailHTML(find(id),lore,{choose:true,bonuses:sub=>bonusLabels(speciesAbilityBonuses(find(id),sub,draft.edition)).join(' or ')}),
   choose:(id,variant)=>{fill('speciesId',id);if(variant)fill('subraceId',variant);}});
 }else{
  const records=availableOrigins(db,'backgrounds',draft.edition);
  openReader({title:'Backgrounds',selected:draft.backgroundId,
   items:records.map(entry=>({id:builderId(entry),name:entry.name,note:entry.source,line:BACKGROUND_GUIDE[entry.name]})),
   render:id=>backgroundDetailHTML(db,records.find(entry=>builderId(entry)===id),lore),
   choose:id=>fill('backgroundId',id)});
 }
}
async function action(event){const tabBtn=event.target.closest('[data-spell-tab]');if(tabBtn){activeSpellTabs.set(tabBtn.dataset.spellChoiceId,Number(tabBtn.dataset.spellTab));paint(tabBtn);return;}const tagBtn=event.target.closest('[data-spell-tag]');if(tagBtn){const id=tagBtn.dataset.spellChoiceId,t=tagBtn.dataset.spellTag;if(!activeSpellFilters.has(id))activeSpellFilters.set(id,new Set());const f=activeSpellFilters.get(id);if(f.has(t))f.delete(t);else f.add(t);paint(tagBtn);return;}const clearBtn=event.target.closest('[data-spell-clear-filters]');if(clearBtn){const id=clearBtn.dataset.spellChoiceId||clearBtn.dataset.spellClearFilters;activeSpellFilters.delete(id);clearBtn.closest('[data-choice-picker]').querySelector('[data-choice-search]').value='';paint(clearBtn);return;}const read=event.target.closest('[data-read]');if(read){await readAbout(read.dataset.read);return;}const button=event.target.closest('[data-builder-action],[data-builder-step]');if(!button||!root?.contains(button))return;event.preventDefault();error='';if(button.dataset.builderStep!=null){draft.step=Number(button.dataset.builderStep);markStepVisited(draft.step);store();paint();return;}switch(button.dataset.builderAction){case'close':store();onClose();return;case'reset':if(confirm('Discard this draft and start a new character?')){draft=newBuilderDraft();activeSpellTabs.clear();activeSpellFilters.clear();store();}break;case'back':draft.step=Math.max(0,draft.step-1);markStepVisited(draft.step);break;case'next':{const issues=builderProblems(draft,buildCharacter(draft,db)).filter(p=>p.step===draft.step);if(issues.length)error=issues.map(p=>p.message).join(' ');else{markStepVisited(draft.step);draft.step=Math.min(6,draft.step+1);markStepVisited(draft.step);}break;}case'create':{const ctx=buildCharacter(draft,db),problems=builderProblems(draft,ctx);if(draft.level>maxLevel){draft.step=0;error='Choose level '+maxLevel+' or lower.';break;}if(problems.length){draft.step=problems[0].step;markStepVisited(draft.step);error=problems[0].message;break;}saving=true;paint(button);try{if(await onCreate(ctx.raw)===false)throw Error('The character could not be saved. Your draft is still available.');draft=newBuilderDraft();store();}catch(failure){error=failure.message;}finally{saving=false;}break;}}
 store();paint(button);}
async function loadChoiceDetails(details) {
 if(!details.open || details.dataset.loaded || details.dataset.loading)return;
 if(!details.matches('.builder-spell-details')){
  const choice=buildCharacter(draft,db).choices.find(entry=>entry.id===details.dataset.choiceRules);
  const option=choice?.options.find(entry=>entry.id===details.dataset.optionRules);
  if(option?.entries){
   details.insertAdjacentHTML('beforeend',formatEntries(option.entries));
   details.dataset.loaded='true';
  }
  return;
 }
 const body=details.querySelector('.builder-spell-rules-body');
 const {spellName:name,spellSource:source}=details.dataset;
 details.dataset.loading='true';
 body.setAttribute('aria-busy','true');
 body.textContent='Loading spell description…';
 try {
  if(!hasArchive())await restoreArchive();
  if(!hasArchive()){
   body.textContent='Attach your 5etools ZIP in the dashboard to read this spell.';
   return;
  }
  const spell=source && await primeSpell({name,source});
  if(!spell?.entries?.length){
   body.textContent='The attached ZIP has no description for '+name+(source?' ('+source+')':'')+'.';
   return;
  }
  body.innerHTML=formatEntries(spell.entries)+formatEntries(spell.entriesHigherLevel ?? []);
  details.dataset.loaded='true';
 } catch {
  body.textContent='Could not read this spell from the attached ZIP. Reattach the archive and try again.';
 } finally {
  delete details.dataset.loading;
  body.removeAttribute('aria-busy');
 }
}

if(typeof document!=='undefined'){
 document.addEventListener('wayfarer:archive',()=>{
  if(!root?.isConnected)return;
  for(const panel of root.querySelectorAll('.builder-spell-details[open]:not([data-loaded])'))void loadChoiceDetails(panel);
 });
}

export async function mountCharacterBuilder(container,{create,close,levelLimit=()=>1,replacement=false}){try{draft=normalizeDraft(JSON.parse(localStorage.getItem(draftKey)));}catch{draft=newBuilderDraft();}root=container;onCreate=create;onClose=close;returnToParty=replacement;error='';if(!root.dataset.builderBound){root.dataset.builderBound='true';root.addEventListener('click',e=>{clicked=e.target;},true);root.addEventListener('click',action);root.addEventListener('toggle',event=>{
 const details=event.target;
 if(details.matches?.('[data-choice-rules]'))void loadChoiceDetails(details);
},true);root.addEventListener('change',update);root.addEventListener('input',e=>{if(e.target.matches('[data-note],[data-build=name],[data-build=player]'))update(e);});}root.innerHTML='<p role="status">Loading character creation rules…</p>';try{
 const [rules,limit]=await Promise.all([loadBuilderData(),levelLimit()]);
 if(root!==container || !container.isConnected)return;
 const resolved=typeof limit==='object'&&limit!==null?{maxLevel:Number(limit.maxLevel)||1,uncapped:Boolean(limit.uncapped)}:{maxLevel:Number(limit)||1,uncapped:false};
 db=rules;paintedStep=null;uncapped=resolved.uncapped;maxLevel = uncapped ? 20 : Math.max(1, Math.min(10, resolved.maxLevel));
 if(draft.level>maxLevel){draft.level=maxLevel;draft.step=0;draft.featureChoices={};draft.notes={};draft.subclass='';store();}
 paint();
}catch(failure){root.innerHTML=`<p role="alert">${escape(failure.message)}</p><button type="button" class="button outline" data-builder-action="close">Back to sheets</button>`;}}
