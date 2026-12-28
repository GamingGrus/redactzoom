
'use strict';
import {translate,applyLocale,applyTranslations,languagePicker,mountLanguagePicker} from './i18n.js';
import {cleanSafety,codecString,escapeLiteral,interpolateKeyframes,isAllowedDetection,isMaskActive,lineSignature,maskAppearance,migrateProject,paddedGeometry,trimSelection,validateCustomRegex} from './redaction-core.mjs';
// Included in app.js by prepare-release.py. Projects contain edits, never media bytes.
const OCR_LANGUAGES={
 eng:['English','الإنجليزية'],ara:['Arabic','العربية'],chi_sim:['Chinese (Simplified)','الصينية المبسطة'],
 spa:['Spanish','الإسبانية'],fra:['French','الفرنسية'],deu:['German','الألمانية'],rus:['Russian','الروسية'],tur:['Turkish','التركية']
};
function normalizeOCRLanguages(value){
 if(typeof value!=='string'||value.length>100)return null;
 const codes=value.split('+');
 return codes.length&&codes.every(code=>Object.hasOwn(OCR_LANGUAGES,code))?[...new Set(codes)].join('+'):null;
}
function safeRegex(source){
 if(typeof source!=='string'||source.length>500||/\\[1-9]/.test(source)||/\(\?(?:[=!]|<[=!])/.test(source))throw Error('Unsafe or oversized rule');
 const knownSafeEnvironmentRule=String.raw`(?:API_KEY|SECRET(?:_ACCESS_KEY)?|TOKEN|PASSWORD)\s*=\s*['"]?[^\s'"]{8,}`;
 let groups=[],inClass=false,escaped=false,unbounded=[];
 const quantifierAt=i=>{
  const ch=source[i];if(ch==='*'||ch==='+')return {end:i+1,unbounded:true,max:Infinity};if(ch==='?')return {end:i+1,unbounded:false,max:1};
  if(ch==='{'){const m=/^\{(\d+)(?:,(\d*))?\}/.exec(source.slice(i));if(m){const min=+m[1],max=m[0].includes(',')?(m[2]===''?Infinity:+m[2]):min;if(min>10000||(Number.isFinite(max)&&max>10000))throw Error('Oversized quantifier');return {end:i+m[0].length,unbounded:max===Infinity,max}}}
  return null;
 };
 for(let i=0;i<source.length;i++){
  const ch=source[i];if(escaped){escaped=false;continue}if(ch==='\\'){escaped=true;continue}
  if(inClass){if(ch===']')inClass=false;continue}if(ch==='['){inClass=true;continue}
  if(ch==='('){groups.push({quantified:false,alternation:false});continue}
  if(ch==='|'){for(const group of groups)group.alternation=true;continue}
  if(ch===')'){
   const group=groups.pop();if(!group)continue;
   const quantifier=quantifierAt(i+1),repeated=!!quantifier;
   if(repeated&&((quantifier.unbounded&&(group.quantified||group.alternation))||(quantifier.max>10&&(group.quantified||group.alternation))||(group.unbounded&&quantifier.max>1)))throw Error('Unsafe nested repetition');
   if(repeated)for(const parent of groups){parent.quantified=true;parent.unbounded||=quantifier.unbounded||group.unbounded}
   continue;
  }
  const quantifier=quantifierAt(i);
  if(quantifier){
   const lazy=ch==='?'&&['(','*','+','?','}'].includes(source[i-1]);
   if(!lazy){for(const group of groups){group.quantified=true;group.unbounded||=quantifier.unbounded}if(quantifier.unbounded)unbounded.push({start:i,end:source[i+1]==='?'?i+2:quantifier.end})}
  }
 }
 const hasLiteral=(from,to)=>{
  let depth=0,cls=false;
  for(let i=from;i<to;i++){
   const ch=source[i];if(ch==='\\'){
    const next=source[++i];if(next===undefined)continue;
    const literal=!/[dDsSwWbBfnrtv0xuUpP]/.test(next),after=source[i+1];
    if(depth===0&&!cls&&literal&&!['*','+','?','{'].includes(after))return true;continue;
   }
   if(ch==='['){cls=true;continue}if(cls){if(ch===']')cls=false;continue}
   if(ch==='('){depth++;continue}if(ch===')'){depth=Math.max(0,depth-1);continue}
   if(depth===0&&!/[.^$*+?()[\]{}|]/.test(ch)&&!['*','+','?','{'].includes(source[i+1]))return true;
  }
  return false;
 };
 if(source!==knownSafeEnvironmentRule)for(let i=1;i<unbounded.length;i++)if(!hasLiteral(unbounded[i-1].end,unbounded[i].start))throw Error('Ambiguous repeated sections');
 return new RegExp(source);
}
function projectData(){return {version:2,demo,filename,source:sourceInfo,items,style,sel,rules,interval,ocrLang,blocklistTerms,blocklistRegex,allowlistTerms,allowlist,safety,trimRange}}
function validateProject(d){
 d=migrateProject(d);
 if(typeof d.demo!=='boolean'||!Array.isArray(d.items)||d.items.length>20000||!Array.isArray(d.rules)||d.rules.length>100)throw Error('Invalid project');
 let finite=(n,min,max)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
 const cleanItems=d.items.map(o=>{
  if(!o||!['s','z','c'].includes(o.kind)||!finite(o.id,1,1e9)||!finite(o.a,0,3600)||!finite(o.b,.001,3600)||o.b<=o.a||!finite(o.x,-1280,2560)||!finite(o.y,-720,1440))throw Error('Invalid item');
  let v={id:o.id,kind:o.kind,a:o.a,b:o.b,x:o.x,y:o.y,auto:!!o.auto,name:String(o.name||'').slice(0,160)};
  if(o.kind==='s'){
   if(!finite(o.w,1,3840)||!finite(o.h,1,2160)||!['black','blur','pixel'].includes(o.effect)||!finite(o.intensity,1,80))throw Error('Invalid mask');
   if(o.keyframes!==undefined&&(!Array.isArray(o.keyframes)||o.keyframes.length>500))throw Error('Invalid keyframes');
   const keyframes=(o.keyframes??[]).map(frame=>{
    if(!frame||!finite(frame.t,0,3600)||!finite(frame.x,-W,2*W)||!finite(frame.y,-H,2*H)||!finite(frame.w,1,3840)||!finite(frame.h,1,2160))throw Error('Invalid keyframe');
    return {t:frame.t,x:frame.x,y:frame.y,w:frame.w,h:frame.h};
   }).sort((a,b)=>a.t-b.t);
   if(new Set(keyframes.map(frame=>frame.t)).size!==keyframes.length)throw Error('Duplicate keyframe times');
   Object.assign(v,{w:o.w,h:o.h,effect:o.effect,intensity:o.intensity,opacity:finite(o.opacity,20,100)?o.opacity:100,maskRadius:finite(o.maskRadius,0,48)?o.maskRadius:0,on:o.on!==false,k:Number.isInteger(o.k)&&o.k>=0&&o.k<=100?o.k:10,conf:finite(o.conf,0,100)?o.conf:0,keyframes,smart:o.smart===true,signatures:cleanSignatures(o.signatures)});
  }else if(o.kind==='z'){if(!finite(o.scale,1,3))throw Error('Invalid zoom');v.scale=o.scale}
  else Object.assign(v,{text:String(o.text||'').slice(0,120),arrow:!!o.arrow});
  return v;
 });
 if(new Set(cleanItems.map(o=>o.id)).size!==cleanItems.length)throw Error('Duplicate IDs');
 const s=d.style||{}, st={...style};
  for(const [key,min,max] of [['pad',0,145],['radius',0,80],['spring',7,32],['intensity',6,40],['maskOpacity',20,100],['maskRadius',0,48]])if(finite(s[key],min,max))st[key]=s[key];
 if(['mesh','grid','slate','black','color'].includes(s.bg))st.bg=s.bg;
 if(['black','blur','pixel'].includes(s.effect))st.effect=s.effect;
 if(/^#[0-9a-f]{6}$/i.test(s.color||''))st.color=s.color;
 for(const key of ['shadow','water'])if(typeof s[key]==='boolean')st[key]=s[key];
 const cleanRules=d.rules.map(r=>{if(!r)throw Error('Invalid rule');safeRegex(r.re);return {name:String(r.name||'Rule').slice(0,160),re:r.re,on:!!r.on,k:Number.isInteger(r.k)&&r.k>=0&&r.k<=100?r.k:10}});
 let source=null;
 if(d.source){let s=d.source;if(typeof s.name!=='string'||!finite(s.size,0,750*1024*1024)||!finite(s.duration,.001,3600))throw Error('Invalid source');source={name:s.name.slice(0,500),size:s.size,duration:s.duration,lastModified:Number(s.lastModified)||0};if(cleanItems.some(o=>o.b>s.duration+.1))throw Error('Item outside video')}
  return {version:2,demo:d.demo,filename:String(d.filename||'').slice(0,500),source,items:cleanItems,style:st,sel:cleanItems.some(o=>o.id===d.sel)?d.sel:null,rules:cleanRules,interval:[.25,.5,1,2,5].includes(d.interval)?d.interval:1,ocrLang:normalizeOCRLanguages(d.ocrLang)||'eng',
   blocklistTerms:cleanTerms(d.blocklistTerms),blocklistRegex:cleanPatterns(d.blocklistRegex),allowlistTerms:cleanTerms(d.allowlistTerms),allowlist:cleanSignatures(d.allowlist),
   safety:cleanSafety(d.safety),trimRange:trimSelection(d.trimRange?.in,d.trimRange?.out,d.demo?10:source?.duration??3600)??{in:0,out:null}};
}
function applyProject(d){items=d.items;style=d.style;sel=d.sel;rules=d.rules;interval=d.interval;ocrLang=d.ocrLang;blocklistTerms=d.blocklistTerms;blocklistRegex=d.blocklistRegex;allowlistTerms=d.allowlistTerms;allowlist=d.allowlist;safety=d.safety;trimRange=d.trimRange;uid=Math.max(0,...items.map(o=>o.id));historyBack=[];future=[]}
function restoreLinkedProject(){
 if(!pendingProject)return;
 let d=pendingProject,s=d.source;
 if(d.filename===filename&&(!s||(s.size===sourceInfo.size&&Math.abs(s.duration-duration)<.1))){applyProject(d);pendingProject=null}
 else {pendingProject=null;notify(L('Different video: started a new project.','فيديو مختلف: بدأ مشروع جديد.'),6500)}
}
function saveProjectFile(){
 if(busy||rec)return;
 const data=pendingProject||projectData(),blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download='RedactZoom-project.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
 notify(L('Project saved. Keep the original video to reopen it.','تم حفظ المشروع. احتفظ بالفيديو الأصلي لإعادة فتحه.'));
}
 document.getElementById('projectPick').addEventListener('change',async e=>{
  const file=e.target.files[0],version=++projectImportVersion;e.target.value='';if(!file||busy||rec)return;
 try{
  if(file.size>8*1024*1024)throw Error('Project too large');
   const text=await file.text();if(version!==projectImportVersion||busy||rec)return;
   const d=validateProject(JSON.parse(text));
  if(d.demo){loadDemo();applyProject(d);refresh()}
  else if(!demo&&d.filename===filename&&d.source&&sourceInfo&&d.source.size===sourceInfo.size&&Math.abs(d.source.duration-duration)<.1){applyProject(d);refresh()}
  else {pendingProject=d;try{localStorage.setItem(PROJECT_KEY,JSON.stringify(d))}catch{}notify(L('Project opened. Upload its original video: ','تم فتح المشروع. ارفع الفيديو الأصلي: ')+d.filename,15000)}
 }catch{notify(L('Invalid project file. Current edits were kept.','ملف مشروع غير صالح. تم الاحتفاظ بالتعديلات الحالية.'),6000)}
});
window.addEventListener('pagehide',()=>persistProject());

const $=id=>document.getElementById(id), W=1280,H=720,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'), wait=ms=>new Promise(r=>setTimeout(r,ms));
const isMacOS=()=>{const platform=navigator.userAgentData?.platform||navigator.platform||navigator.userAgent;return /mac/i.test(platform)};
const undoShortcut=()=>isMacOS()?'Cmd+Z':'Ctrl+Z';
const redoShortcut=()=>isMacOS()?'Cmd+Shift+Z':'Ctrl+Y';
const isUndoShortcut=event=>(event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='z'&&!event.shiftKey;
const isRedoShortcut=event=>((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='z'&&event.shiftKey)||(!event.metaKey&&event.ctrlKey&&event.key.toLowerCase()==='y');
const paths={shield:'M12 22c6-3 8-6 8-12V5l-8-3-8 3v5c0 6 2 9 8 12Z M8.5 12l2.4 2.4 4.8-5',upload:'M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5',download:'M12 3v13m-5-5 5 5 5-5M4 15v5h16v-5',record:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',film:'M3 9h18v12H3ZM3 9 2 5l18-3 1 4ZM7 4l3 4m4-5 3 4',scan:'M8 3H4a1 1 0 0 0-1 1v4m13-5h4a1 1 0 0 1 1 1v4M3 16v4a1 1 0 0 0 1 1h4m8 0h4a1 1 0 0 0 1-1v-4M3 12h18',globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-8 10 0 20 8-10 0-20',down:'m6 9 6 6 6-6',expand:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',cursor:'M4 3l6 18 3-8 8-3Z',zoom:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5M7 10.5h7M10.5 7v7',redact:'M3 4h4v4H3zm7 0h4v4h-4zm7 0h4v4h-4zM3 11h4v4H3zm7 0h4v4h-4zm7 0h4v4h-4zM3 18h4v3H3zm7 0h4v3h-4zm7 0h4v3h-4z',text:'M5 7V4h14v3M12 4v16m-4 0h8',spark:'m10 3 2.5 7L20 13l-7.5 2.5L10 23l-2.5-7.5L1 13l6.5-3ZM19 1v6m-3-3h6',rules:'M8 6 2 12l6 6M16 6l6 6-6 6M14 3l-4 18',style:'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',item:'M4 4h4v4H4zm12 0h4v4h-4zM4 16h4v4H4zm12 0h4v4h-4zM8 6h8M6 8v8M18 8v8M8 18h8',jump:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 1v5m0 12v5M1 12h5m12 0h5M12 11v2',clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',database:'M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0M4 6v12a8 3 0 1 0 16 0V6M4 12a8 3 0 1 0 16 0',key:'M14 14a6 6 0 1 0-4-4l-8 8v4h4v-3h3v-2h2zM16 8h.01',mail:'M2 5h20v14H2zM2 6l10 7 10-7',undo:'M9 5 3 11l6 6M3 11h12q6 0 6 8',redo:'M15 5l6 6-6 6m6-6H9q-6 0-6 8',play:'M6 4v16l13-8Z',pause:'M6 4h4v16H6zm8 0h4v16h-4z',prev:'M5 5v14m14-14L8 12l11 7Z',next:'M19 5v14M5 5l11 7-11 7Z',minus:'M5 12h14',plus:'M5 12h14M12 5v14',video:'M3 5h13v14H3zM16 10l6-4v12l-6-4',lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',box:'M4 4h16v16H4zM9 4v16m6-16v16M4 9h16M4 15h16',folder:'M2 5h7l2 2h11v13H2z',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',branch:'M6 3v12m3 3a3 3 0 1 0-6 0 3 3 0 1 0 6 0M18 9a3 3 0 1 0 0-6 3 3 0 1 0 0 6 0M18 9q0 9-9 9',copy:'M7 7h13v14H7zM4 17H2V3h13v2',volume:'M3 9h4l5-5v16l-5-5H3zM16 9q3 3 0 6m3-9q6 6 0 12',mute:'M3 9h4l5-5v16l-5-5H3zM16 10l5 5m0-5-5 5',fit:'M4 5v14M20 5v14M8 12h8m-6-3-3 3 3 3m4-6 3 3-3 3'};
const I=k=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`,btn=(id,ic,name='',cls='',title='')=>`<button id="${id}" class="${cls}" title="${esc(title||name||id)}" aria-label="${esc(title||name||id)}">${I(ic)}${name}</button>`;
const canvas=(w=W,h=H)=>Object.assign(document.createElement('canvas'),{width:w,height:h}),raw=canvas(),art=canvas(),mesh=canvas(),clean=canvas(),pixel=canvas(),video=document.createElement('video');video.playsInline=true;
 let decodedExportSample=null;let demo=true,duration=10,t=1.2,playing=false,speed=1,mode='select',tab=0,items=[],sel=null,uid=0,historyBack=[],future=[],drag=null,fit=1,floorZoom=1,thumb='',filename='',srcURL='',busy=false,job=null,interval=1,ocrLang='eng',toastTimer,rec=null,lastTick=0,muted=false,audioAvailable=false,booting=true,previewAfter=true,ocrLines=[];
const L=translate, fmt=n=>`${String(Math.floor(n/60)).padStart(2,'0')}:${(Math.floor((n%60)*10+.0001)/10).toFixed(1).padStart(4,'0')}`, notify=(s,ms=3900)=>{clearTimeout(toastTimer);$('toast').textContent=s;$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,ms)},get=()=>items.find(o=>o.id===sel),add=o=>{o.id=++uid;items.push(o);return o},active=(o,n)=>o.a<=n&&o.b>n, now=()=>Math.min(t,duration-.00001);
let style={bg:'mesh',color:'#273757',pad:0,radius:10,shadow:true,water:false,spring:18,effect:'blur',intensity:14,maskOpacity:100,maskRadius:0};
const PREFERENCES_KEY='redactzoom-preferences-v1';
const EXPORT_PREFERENCES_KEY='redactzoom-export-preferences-v1';
const EXPORT_BITRATES={standard:5000000,high:10000000,ultra:16000000};
let exportPreferences={resolution:'original',fps:'original',quality:'standard',mute:false},sourceFrameRate=30;
let blocklistTerms=[],blocklistRegex=[],allowlistTerms=[],allowlist=[],safety=cleanSafety(),trimRange={in:0,out:null};
const cleanTerms=value=>Array.isArray(value)?value.filter(term=>typeof term==='string'&&term.length<=200).slice(0,200):[];
const cleanSignatures=value=>Array.isArray(value)?[...new Set(value.filter(signature=>typeof signature==='string'&&/^\d{1,3}:\d{1,3}:[0-9a-f]{8}$/.test(signature)))].slice(0,20000):[];
function cleanPatterns(value){
 if(!Array.isArray(value))return [];
 if(value.length>30)throw Error('Too many patterns');
 return value.filter(source=>{if(source==='')return false;validateCustomRegex(source);safeRegex(source);return true});
}
function cleanExportPreferences(value){
 return {resolution:['original','720','1080','4k'].includes(value?.resolution)?value.resolution:'original',fps:['original','30','60'].includes(value?.fps)?value.fps:'original',quality:Object.hasOwn(EXPORT_BITRATES,value?.quality)?value.quality:'standard',mute:!!value?.mute};
}
function restoreExportPreferences(){try{const p=JSON.parse(localStorage.getItem(EXPORT_PREFERENCES_KEY)||'null');if(p?.version===1)exportPreferences=cleanExportPreferences(p)}catch{}}
function persistExportPreferences(){try{localStorage.setItem(EXPORT_PREFERENCES_KEY,JSON.stringify({version:1,...exportPreferences}))}catch{}}
function exportTarget(preferences=exportPreferences,width=demo?W:video.videoWidth,height=demo?H:video.videoHeight,sourceFps=sourceFrameRate){
 const p=cleanExportPreferences(preferences),short=p.resolution==='720'?720:p.resolution==='4k'?2160:1080,long=short*16/9,portrait=height>width;
 const scale=Math.min(p.resolution==='4k'?Infinity:1,(portrait?short:long)/width,(portrait?long:short)/height);
 // Even dimensions work with H.264. Uniform rendering adds at most a pixel of
 // padding for rounding, rather than stretching or cropping an odd-sized source.
 const even=n=>Math.floor(n)<2?Math.floor(n):Math.floor(n/2)*2;
 return {width:even(width*scale),height:even(height*scale),fps:p.fps==='original'?Math.min(60,Number.isFinite(sourceFps)&&sourceFps>0?sourceFps:30):Number(p.fps),bitrate:EXPORT_BITRATES[p.quality]};
}
function exportSpecs(target){return `${target.width} × ${target.height} · ${Number(target.fps.toFixed(3))} fps · ${target.bitrate/1000000} Mbps`}
async function inspectSource(blob,j){
 let input;
 try{
  const {Input,BlobSource,ALL_FORMATS}=await timeout(import('./vendor/mediabunny/mediabunny.mjs'),15000,j.controller.signal);check(j);
  input=new Input({source:new BlobSource(blob),formats:ALL_FORMATS});
  const track=await timeout(input.getPrimaryVideoTrack(),15000,j.controller.signal);
  if(track){const stats=await timeout(track.computePacketStats(240),15000,j.controller.signal);if(Number.isFinite(stats.averagePacketRate)&&stats.averagePacketRate>0)sourceFrameRate=stats.averagePacketRate}
  if(await timeout(input.getPrimaryAudioTrack(),15000,j.controller.signal))audioAvailable=true;
 }catch{check(j)}finally{input?.dispose()}
}
function ocrLanguageLabel(value){return value.split('+').map(code=>L(...OCR_LANGUAGES[code])).join(' + ')}
function ocrLanguagePicker(){
 const fieldset=$('ocrLanguageTemplate').content.firstElementChild.cloneNode(true);
 fieldset.querySelector('legend').textContent=L('OCR languages','لغات OCR');
 fieldset.querySelector('p').textContent=L('Choose one or more languages. Fewer languages scan faster.','اختر لغة أو أكثر. اختيار لغات أقل يسرّع الفحص.');
 fieldset.querySelector('.ocr-language-options').innerHTML=Object.entries(OCR_LANGUAGES).map(([code,names])=>`<label><input type="checkbox" name="ocrLanguage" value="${code}" ${ocrLang.split('+').includes(code)?'checked':''}>${L(...names)}</label>`).join('');
 return fieldset.outerHTML;
}
function bindOCRLanguages(){
 localizeEditorLabels();
 const controls=[...$('panel').querySelectorAll('[name="ocrLanguage"]')];
 for(const control of controls)control.onchange=()=>{
  const value=normalizeOCRLanguages(controls.filter(el=>el.checked).map(el=>el.value).join('+'));
  if(!value){control.checked=true;notify(L('Select at least one OCR language.','اختر لغة واحدة على الأقل للقراءة.'));return}
  ocrLang=value;persistPreferences();persistProject();
 };
}
function persistPreferences(){
  try{localStorage.setItem(PREFERENCES_KEY,JSON.stringify({version:1,effect:style.effect,intensity:style.intensity,maskOpacity:style.maskOpacity,maskRadius:style.maskRadius,ocrLang,safety,blocklistTerms,blocklistRegex,allowlistTerms}))}catch{}
}
function restorePreferences(){
 try{
  const p=JSON.parse(localStorage.getItem(PREFERENCES_KEY)||'null');
  if(!p||p.version!==1)return;
  if(['black','blur','pixel'].includes(p.effect))style.effect=p.effect;
  if(typeof p.intensity==='number'&&Number.isFinite(p.intensity)&&p.intensity>=6&&p.intensity<=40)style.intensity=p.intensity;
  if(typeof p.maskOpacity==='number'&&Number.isFinite(p.maskOpacity)&&p.maskOpacity>=20&&p.maskOpacity<=100)style.maskOpacity=p.maskOpacity;
  if(typeof p.maskRadius==='number'&&Number.isFinite(p.maskRadius)&&p.maskRadius>=0&&p.maskRadius<=48)style.maskRadius=p.maskRadius;
   const savedLanguages=normalizeOCRLanguages(p.ocrLang);if(savedLanguages)ocrLang=savedLanguages;
   if(Array.isArray(p.blocklistTerms))blocklistTerms=cleanTerms(p.blocklistTerms);
   if(Array.isArray(p.allowlistTerms))allowlistTerms=cleanTerms(p.allowlistTerms);
   if(p.safety)safety=cleanSafety(p.safety);
   if(Array.isArray(p.blocklistRegex))blocklistRegex=cleanPatterns(p.blocklistRegex);
 }catch{}
}
const defs=[['OpenAI API Key',/sk-[a-zA-Z0-9_-]{20,}/],['Google API Key',/AIza[0-9A-Za-z_-]{20,}/],['Groq API Key',/gsk_[0-9A-Za-z]{20,}/],['GitHub Token',/gh[pousr]_[0-9A-Za-z]{20,}/],['AWS Access Key',/AKIA[0-9A-Z]{16}/],['Stripe Key',/[sp]k_live_[0-9a-zA-Z]{16,}/],['Environment Secret',/(?:API_KEY|SECRET(?:_ACCESS_KEY)?|TOKEN|PASSWORD)\s*=\s*['"]?[^\s'"]{8,}/],['JWT Token',/eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/],['Email Address',/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/],['IPv4 Address',/\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/]];
let rules=defs.map(([name,r],k)=>({name,re:r.source,on:true,k}));
const rows=[['OPENAI_API_KEY','sk-proj-DEMO9876FAKEKEY1234567890',0,2.7,0],['GOOGLE_API_KEY','AIzaSyDEMOFakeKeyAbCdEf1234567890',.6,3.8,1],['GROQ_API_KEY','gsk_DemoFakeGroqKey9876543210',2.7,5.4,0],['GITHUB_TOKEN','ghp_DemoFakeGitHubToken1234567890',3.8,7,1],['AWS_ACCESS_KEY','AKIADEMO9876543210AB',5.4,8,0],['ADMIN_EMAIL','dev.example@company.com',7,10,1],['SERVER_IP','192.168.100.42',8,10,0]].map(([key,val,a,b,line])=>({key,val,a,b,line,x:344,y:214+line*37}));
function compiled(){
 const enabled=rules.filter(rule=>rule.on);enabled.forEach(rule=>safeRegex(rule.re));
 return [...customBlockRules(),...enabled];
}
function secret(r,box,a,b,conf=100){return {kind:'s',auto:true,name:r.name,k:r.k,a,b,...box,conf,on:true,effect:style.effect,intensity:style.intensity,opacity:style.maskOpacity,maskRadius:style.maskRadius}}
// Initial demo placeholders only execute the fixed bundled expressions here.
// Scan runs every enabled rule, including custom ones, in the cancellable worker.
function indexScan(){
 const bundled=compiled();
 const matches=ocrLines.map(line=>bundled.flatMap((rule,r)=>{
  const flags=rule.flags||'g';
  const expression=new RegExp(rule.re,flags.includes('g')?flags:`${flags}g`);
  return [...line.full.matchAll(expression)].map(match=>({r,a:match.index,b:match.index+match[0].length}));
 }));
 const found=[];
 collectDetections(ocrLines,matches,bundled,found,detectionExclusions());
 return found;
}
const SMART_PRESETS={
 email:{name:'Emails',k:10,re:/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi},
 phone:{name:'Phone Numbers',k:11,re:/(?<![\w])(?=(?:[+()\s.-]*\d){8,})\+?[()\d\s.-]{7,}\d(?![\w])/g},
 token:{name:'API Keys & Tokens',k:12,re:/\b(?:sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|AIza[A-Za-z0-9_-]{20,}|Bearer\s+[A-Za-z0-9._~+/-]{20,}|[A-Fa-f0-9]{32,}|(?=[A-Za-z0-9_-]{32,}\b)(?=[A-Za-z0-9_-]*[A-Z])(?=[A-Za-z0-9_-]*[a-z])(?=[A-Za-z0-9_-]*\d)[A-Za-z0-9_-]{32,})\b/gi}
};
const detectionExclusions=()=>({terms:new Set(allowlistTerms.map(term=>term.trim().toLowerCase()).filter(Boolean)),results:new Set(allowlist)});
function customBlockRules(){
 const patterns=new Set([...blocklistTerms.map(term=>term.trim()).filter(Boolean).map(escapeLiteral),...blocklistRegex]);
 return [...patterns].map(re=>({name:'Custom blocklist',k:13,flags:'giu',smart:true,re}));
}
function collectDetections(lines,matches,selected,found,exclusions,smart=false){
 for(const [index,line] of lines.entries()){
  const covered=new Set();
  for(const {r,a,b} of matches[index]){
   const rule=selected[r],words=line.bounds.filter(word=>word.end>a&&word.start<b);
   if(!words.length)continue;
   const signature=lineSignature(line,words);
   if(isAllowedDetection(line.full.slice(a,b),signature,exclusions.terms,exclusions.results))continue;
   if(words.every(word=>covered.has(word)))continue;
   words.forEach(word=>covered.add(word));
   const xs=words.map(word=>word.x),ys=words.map(word=>word.y);
   const x=Math.max(0,Math.min(...xs)-8),y=Math.max(0,Math.min(...ys)-5);
   const right=Math.min(W,Math.max(...words.map(word=>word.x+word.w))+8),bottom=Math.min(H,Math.max(...words.map(word=>word.y+word.h))+5);
   if(right-x<1||bottom-y<1)continue;
   const box={x,y,w:right-x,h:bottom-y};
    const prev=found.find(item=>item.k===rule.k&&item.name===rule.name&&item.b>=line.a&&line.b>=item.a&&Math.abs(item.x-x)<12&&Math.abs(item.y-y)<8);
   if(prev){
    const right=Math.max(prev.x+prev.w,x+box.w),bottom=Math.max(prev.y+prev.h,y+box.h);
    prev.x=Math.min(prev.x,x);prev.y=Math.min(prev.y,y);prev.w=right-prev.x;prev.h=bottom-prev.y;
    prev.b=Math.max(prev.b,line.b);
     if(!prev.signatures.includes(signature))prev.signatures.push(signature);
   }else{
    found.push({...secret(rule,box,line.a,line.b,line.conf),smart:smart||!!rule.smart,signatures:[signature]});
   }
  }
 }
}
async function applySmartPreset(preset){
 if(busy||rec)return;
 const selected=(preset==='all'?Object.values(SMART_PRESETS):[SMART_PRESETS[preset]]).map(rule=>({...rule,smart:true,flags:rule.re.flags,re:rule.re.source}));
 selected.push(...customBlockRules());
 if(!ocrLines.length){notify(L('Run OCR scan before using Smart Presets.','استخدم فحص OCR أولاً لتفعيل القوالب الذكية.'));return}
 const j=startJob('scan',L('Smart Presets')),candidates=[],exclusions=detectionExclusions();
 try{
  for(let start=0;start<ocrLines.length;start+=100){
   const batch=ocrLines.slice(start,start+100);
   const matches=await matchRuleLines(j,selected,batch.map(line=>line.full));
   check(j);collectDetections(batch,matches,selected,candidates,exclusions,true);
   progress(j,Math.min(1,(start+batch.length)/ocrLines.length),L('Smart Presets'));
  }
  if(!candidates.length){notify(L('No matches found.'));return}
  const existing=new Map();
  for(const item of items)if(item.kind==='s'&&item.on)for(const signature of item.signatures??[])existing.set(signature,item);
  save();let count=0;
  for(const candidate of candidates){
   const previous=existing.get(candidate.signatures[0]);
   if(previous&&!previous.keyframes?.length&&candidate.signatures.every(signature=>existing.get(signature)===previous)&&previous.a<=candidate.a&&previous.b>=candidate.b&&previous.x<=candidate.x+.001&&previous.y<=candidate.y+.001&&previous.x+previous.w>=candidate.x+candidate.w-.001&&previous.y+previous.h>=candidate.y+candidate.h-.001){
    if(!previous.smart){previous.smart=true;count++}
   }else{add(candidate);count++}
  }
  sel=null;refresh();
  notify(count?L('{count} matches redacted.').replace('{count}',String(count)):L('No new matches found.'));
 }catch{if(!j.stop)notify(L('A regular expression is invalid or too complex. Check Rules.'))}
 finally{j.ruleWorker?.terminate();finish(j)}
}
  const PROJECT_KEY='redactzoom-project-v1';let pendingProject=null,sourceInfo=null,projectImportVersion=0,exportDownloadURL=null;
 function snapshot(){return JSON.stringify({items,style,sel,safety,allowlist})}
 function persistProject(){if(booting||pendingProject)return;try{localStorage.setItem(PROJECT_KEY,JSON.stringify(projectData()))}catch{}}
 function recoverProject(){try{let d=validateProject(JSON.parse(localStorage.getItem(PROJECT_KEY)||'null'));if(!d)return false;if(!d.demo){pendingProject=d;notify(L('Saved project found. Upload the same video to restore edits.','يوجد مشروع محفوظ. ارفع نفس الفيديو لاستعادة التعديلات.'),10000);return false}applyProject(d);return true}catch{return false}}
 function save(){const current=snapshot();if(historyBack.at(-1)!==current){historyBack.push(current);if(historyBack.length>30)historyBack.shift()}future=[];historyButtons()}
 function restore(from,to){if(!from.length)return;to.push(snapshot());if(to.length>30)to.shift();({items,style,sel,safety,allowlist}=JSON.parse(from.pop()));persistPreferences();refresh()}
 function historyButtons(){if($('undo')){$('undo').disabled=!historyBack.length;$('redo').disabled=!future.length}if($('clearRedactions'))$('clearRedactions').disabled=!items.some(o=>o.kind==='s')}
function chrome(){applyLocale();document.title='RedactZoom — '+L('Local Video Studio');document.body.dataset.drop=L('Drop your video to edit','أفلت الفيديو للتحرير');$('bar').innerHTML=`<a href="index.html" aria-label="${L('RedactZoom home')}"><h1><svg viewBox="0 0 36 36" fill="none"><path d="M13 3H7Q3 3 3 7v6m20-10h6q4 0 4 4v6M3 23v6q0 4 4 4h6m10 0h6q4 0 4-4v-6" stroke="#4b92ff" stroke-width="3.5" stroke-linecap="round"/><path d="M10 10h17l-11 12h10v5H9v-5l11-8H10Z" fill="#438bff"/></svg>RedactZoom</h1></a><div class="privacy">${I('shield')}<div>${L('0 Bytes Uploaded','٠ بايت مرفوع')}<span>${L('Local Processing','معالجة محلية')}</span></div></div><div class="spacer"></div>${btn('saveProject','download',L('Save project','حفظ المشروع'),'outline')}${btn('openProject','folder',L('Open project','فتح مشروع'),'outline')}${btn('upload','upload',L('Upload Video','رفع فيديو'),'outline')}${btn('record','record',rec?L('Stop Recording','إيقاف التسجيل'):L('Record Screen','تسجيل الشاشة'),'outline rec')}${btn('demo','film',L('Load Demo','تحميل المثال'),'outline')}<div class="sep"></div>${btn('scan','scan',L('Scan Secrets','فحص الأسرار'),'primary')}${languagePicker()}${btn('export','download',L('Export Video','تصدير الفيديو'),'white')}`;
  const undoHint=document.querySelector('.studio-shortcuts span:nth-child(2) kbd');if(undoHint)undoHint.textContent=undoShortcut();const redoHint=document.querySelector('.studio-shortcuts span:nth-child(3) kbd');if(redoHint)redoHint.textContent=redoShortcut();$('shortcutHelp').title=L('Keyboard shortcuts');$('shortcutHelp').setAttribute('aria-label',L('Keyboard shortcuts'));
 $('saveProject').onclick=saveProjectFile;$('openProject').onclick=()=>$('projectPick').click();mountLanguagePicker(()=>{chrome();size()});$('upload').onclick=()=>$('pick').click();$('record').onclick=record;$('demo').onclick=loadDemo;$('scan').onclick=scan;$('export').onclick=exportDialog;$('shortcutHelp').onclick=shortcutDialog;
$('meta').innerHTML=`${I('video')}<span class="file">${demo?L('Demo Studio','استوديو تجريبي'):esc(filename)}</span>${demo?'<span class="demo">DEMO</span>':''}<div class="sep"></div><span dir="ltr" class="hide2">${demo?W:video.videoWidth} × ${demo?H:video.videoHeight} &nbsp; • &nbsp; ${sourceFrameRate?Number(sourceFrameRate.toFixed(3))+' FPS':L('Unknown FPS')}</span><div class="spacer"></div><button id="fit">${fit===1?L('Fit','ملاءمة'):'150%'} ${I('down')}</button><div class="sep"></div>${btn('expand','expand','','icon',L('Expand preview','توسيع المعاينة'))}`;
$('fit').onclick=()=>{fit=fit===1?1.5:1;chrome();size()};$('expand').onclick=()=>{document.body.classList.toggle('expanded');size()};
 $('tools').innerHTML=[['select','cursor',L('Select','تحديد')],['z','zoom',L('Add Zoom','تكبير')],['s','redact',L('Redact','حجب')],['c','text',L('Callout','تعليق')]].map(([id,i,n])=>btn(id,i,`<span>${n}</span>`,mode===id?'active':'',n)).join('')+`<div class="sep"></div>`+btn('auto','spark',`<span>${L('Auto Zoom','تكبير تلقائي')}</span>`,'auto',L('Auto Zoom','تكبير تلقائي'))+btn('clearRedactions','trash',`<span>${L('Clear All','مسح الكل')}</span>`,'outline',L('Clear All','مسح الكل'));
 for(let id of ['select','z','s','c'])$(id).onclick=()=>tool(id);$('auto').onclick=autoZoom;$('clearRedactions').onclick=clearRedactions;$('previewToggle').onclick=()=>setPreviewAfter(!previewAfter);updatePreviewToggle();
 $('transport').innerHTML=`<div class="left">${btn('undo','undo',`<span>${L('Undo','تراجع')}</span>`,'history',L('Undo','تراجع'))}${btn('redo','redo',`<span>${L('Redo','إعادة')}</span>`,'history',L('Redo','إعادة'))}<div class="sep"></div>${btn('sound',muted?'mute':'volume','','',L('Toggle audio','تبديل الصوت'))}</div><div class="center">${btn('prev','prev','','',L('Beginning','البداية'))}${btn('play',playing?'pause':'play','','play',L('Play / Pause','تشغيل / إيقاف'))}${btn('next','next','','',L('End','النهاية'))}<div class="time"><b id="time"></b> <span>/ &nbsp;${fmt(duration)}</span></div><select id="speed" aria-label="Playback speed">${[.5,1,1.5].map(v=>`<option value="${v}" ${speed===v?'selected':''}>${v}x</option>`).join('')}</select></div><div class="right">${btn('smaller','minus')}<input type="range" id="magnify" aria-label="Timeline zoom" min="1" max="6" step=".1" value="${floorZoom}">${btn('larger','plus')}<div class="sep"></div>${btn('reset','fit','','',L('Fit timeline','ملاءمة المخطط'))}</div>`;
 $('play').onclick=play;$('prev').onclick=()=>seek(0);$('next').onclick=()=>seek(duration);$('speed').onchange=e=>video.playbackRate=speed=+e.target.value;$('sound').onclick=()=>{video.muted=muted=!muted;$('sound').innerHTML=I(muted?'mute':'volume')};$('undo').onclick=()=>restore(historyBack,future);$('redo').onclick=()=>restore(future,historyBack);historyButtons();let magnify=x=>{$('magnify').value=floorZoom=clamp(x,1,6);timeline()};$('magnify').oninput=e=>magnify(+e.target.value);$('smaller').onclick=()=>magnify(floorZoom-.5);$('larger').onclick=()=>magnify(floorZoom+.5);$('reset').onclick=()=>magnify(1);
$('labels').innerHTML='<div class="rr"></div>'+[['vv','video',L('Video','فيديو')],['zz','zoom',L('Zoom','تكبير')],['ss','shield',L('Redactions','حجب')],['cc','text',L('Callouts','تعليقات')]].map(([c,i,n])=>`<div class="tracklabel ${c}">${I(i)}<span>${n}</span></div>`).join('');refresh()}
function tool(id){mode=id;$('view').style.cursor=id==='select'?'default':'crosshair';for(let k of ['select','z','s','c'])$(k).classList.toggle('active',k===id);if(id!=='select')notify(id==='s'?L('Drag a rectangle over the video','ارسم مستطيلاً فوق الفيديو'):L('Click the preview to place it','انقر على المعاينة للإضافة'),1900)}
function brand(k){let color=['#3cddb5','#62a7ff','#ff814e','#e1e5ef','#ffae42','#9b8cff','#ffd46a','#e983ef','#b38bff','#57baff'][k]||'#fa7981',svg=I(k===8?'mail':k===9?'globe':'key');if(k===0)svg=`<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.45" fill="none">${Array.from({length:6},(_,i)=>`<path transform="rotate(${i*60} 12 12)" d="M9 13.75V6l4-2.3A5 5 0 0 1 21 8"/>`).join('')}</svg>`;if(k===1)svg='<b style="font:bold 22px Arial;background:conic-gradient(#ea4335 0 24%,#4285f4 24% 44%,#34a853 44% 67%,#fbbc05 67% 80%,#ea4335 80%);background-clip:text;color:transparent">G</b>';if(k===2)svg='<b style="font:600 23px Inter">g</b>';if(k===3)svg='<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 1a11 11 0 0 0-3.5 21.4v-2.8c-3.2.7-3.8-1.4-3.8-1.4-.5-1.4-1.3-1.7-1.3-1.7-1-.8.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.7 1.3 3.3 1 .1-.8.4-1.3.8-1.6-2.6-.3-5.2-1.3-5.2-5.5 0-1.2.4-2.2 1.2-3-.2-.4-.6-1.6.1-3.1 0 0 1-.3 3.3 1.2a12 12 0 0 1 6.4 0c2.3-1.5 3.3-1.2 3.3-1.2.7 1.5.3 2.7.1 3.1.8.8 1.2 1.8 1.2 3 0 4.2-2.6 5.2-5.2 5.5.5.5.9 1.1.9 2.2v3.8A11 11 0 0 0 12 1"/></svg>';if(k===4)svg='<b style="font:600 14px Arial;border-bottom:2px solid;border-radius:40%">aws</b>';return `<div class="brand" style="color:${color};background:${color}16">${svg}</div>`}
const toggle=(id,on)=>`<input type="checkbox" class="switch" id="${id}" ${on?'checked':''}>`,bool=(k,name,val)=>`<label class="field">${name}${toggle(k,val)}</label>`,field=(k,name,v,min,max,step=1,type='range')=>`<label class="field">${name}${type==='range'?`<span class="range-control"><input id="${k}" type="range" value="${v}" min="${min}" max="${max}" step="${step}"><output for="${k}">${v}</output></span>`:`<input id="${k}" type="${type}" value="${v}" min="${min}" max="${max}" step="${step}">`}</label>`,choose=(k,name,v,opts)=>`<label class="field">${name}<select id="${k}">${Object.entries(opts).map(([a,b])=>`<option value="${a}" ${v==a?'selected':''}>${b}</option>`).join('')}</select></label>`;
 function panel(){let p=$('panel'),o=get(),effects={blur:L('Blur','تمويه'),pixel:L('Pixelate','بكسلة'),black:L('Solid Box','مربع مصمت')};$('tabs').innerHTML=[['shield',L('Secrets','الأسرار')],['rules',L('Rules','القواعد')],['style',L('Style','النمط')],['item',L('Item','العنصر')]].map(([ic,n],i)=>btn('tab'+i,ic,n,tab===i?'active':'')).join('');for(let i=0;i<4;i++){let el=$('tab'+i);el.setAttribute('role','tab');el.setAttribute('aria-selected',String(tab===i));el.setAttribute('aria-controls','panel');el.onclick=()=>{tab=i;p.scrollTop=0;panel();localizeEditorLabels()}}
  if(tab===0){let list=items.filter(d=>d.kind==='s').sort((a,b)=>a.a-b.a);p.innerHTML=`<div class="spread"><div class="row"><h2>${L('Secrets Found','الأسرار المكتشفة')}</h2><span class="count">${list.length}</span></div><label class="row">${L('Blur All','حجب الكل')}${toggle('all',list.length&&list.every(o=>o.on))}</label></div><div class="source">${I('database')}${demo?L('Demo Text Index','فهرس النص التجريبي'):'Tesseract OCR'}</div><div class="preset-heading">${L('Smart Presets','قوالب ذكية')}</div><div class="preset-chips"><button type="button" data-preset="email">${L('Emails','البريد الإلكتروني')}</button><button type="button" data-preset="phone">${L('Phone Numbers','أرقام الهاتف')}</button><button type="button" data-preset="token">${L('API Keys & Tokens','مفاتيح API والرموز')}</button><button type="button" class="preset-all" data-preset="all">${L('Select All Sensitive','تحديد كل البيانات الحساسة')}</button></div><label class="blocklist-field">${L('Custom blocklist · one term per line')}<textarea id="blocklistTerms" rows="3" dir="auto">${esc(blocklistTerms.join('\n'))}</textarea></label><label class="blocklist-field">${L('Custom regex · one pattern per line')}<textarea id="blocklistRegex" rows="2" dir="ltr">${esc(blocklistRegex.join('\n'))}</textarea></label><label class="blocklist-field">${L('Custom allowlist · one term per line')}<textarea id="allowlistTerms" rows="2" dir="auto">${esc(allowlistTerms.join('\n'))}</textarea></label><p class="security-note">${L('Custom patterns are checked locally against OCR text. Unsafe or invalid regex patterns are rejected.')}</p><label class="field">${L('Force Solid Box (100%) for Smart Presets')}${toggle('forceSmartSolid',safety.forceSmartSolid)}</label>`+(list.length?list.map(d=>`<div class="card ${d.id===sel?'chosen':''}" data-id="${d.id}">${brand(d.k)}<div class="spacer" style="min-width:0"><strong>${esc(d.name)}</strong><small>${I('clock')}${fmt(d.a)} <span>·</span><span class="confidence">${d.auto?d.conf+'%':L('Manual','يدوي')}</span></small></div>${d.signatures?.length?`<button type="button" class="exclude-button" data-exclude="${d.id}">${L('Exclude')}</button>`:''}${btn('jump'+d.id,'jump','','icon',L('Jump to','انتقال'))}<input aria-label="${esc(d.name)}" type="checkbox" ${d.on?'checked':''}></div>`).join(''):`<div class="empty">${I('scan')}<h3>${L('No detections yet','لا توجد نتائج')}</h3><p>${L('Scan this video or draw a redaction manually.','افحص الفيديو أو أضف حجباً يدوياً.')}</p>${btn('start','scan',L('Scan Secrets','فحص الأسرار'),'primary')}</div>`);p.querySelectorAll('[data-preset]').forEach(button=>button.onclick=()=>applySmartPreset(button.dataset.preset));if($('start'))$('start').onclick=scan;$('all').onchange=e=>{save();list.forEach(d=>d.on=e.target.checked);refresh()};$('allowlistTerms').oninput=e=>{allowlistTerms=e.target.value.split(/\r?\n/).slice(0,200).map(value=>value.slice(0,200));persistPreferences();persistProject()};$('blocklistTerms').oninput=e=>{blocklistTerms=e.target.value.split(/\r?\n/).slice(0,200).map(x=>x.slice(0,200));persistPreferences();persistProject()};$('blocklistRegex').oninput=e=>{const values=e.target.value.split(/\r?\n/).slice(0,30).map(x=>x.slice(0,240));try{values.filter(Boolean).forEach(value=>{validateCustomRegex(value);safeRegex(value)});e.target.style.borderColor='';blocklistRegex=values;persistPreferences();persistProject()}catch{e.target.style.borderColor='#ef4444'}};$('forceSmartSolid').onchange=e=>{safety.forceSmartSolid=e.target.checked;persistPreferences();persistProject()};p.querySelectorAll('[data-exclude]').forEach(button=>button.onclick=event=>{event.stopPropagation();const item=items.find(value=>value.id===Number(button.dataset.exclude));if(!item?.signatures?.length)return;save();allowlist=[...new Set([...allowlist,...item.signatures])];items=items.filter(value=>value.id!==item.id);if(sel===item.id)sel=null;persistPreferences();refresh();notify(L('OCR result excluded from Smart Presets.'))});for(let card of p.querySelectorAll('.card')){let d=list.find(x=>x.id==card.dataset.id);card.onclick=e=>{if(e.target.tagName==='INPUT'||e.target.closest('[data-exclude]'))return;sel=d.id;if(!e.target.closest('button'))tab=3;seek(d.a+.01);refresh()};card.querySelector('input').onchange=e=>{save();d.on=e.target.checked;refresh()}}}
 if(tab===1){
  p.innerHTML=`<div class="spread"><h2>${L('Custom Rules','قواعد مخصصة')}</h2>${btn('newRule','plus',L('Add rule','إضافة'),'outline')}</div>${choose('interval',L('Scan interval','فاصل الفحص'),interval,{'.25':'0.25 s','.5':'0.5 s',1:'1 s',2:'2 s',5:'5 s'})}${ocrLanguagePicker()}<p>${L('Edit regular expressions, then run Scan Secrets.','عدّل التعبيرات النمطية ثم أعد الفحص.')}</p>`+rules.map((r,i)=>`<div class="rule"><div class="spread">${r.k>=10?`<input aria-label="Rule name" type="text" id="name${i}" value="${esc(r.name)}">${btn('rm'+i,'trash','','icon')}`:`<label for="check${i}">${esc(r.name)}</label>`}${toggle('check'+i,r.on)}</div><input id="regex${i}" type="text" dir="ltr" aria-label="Regex" value="${esc(r.re)}"></div>`).join('');
  bindOCRLanguages();
  $('newRule').disabled=rules.length>=100;
  $('newRule').onclick=()=>{if(rules.length>=100)return;rules.unshift({k:10,on:true,name:'Custom token',re:'internal_[A-Za-z0-9]{8,}'});panel();$('name0').select();persistProject()};
  $('interval').onchange=e=>{interval=+e.target.value;persistProject()};
   rules.forEach((r,i)=>{$('check'+i).onchange=e=>{r.on=e.target.checked;persistProject()};$('regex'+i).oninput=e=>{r.re=e.target.value;try{safeRegex(r.re);e.target.style.borderColor=''}catch{e.target.style.borderColor='#ef4444'}persistProject()};if(r.k>=10){$('name'+i).oninput=e=>{r.name=e.target.value;persistProject()};$('rm'+i).onclick=()=>{rules.splice(i,1);panel();persistProject()}}});
 }
  if(tab===2){p.innerHTML=`<h2>${L('Frame Style','نمط الإطار')}</h2><div class="control-group"><h3>${L('Canvas','مساحة العمل')}</h3>`+choose('bg',L('Background','الخلفية'),style.bg,{mesh:L('Dark Mesh','شبكة داكنة'),grid:L('Cyber Grid','شبكة رقمية'),slate:L('Slate Gradient','تدرج رمادي'),black:L('Solid Black','أسود'),color:L('Custom color','لون مخصص')})+`<label class="field" ${style.bg==='color'?'':'hidden'}>${L('Custom color','اللون')}<input id="color" type="color" value="${style.color}"></label>`+field('pad',L('Padding','الحشو'),style.pad,0,145)+field('radius',L('Corners','الزوايا'),style.radius,0,80)+bool('shadow',L('Drop shadow','ظل'),style.shadow)+bool('water',L('Watermark','علامة مائية'),style.water)+'</div><div class="control-group"><h3>'+L('Motion','الحركة')+'</h3>'+field('spring',L('Spring speed','سرعة التكبير'),style.spring,7,32)+'</div><div class="control-group"><h3>'+L('Redaction','الحجب')+'</h3>'+choose('effect',L('Redaction','الحجب'),style.effect,effects)+field('intensity',L('Intensity','الشدة'),style.intensity,6,40)+field('maskOpacity',L('Mask opacity','شفافية الإخفاء'),style.maskOpacity,20,100)+field('maskRadius',L('Mask corner radius','استدارة حواف الإخفاء'),style.maskRadius,0,48)+(style.effect!=='black'&&items.some(item=>item.kind==='s'&&item.smart)?`<p class="security-note" role="alert">${L('Blur and Pixelate can leave sensitive text partly readable. Solid Box at 100% opacity is the safer choice for Smart Preset results.')}</p>`:'')+'</div><div class="control-group"><h3>'+L('Safety Padding & Timing')+'</h3>'+field('padding',L('Safety Padding (px)'),safety.padding,0,24)+field('leadFrames',L('Frame Lead (frames)'),safety.leadFrames,0,3)+field('trailFrames',L('Frame Trail (frames)'),safety.trailFrames,0,3)+'</div>';bind(style,Object.keys(style));bind(safety,['padding','leadFrames','trailFrames'])}
 if(tab===3){if(!o){p.innerHTML=`<div class="empty">${I('item')}<h2>${L('No item selected','لم يتم تحديد عنصر')}</h2><p>${L('Select a span on the timeline or an overlay in the preview.','حدد عنصراً من المخطط الزمني أو المعاينة.')}</p></div>`;return}const box=o.kind==='s'?interpolateKeyframes(o,now()):o;p.innerHTML=`<h2>${esc(o.name||L('Callout','تعليق'))}</h2>`+field('a',L('Start (s)','البداية'),+o.a.toFixed(3),0,duration,.01,'number')+field('b',L('End (s)','النهاية'),+o.b.toFixed(3),0,duration,.01,'number')+(o.kind==='z'?field('scale',L('Zoom scale','التكبير'),o.scale,1,3,.1,'number')+field('x',L('Focus X','س'),o.x,0,W)+field('y',L('Focus Y','ص'),o.y,0,H):o.kind==='s'?bool('on',L('Enabled','مفعّل'),o.on)+choose('effect',L('Effect','التأثير'),o.effect,effects)+field('intensity',L('Intensity','الشدة'),o.intensity,6,40)+field('opacity',L('Mask opacity','شفافية الإخفاء'),o.opacity??style.maskOpacity,20,100)+field('maskRadius',L('Mask corner radius','استدارة حواف الإخفاء'),o.maskRadius??style.maskRadius,0,48)+`<div class="control-group"><h3>${L('Mask Keyframes')}</h3><p>${L('Keyframe at playhead')}: ${fmt(now())}</p>${btn('addKeyframe','branch',L('Set keyframe at playhead'),'outline full')}${btn('removeKeyframe','trash',L('Remove keyframe at playhead'),'outline full')}${field('maskX',L('Position X'),Math.round(box.x),0,W,1,'number')}${field('maskY',L('Position Y'),Math.round(box.y),0,H,1,'number')}${field('maskW',L('Width'),Math.round(box.w),1,W,1,'number')}${field('maskH',L('Height'),Math.round(box.h),1,H,1,'number')}<p>${o.keyframes?.length||0} ${L('keyframes')}</p></div>`:`<textarea id="text" dir="auto" maxlength="120" rows="3">${esc(o.text)}</textarea>`+bool('arrow',L('Arrow','سهم'),o.arrow))+btn('delete','trash',L('Delete item','حذف العنصر'),'outline full danger');bind(o,['a','b','scale','x','y','on','effect','intensity','opacity','maskRadius','text','arrow']);if(o.kind==='s'){for(const [id,key] of [['maskX','x'],['maskY','y'],['maskW','w'],['maskH','h']])$(id).onchange=e=>{save();const next=interpolateKeyframes(o,now());next[key]=clamp(+e.target.value,key==='w'||key==='h'?1:0,key==='x'||key==='w'?W:H);setMaskGeometryAt(o,now(),next);refresh()};$('addKeyframe').onclick=()=>{save();setMaskGeometryAt(o,now(),interpolateKeyframes(o,now()),true);refresh()};$('removeKeyframe').onclick=()=>{const index=(o.keyframes||[]).findIndex(frame=>Math.abs(frame.t-now())<=Math.max(.02,1/(sourceFrameRate||30)));if(index<0){notify(L('No keyframe at playhead.'));return}save();o.keyframes.splice(index,1);refresh()}}$('delete').onclick=remove}
}
  function bind(obj,keys){for(let k of keys){let el=$(k);if(!el||!$('panel').contains(el))continue;let event=el.type==='number'?'onchange':'oninput';el[event]=()=>{save();let v=el.type==='checkbox'?el.checked:typeof obj[k]==='number'?clamp(+el.value,+el.min,+el.max):el.value;if(k==='a')v=Math.min(v,obj.b-.01);if(k==='b')v=Math.max(v,obj.a+.01);obj[k]=v;if(el.type==='number')el.value=v;const output=$('panel').querySelector(`output[for="${k}"]`);if(output)output.value=output.textContent=String(v);if(obj===style){if(k==='bg'){if(!style.pad)style.pad=54;panel()}if(k==='effect'||k==='intensity'||k==='maskOpacity'||k==='maskRadius'){const itemKey=k==='maskOpacity'?'opacity':k;for(let d of items)if(d.kind==='s')d[itemKey]=v;persistPreferences()}}if(obj===safety)persistPreferences();timeline();draw();persistProject()}}}
 function remove(){if(!get())return;save();items=items.filter(o=>o.id!==sel);sel=null;refresh()}
 function clearRedactions(){if(!items.some(o=>o.kind==='s'))return;if(!confirm(L('Clear all redaction areas?','مسح كل مناطق الإخفاء؟')))return;save();items=items.filter(o=>o.kind!=='s');if(sel&&!items.some(o=>o.id===sel))sel=null;refresh()}
  function duplicateRedaction(){let o=get();if(!o||o.kind!=='s')return;save();const shift=box=>({...box,x:clamp(box.x+12,0,W-box.w),y:clamp(box.y+12,0,H-box.h)});let copy={...o,id:++uid,...shift(o),keyframes:(o.keyframes||[]).map(frame=>({...shift(frame),t:frame.t})),signatures:[]};items.push(copy);sel=copy.id;tab=3;refresh()}
  function nudgeRedaction(dx,dy,step){let o=get();if(!o||o.kind!=='s')return;save();const box=interpolateKeyframes(o,now());box.x=clamp(box.x+dx*step,0,W-box.w);box.y=clamp(box.y+dy*step,0,H-box.h);setMaskGeometryAt(o,now(),box);refresh()}
function localizeEditorLabels(){
 applyTranslations();
 for(const [id,key] of [['speed','Playback speed'],['magnify','Timeline zoom'],['view','Video preview'],['tabs','Editor panels']])$(id)?.setAttribute('aria-label',L(key));
 for(const input of $('panel').querySelectorAll('[id^="regex"]'))input.setAttribute('aria-label',L('Regex'));
 for(const input of $('panel').querySelectorAll('[id^="name"]'))input.setAttribute('aria-label',L('Rule name'));
 for(let i=0;i<rules.length;i++){
  const r=rules[i];if(r.k>=10||r.name!==defs[r.k]?.[0])continue;
  const label=$('panel').querySelector(`label[for="check${i}"]`);if(label)label.textContent=L(r.name);
 }
 for(const card of $('panel').querySelectorAll('.card[data-id]')){
  const item=items.find(o=>o.id===Number(card.dataset.id));
  if(item?.auto&&item.name===defs[item.k]?.[0]){card.querySelector('strong').textContent=L(item.name);card.querySelector('input').setAttribute('aria-label',L(item.name))}
 }
 const demoBadge=$('meta').querySelector('.demo');if(demoBadge)demoBadge.textContent=L('Demo');
}
function refresh(){historyButtons();panel();timeline();draw();persistProject();syncJobControls();localizeEditorLabels()}
 function timeline(){let rail=$('rail'),wid=$('tracks').clientWidth*floorZoom;rail.style.width=`calc(${floorZoom*100}% - 36px)`;let step=[.1,.2,.5,1,2,5,10,15,30,60,120,300,600,1800,3600].find(n=>duration/n<wid/60)||3600,ticks='';for(let i=0;i<=duration+.00001;i+=step)ticks+=`<div class="tick" style="left:${i/duration*100}%">${step>=1?fmt(i).slice(0,-2):fmt(i)}</div>`;rail.style.setProperty('--tick',step/duration*20+'%');rail.innerHTML=`<div class="rr lane">${ticks}</div><div class="vv lane"><div class="clip" style="background-image:url('${thumb}')"></div></div>`+['z','s','c'].map(kind=>{let arr=items.filter(o=>o.kind===kind).sort((a,b)=>a.a-b.a),ends=[],lanes=arr.map(o=>{let i=ends.findIndex(v=>v<=o.a);if(i<0)i=ends.length;ends[i]=o.b;return i});return `<div class="${kind+kind} lane" style="${ends.length>2?'height:'+ends.length*22+'px':''}">`+arr.map((o,i)=>`<div data-key="${o.id}" title="${esc(o.name||o.text)}" class="pill ${kind} ${o.on===false?'off':''} ${o.id===sel?'chosen':''}" style="left:${100*o.a/duration}%;width:${100*(o.b-o.a)/duration}%;top:calc(${100*lanes[i]/ends.length}% + 2px);height:calc(${100/ends.length}% - 4px)">${I(kind==='s'?'lock':kind==='z'?'zoom':'text')}${esc(kind==='s'?o.name:kind==='z'?o.scale.toFixed(1)+'× '+L('Zoom','تكبير'):o.text)}${kind==='s'?(o.keyframes||[]).map(frame=>`<span class="keyframe-dot" data-time="${frame.t}" style="left:${100*(frame.t-o.a)/(o.b-o.a)}%" title="${L('Mask Keyframe')}"></span>`).join(''):''}</div>`).join('')+'</div>'}).join('')+'<div id="head"></div>';clock()}
function clock(){if(!$('head'))return;$('head').style.left=t/duration*100+'%';$('time').textContent=fmt(t)}
function size(){let s=$('screen'),w=Math.min(s.clientWidth,s.clientHeight*16/9)*fit;Object.assign($('view').style,{width:w+'px',height:w*9/16+'px',left:Math.max(0,(s.clientWidth-w)/2)+'px',top:Math.max(0,(s.clientHeight-w*9/16)/2)+'px'})}new ResizeObserver(size).observe($('screen'));
// Cached desktop artwork and live, time-indexed editor content.
function rect(c,x,y,w,h,color,r=0){c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()}
function txt(c,s,x,y,color,size=18,mono=false,bold=false){c.font=`${bold?600:400} ${size}px ${mono?'"JetBrains Mono",monospace':'Inter,Arial,sans-serif'}`;c.fillStyle=color;c.fillText(s,x,y)}
function icon(c,k,x,y,s,col){c.save();c.translate(x,y);c.scale(s/24,s/24);c.lineWidth=1.6;c.lineCap='round';c.lineJoin='round';c.strokeStyle=col;c.stroke(new Path2D(paths[k]));c.restore()}
function artwork(){let c=mesh.getContext('2d'),g=c.createLinearGradient(0,0,W,600);['#102755','#1749da','#407bff','#6842ee','#301396'].forEach((z,i)=>g.addColorStop(i/4,z));rect(c,0,0,W,H,g);for(let i=0;i<12;i++){c.beginPath();c.moveTo(-10,200+i*48);c.bezierCurveTo(260,450+i*58,690,-130+i*75,1320,-290+i*88);c.lineTo(1320,730);c.lineTo(-10,730);c.closePath();let b=c.createLinearGradient(0,100,W,700);b.addColorStop(0,['#1640bb','#2877fe','#50a0ff','#103ae2'][i%4]);b.addColorStop(.55,'#4944fb');b.addColorStop(1,['#5625c9','#8448ff','#4218b3','#9a5aff'][i%4]);c.globalAlpha=.7;c.fillStyle=b;c.fill();c.strokeStyle='#a5e3ff55';c.stroke()}c.globalAlpha=1;
c=art.getContext('2d');c.clearRect(0,0,W,H);c.save();c.shadowColor='#020719c9';c.shadowBlur=45;c.shadowOffsetY=18;rect(c,76,49,1128,622,'#14171e',13);c.restore();c.save();c.beginPath();c.roundRect(76,49,1128,622,13);c.clip();rect(c,76,49,1128,622,'#15181f');rect(c,76,49,1128,42,'#232630');rect(c,76,91,57,556,'#20232c');rect(c,133,91,169,556,'#1a1d25');rect(c,302,91,902,43,'#1e212a');rect(c,302,91,142,43,'#15181f');rect(c,302,91,142,2,'#3b97ff');rect(c,302,434,902,213,'#12151c');rect(c,302,434,902,1,'#393e47');rect(c,76,646,1128,25,'#1568bf');
c.fillStyle='#2ba9fa';c.fill(new Path2D('M92 64L96 61 111 75 111 64 96 78 92 75 109 58 116 61 116 79 109 82Z'));txt(c,'File    Edit    Selection    View    Go    Run    Terminal    Help',133,76,'#d1d4df',15);txt(c,'.env — api-server — Visual Studio Code',666,76,'#b4bbc9',15);txt(c,'—       □       ×',1081,76,'#c1c7d3',17);['copy','search','branch','play','item'].forEach((k,i)=>icon(c,k,91,108+i*56,29,i?'#9399a9':'#fff'));rect(c,76,92,3,57,'#f0f4ff');icon(c,'style',92,599,27,'#a6acb9');txt(c,'EXPLORER',151,119,'#c7ceda',14);txt(c,'···',267,118,'#c7ceda',18);txt(c,'⌄  API-SERVER',144,154,'#d9deeb',15,false,true);rect(c,133,241,169,32,'#303746');[['›','node_modules','#9ba5b7'],['›','src','#abb5c4'],['⚙','.env','#efcf69'],['#','.gitignore','#e08462'],['{}','package.json','#b1d585'],['i','README.md','#6ba9ff']].forEach(([sym,n,col],i)=>{txt(c,sym,157,195+i*34,col,18);txt(c,n,185,194+i*34,'#c7cdd8',15)});txt(c,'⚙',321,119,'#f4d067',20);txt(c,'.env     ×',354,119,'#e9ecf4',17,true);txt(c,'⋯',1156,119,'#b2bbc9',22);for(let i=0;i<8;i++)txt(c,''+(i+1),320,177+i*37,'#687182',18,true);txt(c,'# API Configuration',344,177,'#76b47f',22,true);txt(c,'# Server Settings',344,325,'#76b47f',22,true);for(let [i,key,v] of [[0,'NODE_ENV=','development'],[1,'PORT=','3000']]){txt(c,key,344,362+i*37,'#89d8fc',22,true);txt(c,v,344+c.measureText(key).width,362+i*37,'#eeb38e',22,true)}
txt(c,'PROBLEMS       OUTPUT       DEBUG CONSOLE       TERMINAL       PORTS',327,465,'#a1a9b9',14);rect(c,641,474,77,2,'#449afa');txt(c,'>_  PowerShell     +    ⌄    ⋯    ×',930,465,'#c8cfdd',16);txt(c,'PS C:\\Projects\\api-server>',328,515,'#85c8f9',20,true);txt(c,'npm run dev',657,515,'#f2d57e',20,true);txt(c,'> api-server@1.0.0 dev',328,553,'#d2d5de',19,true);txt(c,'> node server.js',328,581,'#d2d5de',19,true);txt(c,'✓ Server running on http://localhost:3000',328,619,'#56dca0',20,true);icon(c,'branch',93,650,17,'#fff');txt(c,'main     ⟳      ⓧ 0    △ 0',115,664,'#ffffff',14);txt(c,'Ln 3, Col 12      Spaces: 2      UTF-8      CRLF      {}  dotenv',786,664,'#fff',14);c.restore()}
function scene(n){let c=raw.getContext('2d');c.fillStyle='#07090b';c.fillRect(0,0,W,H);if(!demo){let q=videoBox();if(decodedExportSample)decodedExportSample.draw(c,q.x,q.y,q.w,q.h);else if(video.readyState>=2)c.drawImage(video,q.x,q.y,q.w,q.h);return}c.drawImage(mesh,0,0);c.drawImage(art,0,0);for(let r of rows.filter(r=>active(r,n))){txt(c,r.key,r.x,r.y,'#8ed9ff',22,true);let x=r.x+c.measureText(r.key).width;txt(c,'=',x,r.y,'#dce3f0',22,true);txt(c,r.val,x+c.measureText('=').width,r.y,'#ffb58b',22,true)}let i=rows.findLastIndex(r=>r.a<=n),r=rows[Math.max(0,i)],u=n-r.a,b=clamp(u/.52,0,1);b=b*b*(3-2*b);let y=r.y+13+(1-b)*(i?(1-2*r.line)*37:170),x=1070-170*Math.exp(-u*1.5)+28*Math.sin(n*1.8);c.save();c.translate(x,y);if(u>.45&&u<1){c.strokeStyle=`rgba(120,190,255,${1-u})`;c.lineWidth=3;c.beginPath();c.arc(0,0,(u-.4)*58,0,7);c.stroke()}c.fillStyle='white';c.strokeStyle='#000';c.lineWidth=2;let p=new Path2D('M0 0L3 32L10 24L17 38L24 34L16 21L28 20Z');c.fill(p);c.stroke(p);c.restore()}
function videoBox(){let z=Math.min(W/video.videoWidth,H/video.videoHeight),w=video.videoWidth*z,h=video.videoHeight*z;return {x:(W-w)/2,y:(H-h)/2,w,h}}
function camera(n,frame={x:0,y:0,w:W,h:H}){let s=1,x=0,y=0;for(let o of items){if(o.kind!=='z'||!active(o,n))continue;let u=style.spring*Math.min(n-o.a,o.b-n),k=1-(1+u)*Math.exp(-u);s=1+(o.scale-1)*k;x=frame.x*(1-s)-clamp((o.x-frame.x)*s-frame.w/2,0,frame.w*(s-1));y=frame.y*(1-s)-clamp((o.y-frame.y)*s-frame.h/2,0,frame.h*(s-1))}let f=1-2*style.pad/W;return {s:s*f,x:frame.x*(1-f)+frame.w*style.pad/W+x*f,y:frame.y*(1-f)+frame.h*style.pad/W+y*f,f}}
function burn(c,o,density=1){let {x,y,w,h}=o;x=Math.floor(x);y=Math.floor(y);w=Math.ceil(w)+1;h=Math.ceil(h)+1;c.save();c.globalAlpha=clamp((o.opacity??100)/100,.2,1);c.beginPath();c.roundRect(x,y,w,h,o.maskRadius??0);c.clip();if(o.effect==='black')rect(c,x,y,w,h,'#000');else if(o.effect==='pixel'||!('filter' in c)){pixel.width=Math.max(1,Math.floor(w/o.intensity));pixel.height=Math.max(1,Math.floor(h/o.intensity));let m=pixel.getContext('2d');m.drawImage(raw,x*density,y*density,w*density,h*density,0,0,pixel.width,pixel.height);c.imageSmoothingEnabled=false;c.drawImage(pixel,x,y,w,h)}else{c.filter=`blur(${o.intensity*density}px)`;let g=o.intensity*3;rect(c,x,y,w,h,'#15151a');c.drawImage(raw,(x-g)*density,(y-g)*density,(w+g*2)*density,(h+g*2)*density,x-g,y-g,w+g*2,h+g*2)}c.restore()}
function callout(c,o){let rtl=/[\u0600-\u06ff]/.test(o.text);c.save();c.font='600 24px "IBM Plex Sans Arabic",Inter,sans-serif';c.direction=rtl?'rtl':'ltr';c.textAlign=rtl?'right':'left';let w=Math.min(W,c.measureText(o.text).width+36);let x=clamp(o.x,0,W-w),y=clamp(o.y,0,H-54);rect(c,x,y,w,51,'#226cef',12);if(o.arrow){c.fillStyle='#226cef';c.beginPath();c.moveTo(x+16,y+50);c.lineTo(x+16,y+72);c.lineTo(x+40,y+50);c.fill()}c.fillStyle='white';c.fillText(o.text,rtl?x+w-18:x+18,y+34,w-36);c.restore();return {x,y,w,h:52}}
function render(out,n,edit=false,frame={x:0,y:0,w:W,h:H},showRedactions=true){n=clamp(n,0,duration-.00001);if(!showRedactions)edit=false;
// Keep edit coordinates at 1280x720, but sample the original at export density.
// This avoids upscaling a 720p intermediate when the source can supply 1080p.
const density=Math.min(out.width/frame.w,out.height/frame.h),rw=Math.ceil(W*density),rh=Math.ceil(H*density);
for(const buffer of [raw,clean])if(buffer.width!==rw||buffer.height!==rh){buffer.width=rw;buffer.height=rh}
raw.getContext('2d').setTransform(density,0,0,density,0,0);scene(n);
 let m=clean.getContext('2d');m.setTransform(1,0,0,1,0,0);m.clearRect(0,0,rw,rh);m.drawImage(raw,0,0);m.setTransform(density,0,0,density,0,0);let fps=sourceFrameRate||30,list=items.filter(o=>o.kind==='s'?isMaskActive(o,n,safety.leadFrames,safety.trailFrames,fps):active(o,n));
 const masks=showRedactions?list.filter(o=>o.kind==='s'&&o.on).map(o=>({...o,...maskAppearance(o,false,safety.forceSmartSolid)})):[];
 for(let o of masks)if(o.effect!=='black'){let box=paddedGeometry(interpolateKeyframes(o,n),safety.padding);burn(m,{...o,...box},density)}
 for(let o of masks)if(o.effect==='black'){let box=paddedGeometry(interpolateKeyframes(o,n),safety.padding);burn(m,{...o,...box},density)}
let c=out.getContext('2d'),{s,x,y,f}=camera(n,frame),p=frame.x+frame.w*style.pad/W,q=frame.y+frame.h*style.pad/W;
c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,out.width,out.height);c.fillStyle='#030509';c.fillRect(0,0,out.width,out.height);c.save();
 c.translate((out.width-frame.w*density)/2,(out.height-frame.h*density)/2);c.scale(density,density);c.translate(-frame.x,-frame.y);
if(style.bg==='mesh'){c.drawImage(mesh,frame.x,frame.y,frame.w,frame.h);rect(c,frame.x,frame.y,frame.w,frame.h,'#0e1125af')}else if(style.bg==='slate'){let g=c.createLinearGradient(frame.x,frame.y,frame.x+frame.w,frame.y+frame.h);g.addColorStop(0,'#607490');g.addColorStop(1,'#182032');rect(c,frame.x,frame.y,frame.w,frame.h,g)}else{rect(c,frame.x,frame.y,frame.w,frame.h,style.bg==='color'?style.color:'#030509');if(style.bg==='grid'){for(let i=0;i<Math.max(frame.w,frame.h);i+=36){rect(c,frame.x+i,frame.y,1,frame.h,'#16436d');rect(c,frame.x,frame.y+i,frame.w,1,'#16436d')}}}c.save();if(style.shadow&&style.pad){c.shadowColor='#000b';c.shadowBlur=34*density;c.shadowOffsetY=14*density;rect(c,p,q,frame.w*f,frame.h*f,'#111',style.radius);c.shadowColor='transparent'}c.beginPath();c.roundRect(p,q,frame.w*f,frame.h*f,style.radius);c.clip();c.translate(x,y);c.scale(s,s);c.drawImage(clean,0,0,W*density,H*density,0,0,W,H);for(let o of list)if(o.kind==='c')callout(c,o);if(edit)for(let o of list){let selected=o.id===sel;if(o.kind==='s'&&(o.on||selected)){let {x,y,w,h}=paddedGeometry(interpolateKeyframes(o,n),safety.padding);c.lineWidth=2/s;c.strokeStyle=selected?'#66abff':'#fa5c67';c.beginPath();c.roundRect(x,y,w,h,5);c.stroke();if(o.on){rect(c,x,y,w,h,'#fa404018',5);icon(c,'lock',x+w-25,y+h/2-10,19,'#ff7980')}if(selected)for(let a of [x,x+w])for(let b of [y,y+h])rect(c,a-5,b-5,10,10,'#e3eeff',2)}if(selected&&o.kind==='z')icon(c,'jump',o.x-16,o.y-16,32,'#7cb3ff')}
 c.restore();if(style.water)txt(c,'RedactZoom',frame.x+frame.w-205,frame.y+frame.h-30,'#ffffffbf',24,false,true);c.restore()}
function updatePreviewToggle(){const button=$('previewToggle');if(!button)return;button.textContent=L(previewAfter?'After':'Before');button.setAttribute('aria-pressed',String(previewAfter));button.setAttribute('aria-label',L(previewAfter?'Show original preview':'Show redacted preview'))}
function setPreviewAfter(value){previewAfter=!!value;updatePreviewToggle();draw()}
function draw(){if(!busy||job?.type!=='export')render($('view'),now(),true,undefined,previewAfter);clock()}
function pause(){playing=false;video.pause();if($('play'))$('play').innerHTML=I('play')}
function seek(v){pause();t=clamp(v,0,duration);if(!demo)video.currentTime=Math.min(t,Math.max(0,duration-.001));draw()}
video.onseeked=()=>{if(!busy&&!demo)draw()};video.onended=()=>{if(!busy){t=duration;pause();draw()}};
function play(){if(busy)return;if(playing){pause();return}if(t>=duration-.001)seek(0);playing=true;lastTick=performance.now();$('play').innerHTML=I('pause');if(!demo){video.playbackRate=speed;video.muted=muted;video.play().catch(()=>pause())}requestAnimationFrame(tick)}
function tick(ts){if(!playing)return;if(ts-lastTick>=31){t=demo?Math.min(duration,t+(ts-lastTick)/1000*speed):video.currentTime;lastTick=ts;draw();if(t>=duration){pause();return}}requestAnimationFrame(tick)}
function newZoom(a,b,x,y,scale=1.65,auto=false){return add({name:L('Zoom','تكبير'),kind:'z',a,b,x,y,scale,auto})}
function autoZoom(){pause();let arr=items.filter(o=>o.kind==='s'&&o.on).sort((a,b)=>a.a-b.a);if(!arr.length){notify(L('Scan secrets or draw a redaction to set zoom targets.','افحص الأسرار أو أضف مناطق حجب لتحديد الأهداف.'));return}save();items=items.filter(o=>o.kind!=='z'||!o.auto);sel=null;let end=-1,count=0;for(let o of arr){if(o.a<end)continue;end=Math.min(duration,Math.max(o.b,o.a+1.5),o.a+2.4);newZoom(o.a,end,o.x+o.w/2,o.y+o.h/2,1.65,true);count++}seek(arr[0].a+.42);refresh();notify(L(`Added ${count} zooms around protected regions`,`أضيفت ${count} مناطق تكبير`))}
 function setMaskGeometryAt(o,time,box,forceKeyframe=false){if(!o.keyframes)o.keyframes=[];if(!o.keyframes.length&&!forceKeyframe){Object.assign(o,box);return}let existing=o.keyframes.find(frame=>Math.abs(frame.t-time)<.0005);if(existing)Object.assign(existing,box);else o.keyframes.push({t:time,...box});o.keyframes.sort((a,b)=>a.t-b.t)}
 function projectPoint(e,cam=camera(now())){let r=$('view').getBoundingClientRect();return {x:clamp(((e.clientX-r.left)*W/r.width-cam.x)/cam.s,0,W),y:clamp(((e.clientY-r.top)*H/r.height-cam.y)/cam.s,0,H)}}
  $('view').onpointerdown=e=>{if(busy)return;pause();if(t>=duration-.01)seek(Math.max(0,duration-.5));let {x,y}=projectPoint(e),b=Math.min(duration,t+2.5),o;if(mode==='z'||mode==='c'){save();o=mode==='z'?newZoom(t,b,x,y):add({kind:'c',text:L('New callout','تعليق جديد'),x,y,a:t,b,arrow:true});sel=o.id;tab=3;tool('select');refresh();if(o.kind==='c')$('text').select();return}let action='move';if(mode==='s'){save();o=add({kind:'s',x,y,w:1,h:1,keyframes:[],name:L('Manual Redaction','حجب يدوي'),a:t,b,on:true,effect:style.effect,intensity:style.intensity,opacity:style.maskOpacity,maskRadius:style.maskRadius});action='create'}else{for(let d of [...items].reverse()){if(!active(d,now()))continue;if(d.kind==='c'){let box=callout(clean.getContext('2d'),d);if(x>=box.x&&x<=box.x+box.w&&y>=box.y&&y<=box.y+box.h){o=d;break}}if(d.kind==='s'){const box=interpolateKeyframes(d,now());if(x>=box.x-10&&x<=box.x+box.w+10&&y>=box.y-10&&y<=box.y+box.h+10){o=d;if(Math.min(Math.abs(x-box.x),Math.abs(x-box.x-box.w))<13&&Math.min(Math.abs(y-box.y),Math.abs(y-box.y-box.h))<13)action='resize';break}}if(d.kind==='z'&&d.id===sel&&Math.hypot(x-d.x,y-d.y)<30)o=d}if(!o){sel=null;refresh();return}save()}
 const current=o.kind==='s'?interpolateKeyframes(o,now()):o;sel=o.id;tab=3;drag={o,start:{...current},x,y,action,cam:camera(now())};refresh()};
function railTime(e){let r=$('rail').getBoundingClientRect();return clamp((e.clientX-r.left)/r.width*duration,0,duration)}
 $('rail').onpointerdown=e=>{if(busy)return;e.preventDefault();let dot=e.target.closest('.keyframe-dot');if(dot){const pill=dot.closest('.pill'),o=items.find(v=>v.id===Number(pill.dataset.key));sel=o.id;tab=3;seek(Number(dot.dataset.time));refresh();return}let el=e.target.closest('.pill');if(!el){drag={action:'scrub'};seek(railTime(e));return}let o=items.find(v=>v.id==el.dataset.key),r=el.getBoundingClientRect();save();sel=o.id;tab=3;drag={o,start:{...o},time:railTime(e),action:'span',edge:e.clientX-r.left<7?-1:r.right-e.clientX<7?1:0};seek(clamp(railTime(e),o.a,o.b-.001));refresh()};
 window.addEventListener('pointermove',e=>{if(!drag)return;let {action,o,start:d,edge}=drag;if(action==='scrub')return seek(railTime(e));if(action==='span'){let delta=railTime(e)-drag.time;if(!edge){o.a=clamp(d.a+delta,0,duration-(d.b-d.a));o.b=o.a+d.b-d.a}else if(edge<0)o.a=clamp(d.a+delta,0,d.b-.03);else o.b=clamp(d.b+delta,d.a+.03,duration);timeline();draw();return}let {x,y}=projectPoint(e,drag.cam),box={...d};if(action==='move'){box.x=clamp(d.x+x-drag.x,0,W-d.w);box.y=clamp(d.y+y-drag.y,0,H-d.h)}else{let a=action==='resize'&&drag.x<d.x+d.w/2?d.x+d.w:d.x,b=action==='resize'&&drag.y<d.y+d.h/2?d.y+d.h:d.y;box.x=Math.min(x,a);box.y=Math.min(y,b);box.w=Math.max(3,Math.abs(a-x));box.h=Math.max(3,Math.abs(b-y))}if(o.kind==='s')setMaskGeometryAt(o,now(),box);else Object.assign(o,box);draw()});
window.onpointerup=window.onpointercancel=()=>{if(!drag)return;if(drag.action==='create'){let o=drag.o;if(o.w<6||o.h<6){o.w=Math.min(220,W-o.x);o.h=Math.min(45,H-o.y)}tool('select')}drag=null;refresh()};
 window.onkeydown=e=>{if(busy||$('modal').open)return;const editing=/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)||e.target.isContentEditable;if(isUndoShortcut(e)||isRedoShortcut(e)){if(editing)return;e.preventDefault();restore(isUndoShortcut(e)?historyBack:future,isUndoShortcut(e)?future:historyBack);return}if(editing)return;if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='d'){if(get()?.kind==='s'){e.preventDefault();duplicateRedaction()}return}if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)&&get()?.kind==='s'){e.preventDefault();let step=e.shiftKey?10:1,dx=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0,dy=e.key==='ArrowUp'?-1:e.key==='ArrowDown'?1:0;nudgeRedaction(dx,dy,step);return}if(e.code==='Space'){e.preventDefault();play()}if(e.key==='Escape'){document.body.classList.remove('expanded');tool('select');sel=null;refresh()}if(e.key==='Delete'||e.key==='Backspace')remove();if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();seek(t+(e.key==='ArrowLeft'?-1:1)/30)}};
 function reset(){pause();sel=null;items=[];historyBack=[];future=[];ocrLines=[];allowlist=[];trimRange={in:0,out:null};tab=0;mode='select';$('view').style.cursor='default';fit=floorZoom=1;size();$('tracks').scrollLeft=0;thumb='';style.pad=0;audioAvailable=false;sourceFrameRate=demo?30:null}
