import {createDiceTheatre} from './dice-theatre.mjs';
import {escape, signed} from "./format.mjs";
import {featureChoiceFields} from "./class-feature-view.mjs";
import {levelAbilities, levelUpClasses, planLevelUp} from "./character-level-up.mjs";
import {bindLevelSpellChoices,isLevelSpellChoice,levelSpellChoiceFields} from './level-up-spells.mjs';
import {choiceSelect,longChoiceList,rememberChoicePickers,restoreChoicePickers} from './choice-picker.mjs';
import {addableClasses} from "./character-rules.mjs";
import {readSheetEdits, validateSheetEdits} from "./sheet-editor.mjs";
import {openSubeditor} from "./sheet-subeditors.mjs";

const option = (id,name,value) => `<option value="${escape(id)}"${id === value ? " selected" : ""}>${escape(name)}</option>`;
const levelSelect = (label,name,options,count) => longChoiceList(count) ? choiceSelect(label,{name,options}) :
  `<label>${escape(label)}<select name="${name}">${options}</select></label>`;
const abilityOptions = (value,keys = Object.keys(levelAbilities),placeholder = "Choose an ability") =>
  option("",placeholder,value)+keys.map(key => option(key,levelAbilities[key],value)).join("");

function improvementFields(choice, selection, abilities) {
  if (!choice) return "";
  const {id,first,second,variant,featAbilities = []} = selection;
  const feat = choice.options.find(entry => entry.id === id && id !== "asi");
  const grants = feat?.ability?.[Number(variant) || 0];
  const feats=choice.options.filter(entry=>entry.id!=="asi"&&!entry.disabled);
  return `<fieldset><legend>Ability score improvement or feat</legend>
    <p class="sheet-editor-detail">${abilities.map(({abbr,score,modifier}) =>
      `${escape(abbr)} ${escape(score ?? "—")} (${escape(Number.isFinite(modifier) ? signed(modifier) : "—")})`).join(" · ")}</p>
    ${levelSelect('Advancement','advancement',option('','Choose an improvement or feat',id)+option('asi','Increase ability scores',id)+
      feats.map(entry=>option(entry.id,`${entry.name} (${entry.source})`,id)).join(''),feats.length)}
    ${id === "asi" ? `<div class="sheet-editor-grid">
      <label>First ability<select name="first">${abilityOptions(first)}</select></label>
      <label>Second ability<select name="second">${abilityOptions(second,undefined,"Put both points in the first ability")}</select></label>
    </div>` : ""}
    ${feat?.ability?.length > 1 ? `<label>Ability increase option<select name="variant">
      ${feat.ability.map((grant,index) => option(String(index),grant.choose?.from?.map(key => levelAbilities[key]).join(" / ") ||
        Object.keys(levelAbilities).filter(key => grant[key]).map(key => levelAbilities[key]+" "+signed(grant[key])).join(", ") || "Option "+(index+1),variant)).join("")}
    </select></label>` : ""}
    ${grants?.choose?.from ? Array.from({length:grants.choose.count ?? 1},(_,i) =>
      `<label>Feat ability<select name="featAbility">${abilityOptions(featAbilities[i],grants.choose.from)}</select></label>`).join("") : ""}
    ${grants ? Object.keys(levelAbilities).filter(key => grants[key]).map(key => `<p class="sheet-editor-detail">${levelAbilities[key]} ${signed(grants[key])}</p>`).join("") : ""}
  </fieldset>`;
}

function readDraft(data, shown) {
  const value = name => data.get(name) ?? "";
  const featureChoices = {}, featureNotes = {};
  for (const {id} of shown?.choices ?? []) {
    featureChoices[id] = data.getAll("feature-choice-"+id);
    const note = value("feature-note-"+id).trim();
    if (note) featureNotes[id] = note;
  }
  return {classId:value("classId"),subclassId:value("subclassId"),hpRoll:value("hpRoll"),advancement:{
    id:value("advancement"),first:value("first"),second:value("second"),variant:value("variant"),featAbilities:data.getAll("featAbility").filter(Boolean),
  }, selections:{featureChoices,featureNotes}};
}

