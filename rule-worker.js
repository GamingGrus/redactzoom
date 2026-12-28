'use strict';

// User rules execute off the UI thread. The editor terminates this worker on
// cancellation or timeout, including when an expression is still backtracking.
self.onmessage=({data})=>{
 try{
  const {rules,texts}=data;
  if(!Array.isArray(rules)||rules.length>330||!Array.isArray(texts)||texts.length>10000)throw Error('Too many rules or lines');
  if(texts.some(text=>typeof text!=='string')||texts.reduce((n,text)=>n+text.length,0)>1000000)throw Error('Too much text');
  const expressions=rules.map(({source,flags})=>{
   if(typeof source!=='string'||source.length>500||!['g','gi','giu'].includes(flags))throw Error('Invalid rule');
   return new RegExp(source,flags);
  });
  let count=0;
  const matches=texts.map(text=>{
   const found=[];
   expressions.forEach((rx,r)=>{
    rx.lastIndex=0;
    for(const match of text.matchAll(rx)){
     if(!match[0])continue;
     if(++count>20000)throw Error('Too many matches');
     found.push({r,a:match.index,b:match.index+match[0].length});
    }
   });
   return found;
  });
  self.postMessage({matches});
 }catch{self.postMessage({error:true})}
};