function thumbnails(){let c=canvas(1920,54),m=c.getContext('2d');for(let i=0;i<20;i++){if(demo)scene(i*.5+.1);m.drawImage(raw,i*96,0,96,54);rect(m,i*96,0,1,54,'#10151a')}thumb=c.toDataURL('image/jpeg',.83)}
 function demoOCRLines(){
  const context=art.getContext('2d');context.font='22px "JetBrains Mono", monospace';
  return rows.map(row=>{
   const prefix=row.key+'=',full=prefix+row.val;
   return {full,a:row.a,b:row.b,conf:99,bounds:[
    {start:0,end:prefix.length,x:row.x,y:row.y-24,w:context.measureText(prefix).width,h:34},
    {start:prefix.length,end:full.length,x:row.x+context.measureText(prefix).width,y:row.y-24,w:context.measureText(row.val).width,h:34}
   ]};
  });
 }
 function loadDemo(){if(busy||rec)return;projectImportVersion++;pendingProject=null;sourceInfo=null;filename='';reset();demo=true;sourceFrameRate=30;if(srcURL){video.removeAttribute('src');video.load();URL.revokeObjectURL(srcURL);srcURL=''}duration=10;t=1.2;artwork();ocrLines=demoOCRLines();indexScan().forEach(add);newZoom(1.7,3.65,731,251,1.6,true);newZoom(4.25,6.25,690,205,1.8,true);newZoom(7.3,9.55,650,245,1.5,true);add({kind:'c',text:'Environment variables',arrow:true,x:454,y:276,a:3.3,b:5.55});thumbnails();chrome();size()}
