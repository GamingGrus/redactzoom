import {editorMessages} from './locales/editor.js';
import {pageMessages} from './locales/pages.js';

export const languages = [
 ['en','English'],['ar','العربية'],['zh-Hans','中文（简体）'],
 ['es','Español'],['fr','Français'],['de','Deutsch'],['ru','Русский'],['tr','Türkçe']
];
const key='redactzoom-ui-language-v1';
const supported=code=>languages.some(([value])=>value===code);
let current=supported(document.documentElement.lang)?document.documentElement.lang:'en';
try{const saved=localStorage.getItem(key);if(supported(saved))current=saved}catch{}
export const getLocale=()=>current;
export function applyLocale(){
 document.documentElement.lang=current;
 document.documentElement.dir=current==='ar'?'rtl':'ltr';
}
export function setLocale(code){
 if(!supported(code))return false;
 current=code;try{localStorage.setItem(key,code)}catch{}
 applyLocale();return true;
}
const codes=languages.map(([code])=>code);
export const messages=new Map([
 ...editorMessages.map(([english,...values])=>[english,[english,...values]]),
 ...pageMessages.map(([id,...values])=>[id,values])
].map(([id,values])=>[id,Object.fromEntries(codes.map((code,i)=>[code,values[i]]))]));
// Legacy editor messages interpolate numbers before calling L(). Match only
// the explicit templates in our local catalog, never arbitrary page content.
const escapeRegex=text=>text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const templates=[...messages.keys()].filter(id=>/\{\w+\}/.test(id)).map(id=>{
 const fields=[];let at=0,pattern='';
 for(const match of id.matchAll(/\{(\w+)\}/g)){
  pattern+=escapeRegex(id.slice(at,match.index))+'(.+?)';fields.push(match[1]);at=match.index+match[0].length;
 }
 return {id,fields,regex:new RegExp('^'+pattern+escapeRegex(id.slice(at))+'$','u')};
});
export function translate(english,arabic){
 if(current==='ar'&&arabic!==undefined)return arabic;
 const direct=messages.get(english);
 if(direct)return direct[current]||direct.en||english;
 if(current==='en')return english;
 for(const {id,fields,regex} of templates){
  const match=regex.exec(english);if(!match)continue;
  const values=Object.fromEntries(fields.map((field,i)=>[field,match[i+1]]));
  return (messages.get(id)[current]||id).replace(/\{(\w+)\}/g,(_,field)=>values[field]);
 }
 return english;
}
export function applyTranslations(root=document){
 for(const el of root.querySelectorAll('[data-i18n]'))el.textContent=translate(el.dataset.i18n);
 for(const attr of ['aria-label','title','content']){
  for(const el of root.querySelectorAll(`[data-i18n-${attr}]`))el.setAttribute(attr,translate(el.getAttribute(`data-i18n-${attr}`)));
 }
}
const globe='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c-5 5-5 13 0 18 5-5 5-13 0-18Z"/></svg>';
export function languagePicker(){
 const name=languages.find(([code])=>code===current)[1];
 return `<div class="language-picker"><button type="button" id="lang" class="language-toggle" aria-label="${translate('Interface language')}" aria-haspopup="menu" aria-expanded="false" aria-controls="languageMenu">${globe}<span lang="${current}" dir="auto">${name}</span><span aria-hidden="true">⌄</span></button><div class="language-menu" id="languageMenu" role="menu" aria-label="${translate('Interface language')}" hidden>${languages.map(([code,label])=>`<button type="button" role="menuitemradio" tabindex="-1" data-locale="${code}" aria-checked="${code===current}"><span lang="${code}" dir="auto">${label}</span><span aria-hidden="true">${code===current?'✓':''}</span></button>`).join('')}</div></div>`;
}
let activePicker=null;
function closeMenu(focus=false){
 if(!activePicker)return;
 const {button,menu}=activePicker;menu.hidden=true;button.setAttribute('aria-expanded','false');
 if(focus&&button.isConnected)button.focus();activePicker=null;
}
document.addEventListener('pointerdown',event=>{if(activePicker&&!activePicker.root.contains(event.target))closeMenu()});
document.addEventListener('focusin',event=>{if(activePicker&&!activePicker.root.contains(event.target))closeMenu()});
window.addEventListener('resize',()=>closeMenu());
export function mountLanguagePicker(onChange){
 closeMenu();
 const root=document.querySelector('.language-picker');if(!root)return;
 const button=root.querySelector('.language-toggle'),menu=root.querySelector('.language-menu');
 const options=[...menu.querySelectorAll('[data-locale]')];
 const open=()=>{
  menu.hidden=false;menu.style.transform='';menu.style.maxHeight='';
  // A wrapped header may put the button close to either viewport edge.
  // Keep the menu below it while fitting both LTR and RTL layouts.
  const box=menu.getBoundingClientRect();
  let shift=Math.min(0,innerWidth-8-box.right);
  if(box.left+shift<8)shift=8-box.left;
  menu.style.transform=`translateX(${shift}px)`;
  menu.style.maxHeight=Math.max(48,Math.min(360,innerHeight*.55,innerHeight-box.top-8))+'px';
  button.setAttribute('aria-expanded','true');activePicker={root,button,menu};options.find(el=>el.dataset.locale===current).focus();
 };
 button.onclick=()=>menu.hidden?open():closeMenu(true);
 button.onkeydown=event=>{if(['ArrowDown','ArrowUp'].includes(event.key)){event.preventDefault();event.stopPropagation();open()}};
 menu.onclick=event=>{
  const option=event.target.closest('[data-locale]');if(!option)return;
  closeMenu();if(setLocale(option.dataset.locale))onChange();
  document.getElementById('lang')?.focus();
 };
 // Keep menu navigation from triggering the editor's timeline shortcuts.
 root.onkeydown=event=>{
  event.stopPropagation();if(menu.hidden)return;
  const index=options.indexOf(document.activeElement);
  if(event.key==='Escape'){event.preventDefault();closeMenu(true)}
  else if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){
   event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?options.length-1:(index+(event.key==='ArrowDown'?1:-1)+options.length)%options.length;
   options[next].focus();
  }else if(event.key==='Tab')closeMenu(true);
 };
}
applyLocale();
