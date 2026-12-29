// The desk's left column: a few places, each holding its related pages as tabs.
import {icon} from './icons.mjs';

export const SECTIONS=[
  {id:'home',label:'Home',art:'home',pages:['overview']},
  {id:'play',label:'Play',hint:'taverns and rooms',art:'dice',pages:['play']},
  {id:'characters',label:'Characters',hint:'sheets and journal',art:'users',pages:['characters']},
  {id:'library',label:'Library',hint:'adventures and spells',art:'book',pages:['library','spell-library']},
  {id:'workshop',label:'Workshop',hint:'homebrew and maps',art:'flame',pages:['homebrew','dungeon-builder','map-studio']},
];

// Map Studio takes the whole window, so a place never reopens onto it: there would be no tabs to leave by.
const FULL_SCREEN=['map-studio'];
const KEY='wayfarer-desk-tabs-v1';

export const sectionOf=page=>SECTIONS.find(section=>section.pages.includes(page));

/** Which tab each place was last left on. */
export function deskTabs(){
  try{const saved=JSON.parse(globalThis.localStorage?.getItem(KEY));return saved && typeof saved==='object' ? saved : {};}
  catch{return {};}
}
export function rememberTab(name,value){
  if(FULL_SCREEN.includes(value))return;
  try{globalThis.localStorage?.setItem(KEY,JSON.stringify({...deskTabs(),[name]:value}));}catch{}
}
export function landingPage(section,saved=deskTabs()){
  const page=saved[section.id];
  return section.pages.includes(page) && !FULL_SCREEN.includes(page) ? page : section.pages[0];
}

export function sectionLinks(page){
  const current=sectionOf(page),saved=deskTabs();
  return SECTIONS.map(section=>`<a class="nav-link${section===current ? ' nav-current" aria-current="page' : ''}" href="#${landingPage(section,saved)}">${icon(section.art,19)}<span>${section.label}${section.hint ? `<small>${section.hint}</small>` : ''}</span></a>`).join('');
}

const link=(href,label,on)=>`<a class="desk-tab" href="${href}"${on ? ' aria-current="page"' : ''}>${label}</a>`;

/** The strip above a page that shares its place with others, or nothing. */
export function sectionTabs(page,{kind='adventures',counts={},admin=false,local=false}={}){
  const section=sectionOf(page);
  const collection=(id,label)=>`<button type="button" class="desk-tab" data-action="kind" data-id="${id}" aria-pressed="${page==='library' && kind===id}">${label}${counts[id] ? ` <span>${counts[id]}</span>` : ''}</button>`;
  const tabs=section?.id==='characters' ? link('#characters','Sheets',true)+`<button type="button" class="desk-tab" data-action="field-journal">Field Journal</button>`
    : section?.id==='library' ? collection('adventures','Adventures')+collection('books','Sourcebooks')+link('#spell-library','Spells',page==='spell-library')
    : section?.id==='workshop' ? link('#homebrew','Homebrew',page==='homebrew')+link('#dungeon-builder','Dungeon builder',page==='dungeon-builder')
      +(admin ? link('#map-studio','Map Studio',page==='map-studio') : '')+(local ? link('arena.html','Arena',false) : '')
    : '';
  return tabs ? `<nav class="desk-tabs" aria-label="${section.label}">${tabs}</nav>` : '';
}