function shortcutDialog(){
 const rows=[
  ["Space",L('Play / Pause')],
  [undoShortcut(),L('Undo')],
  [redoShortcut(),L('Redo')],
  [isMacOS()?'Cmd+D':'Ctrl+D',L('Duplicate selected redaction')],
  ['← ↑ → ↓',L('Move selected redaction')],
  ['Shift + ← ↑ → ↓',L('Move selected redaction by 10 pixels')],
  ['Delete / Backspace',L('Delete selected item')],
  ['← / →',L('Seek one frame when no redaction is selected')]
 ];
 dialog(`<h2 id="shortcutTitle">${L('Keyboard shortcuts')}</h2><div class="shortcut-list">${rows.map(([key,label])=>`<div class="shortcut-row"><kbd dir="ltr">${key}</kbd><span>${label}</span></div>`).join('')}</div><button id="shortcutDone" class="primary full">${L('Done')}</button>`);
 $('modal').setAttribute('aria-labelledby','shortcutTitle');$('shortcutDone').onclick=()=>$('modal').close();
}
function dialog(html){$('modal').removeAttribute('aria-labelledby');$('modal').innerHTML=html;if(!$('modal').open)$('modal').showModal()}
function syncJobControls(){for(const id of ['scan','start','export','encode'])if($(id))$(id).disabled=busy||!!rec}
function startJob(type,title){
  projectImportVersion++;pause();busy=true;let j=job={type,stop:false,at:t,startedAt:performance.now(),controller:new AbortController()};
 dialog($('jobTemplate').innerHTML);$('modal').setAttribute('aria-labelledby','jobTitle');$('jobTitle').textContent=title;
 $('cancel').textContent=L('Cancel','إلغاء');$('cancel').onclick=cancelJob;
 progress(j,null,L('Preparing…','جارٍ التحضير…'));syncJobControls();return j;
}
function check(j){if(j.stop||j!==job)throw Error('cancel')}
function progress(j,v,msg){
 check(j);if(j.target)msg+=' · '+exportSpecs(j.target);const bar=$('progress'),percent=Number.isFinite(v)?Math.round(clamp(v,0,1)*100):null;
 if(percent===null)bar.removeAttribute('value');else bar.value=percent;
 $('progressPercent').textContent=percent===null?'—':percent+'%';
 if(j.type==='export'){
  const eta=$('progressEta'),elapsed=(performance.now()-j.startedAt)/1000;
  const remaining=v>0&&v<1?Math.ceil(elapsed*(1-v)/v):0;
  eta.hidden=!(remaining>0&&Number.isFinite(remaining)&&percent<100);
  if(!eta.hidden&&j.lastEta!==remaining){
   j.lastEta=remaining;
   const time=[Math.floor(remaining/60),remaining%60].map(n=>String(n).padStart(2,'0')).join(':');
   eta.textContent=L('About {time} remaining').replace('{time}',time);
  }
 }
 bar.setAttribute('aria-valuetext',msg+(percent===null?'':' · '+percent+'%'));
 if($('status').textContent!==msg)$('status').textContent=msg;
}
 function cancelJob(){if(!job||job.stop)return;job.stop=true;job.controller.abort();job.conversion?.cancel().catch(()=>{});job.output?.cancel().catch(()=>{});job.worker?.terminate().catch(()=>{});job.ruleWorker?.terminate();job.recorder?.state==='recording'&&job.recorder.stop();if($('status')){$('cancel').disabled=true;$('status').textContent=L('Cancelling…','جارٍ الإلغاء…');$('progress').removeAttribute('value');$('progress').setAttribute('aria-valuetext',$('status').textContent);$('progressPercent').textContent='—';$('progressEta').hidden=true}}
 $('modal').oncancel=e=>{if(busy){e.preventDefault();cancelJob()}};
 $('modal').addEventListener('close',()=>{if(!$('modal').open&&exportDownloadURL){URL.revokeObjectURL(exportDownloadURL);exportDownloadURL=null}});
 window.addEventListener('pagehide',()=>{if(exportDownloadURL){URL.revokeObjectURL(exportDownloadURL);exportDownloadURL=null}});
