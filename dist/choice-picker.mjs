import {escape} from './format.mjs';

export const longChoiceList = count => count > 10;
const collator = new Intl.Collator(undefined,{numeric:true,sensitivity:'base'});
const normalize = value => value.normalize('NFKD').replace(/\p{M}/gu,'').toLocaleLowerCase();
const orders = new WeakMap();

export function choiceOption(value,label,{selected=false,disabled=false,search='',metrics={}}={}) {
  return `<option value="${escape(value)}"${selected ? ' selected' : ''}${disabled ? ' disabled' : ''}${search ? ` data-choice-search-text="${escape(search)}"` : ''}${
    Object.entries(metrics).map(([key,number])=>` data-choice-${key}="${escape(number)}"`).join('')}>${escape(label)}</option>`;
}

export function choiceToolbar(label,{placeholder=`Search ${label.toLowerCase()}`,sorts=[]}={}) {
  return `<div class="choice-toolbar">
    <input type="search" data-choice-search aria-label="Search ${escape(label.toLowerCase())}" placeholder="${escape(placeholder)}" autocomplete="off">
    <select data-choice-sort aria-label="Sort ${escape(label.toLowerCase())}">
      <option value="">Default order</option><option value="name">Name (A–Z)</option><option value="name:desc">Name (Z–A)</option>
      ${sorts.map(([order,name])=>choiceOption(order,name)).join('')}
    </select>
  </div>`;
}

export const choiceFeedback = '<small class="choice-feedback" data-choice-feedback role="status" hidden></small>';

export function choiceSelect(label,{id,name,key=id??name,options,attrs='',className='',retainValue=false,...toolbar}) {
  return `<div class="choice-picker ${className}" data-choice-picker="${escape(key)}"${retainValue ? ' data-choice-retain-value' : ''}>
    ${id ? `<label for="${escape(id)}">${escape(label)}</label>` : `<span>${escape(label)}</span>`}
    ${choiceToolbar(label,toolbar)}
    <select data-choice-list${id ? ` id="${escape(id)}"` : ` aria-label="${escape(label)}"`}${name ? ` name="${escape(name)}"` : ''} ${attrs}>${options}</select>
    ${choiceFeedback}
  </div>`;
}

const nameOf = item => item.dataset.choiceName ?? item.textContent.trim();
const searchText = item => [nameOf(item),item.dataset.choiceSearchText,item.closest('optgroup')?.label].filter(Boolean).join(' ');
const matching = (query,item) => {
  const text = normalize(searchText(item));
  return query.every(word=>text.includes(word));
};

function sortItems(parent,items,sort) {
  if(!orders.has(parent)) orders.set(parent,new Map(items.map((item,index)=>[item,index])));
  const original=orders.get(parent);
  const [field,direction] = sort.split(':');
  const sign=direction==='desc' ? -1 : 1;
  const sorted=[...items].sort((a,b)=>{
    if(a.value==='' || b.value==='') return Number(b.value==='')-Number(a.value==='');
    if(!field) return original.get(a)-original.get(b);
    const byName=collator.compare(nameOf(a),nameOf(b));
    if(field==='name') return sign*byName;
    const first=a.getAttribute(`data-choice-${field}`),second=b.getAttribute(`data-choice-${field}`);
    if(first===null || second===null) return Number(first===null)-Number(second===null) || byName;
    return sign*(Number(first)-Number(second)) || byName;
  });
  if(sorted.some((item,index)=>item!==items[index])) parent.append(...sorted);
}

export function updateChoicePicker(picker,{reorder=false}={}) {
  const list=picker.querySelector('[data-choice-list]');
  const search=picker.querySelector('[data-choice-search]');
  const query=normalize(search.value).trim().split(/\s+/).filter(Boolean);
  const native=list.tagName==='SELECT';
  const rows=native ? [...list.options] : [...list.children].filter(row=>row.hasAttribute('data-choice-name'));
  const selected=native ? new Set(list.selectedOptions) : null;
  if(reorder){
    const sort=picker.querySelector('[data-choice-sort]').value;
    if(native) {
      for(const group of [list,...list.querySelectorAll('optgroup')]) sortItems(group,rows.filter(row=>row.parentElement===group),sort);
      if(list.multiple) for(const row of rows) row.selected=selected.has(row);
      else list.selectedIndex=rows.find(row=>selected.has(row))?.index ?? -1;
    } else sortItems(list,rows,sort);
  }
  let matches=0;
  let retained='';
  for(const row of rows){
    const placeholder=native && row.value==='';
    const match=!placeholder && matching(query,row);
    if(match) matches++;
    const keep=native && !list.multiple && selected.has(row);
    if(keep && !match && !placeholder) retained=nameOf(row);
    row.hidden=!(placeholder || match || keep);
  }
  if(native) for(const group of list.querySelectorAll('optgroup')) group.hidden=[...group.children].every(row=>row.hidden);
  const feedback=picker.querySelector('[data-choice-feedback]');
  feedback.hidden=!query.length && rows.length>0;
  feedback.textContent=(matches ? `${matches} ${matches===1 ? 'result' : 'results'}` : 'No matches')+
    (retained ? `. Selected: ${retained}` : '');
}

export function rememberChoicePickers(scope) {
  return new Map([...scope.querySelectorAll('[data-choice-picker]')].map(picker=>{
    const list=picker.querySelector('[data-choice-list]');
    const search=picker.querySelector('[data-choice-search]');
    const sort=picker.querySelector('[data-choice-sort]');
    return [picker.dataset.choicePicker,{query:search.value,sort:sort.value,scroll:list.scrollTop,
      value:picker.hasAttribute('data-choice-retain-value') ? list.value : undefined,
      focus:document.activeElement===search ? 'search' : document.activeElement===sort ? 'sort' : '',
      start:search.selectionStart,end:search.selectionEnd}];
  }));
}

export function restoreChoicePickers(scope,saved) {
  for(const picker of scope.querySelectorAll('[data-choice-picker]')){
    const state=saved.get(picker.dataset.choicePicker);
    if(!state)continue;
    const search=picker.querySelector('[data-choice-search]');
    const sort=picker.querySelector('[data-choice-sort]');
    const list=picker.querySelector('[data-choice-list]');
    search.value=state.query;
    sort.value=state.sort;
    if(state.value!==undefined && [...list.options].some(option=>option.value===state.value && !option.disabled))list.value=state.value;
    if(state.query || state.sort)updateChoicePicker(picker,{reorder:true});
    list.scrollTop=state.scroll;
    if(state.focus==='search') {
      search.focus({preventScroll:true});
      search.setSelectionRange(state.start,state.end);
    } else if(state.focus==='sort')sort.focus({preventScroll:true});
  }
}

if(typeof document!=='undefined') {
  document.addEventListener('input',event=>{
    if(event.target.matches('[data-choice-search]'))updateChoicePicker(event.target.closest('[data-choice-picker]'));
  });
  document.addEventListener('change',event=>{
    if(event.target.matches('[data-choice-sort]'))updateChoicePicker(event.target.closest('[data-choice-picker]'),{reorder:true});
    if(event.target.matches('select[data-choice-list]'))updateChoicePicker(event.target.closest('[data-choice-picker]'));
  });
  document.addEventListener('keydown',event=>{
    if(event.key==='Enter' && event.target.matches('[data-choice-search]'))event.preventDefault();
  });
}