function bindChoiceLimits(fields, choices) {
  for (const choice of choices) {
    const group = fields.querySelector(`[data-feature-choice-id="${CSS.escape(choice.id)}"]`);
    const count = group.querySelector("[data-feature-choice-count]");
    const name = CSS.escape("feature-choice-"+choice.id);
    const options = [...group.querySelectorAll(`input[name="${name}"], select[name="${name}"] option`)];
    const available = new Set(choice.options.filter(option => !option.disabled).map(option => option.id));
    const state = option => option.tagName === "OPTION" ? "selected" : "checked";
    const selectedOptions = () => options.filter(option => option[state(option)]);
    let previous = selectedOptions();

    function refresh() {
      let selected = selectedOptions();
      // A native multiple select can change several options in a single gesture.
      // Existing over-limit selections stay visible so players can reduce them.
      if (!choice.minimum && selected.length > choice.count && selected.length > previous.length) {
        for (const option of options) option[state(option)] = previous.includes(option);
        selected = previous;
      }
      const full = !choice.minimum && selected.length >= choice.count;
      for (const option of options) {
        option.disabled = !option[state(option)] && (full || !available.has(option.value));
      }
      count.textContent = selected.length+" / "+choice.count+(choice.minimum ? "+" : "")+(choice.optional ? " optional" : "");
      previous = selected;
    }

    count.setAttribute("aria-live","polite");
    group.addEventListener("change",refresh);
    refresh();
  }
}