function finish(j){if(j!==job)return;busy=false;job=null;$('modal').close();$('modal').replaceChildren();$('modal').removeAttribute('aria-labelledby');seek(j.at);refresh()}
function timeout(p,ms=15000,signal){let timer,abort;return Promise.race([p,new Promise((_,rej)=>{timer=setTimeout(()=>rej(Error('Timeout')),ms);abort=()=>rej(Error('cancel'));if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true})})]).finally(()=>{clearTimeout(timer);signal?.removeEventListener('abort',abort)})}
function once(el,name,signal){let clear=()=>{};const pending=new Promise((res,rej)=>{function ok(){clear();res()}function bad(){clear();rej(Error('Media error'))}clear=()=>{el.removeEventListener(name,ok);el.removeEventListener('error',bad)};el.addEventListener(name,ok);el.addEventListener('error',bad)});return timeout(pending,15000,signal).finally(()=>clear())}
async function fileLoad(file){
 if(!file||busy||rec)return;
 projectImportVersion++;
 if(file.size>750*1024*1024){notify(L('This file is larger than 750 MB. Choose a smaller video.','حجم الملف أكبر من 750 ميجابايت. اختر فيديو أصغر.'));return}
 const loadJob=startJob('load',L('Loading video locally','فتح الفيديو محلياً')),tmp=document.createElement('video');
 let media=file,url=URL.createObjectURL(file);tmp.muted=true;tmp.preload='auto';tmp.src=url;
 try{
   await once(tmp,'loadedmetadata',loadJob.controller.signal);
  if(!isFinite(tmp.duration)){
   media=await normalizeRecording(file,loadJob);check(loadJob);URL.revokeObjectURL(url);url=URL.createObjectURL(media);
    const loaded=once(tmp,'loadeddata',loadJob.controller.signal);tmp.src=url;await loaded;
  }
  if(!isFinite(tmp.duration)||tmp.duration<=0||!tmp.videoWidth||tmp.duration>3600)throw Error('Invalid duration');
  check(loadJob);const len=tmp.duration,lenLabel=Math.round(len);reset();demo=false;sourceFrameRate=null;duration=len;t=0;
  filename=file.name||'Screen recording.webm';sourceInfo={name:filename,size:file.size,lastModified:file.lastModified,duration:len};loadJob.at=0;
   if(srcURL)URL.revokeObjectURL(srcURL);srcURL=url;video.src=url;await once(video,'loadeddata',loadJob.controller.signal);
  const probe=video.captureStream?.();audioAvailable=Boolean(video.mozHasAudio||video.webkitAudioDecodedByteCount||video.audioTracks?.length||probe?.getAudioTracks().length);probe?.getTracks().forEach(track=>track.stop());
  await inspectSource(media,loadJob);check(loadJob);restoreLinkedProject();scene(0);thumbnails();chrome();
  const strip=canvas(1920,54),c=strip.getContext('2d');
   for(let i=0;i<20&&srcURL===url;i++){check(loadJob);progress(loadJob,i/20,L('Preparing preview…','تجهيز المعاينة…'));await frameAt(tmp,(i+.25)*len/20,loadJob.controller.signal);if(url!==srcURL)return;c.drawImage(tmp,i*96,0,96,54)}
  if(srcURL===url){thumb=strip.toDataURL('image/jpeg',.82);timeline();notify(L(`Loaded ${lenLabel}s video locally.`,`تم تحميل فيديو مدته ${lenLabel} ثانية محلياً.`),2200)}
 }catch(error){
  if(loadJob.stop)return;URL.revokeObjectURL(url);
  if(srcURL===url){srcURL='';video.removeAttribute('src');video.load();audioAvailable=false;demo=true;sourceFrameRate=30;sourceInfo=null;filename='';duration=10;t=1.2;items=[];thumbnails()}
  notify(L('Could not decode this video. Try a browser-supported MP4 or WebM under 60 minutes.','تعذر فتح الفيديو. جرّب MP4 أو WebM مدعوماً وأقل من 60 دقيقة.'));
 }finally{if(srcURL!==url)URL.revokeObjectURL(url);tmp.removeAttribute('src');tmp.load();finish(loadJob)}
}
$('pick').onchange=e=>{fileLoad(e.target.files[0]);e.target.value=''};window.ondragover=e=>{e.preventDefault();if(!busy)document.body.classList.add('drag')};window.ondragleave=e=>{if(!e.relatedTarget)document.body.classList.remove('drag')};window.ondrop=e=>{e.preventDefault();document.body.classList.remove('drag');fileLoad(e.dataTransfer.files[0])};
async function record(){if(busy)return;if(rec){rec.stop();return}projectImportVersion++;pause();let stream;try{stream=await navigator.mediaDevices.getDisplayMedia({video:{frameRate:30},audio:true});let parts=[],recordedBytes=0,r=rec=new MediaRecorder(stream);r.ondataavailable=e=>{if(e.data.size){parts.push(e.data);recordedBytes+=e.data.size;if(recordedBytes>740*1024*1024&&r.state==='recording')r.stop()}};let recordingTimer;r.onerror=()=>{clearTimeout(recordingTimer);stream.getTracks().forEach(t=>t.stop());rec=null;chrome();notify(L('Screen recording failed.','فشل تسجيل الشاشة.'))};r.onstop=()=>{clearTimeout(recordingTimer);stream.getTracks().forEach(t=>t.stop());rec=null;chrome();fileLoad(new File(parts,'Screen recording.'+(r.mimeType.includes('mp4')?'mp4':'webm'),{type:r.mimeType}))};stream.getVideoTracks()[0].onended=()=>{if(r.state==='recording')r.stop()};r.start(500);recordingTimer=setTimeout(()=>{if(r.state==='recording')r.stop()},3599*1000);chrome()}catch{stream?.getTracks().forEach(t=>t.stop());rec=null;notify(L('Screen sharing was denied or blocked by this preview sandbox. Upload a video or use Demo Studio instead.','منع المتصفح أو إطار المعاينة مشاركة الشاشة. ارفع فيديو أو استخدم الاستوديو التجريبي.'),6500)}}
async function frameAt(v,n,signal){n=Math.max(0,Math.min(n,duration-.001));if(Math.abs(v.currentTime-n)<.0001&&v.readyState>=2&&!v.seeking)return;let done=once(v,'seeked',signal);v.currentTime=n;await done}
async function createOCRWorker(j,language,options){
 let abandoned=false,rejectWorker;
 const failed=new Promise((_,reject)=>{rejectWorker=reject});
 // Tesseract.js 5 can leave createWorker pending after a language initialization
 // error. Route its error callback into the same handled promise as startup.
 const pending=Tesseract.createWorker(language,1,{...options,errorHandler:error=>rejectWorker(Error(String(error)))});
 pending.then(worker=>{if(abandoned||j.stop)worker.terminate()}).catch(()=>{});
 try{return await timeout(Promise.race([pending,failed]),60000,j.controller.signal)}catch(error){abandoned=true;throw error}
}

