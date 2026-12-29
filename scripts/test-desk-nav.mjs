import assert from 'node:assert/strict';
import fs from 'node:fs';
import {SECTIONS,landingPage,rememberTab,sectionLinks,sectionOf,sectionTabs,deskTabs} from '../dist/desk-nav.mjs';

const store=new Map();
globalThis.localStorage={getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value)};
const place=id=>SECTIONS.find(section=>section.id===id);

// Every page the desk can route to has a way in: a place in the column, or the Friends button.
const app=fs.readFileSync(new URL('../dist/app.mjs',import.meta.url),'utf8');
const pages=[...app.slice(app.indexOf('const navItems'),app.indexOf('const featured')).matchAll(/\["([a-z-]+)",/g)].map(match=>match[1]);
assert.ok(pages.length>=8);
for(const page of pages)assert.ok(page==='friends' || sectionOf(page),page+' has no place in the column');
assert.ok(app.includes('href="#friends"'));

assert.equal((sectionLinks('overview').match(/class="nav-link/g)??[]).length,5);
assert.match(sectionLinks('spell-library'),/nav-current" aria-current="page" href="#library"/);

// A place reopens on the tab it was left on, but never on the full-screen studio.
assert.equal(landingPage(place('library')),'library');
rememberTab('library','spell-library');
assert.equal(landingPage(place('library')),'spell-library');
assert.match(sectionLinks('spell-library'),/nav-current" aria-current="page" href="#spell-library"/);
rememberTab('workshop','dungeon-builder');
rememberTab('workshop','map-studio');
assert.equal(landingPage(place('workshop')),'dungeon-builder');
assert.equal(deskTabs().library,'spell-library');
store.set('wayfarer-desk-tabs-v1','not json');
assert.equal(landingPage(place('library')),'library');

assert.equal(sectionTabs('overview'),'');
assert.equal(sectionTabs('play'),'');
assert.ok(sectionTabs('characters').includes('data-action="field-journal"'));
assert.match(sectionTabs('library',{kind:'books',counts:{books:68}}),/data-id="books" aria-pressed="true">Sourcebooks <span>68/);
assert.match(sectionTabs('spell-library',{kind:'books'}),/data-id="books" aria-pressed="false"/);
assert.ok(!sectionTabs('homebrew').includes('map-studio'));
assert.ok(sectionTabs('homebrew',{admin:true}).includes('#map-studio'));
assert.ok(!sectionTabs('homebrew').includes('arena.html'));
assert.ok(sectionTabs('homebrew',{local:true}).includes('arena.html'));
console.log('Desk column passed.');