export function openLevelUp(record, onSave, {campaign = false} = {}) {
  const initial = planLevelUp(record);
  const classes = levelUpClasses(initial.before);
  const addable = classes.length ? addableClasses(initial.before) : [];
  let shown, step = 0;
  let dice;
  const steps = ['Hit points','Class and subclass','Ability score or feat','Spells','Summary'];
  const section = (index, content) => `<section ${campaign && step!==index?'hidden':''}>${content}</section>`;

  const choiceSignature = choices => JSON.stringify(choices.map(choice => [choice.id,choice.count,choice.options.map(entry => [entry.id,Boolean(entry.disabled)])]));

  function paint(draft, warning = "") {
    const form = document.querySelector("#sheet-subeditor-form");
    const fields = form.querySelector("[data-level-up-fields]");
    const active = fields.contains(document.activeElement) ? document.activeElement.name : "";
    const savedChoices=rememberChoicePickers(fields);
    let plan;
    try { plan = planLevelUp(record,draft); }
    catch(error) {
      plan = planLevelUp(record,{classId:draft.classId,subclassId:draft.subclassId,selections:draft.selections});
      warning ||= error.message;
    }
    shown = plan;
    const {before,after,cls,classLevel,chooseSubclass,features,choices,improvement} = plan;
    const newSlots = Object.entries(after.rulesDetails.slotCapacity).flatMap(([rank,maximum]) =>
      maximum !== before.rulesDetails.slotCapacity[rank] ? [`Level ${rank} slots ${maximum}`] : []);
    const resources = Object.entries(after.resources).flatMap(([key,pool]) =>
      pool.maximum !== before.resources[key]?.maximum || pool.slotLevel !== before.resources[key]?.slotLevel
        ? [pool.name+" "+pool.maximum] : []);
    const stats = after.abilities.flatMap(({abbr,score,modifier},i) =>
      score !== before.abilities[i]?.score ? [abbr+" "+score+" ("+signed(modifier)+")"] : []);
    const attacks = after.attacks.flatMap((attack,i) => Number.isFinite(attack.bonus) && attack.bonus !== before.attacks[i]?.bonus
      ? [attack.name.split(" (")[0]+" "+signed(attack.bonus)+" to hit"] : []);
    const casting = after.spellDC != null && after.spellDC !== before.spellDC ? ["Spell save DC "+after.spellDC] : [];
    const buildChoices=choices.filter(choice => !isLevelSpellChoice(choice));
    const spellChoices=choices.filter(isLevelSpellChoice);
    const prepared=spellChoices.filter(choice=>choice.kind==='prepared');
    const chosen = draft.classId?.startsWith("new:") ? draft.classId : cls.id;
    const classSelector=classes.length > 1 || addable.length ? levelSelect('Advance a class','classId',`
      ${classes.map(entry => option(entry.id,entry.name+" "+entry.level+" → "+(entry.level+1),chosen)).join("")}
      ${addable.length ? `<optgroup label="Multiclass into">${addable.map(entry => option(entry.id,entry.name+" 1",chosen)).join("")}</optgroup>` : ""}`,
      classes.length+addable.length) : `<input type="hidden" name="classId" value="${escape(cls.id)}">`;
    const featureFields=`${chooseSubclass ? levelSelect(cls.subclassTitle,'subclassId',`
      ${option("","Choose a subclass",draft.subclassId)}
      ${cls.subclasses.map(entry => option(entry.id,entry.name+" ("+entry.source+")",draft.subclassId)).join("")}`,cls.subclasses.length) : ""}
      ${features.length ? `<p><strong>New features</strong> · ${features.map(feature => escape(feature.name)).join(", ")}</p>` : ""}
      ${buildChoices.length ? `<fieldset class="class-build"><legend>Class choices</legend>${buildChoices.map(featureChoiceFields).join("")}</fieldset>` : ""}
      ${!chooseSubclass&&!features.length&&!buildChoices.length ? '<p>There are no new class choices at this level.</p>' : ''}`;
    fields.innerHTML = `
      ${campaign ? `<p class="sheet-editor-detail">Step ${step+1} of ${steps.length} · ${steps[step]}</p>` : ''}
      ${section(0,`${classSelector}<label>Hit points <small>Take ${plan.fixedGain} on a d${cls.hitDie} or roll the die. Your Constitution modifier is applied automatically.</small>
        <span class="sheet-editor-grid">
          <input name="hpRoll" type="number" min="1" max="${cls.hitDie}" placeholder="${plan.fixedGain}" value="${escape(draft.hpRoll)}" ${campaign?'readonly':''}>
          <button type="button" class="button outline small" data-hit-die-roll="${cls.hitDie}">Roll d${cls.hitDie}</button>
          <button type="button" class="button outline small" data-fixed-hp>Take average</button>
        </span></label>`)}
      ${section(1,featureFields)}
      ${section(2,improvementFields(improvement,draft.advancement ?? {},before.abilities) || '<p>This level grants no ability score improvement or feat.</p>')}
      ${section(3,`${newSlots.length ? `<p>${escape(newSlots.join(' · '))}</p>` : ''}
        ${spellChoices.length ? `<fieldset class="class-build"><legend>Spell choices</legend>
          ${spellChoices.filter(choice=>choice.kind!=='prepared').map(choice=>levelSpellChoiceFields(choice)).join('')}
          <div data-level-prepared-choices>${prepared.map(choice=>levelSpellChoiceFields(choice,!spellChoices.some(entry=>entry.kind==='spellbook'))).join('')}</div>
        </fieldset>` : ''}
        ${!newSlots.length&&!spellChoices.length?'<p>No spellcasting changes at this level.</p>':''}`)}
      ${section(4,`<div class="sheet-level-summary"><strong>${escape(cls.name)} ${classLevel}</strong><span>Level ${before.level} → ${after.level}</span></div>
        <div class="sheet-level-summary" aria-live="polite"><strong>Max HP ${before.maxHp ?? '—'} → ${after.maxHp ?? '—'} (${signed(plan.hpGain)})</strong>
        <span>Proficiency ${signed(before.proficiency)} → ${signed(after.proficiency)}</span>
        ${[...stats,...attacks,...casting,...newSlots,...resources].map(label => `<span>${escape(label)}</span>`).join("")}</div>`)}
      ${campaign && step>0 ? '<button type="button" class="button outline small" data-level-back>Back</button>' : ''}
      <p class="subeditor-error" role="status"${warning ? "" : " hidden"}>${escape(warning)}</p>`;
    bindChoiceLimits(fields,choices);
    restoreChoicePickers(fields,savedChoices);
    form.querySelector('[type="submit"]').textContent = campaign && step<4 ? 'Continue' : 'Apply level up';
    if (active) {
      const field = fields.querySelector(`[name="${CSS.escape(active)}"]`);
      field?.focus({preventScroll:true});
    }
  }

  function refreshPreparedChoices(form) {
    let plan;
    try { plan=planLevelUp(record,readDraft(new FormData(form),shown)); }
    catch { return; } // The wizard will show any incomplete choices on submission.
    const previous=shown.choices.filter(choice=>choice.kind==='prepared');
    const prepared=plan.choices.filter(choice=>choice.kind==='prepared');
    if(choiceSignature(prepared)===choiceSignature(previous)) return;

    const panel=form.querySelector('[data-level-prepared-choices]');
    const groups = new Map([...panel.querySelectorAll('[data-level-spell-choice]')].map(group=>[group.dataset.featureChoiceId,group]));
    const savedChoices=rememberChoicePickers(panel);
    panel.innerHTML = prepared.map(choice=>levelSpellChoiceFields(choice,groups.get(choice.id)?.open ?? false)).join('');
    restoreChoicePickers(panel,savedChoices);
    bindChoiceLimits(panel,prepared);
    shown=plan;
  }

  openSubeditor({
    title:"Level up "+initial.before.name,
    subtitle:"Review your new features, choices, and stats before saving.",
    iconName:"sheet",
    formHtml:'<div class="sheet-level-fields" data-level-up-fields></div>',
    submitLabel:"Apply level up",
    onSave:(data) => {
      const draft = readDraft(data,shown);
      if(campaign && step<4){
        if(step===1 && shown.chooseSubclass && !draft.subclassId) throw Error("Choose your subclass to continue.");
        if(step===2 && shown.improvement && !draft.advancement.id) throw Error("Choose an ability score improvement or feat.");
        if(step===3) readSheetEdits(data,[],shown.after,{preserveImportedChoices:false});
        planLevelUp(record,draft);
        step++;
        paint(draft);
        return false;
      }
      const edits = readSheetEdits(data,[],shown.after,{preserveImportedChoices:false});
      draft.selections = {featureChoices:edits.featureChoices,featureNotes:edits.featureNotes};
      const plan = planLevelUp(record,draft);
      if (plan.chooseSubclass && !draft.subclassId) throw new Error("Choose your subclass to continue.");
      if (plan.improvement && !draft.advancement.id) throw new Error("Choose an ability score improvement or feat.");
      if (choiceSignature(plan.choices) !== choiceSignature(shown.choices)) {
        paint(draft,"Review the additional choices from your selections.");
        return false;
      }
      const expertise = plan.after.rulesDetails.classDetails.choices.filter(choice => choice.kind === "expertise")
        .flatMap(choice => plan.edits.featureChoices?.[choice.id] ?? []);
      if (new Set(expertise).size !== expertise.length && plan.choices.some(choice => choice.kind === "expertise")) {
        throw new Error("Choose different skills for each Expertise selection.");
      }
      validateSheetEdits(plan.after);
      return onSave(plan) ?? true;
    },
  });
  const form = document.querySelector("#sheet-subeditor-form");
  bindLevelSpellChoices(form.querySelector('[data-level-up-fields]'));
  paint({classId:initial.cls.id});
  form.addEventListener("click", event => {
    const roll = event.target.closest("[data-hit-die-roll]");
    const back = event.target.closest('[data-level-back]');
    const fixed = event.target.closest('[data-fixed-hp]');
    if (!roll && !back && !fixed) return;
    const draft = readDraft(new FormData(form), shown);
    if (back) { step--; paint(draft); return; }
    if (fixed) { draft.hpRoll=''; paint(draft); return; }
    const faces = Number(roll.dataset.hitDieRoll);
    const value = 1 + Math.floor(Math.random() * faces);
    draft.hpRoll = String(value);
    paint(draft);
    const dialog=form.closest('dialog');
    if (dialog) {
      if (!dice) {
        dice=createDiceTheatre(dialog);
        dialog.addEventListener('close',()=>dice.stop(),{once:true});
      }
      if(dice.enabled)dice.play({name:initial.before.name,action:'Level-up hit die',rolls:[{
        label:'Hit die',dice:[{faces,value,sign:1}],total:value,modifier:0,breakdown:'1d'+faces+' ['+value+']',
      }]});
    }
  });
  form.addEventListener("change", event => {
    if(event.target.matches('input[type="checkbox"]') && event.target.closest('[data-level-spell-choice="spellbook"]')) {
      refreshPreparedChoices(form);
      return;
    }
    if (!["classId","subclassId","hpRoll","advancement","first","second","variant","featAbility"].includes(event.target.name)) return;
    const draft = readDraft(new FormData(form),shown);
    if (event.target.name === "classId") {
      paint({classId:draft.classId});
      return;
    }
    if (event.target.name === "advancement") draft.advancement.featAbilities = [];
    paint(draft);
  });
}