async function verifyOCRLanguages(j,codes){
 const signal=j.controller.signal;
 const manifest=await timeout(fetch('./vendor/manifest.json',{signal,cache:'no-cache'}).then(response=>{
  if(!response.ok)throw Error('Language manifest unavailable');return response.json();
 }),60000,signal);
 if(!Array.isArray(manifest))throw Error('Invalid language manifest');
 for(let i=0;i<codes.length;i++){
  const code=codes[i],file=`vendor/lang/${code}.traineddata.gz`;
  progress(j,i/codes.length,L('Checking language file','التحقق من ملف اللغة')+' · '+ocrLanguageLabel(code));
  try{
   const entry=manifest.find(asset=>asset.file===file);
   if(!entry||!Number.isInteger(entry.bytes)||entry.bytes<=0||entry.bytes>25*1024*1024||!/^[a-f0-9]{64}$/.test(entry.sha256))throw Error('Invalid language manifest entry');
   const data=await timeout(fetch('./'+file,{signal}).then(response=>{
    if(!response.ok)throw Error('Language file unavailable');return response.arrayBuffer();
   }),60000,signal);
   check(j);
   if(data.byteLength!==entry.bytes)throw Error('Incomplete language file');
   const digest=await crypto.subtle.digest('SHA-256',data);check(j);
   const hash=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
   if(hash!==entry.sha256)throw Error('Corrupt language file');
  }catch(error){throw Object.assign(Error('Local OCR language unavailable'),{ocrLanguage:code})}
 }
}

