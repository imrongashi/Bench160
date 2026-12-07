'use strict';
const Engine=(()=>{
 const phases=['Accumulation','Accumulation','Accumulation','Deload','Strength','Strength','Strength','Taper','D-DAY'];
 const days=['Strength','Volume','Technique'];
 const base=[[130,132.5,135,0,135,137.5,140,137.5],[125,125,127.5,95,127.5,130,132.5,115],[120,125,130,0,132.5,135,137.5,0],[105,107.5,110,85,110,112.5,115,100],[85,87.5,90,0,95,97.5,100,0],[90,92.5,95,80,95,97.5,100,85],[100,102.5,105,85,110,112.5,115,0]];
 const normal=[0,1,2,4,5,6];const round=(v,step=2.5)=>Math.max(0,Math.round(v/step)*step);
 const sid=(id,w,d)=>`${id}|${w}|${d}`;
 const bar=(name,kg,sets,reps,rpe=8,extra={})=>({name,kg,sets,reps,rpe,kind:'bar',...extra});
 const acc=(name,sets,reps,extra={})=>({name,kg:0,sets,reps,rpe:8,kind:'accessory',...extra});
 function raw(p,w,d){let k=p.max/147.5,step=p.increment||2.5;let W=i=>round(base[i][w]*k,step),S=x=>round(x*k,step),del=w===3,heavy=w>=4;
  if(w===8)return [bar('Assessment single',S(140),1,1,8,{assessment:true}),bar('Optional next attempt',S(150),1,1,9,{assessment:true,optional:true}),bar('Final optional attempt',0,1,1,9,{assessment:true,optional:true})];
  if(w===7)return d===0?[bar('Heavy single',W(0),1,1,8),bar('Bench press',S(115),2,2)]:d===1?[bar('Bench press',S(100),3,3)]:[bar('Speed bench',S(85),2,3,7)];
  if(d===0)return [...(del?[]:[bar('Heavy single',W(0),1,1)]),bar('Bench press',W(1),del||w===6?3:4,heavy?(w===6?2:3):4),...(del?[bar('Paused bench',S(85),2,5)]:[bar('3-inch block press',W(2),w===6?2:3,heavy?3:4)]),acc('Incline press',del?1:2,6),acc('Weighted dips',del?1:2,6,{maxReps:8,kind:'dip'})];
  if(d===1)return [bar('Bench press',W(3),3,heavy||del?6:8),...(del?[]:[bar('Close-grip bench',W(4),2,heavy?6:10)]),acc('Pec fly',del?1:3,12,{maxReps:15}),acc('Rope pushdown',del?1:3,12,{maxReps:15}),...([2,4,5].includes(w)?[bar('Optional static hold',S(w===2?150:w===4?155:160),1,8,8,{kind:'hold',optional:true})]:[])];
  return [bar('Speed bench',W(5),heavy?4:3,heavy||del?3:5,7),bar('Spoto press',W(6),2,heavy||del?3:5,7),bar('Paused bench',W(6),1,heavy||del?3:5,7),acc('Single-arm pushdown',del?1:3,12,{maxReps:15})];
 }
 const previous=w=>normal.filter(x=>x<w).at(-1);
 function latestBodyweight(state,id){const a=state.tracking?.[id]?.weights||[];return a.filter(x=>Number.isFinite(Number(x.kg))&&Number(x.kg)>0).reduce((best,x)=>!best||String(x.date)>=String(best.date)?x:best,null);}
 function recordBodyweight(state,id,kg,date=new Date().toISOString().slice(0,10)){kg=Number(kg);if(!Number.isFinite(kg)||kg<=0)return null;let t=(state.tracking??={})[id]??={weights:[],prs:[]};t.weights=t.weights.filter(x=>x.date!==date);t.weights.push({date,kg});t.weights.sort((a,b)=>String(a.date).localeCompare(String(b.date)));return kg;}
 function dipLoad(ev,bw,delta,step){const current=Number(bw);const known=ev.rows.every(r=>Number.isFinite(Number(r.bodyweight))&&Number(r.bodyweight)>0);if(!known||!Number.isFinite(current)||current<=0)return {kg:Math.max(0,ev.weight+Math.min(0,delta)),reason:'Bodyweight missing: no automatic added-load increase'};const oldTotal=Math.min(...ev.rows.map(r=>Number(r.bodyweight)+r.kg));const limit=oldTotal+delta-current;const kg=Math.max(0,Math.min(ev.weight+Math.max(0,delta),Math.floor((limit+1e-8)/step)*step));return {kg,reason:limit<0?'Bodyweight exceeds load target: review / use assistance if appropriate': 'Bodyweight-adjusted combined load · '+(kg>ev.weight?'increase added weight':kg<ev.weight?'reduce added weight':'hold added weight')};}
 function evidence(log,name){let e=log?.exercises?.[name];if(!e)return null;const a=e.sets.filter(x=>x.done&&!x.skipped);if(!a.length)return null;const hasRpe=a.every(x=>x.rpe!==''&&Number(x.rpe)>=1&&Number(x.rpe)<=10);return {weight:Math.min(...a.map(x=>x.kg)),rpe:hasRpe?Math.max(...a.map(x=>Number(x.rpe))):null,full:a.length===e.sets.length&&a.every(x=>x.reps>=e.target.reps),allMax:a.length===e.sets.length&&a.every(x=>x.reps>=(e.target.maxReps||e.target.reps)),pain:log.pain,quality:e.quality||'',rows:a};}
 function change(ev,step,target=8){if(!ev)return null;if(ev.pain&&ev.pain!=='none')return -2*step;if(!ev.full)return -2*step;if(ev.rpe===null||ev.pain!=='none')return 0;if(ev.rpe>=9.5)return -2*step;if(ev.rpe>=9)return -step;if(ev.rpe>target)return 0;return step;}
 function plan(state,p,w,d){const a=raw(p,w,d),pw=previous(w);if(pw===undefined||w===8)return a.map(x=>({...x,reason:'Programme target'}));let step=p.increment||2.5;
  const pl=state.logs[sid(p.id,pw,d)],strength=state.logs[sid(p.id,pw,0)],hs=evidence(strength,'Heavy single'),work=evidence(strength,'Bench press');
  let global=hs&&work?Math.min(change(hs,step),change(work,step)):0;let painWeek=false;
  // Missing or incomplete previous normal sessions may not approve global increases.
  for(let day=0;day<3;day++){let l=state.logs[sid(p.id,pw,day)];if(!l||l.pain!=='none'||!l.finished)global=Math.min(global,0);if(l?.pain&&l.pain!=='none'){global=Math.min(global,-step);painWeek=true;}if(l){for(const [n,e] of Object.entries(l.exercises)){if(e.target.kind!=='bar'||e.target.optional)continue;let v=evidence(l,n);if(!v||!v.full||v.rpe===null)global=Math.min(global,0);else if(v.rpe>=9)global=Math.min(global,-step);}}}
  const baseline=raw(p,w,0).find(x=>x.name==='Heavy single')?.kg||0;
  const h=hs?round(hs.weight+global,step):Math.min(baseline,raw(p,pw,0).find(x=>x.name==='Heavy single')?.kg??baseline);
  const factor=baseline&&h?Math.min(1.1,Math.max(.75,h/baseline)):1;
  return a.map(x=>{let ev=evidence(pl,x.name),kg=x.kg,reason='Programme target';
   if(x.optional||x.assessment)return {...x,reason:'Optional; manual readiness review'};
   if(w===3||w===7){if(ev){if(x.kind==='bar')kg=Math.min(kg,round(ev.weight*(w===3?.8:1),step));else kg=round(ev.weight*.7,step);}return {...x,kg,reason:w===3?'Deload: reduced load and volume':'Taper: no automatic increases'};}
   if(p.adaptive===false&&!painWeek&&global>=0&&(!ev||ev.pain==='none')&&(!ev||ev.full))return {...x,reason:'Fixed programme target'};
   if(x.kind==='bar'){
    if(x.name==='Heavy single'&&hs){kg=h;reason=global>0?'Previous week supports increase':global<0?'Fatigue / symptoms: reduce':'Hold: recovery or incomplete evidence';}
    else if(ev){let delta=change(ev,step,x.rpe);if(d===2&&ev.quality!=='fast')delta=Math.min(delta,0);if(d===2&&ev.quality==='slow')delta=Math.min(delta,-step);if(global<0)delta=Math.min(delta,global);if(!hs||!work||global<=0)delta=Math.min(delta,0);kg=Math.min(round(x.kg*factor,step),Math.max(0,ev.weight+delta));reason=kg>ev.weight?'Own performance + strength reference':kg<ev.weight?'Phase / fatigue adjustment':'Hold current load';}
    else{kg=Math.min(x.kg,raw(p,pw,d).find(y=>y.name===x.name)?.kg??x.kg);reason='No complete prior evidence: no increase';}
   }else if(ev){let delta=change(ev,step);if(painWeek)delta=Math.min(delta,0);if(x.maxReps){delta=delta>0&&ev.allMax?step:Math.min(delta,0);if(delta===0&&ev.full&&ev.rpe!==null&&ev.rpe<=8&&ev.pain==='none')x={...x,reps:Math.min(x.maxReps,Math.min(...ev.rows.map(a=>a.reps))+1)};}kg=Math.max(0,ev.weight+delta);reason=delta>0?'Independent progression':delta<0?'Reduce for recovery':'Maintain / build reps';if(x.kind==='dip'){const adjusted=dipLoad(ev,latestBodyweight(state,p.id)?.kg,delta,step);kg=adjusted.kg;reason=adjusted.reason;}}
   if(painWeek){if(ev)kg=Math.min(kg,ev.weight);else kg=Math.min(kg,raw(p,pw,d).find(y=>y.name===x.name)?.kg??kg);reason='Prior symptoms: review before lifting; no increase';}return {...x,kg,reason};
  });
 }
 function ensure(state,p,w,d){let key=sid(p.id,w,d);if(!state.logs[key]){let ex={};for(let x of plan(state,p,w,d))ex[x.name]={target:x,quality:'',sets:Array.from({length:x.sets},()=>({kg:x.kg,reps:x.reps,rpe:'',done:false,skipped:false}))};state.logs[key]={exercises:ex,pain:'',warm:{},notes:'',finished:false};}return state.logs[key];}
 const warmup=target=>[[20,12],[round(target*.45),8],[round(target*.60),5],[round(target*.75),3],[round(target*.88),1]].filter((a,i,all)=>a[0]<target&&(i===0||a[0]>all[i-1][0]));

 function migrate(v,st){
  if(!v||!Array.isArray(v.profiles)||!v.profiles.length||!v.logs||typeof v.logs!=='object')throw Error('Invalid V10 backup');
  st.legacy=v;const ids=v.profiles.map((p,i)=>{let id=i===0?'imron':i===1?'rio':'legacy'+i;let dst=st.profiles.find(x=>x.id===id);if(!dst){dst={id,name:id,max:100,goal:120,rest:180,increment:2.5};st.profiles.push(dst)};if(p.name)dst.name=String(p.name==='Me'?'Imron':p.name==='Brother'?'Rio':p.name);if(Number(p.max)>0)dst.max=Number(p.max);if(Number(p.goal)>0)dst.goal=Number(p.goal);return id});
  let dayMap={0:0,2:1,4:2};let track=st.tracking??={};let migrated=0;
  for(const [k,l] of Object.entries(v.logs)){let [pi,w,od]=k.split('-').map(Number),id=ids[pi],d=w===8&&od===3?0:dayMap[od];if(!id||!Number.isInteger(w)||w<0||w>8||d===undefined||!Array.isArray(l?.items))continue;let key=sid(id,w,d);if(st.logs[key])continue;let ex={};let profile=st.profiles.find(x=>x.id===id),plan0=raw(profile,w,d);for(const item of l.items){if(!item||typeof item.name!=='string')continue;let name=item.name,n=Math.max(0,Math.min(100,Math.floor(Number(item.sets)||0)));if(!n)continue;let kg=Math.max(0,Number(item.kg)||0),reps=Math.max(0,Math.floor(Number(item.reps)||0)),count=item.done?n:Math.min(n,Math.max(0,Math.floor(Number(item.completed)||0)));let target=plan0.find(x=>x.name===name)||{name,kg,sets:n,reps,rpe:8,kind:item.kind==='hold'?'hold':'accessory'};ex[name]={target:{...target,kg,sets:n,reps,reason:'V10 exercise-level record'},quality:'',legacy:true,legacyRpe:item.rpe??'',sets:Array.from({length:n},(_,i)=>({kg,reps,rpe:'',done:i<count,skipped:false,legacy:true}))};}if(!Object.keys(ex).length)continue;st.logs[key]={exercises:ex,pain:String(l.pain||'').toLowerCase(),warm:{...(l.warmDone||{})},notes:String(l.notes||''),finished:Object.values(ex).every(e=>e.sets.every(s=>s.done)),legacy:true};migrated++;}
  for(let i=0;i<ids.length;i++){const data=v.tracking?.[i];if(data&&!track[ids[i]])track[ids[i]]={weights:Array.isArray(data.weights)?data.weights:[],prs:Array.isArray(data.prs)?data.prs:[]};}
  for(const [k,a] of Object.entries(v.schedule||{})){let [pi,w]=k.split('-').map(Number);if(!ids[pi]||!Number.isInteger(w)||w<0||w>7||!Array.isArray(a)||a.length!==3||new Set(a).size!==3||!a.every(x=>Number.isInteger(x)&&x>=0&&x<=6))continue;(st.profileSchedules??={})[ids[pi]+'|'+w]=a.slice();if(pi===Number(v.p||0)&&!st.schedules[w])st.schedules[w]=a.slice();}
  if(Number.isInteger(v.w)&&v.w>=0&&v.w<=8){st.week=v.w;st.day=v.w===8?0:dayMap[v.d]??0;}if(v.theme==='light'||v.theme==='dark')st.theme=v.theme;st.migration={count:migrated,at:new Date().toISOString()};return st;
 }
 function assessment(state,p){let l=state.logs[sid(p.id,8,0)],sets=Object.entries(l?.exercises||{}).filter(([n])=>n.includes('attempt')||n==='Assessment single').flatMap(([,e])=>e.sets.filter(s=>s.done&&s.reps===1&&s.kg>0));let max=sets.length?Math.max(...sets.map(s=>s.kg)):null;return {max,improvement:max===null?null:max-p.max,goal:p.goal,achieved:max!==null&&max>=p.goal};}
 return {phases,days,sid,raw,plan,ensure,previous,evidence,change,warmup,round,migrate,assessment,latestBodyweight,recordBodyweight,dipLoad};
})();
if(typeof module!=='undefined')module.exports=Engine;
