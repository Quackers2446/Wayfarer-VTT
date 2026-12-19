import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readCharacters} from '../dist/characters.mjs';
import {copperBalance} from '../dist/coin-purse.mjs';

const xlsx=createRequire(import.meta.url)('../dist/assets/xlsx.full.min.js');
function imported(sheet) {
  const workbook=xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(workbook,sheet,'Character');
  const bytes=xlsx.write(workbook,{type:'array',bookType:'xlsx'});
  return readCharacters(bytes,xlsx)[0];
}

for (const [levelColumn,coinRow] of [['AL',76],['AM',80],['AL',79]]) {
  const sheet=xlsx.utils.aoa_to_sheet([]);
  xlsx.utils.sheet_add_aoa(sheet,[['LEVEL']],{origin:levelColumn+'5'});
  xlsx.utils.sheet_add_aoa(sheet,[['CLASS'],['Human']],{origin:'T6'});
  xlsx.utils.sheet_add_aoa(sheet,[['Heiter']],{origin:'C6'});
  xlsx.utils.sheet_add_aoa(sheet,[['STR']],{origin:'C12'});
  xlsx.utils.sheet_add_aoa(sheet,[['Coin',99999]],{origin:'D'+coinRow});
  xlsx.utils.sheet_add_aoa(sheet,[[7],[],[],[4],[],[],[2],[],[],['1,250.75'],[],[],[1]],{origin:'D'+(coinRow-16)});
  assert.deepEqual(imported(sheet).currency,{cp:12,sp:11,ep:2,gp:1250,pp:1},'coin counts take precedence over the calculated total');
}

const simple=xlsx.utils.aoa_to_sheet([
  ['Character Name','Class','Level'],['Heiter','Cleric',3],[],['CP','SP','GP'],[2,3,'1,250 gp'],['Platinum pieces: 1'],
]);
assert.deepEqual(imported(simple).currency,{cp:2,sp:3,gp:1250,pp:1});
const vertical=rows=>imported(xlsx.utils.aoa_to_sheet([['Name','Heiter'],['Class','Cleric'],...rows])).currency;
assert.deepEqual(vertical([['Gold (GP)',0]]),{gp:0},'a recorded zero is distinct from a missing coin field');
assert.equal(vertical([['Gold','-7'],['Silver','Unknown']]),undefined);
assert.equal(copperBalance(vertical([['Gold pieces',107.75],['Copper pieces',67],['Silver pieces',3],['Platinum pieces',1]])),11872);

console.log('Google Sheets XLSX templates and simple sheets import gold and other coin balances.');