// Browser recordings can omit duration and seek indexes. Rebuild only the container;
// retain every media track and compressed packet without transcoding.
async function normalizeRecording(blob,j){
 check(j);progress(j,.01,L('Preparing recording seek index…','تجهيز فهرس تسجيل الشاشة…'));
 const {Input,BlobSource,ALL_FORMATS,Output,BufferTarget,WebMOutputFormat,Conversion}=await import('./vendor/mediabunny/mediabunny.mjs');
 check(j);const input=new Input({source:new BlobSource(blob),formats:ALL_FORMATS});
 try{
  const output=new Output({format:new WebMOutputFormat(),target:new BufferTarget()});
  const conversion=await Conversion.init({input,output,copy:{mode:'forced'},showWarnings:false});
  if(!conversion.isValid||conversion.discardedTracks.length)throw Error('Recording tracks cannot be preserved');
  j.conversion=conversion;check(j);
  conversion.onProgress=value=>{if(!j.stop)progress(j,value,L('Preparing recording seek index…','تجهيز فهرس تسجيل الشاشة…'))};
  await conversion.execute();check(j);
  return new Blob([output.target.buffer],{type:'video/webm'});
 }finally{j.conversion=null;input.dispose()}
}

function ocrScript(j){if(window.Tesseract)return Promise.resolve();return timeout(new Promise((ok,bad)=>{let s=document.createElement('script');s.src='./vendor/tesseract/tesseract.min.js';s.onload=ok;s.onerror=bad;document.head.appendChild(s)}),15000,j.controller.signal)}
function ocrProgress(j,message){
 if(job!==j||j.stop)return;
 const {language,frame,total}=j.ocr;
 const value=Number.isFinite(message.progress)?clamp(message.progress,0,1):null;
 const step={
  'loading tesseract core':L('Loading OCR engine','تحميل محرك القراءة'),
  'initializing tesseract':L('Initializing OCR engine','تهيئة محرك القراءة'),
  'loading language traineddata':L('Loading language data','تحميل بيانات اللغة'),
  'initializing api':L('Preparing text recognition','تجهيز التعرف على النص')
 }[message.status]||L('Preparing OCR','تجهيز القراءة');
 if(message.status==='recognizing text'&&frame>=0){
  const detail=L(`Recognizing frame ${frame+1}/${total}`,`قراءة الإطار ${frame+1}/${total}`);
  progress(j,value===null?null:(frame+value)/total,`${detail} · ${language}${value===null?'':' · '+Math.round(value*100)+'%'}`);
 }else if(frame<0)progress(j,value,`${step} · ${language}`);
}
async function matchRuleLines(j,rs,texts){
 check(j);if(!texts.length)return [];
 const worker=j.ruleWorker??=new Worker('./rule-worker.js');
 const pending=new Promise((resolve,reject)=>{
  worker.onmessage=({data})=>data.error?reject(Error('Rule matching failed')):resolve(data.matches);
  worker.onerror=event=>{event.preventDefault();reject(Error('Rule worker unavailable'))};
   worker.postMessage({rules:rs.map(rule=>({source:rule.re,flags:rule.flags??'g'})),texts});
 });
 try{return await timeout(pending,2000,j.controller.signal)}
 catch(error){worker.terminate();throw Object.assign(error,{ruleFailure:true})}
 finally{worker.onmessage=null;worker.onerror=null}
}
async function scan(){
 if(busy||rec)return;
  let rs;try{rs=compiled()}catch{notify(L('A regular expression is invalid or too complex. Check Rules.','يوجد تعبير نمطي غير صالح أو معقد جدًا. راجع القواعد.'));return}
   const j=startJob('scan',demo?L('Demo Text Index','فهرس النص التجريبي'):'Tesseract OCR'),found=[],scannedLines=[],exclusions=detectionExclusions();
 try{
  if(demo){
    const matches=await matchRuleLines(j,rs,ocrLines.map(line=>line.full));
   matches.forEach(list=>list.sort((a,b)=>Number(rs[a.r].k===6)-Number(rs[b.r].k===6)));
    collectDetections(ocrLines,matches,rs,found,exclusions);
    progress(j,1,L('Reading indexed frames…','قراءة الإطارات المفهرسة…'));await wait(240);
  }
  else{
   const language=ocrLanguageLabel(ocrLang);
   j.ocr={language,frame:-1,total:Math.ceil(duration/interval)};
   await verifyOCRLanguages(j,ocrLang.split('+'));check(j);
   progress(j,null,L('Loading local OCR engine','تحميل محرك القراءة المحلي')+' · '+language);
   await ocrScript(j);check(j);
   const worker=await createOCRWorker(j,ocrLang,{workerPath:'./vendor/tesseract/worker.min.js',corePath:'./vendor/core',langPath:'./vendor/lang',workerBlobURL:false,cacheMethod:'none',logger:m=>ocrProgress(j,m)});
   if(j.stop){worker.terminate();return}j.worker=worker;
   let q=videoBox(),w=Math.min(1600,video.videoWidth),h=Math.round(w*video.videoHeight/video.videoWidth),copy=canvas(w,h),m=copy.getContext('2d'),total=j.ocr.total;
   for(let i=0;i<total;i++){
    let n=i*interval;j.ocr.frame=i;
    progress(j,i/total,L(`Reading frame ${i+1}/${total}`,`تحميل الإطار ${i+1}/${total}`)+' · '+language);
    await frameAt(video,n,j.controller.signal);check(j);m.filter='grayscale(1) contrast(1.6)';m.drawImage(video,0,0,w,h);
    let {data}=await timeout(worker.recognize(copy),60000,j.controller.signal);check(j);
     const lines=(data.lines||[]).map(line=>{
     let words=line.words||[],full='',bounds=[];
     for(let word of words){let start=full.length;full+=word.text;bounds.push({...word,start,end:full.length});full+=' '}
     return {full,bounds};
    });
     const frameLines=lines.map(({full,bounds})=>({
      full,time:n,a:n?Math.max(0,n-interval+.001):0,b:Math.min(duration,n+interval),
      conf:bounds.length?Math.round(Math.min(...bounds.map(word=>word.confidence))):0,
      bounds:bounds.map(({start,end,bbox})=>({start,end,x:q.x+bbox.x0*q.w/w,y:q.y+bbox.y0*q.h/h,w:(bbox.x1-bbox.x0)*q.w/w,h:(bbox.y1-bbox.y0)*q.h/h}))
     }));
     const matches=await matchRuleLines(j,rs,frameLines.map(line=>line.full));check(j);
     scannedLines.push(...frameLines);collectDetections(frameLines,matches,rs,found,exclusions);
    progress(j,(i+1)/total,L(`Scanned frame ${i+1}/${total}`,`اكتمل فحص الإطار ${i+1}/${total}`)+' · '+language);
   }
  }
   check(j);if(!demo)ocrLines=scannedLines;save();items=items.filter(o=>o.kind!=='s'||!o.auto);found.forEach(add);tab=0;sel=null;
  notify(L(`${found.length} secrets found · Review redactions before export.`,`تم العثور على ${found.length} من الأسرار. راجع الحجب قبل التصدير.`));
 }catch(e){if(!j.stop){
  if(e.ruleFailure){notify(L('A regular expression is invalid or too complex. Check Rules.','يوجد تعبير نمطي غير صالح أو معقد جدًا. راجع القواعد.'),12000);return}
  const language=e.ocrLanguage?ocrLanguageLabel(e.ocrLanguage):j.ocr?.language||ocrLanguageLabel(ocrLang);
  notify(e.ocrLanguage
   ?L(`Cannot load ${language}: its local language file is missing, incomplete or corrupt. Reload and retry, or choose another language in Rules.`,`تعذر تحميل ${language}: ملف اللغة المحلي مفقود أو غير مكتمل أو تالف. أعد تحميل الصفحة وحاول مجددًا، أو اختر لغة أخرى من القواعد.`)
   :L(`OCR failed for ${language}. Local engine or language files could not be loaded or processed. Reload and retry, or choose another language in Rules.`,`فشلت القراءة للغات ${language}. تعذر تحميل أو معالجة ملفات المحرك أو اللغات المحلية. أعد تحميل الصفحة وحاول مجددًا، أو اختر لغة أخرى من القواعد.`),12000);
 }}
 finally{j.ruleWorker?.terminate();j.worker?.terminate().catch(()=>{});finish(j)}
}
 function outputName(ext){let base=(filename||'RedactZoom').replace(/\.[^.]+$/,'').replace(/[\\/:*?"<>|]+/g,'_').trim()||'RedactZoom';return `${base}-redacted.${ext}`}
function exportDialog(){
  if(busy||rec)return;pause();const enabled=items.filter(o=>o.kind==='s'&&o.on).length,hasAudio=!demo&&audioAvailable;trimRange={in:clamp(trimRange.in||0,0,duration),out:clamp(trimRange.out||duration,0,duration)};if(trimRange.out<=trimRange.in)trimRange={in:0,out:duration};
 dialog(`<h2 id="exportTitle">${L('Export Video','تصدير الفيديو')}</h2><p><span id="exportSpecs" class="export-readout" dir="ltr" role="status" aria-live="polite"></span><br><span id="trimSummary"></span> · ${L('Active redactions','الحجب المفعّل')}: ${enabled}</p>${$('exportSettingsTemplate').innerHTML}<p id="encoderSupport" class="export-note" role="status" aria-live="polite">${L('Checking browser codec support…')}</p><p id="exportFpsNote" class="export-note" hidden>${L('Source FPS could not be detected. Original uses 30 fps.')}</p><fieldset class="trim-settings"><legend>${L('Trim In / Out')}</legend><label>${L('Trim In (s)')}<input id="trimIn" type="number" min="0" max="${duration}" step="0.01" value="${trimRange.in}"></label><label>${L('Trim Out (s)')}<input id="trimOut" type="number" min="0" max="${duration}" step="0.01" value="${trimRange.out}"></label></fieldset><label class="field">${L('Mute audio in export')}${toggle('muteExport',exportPreferences.mute)}</label><p class="security-note">${L('The redactions are burned in permanently in the exported video. The JSON project file is only for later editing.')}</p><p>${L('Effects are burned into the video. Scans may miss secrets. Review every frame and use Solid Black for sensitive values.','تُدمج التأثيرات في الفيديو. قد يفوت الفحص بعض الأسرار. راجع الإطارات واستخدم الأسود الصلب للقيم الحساسة.')}</p>${bool('solid',L('Force solid black on enabled masks','استخدم الأسود لكل حجب مفعّل'),true)}<p id="audioNote">${hasAudio?L('Audio will be preserved when supported by this browser. MP4 or WebM will be selected automatically.','سيتم الحفاظ على الصوت إذا كان المتصفح يدعمه. سيتم اختيار MP4 أو WebM تلقائياً.'):L('Video only · No audio track is available. MP4 when supported, otherwise WebM.','فيديو فقط · لا يوجد مسار صوت متاح. MP4 عند توفر الدعم، وإلا WebM.')}</p>${btn('encode','download',L('Export Video','تصدير الفيديو'),'primary full')}<button id="close" class="full outline">${L('Cancel','إلغاء')}</button>`);
 $('modal').setAttribute('aria-labelledby','exportTitle');applyTranslations($('modal'));
 const encodeButton=$('encode'),resolution=$('exportResolution'),support=$('encoderSupport');
 const fourKOption=resolution.querySelector('option[value="4k"]');
 const current=request=>request===supportRequest&&encodeButton.isConnected&&$('modal').open;
 let supportRequest=0;
 async function update(){
  const request=++supportRequest, target=exportTarget();
  encodeButton.disabled=true;fourKOption.disabled=true;
  support.textContent=L('Checking browser codec support…');
  $('exportSpecs').textContent=exportSpecs(target);
  $('exportFpsNote').hidden=!!sourceFrameRate||exportPreferences.fps!=='original';
  if(!window.VideoEncoder?.isConfigSupported){
   fourKOption.textContent=L('4K unavailable on this device');
   support.textContent=L('WebCodecs VideoEncoder support check is unavailable.');
   encodeButton.disabled=resolution.value==='4k'||target.fps>30;
   return;
  }
  const fourK=exportTarget({...exportPreferences,resolution:'4k'});
  const selected=exportCandidates(target);
  const [candidates,fourKCandidates]=await Promise.all([selected,resolution.value==='4k'?selected:exportCandidates(fourK)]);
  if(!current(request))return;
  fourKOption.disabled=!fourKCandidates.length;
  fourKOption.textContent=fourKCandidates.length?L('4K · may use substantial memory and time'):L('4K unavailable on this device');
  const codecs=[...new Set(candidates.map(candidate=>candidate.codec==='avc'?'H.264/AVC':candidate.codec.toUpperCase()))];
  support.textContent=codecs.length?`${L('Supported codec configuration')}: ${codecs.join(', ')}`:L('Selected codec settings are not supported. Try lower resolution, FPS, or quality.');
  encodeButton.disabled=!codecs.length;
 }
 for(const [id,key] of [['exportResolution','resolution'],['exportFps','fps'],['exportQuality','quality']]){
  $(id).value=exportPreferences[key];$(id).onchange=()=>{exportPreferences=cleanExportPreferences({...exportPreferences,[key]:$(id).value});persistExportPreferences();update()};
 }
 const trimIn=$('trimIn'),trimOut=$('trimOut');
 function updateTrim(){
  const selection=trimSelection(trimIn.valueAsNumber,trimOut.valueAsNumber,duration);
  trimOut.setCustomValidity(selection?'':L('Trim Out must be after Trim In.'));
  $('trimSummary').textContent=`${L('Duration')}: ${fmt(selection?selection.out-selection.in:0)}`;
  if(selection){trimRange=selection;persistProject()}
  return selection;
 }
 trimIn.oninput=trimOut.oninput=updateTrim;
 updateTrim();update();
 function updateAudio(){
  $('audioNote').textContent=exportPreferences.mute?L('Audio will be muted and no audio track will be included in the export.'):
   hasAudio?L('Audio will be preserved when supported by this browser. MP4 or WebM will be selected automatically.'):
    L('Video only · No audio track is available. MP4 when supported, otherwise WebM.');
 }
 $('muteExport').onchange=e=>{exportPreferences.mute=e.target.checked;persistExportPreferences();updateAudio()};
 updateAudio();$('close').onclick=()=>$('modal').close();
 encodeButton.onclick=()=>{if(!updateTrim()){trimOut.reportValidity();return}encode($('solid').checked)};
}
 function renderExport(j,out,n){check(j);if(!j.solid){render(out,n,false,j.frame);return}let old=items;items=old.map(o=>o.kind==='s'?{...o,effect:'black',opacity:100,maskRadius:0}:o);try{render(out,n,false,j.frame)}finally{items=old}}
 async function exportFrame(j,out,n){check(j);const sourceTime=j.trimStart+n;if(!demo)await frameAt(video,sourceTime,j.controller.signal);check(j);renderExport(j,out,sourceTime)}
 
async function encodeOfflineAudio(j,out,candidate,bunny){
 progress(j,null,L('Preparing video and audio','تجهيز الفيديو والصوت'));
 const {Input,BlobSource,ALL_FORMATS,Output,BufferTarget,WebMOutputFormat,Conversion,VideoSample}=bunny;
 check(j);const source=await fetch(srcURL,{signal:j.controller.signal}).then(r=>r.blob());check(j);
 const input=new Input({source:new BlobSource(source),formats:ALL_FORMATS});
  try{
   if(!await input.getPrimaryAudioTrack())throw Error('No audio track');
    const output=new Output({format:new WebMOutputFormat(),target:new BufferTarget()});
    const conversion=await Conversion.init({input,output,tracks:'primary',trim:{start:j.trimStart,end:j.trimStart+j.duration},tags:{},showWarnings:false,
   video:{codec:candidate.codec,bitrate:j.target.bitrate,frameRate:j.target.fps,hardwareAcceleration:candidate.hardwareAcceleration,forceTranscode:true,width:j.target.width,height:j.target.height,fit:'contain',processedWidth:j.target.width,processedHeight:j.target.height,process:sample=>{
     check(j);decodedExportSample=sample;
     try{renderExport(j,out,sample.timestamp+j.trimStart);return new VideoSample(out,{timestamp:sample.timestamp,duration:sample.duration})}
    finally{decodedExportSample=null}
   }},audio:{codec:'opus'}});
  if(!conversion.isValid||conversion.discardedTracks.length)throw Error('Cannot preserve all primary tracks');
  j.conversion=conversion;check(j);
   conversion.onProgress=value=>{if(job===j&&!j.stop)progress(j,value,L('Encoding video and audio locally','ترميز الفيديو والصوت محلياً'))};
  await conversion.execute();check(j);
  const blob=new Blob([output.target.buffer],{type:'video/webm'});if(!blob.size)throw Error('Empty export');return blob;
 }finally{await j.conversion?.cancel().catch(()=>{});j.conversion=null;decodedExportSample=null;input.dispose()}
}

async function exportCandidates(target,signal){
 if(!window.VideoEncoder?.isConfigSupported)return [];
 const {width,height,fps,bitrate}=target;
  const configurations=['avc','vp9','vp8'].flatMap(codec=>['no-preference','prefer-hardware','prefer-software'].map(hardwareAcceleration=>({
  codec,hardwareAcceleration,fullCodecString:codecString(codec,width,height,fps,bitrate),bitrate,
  bitrateMode:'variable',latencyMode:'quality',alpha:'discard'
 })));
 const supported=await Promise.all(configurations.map(async candidate=>{
  const {codec,fullCodecString,...options}=candidate;
  try{
   const result=await timeout(VideoEncoder.isConfigSupported({...options,codec:fullCodecString,width,height,
    displayWidth:width,displayHeight:height,framerate:fps,...(codec==='avc'?{avc:{format:'avc'}}:{})}),15000,signal);
   return result.supported?candidate:null;
  }catch{return null}
 }));
 return supported.filter(Boolean);
}
async function encodeVideo(j,out,candidate,bunny){
 const {Output,Mp4OutputFormat,WebMOutputFormat,BufferTarget,CanvasSource}=bunny;
 const output=new Output({format:candidate.codec==='avc'?new Mp4OutputFormat():new WebMOutputFormat(),target:new BufferTarget()});j.output=output;
 try{
    const src=new CanvasSource(out,{...candidate,keyFrameInterval:2});
  output.addVideoTrack(src,{frameRate:j.target.fps});await output.start();
   const count=Math.ceil(j.duration*j.target.fps-1e-7);
  for(let i=0;i<count;i++){
   const timestamp=i/j.target.fps;
    await exportFrame(j,out,timestamp);await timeout(src.add(timestamp,Math.min(1/j.target.fps,j.duration-timestamp)),60000,j.controller.signal);
   progress(j,(i+1)/count,L('Encoding video locally','ترميز الفيديو محلياً'));if(i%8===0)await wait(0);
  }
  src.close();progress(j,null,L('Finalizing video file','إنهاء تجهيز ملف الفيديو'));await output.finalize();check(j);
  return new Blob([output.target.buffer],{type:candidate.codec==='avc'?'video/mp4':'video/webm'});
 }finally{if(output.state!=='finalized')await output.cancel().catch(()=>{});j.output=null}
}
function recordingMime(withAudio,candidates){
 if(!window.MediaRecorder)return null;
 const codecs=new Set(candidates.map(candidate=>candidate.codec)),unverified=!window.VideoEncoder;
 const types=[['vp9','video/webm;codecs=vp9'+(withAudio?',opus':'')],['vp8','video/webm;codecs=vp8'+(withAudio?',opus':'')],['avc','video/mp4']];
 return types.find(([codec,mime])=>(unverified||codecs.has(codec))&&MediaRecorder.isTypeSupported(mime))?.[1]||null;
}
async function encodeRealTime(j,out,mime,withAudio){
 let sourceStream,canvasStream,r,stopped,recorderError;
  const oldMuted=video.muted,oldRate=video.playbackRate,oldTime=video.currentTime,parts=[];
 try{
  if(withAudio){sourceStream=video.captureStream?.();if(!sourceStream?.getAudioTracks().length)throw Error('No audio track')}
   canvasStream=out.captureStream(j.target.fps);
  const stream=new MediaStream([...canvasStream.getVideoTracks(),...(sourceStream?.getAudioTracks()||[])]);
  r=j.recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:j.target.bitrate});
  r.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};
  stopped=new Promise((resolve,reject)=>{r.onstop=resolve;r.onerror=e=>{recorderError=e.error||Error('Recording failed');reject(recorderError)}});stopped.catch(()=>{});
    if(!demo){await frameAt(video,j.trimStart,j.controller.signal);video.currentTime=j.trimStart}await exportFrame(j,out,0);r.start(250);
    if(withAudio){video.muted=false;video.playbackRate=1;await video.play()}
   const start=performance.now(),count=Math.ceil(j.duration*j.target.fps-1e-7);
  for(let i=0;i<count;i++){
   check(j);if(recorderError)throw recorderError;
   if(document.hidden||performance.now()-start>(duration+20)*1000)throw Error('Export interrupted');
     const n=withAudio?Math.max(0,Math.min(video.currentTime-j.trimStart,j.duration-.001)):i/j.target.fps;
    if(withAudio)renderExport(j,out,j.trimStart+n);else await exportFrame(j,out,n);
   progress(j,(i+1)/count,L('Encoding video in real time','ترميز الفيديو بالوقت الفعلي'));
   await wait(Math.max(0,start+(i+1)*1000/j.target.fps-performance.now()));
  }
  check(j);r.stop();await stopped;const blob=new Blob(parts,{type:mime});if(!blob.size)throw Error('No recorded frames');return blob;
 }finally{
  if(r?.state==='recording'){r.stop();try{await stopped}catch{}}
   if(withAudio){video.pause();video.muted=oldMuted;video.playbackRate=oldRate;if(!demo)video.currentTime=oldTime}
  canvasStream?.getTracks().forEach(track=>track.stop());sourceStream?.getTracks().forEach(track=>track.stop());j.recorder=null;
 }
}
async function encode(solid){
 if(busy||rec)return;
 if($('encode'))$('encode').disabled=true;
  const target=exportTarget(),j=startJob('export',L('Export Video','تصدير الفيديو')),out=canvas(target.width,target.height);let blob,ext='mp4';
   j.solid=solid;j.target=target;j.frame=demo?{x:0,y:0,w:W,h:H}:videoBox();j.trimStart=trimRange.in;j.duration=trimRange.out-trimRange.in;j.mute=exportPreferences.mute;persistExportPreferences();
 try{
  progress(j,null,L('Preparing video encoder','تجهيز مرمّز الفيديو'));
   const bunny=await timeout(import('./vendor/mediabunny/mediabunny.mjs'),15000,j.controller.signal),candidates=await exportCandidates(target,j.controller.signal);
  check(j);
  // Never silently lower resolution, frame rate, or bitrate. An unavailable
  // WebCodecs configuration is an explicit error, not an unverified 60fps recording.
  if((window.VideoEncoder&&!candidates.length)||(!window.VideoEncoder&&target.fps>30))throw Error('Unsupported export configuration');
   if(!demo&&audioAvailable&&!j.mute){
    // Conversion chooses its own VP9 level string. VP8 has a single codec
    // string, so the audio-preserving transcode uses the exact probed config.
    for(const candidate of candidates.filter(candidate=>candidate.codec==='vp8')){
    try{blob=await encodeOfflineAudio(j,out,candidate,bunny);ext='webm';j.audioPreserved=true;break}
    catch{check(j);j.fallbackUsed=true;progress(j,null,L('Trying another local encoder with the same settings.'))}
   }
  }
   if(!blob&&!demo&&audioAvailable&&!j.mute&&video.captureStream){
    const mime=recordingMime(true,candidates);
   if(mime){try{
    progress(j,null,L('Real-time fallback: keep this tab visible. FPS and bitrate may vary.'));
    ext=mime.includes('mp4')?'mp4':'webm';blob=await encodeRealTime(j,out,mime,true);j.audioPreserved=true;j.realtimeUsed=true;
   }catch{check(j);blob=null;j.fallbackUsed=true}}
  }
  if(!blob){
   for(const candidate of candidates){
    try{blob=await encodeVideo(j,out,candidate,bunny);ext=candidate.codec==='avc'?'mp4':'webm';break}
    catch{check(j);j.fallbackUsed=true;progress(j,null,L('Trying another local encoder with the same settings.'))}
   }
   if(!blob){
    const mime=recordingMime(false,candidates);if(!mime)throw Error('No supported encoder');
    progress(j,null,L('Real-time fallback: keep this tab visible. FPS and bitrate may vary.'));
    ext=mime.includes('mp4')?'mp4':'webm';blob=await encodeRealTime(j,out,mime,false);j.realtimeUsed=true;
    }
  }
  check(j);if(!blob?.size)throw Error();progress(j,1,L('Export complete','اكتمل التصدير'));finish(j);
   if(exportDownloadURL)URL.revokeObjectURL(exportDownloadURL);exportDownloadURL=URL.createObjectURL(blob);
   dialog(`<h2>${L('Export ready','التصدير جاهز')}</h2><p class="export-readout" dir="ltr">${exportSpecs(target)}</p><p>${ext.toUpperCase()} · ${(blob.size/1048576).toFixed(2)} MB · ${L('Processed locally','تمت المعالجة محلياً')}</p>${j.realtimeUsed?'<p role="status">'+L('Real-time fallback: keep this tab visible. FPS and bitrate may vary.')+'</p>':j.fallbackUsed?'<p role="status">'+L('Another local encoder was used. Target settings were unchanged.')+'</p>':''}${!demo&&audioAvailable&&!j.mute&&!j.audioPreserved?'<p role="alert">'+L('This export has NO AUDIO: audio capture failed. The original file is unchanged.','هذا التصدير بدون صوت: تعذر التقاط الصوت. الملف الأصلي لم يتغير.')+'</p>':''}<a class="primary full" href="${exportDownloadURL}" download="${esc(outputName(ext))}">${I('download')}${L('Download video','تنزيل الفيديو')}</a><button class="full outline" id="done">${L('Done','تم')}</button>`);
   $('done').onclick=()=>$('modal').close();
 }catch(e){
  finish(j);if(j.stop)return;
  dialog(`<h2>${L('Export unavailable')}</h2><p class="export-readout" dir="ltr">${exportSpecs(target)}</p><p id="exportError" role="alert">${L('This browser or GPU could not encode these settings. Try 720p, 30 fps, or Standard quality, or update Chrome/Edge. No lower-quality file was created.')}</p><button id="exportRetry" class="primary full">${L('Change export settings')}</button><button id="close" class="outline full">${L('Cancel','إلغاء')}</button>`);
  $('exportRetry').onclick=exportDialog;$('close').onclick=()=>$('modal').close();
 }
}
 // Restore defaults before creating demo masks, then after autosave recovery so a stale
 // project cannot replace the user's latest defaults. Existing masks keep their edits.
 restorePreferences();restoreExportPreferences();loadDemo();const recovered=recoverProject();
 document.fonts.ready.then(()=>{
  artwork();
  if(demo){
   ocrLines=demoOCRLines();
   if(!recovered){items=items.filter(item=>item.kind!=='s'||!item.auto);indexScan().forEach(add)}
   thumbnails();
  }
  booting=false;refresh();
 });
