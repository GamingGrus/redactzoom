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
function projectData(){return {version:1,demo,filename,source:sourceInfo,items,style,sel,rules,interval,ocrLang}}
function validateProject(d){
 if(!d||d.version!==1||typeof d.demo!=='boolean'||!Array.isArray(d.items)||d.items.length>20000||!Array.isArray(d.rules)||d.rules.length>100)throw Error('Invalid project');
 let finite=(n,min,max)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
 const cleanItems=d.items.map(o=>{
  if(!o||!['s','z','c'].includes(o.kind)||!finite(o.id,1,1e9)||!finite(o.a,0,3600)||!finite(o.b,.001,3600)||o.b<=o.a||!finite(o.x,-1280,2560)||!finite(o.y,-720,1440))throw Error('Invalid item');
  let v={id:o.id,kind:o.kind,a:o.a,b:o.b,x:o.x,y:o.y,auto:!!o.auto,name:String(o.name||'').slice(0,160)};
  if(o.kind==='s'){
   if(!finite(o.w,1,3840)||!finite(o.h,1,2160)||!['black','blur','pixel'].includes(o.effect)||!finite(o.intensity,1,80))throw Error('Invalid mask');
   Object.assign(v,{w:o.w,h:o.h,effect:o.effect,intensity:o.intensity,on:o.on!==false,k:Number.isInteger(o.k)&&o.k>=0&&o.k<=100?o.k:10,conf:finite(o.conf,0,100)?o.conf:0});
  }else if(o.kind==='z'){if(!finite(o.scale,1,3))throw Error('Invalid zoom');v.scale=o.scale}
  else Object.assign(v,{text:String(o.text||'').slice(0,120),arrow:!!o.arrow});
  return v;
 });
 if(new Set(cleanItems.map(o=>o.id)).size!==cleanItems.length)throw Error('Duplicate IDs');
 const s=d.style||{}, st={...style};
 for(const [key,min,max] of [['pad',0,145],['radius',0,80],['spring',7,32],['intensity',6,40]])if(finite(s[key],min,max))st[key]=s[key];
 if(['mesh','grid','slate','black','color'].includes(s.bg))st.bg=s.bg;
 if(['black','blur','pixel'].includes(s.effect))st.effect=s.effect;
 if(/^#[0-9a-f]{6}$/i.test(s.color||''))st.color=s.color;
 for(const key of ['shadow','water'])if(typeof s[key]==='boolean')st[key]=s[key];
 const cleanRules=d.rules.map(r=>{if(!r)throw Error('Invalid rule');safeRegex(r.re);return {name:String(r.name||'Rule').slice(0,160),re:r.re,on:!!r.on,k:Number.isInteger(r.k)&&r.k>=0&&r.k<=100?r.k:10}});
 let source=null;
 if(d.source){let s=d.source;if(typeof s.name!=='string'||!finite(s.size,0,750*1024*1024)||!finite(s.duration,.001,3600))throw Error('Invalid source');source={name:s.name.slice(0,500),size:s.size,duration:s.duration,lastModified:Number(s.lastModified)||0};if(cleanItems.some(o=>o.b>s.duration+.1))throw Error('Item outside video')}
  return {version:1,demo:d.demo,filename:String(d.filename||'').slice(0,500),source,items:cleanItems,style:st,sel:cleanItems.some(o=>o.id===d.sel)?d.sel:null,rules:cleanRules,interval:[.25,.5,1,2,5].includes(d.interval)?d.interval:1,ocrLang:normalizeOCRLanguages(d.ocrLang)||'eng'};
}
function applyProject(d){items=d.items;style=d.style;sel=d.sel;rules=d.rules;interval=d.interval;ocrLang=d.ocrLang;uid=Math.max(0,...items.map(o=>o.id));historyBack=[];future=[]}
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
