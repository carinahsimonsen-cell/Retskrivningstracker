function dkDate(v,short=false){
 const m=String(v||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);
 return m?(short?`${m[3]}.${m[2]}.`:`${m[3]}.${m[2]}.${m[1]}`):String(v||'');
}
let trainingSort={key:'name',dir:1,kind:null};
function sortTrainingRows(rows){
 const kind=activeKind;
 if(trainingSort.kind!==kind)trainingSort={key:'name',dir:1,kind};
 const originalOrder=new Map();
 // Preserve the first-seen category order for spelling tests.
 for(const t of tests())for(const c of t.categories||[]){
  const name=kind==='reading'?'Tekst '+(t.categories.indexOf(c)+1):c.name;
  const k=alias(name);if(!originalOrder.has(k))originalOrder.set(k,originalOrder.size);
 }
 return [...rows].sort((a,b)=>{
  let delta=0;
  if(trainingSort.key==='rate')delta=a.rate-b.rate;
  else if(trainingSort.key==='needs')delta=a.needs.length-b.needs.length;
  else if(kind==='reading')delta=(Number(a.name.match(/\d+/)?.[0])||0)-(Number(b.name.match(/\d+/)?.[0])||0);
  else delta=(originalOrder.get(alias(a.name))??999)-(originalOrder.get(alias(b.name))??999);
  return delta*trainingSort.dir||a.name.localeCompare(b.name,'da');
 });
}
'use strict';
const KEY='retskrivningstracker_v1';const $=s=>document.querySelector(s);const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));const uid=()=>crypto.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);const today=()=>new Date().toLocaleDateString('sv-SE');const fmt=n=>Number.isFinite(n)?n.toLocaleString('da-DK',{maximumFractionDigits:1}):'—';const pct=n=>Number.isFinite(n)?fmt(n)+' %':'—';
let db=load(),page='overview',selectedSession=db.sessions[0]?.id||'',selectedStudent='',selectedTest='',entryMode='paste',dirty=false,chartVisible={},pendingImport='';
function load(){try{let x=JSON.parse(localStorage.getItem(KEY));if(x&&Array.isArray(x.sessions)&&Array.isArray(x.students)&&Array.isArray(x.tests)&&Array.isArray(x.results))return x}catch{}return {version:1,sessions:[],students:[],tests:[],results:[]}}
function save(){try{localStorage.setItem(KEY,JSON.stringify(db));return true}catch(e){alert('Kunne ikke gemme i browseren. Eksportér en sikkerhedskopi, og kontrollér ledig lagerplads.');return false}}
function toast(s){let el=$('#toast');el.textContent=s;el.style.display='block';clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.style.display='none',3400)}
function session(){return db.sessions.find(s=>s.id===selectedSession)}function students(){return db.students.filter(s=>s.sessionId===selectedSession).sort((a,b)=>a.name.localeCompare(b.name,'da'))}function effectiveTestDate(t){if(!t)return '';const dates=db.results.filter(r=>r.testId===t.id&&r.takenDate).map(r=>r.takenDate).sort();return dates[0]||t.date||''}
function tests(){return db.tests.filter(t=>t.sessionId===selectedSession).sort((a,b)=>effectiveTestDate(a).localeCompare(effectiveTestDate(b))||a.name.localeCompare(b.name,'da'))}function results(){return db.results.filter(r=>r.sessionId===selectedSession)}function testBy(id){return db.tests.find(t=>t.id===id)}function studentBy(id){return db.students.find(s=>s.id===id)}function resultOf(studentId,testId){return db.results.find(r=>r.sessionId===selectedSession&&r.studentId===studentId&&r.testId===testId)}
function grade(t,points){if(!t||!Number.isFinite(points))return null;let b=(t.grades||[]).find(g=>points>=g.min&&points<=g.max);return b?String(b.grade):null}
function computed(r){let t=testBy(r.testId);if(!t||r.status)return null;let max=t.categories.reduce((a,c)=>a+c.max,0);if(!max)return null;let errors=t.categories.reduce((a,c)=>a+(Number(r.errors?.[c.id])||0),0);let correct=max-errors;return {correct,max,errors,percent:correct/max*100,grade:grade(t,correct),numericGrade:grade(t,correct)===null?NaN:Number(grade(t,correct))}}
function median(nums){if(!nums.length)return null;let a=[...nums].sort((x,y)=>x-y),m=Math.floor(a.length/2);return a.length%2?a[m]:(a[m-1]+a[m])/2}
function modalGrade(rs){let nums=rs.map(r=>computed(r)?.numericGrade).filter(Number.isFinite);if(!nums.length)return null;let counts=new Map;nums.forEach(n=>counts.set(n,(counts.get(n)||0)+1));let avg=nums.reduce((a,b)=>a+b,0)/nums.length;return [...counts].sort((a,b)=>b[1]-a[1]||Math.abs(a[0]-avg)-Math.abs(b[0]-avg)||b[0]-a[0])[0][0]}
function classMedian(tid){let vals=results().filter(r=>r.testId===tid).map(r=>computed(r)?.percent).filter(Number.isFinite);return median(vals)}
function opts(arr,chosen,fn=x=>x.name){return arr.map(x=>`<option value="${esc(x.id)}" ${x.id===chosen?'selected':''}>${esc(fn(x))}</option>`).join('')}
function empty(title,body,button='',action=''){return `<div class="empty"><span class="symbol">✦</span><strong>${title}</strong><div>${body}</div>${button?`<button class="btn" style="margin-top:18px" data-action="${action}">${button}</button>`:''}</div>`}
function head(title,sub,action=''){return `<div class="pagehead"><div><h1>${title}</h1><p class="lead">${sub}</p></div>${action}</div>`}
function nav(){document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.dataset.page===page));let sel=$('#sessionPicker');sel.innerHTML=db.sessions.length?opts(db.sessions,selectedSession,s=>`${s.name} · ${s.year}`):'<option value="">Ingen klasse endnu</option>';sel.value=selectedSession||'';}
function render(){if(!db.sessions.some(s=>s.id===selectedSession))selectedSession=db.sessions[0]?.id||'';nav();let v=$('#view');v.innerHTML=({overview:renderOverview,entry:renderEntry,students:renderStudents,tests:renderTests,classes:renderClasses,backup:renderBackup}[page]||renderOverview)();bind();}
function renderOverview(){let ss=session();if(!ss)return head('Velkommen til Retskrivningstrackeren','Ét sted til prøver, elever og udvikling.')+`<div class="card">${empty('Opret din første klasse','Begynd med din nuværende 7. klasse.','Opret klasse','new-session')}</div>`;let rr=results().filter(r=>computed(r)),cs=rr.map(r=>computed(r).percent),gg=rr.map(r=>computed(r).numericGrade).filter(Number.isFinite),allTests=tests();return head(`Goddag! 👋`,`Overblik for ${esc(ss.name)} · ${esc(ss.year)}. Kun dette skoleårs resultater indgår i statistikken.`,`<button class="btn" data-page="entry">+ Registrér resultat</button>`)+`<div class="grid stats"><div class="card"><div class="stat-label">Elever</div><div class="stat-value">${students().length}</div><div class="stat-foot">I denne klasse</div></div><div class="card"><div class="stat-label">Prøver</div><div class="stat-value">${allTests.length}</div><div class="stat-foot">Oprettet i skoleåret</div></div><div class="card"><div class="stat-label">Registreringer</div><div class="stat-value">${results().length}</div><div class="stat-foot">Inkl. fravær</div></div><div class="card"><div class="stat-label">Gns. rigtighed</div><div class="stat-value">${pct(cs.length?cs.reduce((a,b)=>a+b,0)/cs.length:NaN)}</div><div class="stat-foot">Registrerede prøver</div></div></div><div class="grid two"><section class="card"><div class="cardtop"><h2>Klassens udvikling</h2><span class="pill">Median pr. prøve</span></div>${allTests.length?lineChart(allTests.map(t=>({label:effectiveTestDate(t)||t.name,value:classMedian(t.id)})),'Klassemedian'):empty('Ingen prøver endnu','Opret en prøve for at komme i gang.')}</section><section class="card"><div class="cardtop"><h2>Seneste prøver</h2><button class="linkbtn" data-page="tests">Se alle →</button></div>${allTests.length?`<div class="tablewrap"><table><thead><tr><th>Prøve</th><th>Dato</th><th class="right">Registreret</th></tr></thead><tbody>${[...allTests].reverse().slice(0,6).map(t=>`<tr><td>${esc(t.name)}</td><td>${esc(dkDate(effectiveTestDate(t))||'—')}</td><td class="right">${registrationSummary(t)}</td></tr>`).join('')}</tbody></table></div>`:empty('Klar til første prøve','Du kan kopiere opgavetyper og karaktergrænser fra Alinea.','Opret prøve','new-test')}</section></div>`}
function lineChart(items,label){let data=items.filter(x=>Number.isFinite(x.value));if(!data.length)return `<p class="hint">Der er endnu ingen beregnede resultater.</p>`;let w=600,h=245,left=42,right=15,top=22,bottom=42,iw=w-left-right,ih=h-top-bottom;let x=i=>left+(items.length===1?iw/2:i*iw/(items.length-1)),y=v=>top+ih*(1-v/100);let points=items.map((d,i)=>Number.isFinite(d.value)?[x(i),y(d.value),d]:null);let segments=[],seg=[];points.forEach(p=>{if(p)seg.push(p);else if(seg.length){segments.push(seg);seg=[]}});if(seg.length)segments.push(seg);return `<div class="chartbox"><svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}"><g font-size="11" fill="#8793a7">${[0,25,50,75,100].map(v=>`<line x1="${left}" x2="${w-right}" y1="${y(v)}" y2="${y(v)}" stroke="#edf0f6"/><text x="${left-8}" y="${y(v)+4}" text-anchor="end">${v}</text>`).join('')}${items.map((d,i)=>`<text x="${x(i)}" y="${h-12}" text-anchor="middle">${esc(dkDate(d.label,true)||d.label)}</text>`).join('')}</g>${segments.map(s=>`<polyline fill="none" stroke="#5278d7" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" points="${s.map(p=>p[0]+','+p[1]).join(' ')}"/>`).join('')}${points.filter(Boolean).map(p=>`<circle cx="${p[0]}" cy="${p[1]}" r="5" fill="#5278d7"><title>${esc(dkDate(p[2].label))}: ${pct(p[2].value)}</title></circle>`).join('')}</svg></div>`}
function renderClasses(){return head('Klasser & skoleår','Hvert skoleår har selvstændige prøver og statistikker.',`<button class="btn" data-action="new-session">+ Ny klasse / skoleår</button>`)+`<div class="card">${db.sessions.length?`<div class="tablewrap"><table><thead><tr><th>Klasse</th><th>Skoleår</th><th>Elever</th><th>Prøver</th><th></th></tr></thead><tbody>${db.sessions.map(s=>`<tr><td><strong>${esc(s.name)}</strong></td><td>${esc(s.year)}</td><td>${db.students.filter(x=>x.sessionId===s.id).length}</td><td>${db.tests.filter(x=>x.sessionId===s.id).length}</td><td class="right"><button class="btn small soft" data-action="switch-session" data-id="${s.id}">Åbn</button> <button class="btn small outline" data-action="promote" data-id="${s.id}">Nyt skoleår ↗</button></td></tr>`).join('')}</tbody></table></div>`:empty('Ingen klasser endnu','Opret din første klasse.','Opret klasse','new-session')}</div><p class="footerhelp">Ved oprykning kopieres elevlisten til det nye skoleår. Gamle prøver og resultater bliver liggende i det tidligere skoleår.</p>`}
function renderStudents(){if(!session())return renderClasses();let ss=students();if(!ss.length)return head('Elever','Se den enkelte elevs udvikling.',`<button class="btn" data-action="add-students">+ Tilføj elever</button>`)+`<div class="card">${empty('Ingen elever endnu','Tilføj elever for at se deres resultater.','Tilføj elever','add-students')}</div>`;if(!ss.some(x=>x.id===selectedStudent))selectedStudent=ss[0].id;return head('Elevoversigt','Vælg en elev for at se alle prøver i skoleåret.',`<button class="btn" data-action="add-students">+ Tilføj elever</button>`)+`<section class="card student-full"><div class="field" style="max-width:360px"><label for="studentPicker">Elev</label><select id="studentPicker">${opts(ss,selectedStudent)}</select></div><div id="studentDetails">${studentDetails()}</div></section>`}
function studentDetails(){let s=studentBy(selectedStudent)||students()[0];if(!s)return empty('Vælg en elev','Ingen elever endnu.');selectedStudent=s.id;let rs=results().filter(r=>r.studentId===s.id),valid=rs.filter(r=>computed(r)),nums=valid.map(r=>computed(r).numericGrade).filter(Number.isFinite);let avg=nums.length?nums.reduce((a,b)=>a+b,0)/nums.length:NaN;let cats=new Map();valid.forEach(r=>{let t=testBy(r.testId);t.categories.forEach(c=>{let e=r.errors?.[c.id];if(e===undefined||e===null||e===''||!c.max)return;let key=alias(statisticalCategory(t,c)),o=cats.get(key)||{name:statisticalCategory(t,c),errors:0,max:0,tests:0};o.errors+=Number(e);o.max+=c.max;o.tests++;cats.set(key,o)})});let catRows=[...cats.values()].sort((a,b)=>b.errors/b.max-a.errors/a.max);return `<div class="cardtop"><h2>${esc(s.name)}</h2><span class="pill">${valid.length} gennemførte prøver</span></div><div class="student-kpis"><div class="subtlebox"><div class="hint">Karaktergennemsnit</div><div class="kpi">${Number.isFinite(avg)?fmt(avg):'—'}</div></div><div class="subtlebox"><div class="hint">Gns. rigtighed</div><div class="kpi">${pct(valid.length?valid.reduce((a,r)=>a+computed(r).percent,0)/valid.length:NaN)}</div></div></div><h3>Individuel retskrivningsprøveoversigt</h3><p class="hint">Søjler og kurver viser rigtighed. Det grå trappeområde viser klassens median for hver prøve.</p>${comboChart(s.id)}<div class="divider"></div><h3>Opgavetyper – samlet fejlprocent</h3>${catRows.length?`<div class="tablewrap"><table><thead><tr><th>Opgavetype</th><th>Fejl</th><th class="right">Fejlprocent</th></tr></thead><tbody>${catRows.map(c=>`<tr><td>${esc(c.name)}</td><td>${c.errors}/${c.max}</td><td class="right">${comparisonCell(c.errors/c.max*100, classCategoryErrorRate(c.name), false, true)}</td></tr>`).join('')}</tbody></table></div>`:'<p class="hint">Ingen data endnu.</p>'}<div class="divider"></div><h3>Prøvehistorik</h3><div class="tablewrap"><table><thead><tr><th>Prøve</th><th>Dato</th><th>Rigtighed</th><th>Karakter</th><th>Tidsforbrug</th></tr></thead><tbody>${rs.sort((a,b)=>(a.takenDate||effectiveTestDate(testBy(a.testId))).localeCompare(b.takenDate||effectiveTestDate(testBy(b.testId)))).map(r=>`<tr><td>${esc(testBy(r.testId)?.name||'—')}</td><td>${esc(dkDate(r.takenDate||effectiveTestDate(testBy(r.testId)))||'—')}</td><td>${r.status?esc(statusLabel(r.status)):comparisonCell(computed(r)?.percent,classTestAverage(r.testId,'percent'),true,false)}</td><td>${r.status?'—':comparisonCell(computed(r)?.numericGrade,classTestAverage(r.testId,'numericGrade'),false,false,computed(r)?.grade)}</td><td>${esc(historyTimeLabel(r,testBy(r.testId)))}</td></tr>`).join('')}</tbody></table></div>`}
function statisticalCategory(t,c){return kindOf(t)==='reading'?'Tekst '+(t.categories.indexOf(c)+1):c.name}
function comboChart(sid){let tt=tests().filter(t=>resultOf(sid,t.id));if(!tt.length)return '<p class="hint">Ingen prøver endnu.</p>';let categories=[...new Map(tt.flatMap(t=>t.categories.map(c=>[alias(statisticalCategory(t,c)),statisticalCategory(t,c)]))).entries()];let visible=categories.filter(([key])=>tt.some(t=>{let c=t.categories.find(c=>alias(statisticalCategory(t,c))===key),r=resultOf(sid,t.id);return c&&r&&!r.status&&r.errors?.[c.id]!==undefined}));let colors=visible.map(([key])=>categoryColor(key));let w=Math.max(860,tt.length*100),h=440,l=58,rt=65,top=25,bot=78,iw=w-l-rt,ih=h-top-bot,slot=iw/tt.length,x=i=>l+(i+.5)*slot,y=v=>top+ih*(1-Math.max(0,Math.min(100,v))/100),bw=Math.min(62,slot*.65);let med=tt.map(t=>classMedian(t.id));let area='',active=false;for(let i=0;i<med.length;i++){let v=med[i];if(!Number.isFinite(v)){if(active){area+=` L ${l+i*slot} ${y(0)} Z `;active=false}continue}let left=l+i*slot,right=left+slot;if(!active){area+=`M ${left} ${y(0)} L ${left} ${y(v)}`;active=true}else area+=` L ${left} ${y(v)}`;area+=` L ${right} ${y(v)}`;if(i===med.length-1||!Number.isFinite(med[i+1])){area+=` L ${right} ${y(0)} Z `;active=false}}let medianShape=`<path d="${area}" fill="#d3d3d3" fill-opacity=".42" stroke="#bcbcbc" stroke-width="1.6"/>`;let bars=tt.map((t,i)=>{let c=computed(resultOf(sid,t.id)||{});if(!c)return '';let topBar=y(c.percent);return `<rect x="${x(i)-bw/2}" y="${topBar}" width="${bw}" height="${y(0)-topBar}" rx="2" fill="#4386ee"><title>${esc(t.name)} · ${pct(c.percent)} rigtighed&#10;${esc(chartTimeTooltip(resultOf(sid,t.id),t))}</title></rect><text x="${x(i)}" y="${Math.min(y(0)-7,topBar+20)}" font-size="12" font-weight="700" text-anchor="middle" fill="white">${pct(c.percent)}</text>`}).join('');function curve(vals,color,categoryName){let segments=[],segment=[];vals.forEach((v,i)=>{if(Number.isFinite(v))segment.push({x:x(i),y:y(v),v,i});else if(segment.length){segments.push(segment);segment=[]}});if(segment.length)segments.push(segment);return segments.map(seg=>`<polyline points="${seg.map(p=>p.x+','+p.y).join(' ')}" fill="none" stroke="${color}" stroke-width="2.4" stroke-linejoin="round"/>${seg.map(p=>`<circle cx="${p.x}" cy="${p.y}" r="4.5" fill="${color}" stroke="white" stroke-width="1.5"><title>${esc(categoryName)}: ${pct(p.v)} · ${esc(dkDate(effectiveTestDate(tt[p.i]))||tt[p.i].name)}</title></circle>`).join('')}`).join('')};let lines=visible.map(([key],i)=>curve(tt.map(t=>{let c=t.categories.find(c=>alias(statisticalCategory(t,c))===key),r=resultOf(sid,t.id);if(!c||!r||r.status||!c.max||r.errors?.[c.id]===undefined)return null;return 100*(c.max-Number(r.errors[c.id]))/c.max}),colors[i],visible[i][1])).join('');let axes=[0,25,50,75,100].map(v=>`<line x1="${l}" x2="${w-rt}" y1="${y(v)}" y2="${y(v)}" stroke="#e4e8ef"/><text x="${l-9}" y="${y(v)+4}" text-anchor="end" font-size="12" fill="#657187">${v},00%</text><text x="${w-rt+7}" y="${y(v)+4}" font-size="12" fill="#657187">${v},00%</text>`).join('');let dates=tt.map((t,i)=>{let d=effectiveTestDate(t);let display=/^\d{4}-\d{2}-\d{2}$/.test(d)?d.slice(8,10)+'/'+d.slice(5,7)+'/'+d.slice(0,4):d||t.name;return `<text x="${x(i)}" y="${h-44}" text-anchor="middle" font-size="11" fill="#556176">${esc(display)}</text>`}).join('');return `<div class="student-chart-scroll"><svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Søjler for samlet rigtighed, kurver for rigtighed i opgavetyper og gråt trappeområde for klassemedian">${axes}${medianShape}${bars}${lines}${dates}<text x="${w/2}" y="${h-10}" text-anchor="middle" font-size="12" fill="#556176">Prøve</text></svg></div><div class="legend student-legend"><span><i class="dot" style="background:#4386ee"></i>Samlet rigtighed</span>${visible.map(([key,name],i)=>`<span><i class="dot" style="background:${colors[i]}"></i>${esc(name)}</span>`).join('')}<span><i class="dot" style="background:#c8c8c8"></i>Klassemedian (gråt område)</span></div>`}
function renderTests(){if(!session())return renderClasses();return head('Prøvebibliotek','Opret en prøve med valgfri opgavetyper og karaktergrænser.',`<button class="btn" data-action="new-test">+ Opret prøve</button>`)+`<div class="card">${tests().length?`<div class="tablewrap"><table><thead><tr><th>Prøve</th><th>Dato</th><th>Opgavetyper</th><th>Point</th><th>Registreret</th><th></th></tr></thead><tbody>${tests().map(t=>`<tr><td><strong>${esc(t.name)}</strong></td><td>${esc(dkDate(t.date)||'—')}</td><td>${t.categories.length}</td><td>${t.categories.every(c=>c.max>0)?t.categories.reduce((a,c)=>a+c.max,0):'<span class="pill">Afventer første elev</span>'}</td><td>${registrationSummary(t)}</td><td><button class="linkbtn" data-action="edit-test" data-id="${t.id}">Rediger</button></td></tr>`).join('')}</tbody></table></div>`:empty('Ingen prøver endnu','Du kan angive opgavetyper og karaktergrænser manuelt eller hente opgavetyper fra første resultat.','Opret første prøve','new-test')}</div>`}
function renderEntry(){if(!session())return renderClasses();let st=students(),tt=tests();if(!st.length||!tt.length)return head('Registrering','Registrér en elev ad gangen – eller kopier direkte fra Alinea.')+`<div class="card">${empty('Først skal du bruge en elevliste og en prøve',!st.length?'Tilføj elever i klassen.':'Opret den prøve, du vil registrere.',!st.length?'Tilføj elever':'Opret prøve',!st.length?'add-students':'new-test')}</div>`;if(!st.some(s=>s.id===selectedStudent))selectedStudent=st[0].id;if(!tt.some(t=>t.id===selectedTest))selectedTest=tt[tt.length-1].id;let t=testBy(selectedTest),isDraft=!t.categories.length||t.categories.some(c=>!c.max),idx=st.findIndex(s=>s.id===selectedStudent),r=resultOf(selectedStudent,selectedTest),c=r?computed(r):null;return head('Registrering','Indsæt resultatet fra Alinea, eller indtast antallet af fejl manuelt.',`<span class="pill good">${results().filter(r=>r.testId===selectedTest).length} af ${st.length} registreret</span>`)+`<div class="grid entry-layout"><div class="card entry-form"><div class="field"><label>Prøve</label><select id="entryTest">${opts(tt,selectedTest,t=>`${t.name} · ${t.date||'uden dato'}`)}</select></div><div class="field"><label>Elev</label><div class="navstudent"><button class="btn icon outline" id="prevStudent" ${idx===0?'disabled':''} title="Forrige elev">‹</button><select id="entryStudent">${opts(st,selectedStudent)}</select><button class="btn icon outline" id="nextStudent" ${idx===st.length-1?'disabled':''} title="Næste elev">›</button></div><div class="hint right">Elev ${idx+1} af ${st.length}</div></div><div class="formgrid" style="grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;margin-bottom:12px"><div class="field"><label>Registrering</label><select id="entryStatus"><option value="">Gennemført prøve</option><option value="FRAVÆR" ${isAbsentStatus(r?.status)?'selected':''}>Fraværende – mangler prøven</option><option value="TEKNISK_FEJL" ${r?.status==='TEKNISK_FEJL'?'selected':''}>Teknisk fejl – resultat gået tabt</option></select></div><div class="field"><label>Elevens prøvedato</label><input type="date" id="entryTakenDate" value="${esc(r?.takenDate||t.date||today())}"><div class="hint">Kun hvis prøven tages en anden dag</div></div></div><div class="tabs"><button class="${entryMode==='paste'?'active':''}" data-mode="paste">Indsæt fra Alinea</button><button class="${entryMode==='manual'?'active':''}" data-mode="manual">Manuel indtastning</button></div><div id="pasteSection" ${entryMode==='manual'?'hidden':''}><div class="field"><label>Kopier opgavetyper og resultater fra Alinea</label><textarea id="resultPaste" placeholder="Fx: Indsætningsdiktat&#10;28/44&#10;Komma&#10;3/5"></textarea></div>${isDraft?'<button class="btn" id="confirmFirstImport">Hent og godkend prøveopsætning</button>':''}<div id="parseFeedback" class="hint" style="margin-top:10px"></div></div><div id="manualSection" ${entryMode==='paste'?'hidden':''}><p class="hint">Indtast fejl i de opgavetyper, der indgår i prøven.</p></div><div class="divider"></div>${isDraft?'<div class="notice">Indsæt første elevs resultat ovenfor, og godkend pointfordelingen. Du kan dog registrere fravær eller teknisk fejl allerede nu.</div><div class="actions"><button class="btn" id="saveDraftStatus">Gem fravær / teknisk fejl</button></div>':'<div id="entryInputs">'+entryInputs(t,r)+'</div><div id="entryPreview"></div><div class="actions">'}${idx<st.length-1?'<button class="btn" id="saveNext">Gem og næste elev →</button><button class="btn outline" id="saveEntry">Gem resultat</button>':'<button class="btn" id="saveEntry">Gem resultat</button>'}${r?'<button class="btn danger" id="deleteEntry">Slet registrering</button>':''}</div></div><div class="card"><div class="cardtop"><h2>Prøveoverblik</h2><span class="pill">${t.categories.reduce((a,c)=>a+c.max,0)} point</span></div><p class="hint">${esc(t.name)} · ${esc(dkDate(t.date)||'Ingen dato')}</p><div class="divider"></div>${t.categories.map(cat=>`<div class="row between" style="padding:8px 0"><span>${esc(cat.name)}</span><span class="tag">${cat.max} point</span></div>`).join('')}<div class="divider"></div><h3>Registreringsstatus</h3>${st.map(s=>`<div class="row between" style="padding:6px 0"><span class="mini">${esc(s.name)}</span><span class="tag">${resultOf(s.id,t.id)?.status?esc(statusLabel(resultOf(s.id,t.id).status)):resultOf(s.id,t.id)?'✓ Registreret':'Afventer'}</span></div>`).join('')}</div></div>`}
function entryInputs(t,r){return `<div class="subtlebox"><div class="row between"><strong>Antal fejl</strong><span class="hint">Maks. pr. opgavetype</span></div>${t.categories.map(cat=>`<div class="resultrow"><div>${esc(cat.name)}</div><input type="number" min="0" max="${cat.max}" step="1" inputmode="numeric" data-cat="${cat.id}" value="${r?.errors?.[cat.id]??''}" placeholder="—"><small class="right">/ ${cat.max}</small></div>`).join('')}</div>`}
function parsePairs(text){let rows=String(text||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean),out=[];for(let i=0;i<rows.length;i++){let same=rows[i].match(/^(.+?)\s+(\d+)\s*\/\s*(\d+)$/);if(same){out.push({name:same[1],correct:+same[2],max:+same[3]});continue}let n=rows[i+1]?.match(/^(\d+)\s*\/\s*(\d+)$/);if(n){out.push({name:rows[i],correct:+n[1],max:+n[2]});i++}}return out}
function norm(s){return String(s||'').toLocaleLowerCase('da').normalize('NFKD').replace(/[^a-z0-9æøå]/g,'').replace(/retteksten|retentekst/g,'rettekst')}
function alias(s){let n=norm(s);return n==='rettekst'?'rettekst':n}
function parseGrades(raw){let rows=String(raw||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean),out=[];for(let row of rows){let m=row.match(/^\s*(\d+)\s*(?:[-–—]\s*(\d+))?\s+(-3|00|02|4|7|10|12)\s*$/);if(m)out.push({min:+m[1],max:m[2]?+m[2]:+m[1],grade:m[3]})}return out.sort((a,b)=>a.min-b.min)}
function validateGrades(g,max){if(!g.length)return 'Indsæt karaktergrænserne for prøven.';let expected=0;for(let x of g){if(x.min!==expected||x.max<x.min)return `Karaktergrænserne har et hul eller overlap omkring ${expected} point.`;expected=x.max+1}if(expected!==max+1)return `Karaktergrænserne skal dække 0–${max} point (dækker nu 0–${expected-1}).`;return ''}
function renderBackup(){return head('Sikkerhedskopi','Eksportér dine data regelmæssigt – især inden du skifter computer.')+`<div class="grid two"><div class="card"><h2>Download sikkerhedskopi</h2><p class="hint">Gemmer alle klasser, elever, prøver, karaktergrænser, registreringer og vedhæftet prøvemateriale i én JSON-fil.</p><button class="btn" id="exportBackup">↓ Download JSON</button></div><div class="card"><h2>Gendan sikkerhedskopi</h2><p class="hint">Indlæs en tidligere eksport. Dette erstatter alle nuværende data i denne browser.</p><input type="file" accept=".json,application/json" id="importBackup"></div></div><div class="notice"><strong>Vigtigt om elevdata:</strong> GitHub Pages er en offentlig hjemmeside. Denne version sender ikke elevdata til GitHub; oplysningerne gemmes lokalt i browseren. Brug kun identificerbare elevoplysninger, hvis det er godkendt efter skolens regler. Lokal browserlagring er ikke en sikker, synkroniseret skoleløsning.</div>`}
function bind(){document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>{if(!canLeave())return;page=b.dataset.page;render()});document.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>action(b.dataset.action,b.dataset.id));if(page==='entry')bindEntry();if(page==='students'){let picker=$('#studentPicker');if(picker)picker.onchange=e=>{selectedStudent=e.target.value;$('#studentDetails').innerHTML=studentDetails()}}if(page==='backup')bindBackup()}
function canLeave(){if(dirty&&!confirm('Der er ændringer, som ikke er gemt. Vil du fortsætte uden at gemme?'))return false;dirty=false;return true}
function action(a,id){if(a==='new-session')return newSession();if(a==='switch-session'){if(!canLeave())return;selectedSession=id;selectedStudent='';selectedTest='';page='overview';render();return}if(a==='promote')return promote(id);if(a==='add-students')return addStudents();if(a==='new-test')return testEditor();if(a==='edit-test')return testEditor(id);}
function modal(title,html,onSave,saveLabel='Gem'){let old=$('#modal');if(old)old.remove();let wrap=document.createElement('div');wrap.id='modal';wrap.style='position:fixed;inset:0;background:#13213a90;display:grid;place-items:center;padding:16px;z-index:20;overflow:auto';wrap.innerHTML=`<section class="card narrow" style="width:min(100%,760px);max-height:92vh;overflow:auto;box-shadow:0 24px 100px #09142d50"><div class="cardtop"><h2>${title}</h2><button class="btn outline small" id="closeModal">Luk ✕</button></div>${html}<div class="actions"><button class="btn" id="modalSave">${saveLabel}</button><button class="btn outline" id="modalCancel">Annuller</button></div></section>`;document.body.appendChild(wrap);$('#closeModal').onclick=$('#modalCancel').onclick=()=>wrap.remove();$('#modalSave').onclick=onSave;wrap.onclick=e=>{if(e.target===wrap)wrap.remove()};}
function newSession(){modal('Ny klasse / skoleår',`<div class="formgrid"><div class="field"><label>Klasse</label><input id="newClass" placeholder="Fx: 7.B"></div><div class="field"><label>Skoleår</label><input id="newYear" placeholder="Fx: 2026/27" value="2026/27"></div></div><p class="hint">Klassen får sine egne prøver og sin egen statistik.</p>`,()=>{let name=$('#newClass').value.trim(),year=$('#newYear').value.trim();if(!name||!year)return alert('Udfyld både klasse og skoleår.');let s={id:uid(),name,year};db.sessions.push(s);selectedSession=s.id;selectedStudent='';selectedTest='';if(!save())return;$('#modal').remove();page='classes';render();toast('Klassen er oprettet')})}
function promote(id){let old=db.sessions.find(s=>s.id===id);if(!old)return;let m=old.year.match(/(\d{4})\s*\/\s*(\d{2,4})/),next=m?`${+m[1]+1}/${String(+m[1]+2).slice(-2)}`:'';let suggested=old.name.replace(/^(\d+)/,n=>String(+n+1));modal('Opret næste skoleår',`<p class="hint">Elevlisten kopieres. Prøver, registreringer og statistik starter forfra i det nye skoleår.</p><div class="formgrid"><div class="field"><label>Nyt klassenavn</label><input id="promoteClass" value="${esc(suggested)}"></div><div class="field"><label>Nyt skoleår</label><input id="promoteYear" value="${esc(next)}"></div></div>`,()=>{let name=$('#promoteClass').value.trim(),year=$('#promoteYear').value.trim();if(!name||!year)return alert('Udfyld klasse og skoleår.');let s={id:uid(),name,year,previousId:old.id};db.sessions.push(s);db.students.filter(x=>x.sessionId===old.id).forEach(x=>db.students.push({id:uid(),name:x.name,sessionId:s.id,previousStudentId:x.id}));selectedSession=s.id;selectedStudent='';selectedTest='';if(!save())return;$('#modal').remove();render();toast('Nyt skoleår oprettet – tidligere resultater er bevaret')})}
function addStudents(){if(!session())return newSession();modal('Tilføj elever',`<p class="hint">Indsæt én elev pr. linje. Eksisterende navne springes over.</p><div class="field"><label>Elevliste</label><textarea id="names" rows="11" placeholder="Fx: Elev 1&#10;Elev 2&#10;Elev 3"></textarea></div>`,()=>{let names=$('#names').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean),existing=new Set(students().map(x=>x.name.toLocaleLowerCase('da'))),added=0;for(let name of names){if(!existing.has(name.toLocaleLowerCase('da'))){db.students.push({id:uid(),sessionId:selectedSession,name});existing.add(name.toLocaleLowerCase('da'));added++}}if(!names.length)return alert('Indsæt mindst ét navn.');if(!save())return;$('#modal').remove();render();toast(`${added} elever tilføjet`)})}
function testEditor(id){if(!session())return newSession();let t=testBy(id),existing=!!t,ready=!!t?.categories?.length&&t.categories.every(c=>c.max>0);let rawCats=t?.categories.map(c=>ready?`${c.name} 0/${c.max}`:c.name).join('\n')||'',rawGrades=t?.grades.map(g=>`${g.min}${g.max!==g.min?' - '+g.max:''}\t${g.grade}`).join('\n')||'';modal(existing?'Rediger prøve':'Opret prøve',`<div class="formgrid"><div class="field"><label>Prøvens navn</label><input id="testName" value="${esc(t?.name||'')}" placeholder="Fx: Tandpasta og tandbørster"></div><div class="field"><label>Dato</label><input id="testDate" type="date" value="${esc(t?.date||today())}"></div></div><div class="field"><label>Opgavetyper (valgfrit)</label><textarea id="testCats" rows="7" placeholder="Fx: Indsætningsdiktat&#10;Komma&#10;Fra nutid til datid">${esc(rawCats)}</textarea><div class="hint">Du kan angive opgavetyper her eller lade feltet stå tomt. Ved første elevs resultat forsøger Prøvetracker automatisk at hente opgavetyper og pointfordeling fra det indsatte resultat. Du kan også angive dem manuelt, fx med 28/44 efter opgavetypens navn.</div></div><div class="field"><label>Karaktergrænser</label><textarea id="testGrades" rows="7" placeholder="Fx: 0    -3&#10;1 - 22    00&#10;23 - 38    02">${esc(rawGrades)}</textarea><div class="hint">Kan udfyldes nu eller senere, men skal være klar inden første resultat gemmes.</div></div>`,()=>{let name=$('#testName').value.trim(),date=$('#testDate').value,raw=$('#testCats').value,parsed=parsePairs(raw),names=parsed.length?parsed.map(c=>c.name):raw.split(/\r?\n/).map(x=>x.trim()).filter(Boolean),g=parseGrades($('#testGrades').value);if(!name)return alert('Angiv prøvens navn.');if(new Set(names.map(norm)).size!==names.length)return alert('Der er gentagne opgavetyper.');if($('#testGrades').value.trim()&&!g.length)return alert('Karaktergrænserne blev ikke genkendt.');let cats=names.map((name,i)=>({name,max:parsed.length?parsed[i].max:0})),max=cats.reduce((a,c)=>a+c.max,0);if(max&&g.length){let err=validateGrades(g,max);if(err)return alert(err)}if(existing&&db.results.some(r=>r.testId===id)&&(!ready||!max||max!==t.categories.reduce((a,c)=>a+c.max,0)))return alert('En prøve med registrerede resultater kan ikke ændres til en ufuldstændig pointfordeling.');let prior=t?.categories||[],categories=cats.map(c=>({id:prior.find(p=>alias(p.name)===alias(c.name))?.id||uid(),name:c.name,max:c.max}));if(existing&&db.results.some(r=>r.testId===id)&& (categories.length!==prior.length||categories.some(c=>!prior.some(p=>p.id===c.id&&p.max===c.max))||JSON.stringify(g)!==JSON.stringify(t.grades||[])))return alert("Prøven har elevresultater. Ret pointfordelingen i prøvebiblioteket til fremtidig brug.");if(existing)Object.assign(t,{name,date,categories,grades:g});else{t={id:uid(),sessionId:selectedSession,name,date,categories,grades:g};db.tests.push(t)}selectedTest=t.id;if(!save())return;$('#modal').remove();page='tests';render();toast(max?'Prøven er gemt':'Prøven er oprettet – pointfordeling afventer første elev')},existing?'Gem ændringer':'Opret prøve')}
function confirmFirstImport(){let t=testBy(selectedTest),raw=$('#resultPaste').value,pairs=parsePairs(raw);if(!pairs.length)return alert('Ingen opgavetyper med point blev genkendt.');let expected=t.categories.map(c=>alias(c.name)),found=pairs.map(c=>alias(c.name));if(new Set(found).size!==found.length)return alert('Samme opgavetype forekommer flere gange.');let missing=expected.filter(n=>!found.includes(n)),extra=found.filter(n=>!expected.includes(n));if(expected.length&&(missing.length||extra.length))return alert('Opgavetyperne passer ikke med prøveopsætningen. Mangler: '+(missing.join(', ')||'ingen')+'. Ukendte: '+(extra.join(', ')||'ingen')+'. Rediger eventuelt prøven først.');if(pairs.some(x=>x.max<=0||x.correct>x.max))return alert('Kontrollér pointene i det indsatte resultat.');let max=pairs.reduce((sum,c)=>sum+c.max,0),err=validateGrades(t.grades||[],max);if(err)return alert(err+' Gå til Prøver → Rediger, og indsæt karaktergrænserne.');let lines=pairs.map(c=>`${c.name}: ${c.max} point`).join('\n');if(!confirm('Bekræft pointfordelingen for '+t.name+':\n\n'+lines+'\n\nI alt: '+max+' point.\n\nEr det korrekt?'))return;if(!t.categories.length){t.categories=pairs.map(c=>({id:uid(),name:c.name,max:c.max}))}else{for(let cat of t.categories){let found=pairs.find(c=>alias(c.name)===alias(cat.name));cat.max=found.max}}pendingImport=raw;if(!save())return;dirty=false;render();let paste=$('#resultPaste');if(paste){paste.value=pendingImport;interpretPastedResult()}pendingImport='';toast('Pointfordelingen er gemt. Kontrollér elevens resultat og gem.')}
function interpretPastedResult(){let t=testBy(selectedTest),pairs=parsePairs($('#resultPaste').value);if(pairs.length){document.querySelectorAll('[data-cat]').forEach(input=>input.value='');$('#resultPaste').dataset.complete='0';}if(!pairs.length)return $('#parseFeedback').innerHTML='<span class="warning-text">Ingen resultater genkendt. Kontrollér den kopierede tekst.</span>';let matched=new Set,issues=[];for(let p of pairs){let cat=t.categories.find(c=>alias(c.name)===alias(p.name));if(!cat){issues.push('Ukendt opgavetype: '+p.name);continue}if(matched.has(cat.id)){issues.push('Dublet: '+p.name);continue}if(cat.max!==p.max){issues.push(`Point stemmer ikke for ${p.name}: Alinea ${p.max}, prøve ${cat.max}`);continue}if(p.correct>p.max){issues.push('Ugyldigt pointtal for '+p.name);continue}let input=document.querySelector(`[data-cat="${cat.id}"]`);if(input)input.value=String(p.max-p.correct);matched.add(cat.id)}let missing=t.categories.filter(c=>!matched.has(c.id));if(missing.length)issues.push('Mangler: '+missing.map(c=>c.name).join(', '));$('#resultPaste').dataset.complete=issues.length?'0':'1';$('#parseFeedback').innerHTML=`<span class="${issues.length?'warning-text':''}">${matched.size} af ${t.categories.length} opgavetyper genkendt.${issues.length?'<br>'+issues.map(esc).join('<br>'):' Klar til kontrol og gemning.'}</span>`;dirty=true;previewEntry()}
function bindEntry(){let st=students(),tt=tests();if(!st.length||!tt.length)return;let t0=testBy(selectedTest);if(t0&&(!t0.categories.length||t0.categories.some(c=>!c.max))){document.querySelector('#confirmFirstImport').onclick=confirmFirstImport;$('#entryStatus').onchange=updateEntryStatus;$('#saveDraftStatus').onclick=()=>{let status=$('#entryStatus').value;if(!status)return alert('Vælg Fraværende eller Teknisk fejl.');let record={status,errors:{},blanks:{},duration:'',takenDate:$('#entryTakenDate').value||testBy(selectedTest).date};let old=resultOf(selectedStudent,selectedTest);if(old)Object.assign(old,record);else db.results.push({id:uid(),sessionId:selectedSession,studentId:selectedStudent,testId:selectedTest,...record});if(save()){dirty=false;toast(statusLabel(status)+' registreret');render()}};$('#entryStudent').onchange=e=>{selectedStudent=e.target.value;render()};$('#entryTest').onchange=e=>{selectedTest=e.target.value;render()};$('#prevStudent').onclick=()=>moveStudent(-1);$('#nextStudent').onclick=()=>moveStudent(1);return;}$('#entryStudent').onchange=e=>{if(!canLeave()){e.target.value=selectedStudent;return}selectedStudent=e.target.value;render()};$('#entryTest').onchange=e=>{if(!canLeave()){e.target.value=selectedTest;return}selectedTest=e.target.value;render()};$('#prevStudent').onclick=()=>moveStudent(-1);$('#nextStudent').onclick=()=>moveStudent(1);document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{entryMode=b.dataset.mode;document.querySelectorAll('[data-mode]').forEach(x=>x.classList.toggle('active',x===b));$('#pasteSection').hidden=entryMode!=='paste';$('#manualSection').hidden=entryMode!=='manual';updateEntryStatus()});document.querySelectorAll('[data-cat]').forEach(x=>x.oninput=()=>{dirty=true;previewEntry()});$('#entryStatus').onchange=()=>{dirty=true;updateEntryStatus();previewEntry()};$('#resultPaste').oninput=()=>{dirty=true;interpretPastedResult()};$('#resultPaste').addEventListener('paste',()=>setTimeout(interpretPastedResult,0));$('#entryTakenDate').onchange=()=>{dirty=true};$('#saveEntry').onclick=()=>saveEntry(false);if($('#saveNext'))$('#saveNext').onclick=()=>saveEntry(true);if($('#deleteEntry'))$('#deleteEntry').onclick=()=>{if(confirm('Slet denne registrering?')){db.results=db.results.filter(r=>!(r.sessionId===selectedSession&&r.studentId===selectedStudent&&r.testId===selectedTest));save();dirty=false;render();toast('Registreringen er slettet')}};updateEntryStatus();previewEntry()}
function updateEntryStatus(){let absent=!!$('#entryStatus')?.value;let paste=$('#pasteSection'),manual=$('#manualSection'),tabs=document.querySelector('.tabs'),inputs=$('#entryInputs'),date=$('#entryTakenDate');if(paste)paste.hidden=absent||entryMode!=='paste';if(manual)manual.hidden=absent||entryMode!=='manual';if(tabs)tabs.hidden=absent;if(inputs)inputs.hidden=absent;if(date)date.disabled=absent;}
function moveStudent(delta){if(!canLeave())return;let st=students(),idx=st.findIndex(s=>s.id===selectedStudent),next=st[idx+delta];if(next){selectedStudent=next.id;render()}}
function readEntry(){let t=testBy(selectedTest),errors={},status=$('#entryStatus').value;for(let cat of t.categories){let val=document.querySelector(`[data-cat="${cat.id}"]`).value.trim();if(!status){if(val==='')return {error:'Udfyld alle opgavetyper, eller vælg en fraværsstatus.'};let n=Number(val);if(!Number.isInteger(n)||n<0||n>cat.max)return {error:`Kontrollér antal fejl i ${cat.name} (0–${cat.max}).`};errors[cat.id]=n}}return {errors,status,takenDate:$('#entryTakenDate').value||testBy(selectedTest).date}}
function previewEntry(){let out=$('#entryPreview'),r=readEntry();if(r.error){out.innerHTML='<p class="hint">Udfyld felterne for at se karakter og rigtighed.</p>';return}if(r.status){out.innerHTML=`<div class="subtlebox">Status: <strong>${esc(statusLabel(r.status))}</strong> · Indgår ikke i statistikken.</div>`;return}let t=testBy(selectedTest),max=t.categories.reduce((a,c)=>a+c.max,0),errors=Object.values(r.errors).reduce((a,b)=>a+b,0),correct=max-errors;out.innerHTML=`<div class="subtlebox"><div class="row between"><div><div class="hint">Rigtighed</div><div class="kpi">${pct(correct/max*100)}</div></div><div><div class="hint">Point</div><strong>${correct}/${max}</strong></div><div><div class="hint">Karakter</div><div class="kpi">${grade(t,correct)??'—'}</div></div></div></div>`}
function saveEntry(next){if($('#resultPaste')?.value.trim()&&$('#resultPaste').dataset.complete==='0'&&!$('#entryStatus').value)return alert('Det indsatte Alinea-resultat er ikke komplet. Ret indtastningen, eller tøm Alinea-feltet og udfyld alle felter manuelt.');let r=readEntry();if(r.error)return alert(r.error);let old=resultOf(selectedStudent,selectedTest);if(old){Object.assign(old,r);if(r.status){old.errors={};old.blanks={};old.duration=''}}else {commitDeferredTest();db.results.push({id:uid(),sessionId:selectedSession,studentId:selectedStudent,testId:selectedTest,...r})};if(!save())return;dirty=false;toast(r.status?statusLabel(r.status)+' registreret':old?'Elevens resultat er opdateret':'Resultatet er gemt');if(next){let st=students(),idx=st.findIndex(s=>s.id===selectedStudent);if(st[idx+1])selectedStudent=st[idx+1].id}render();if(next){let target=document.querySelector('#resultPaste')||document.querySelector('#entryStudent');if(target){target.scrollIntoView({behavior:'instant',block:'start'});if(target.id==='resultPaste')target.focus({preventScroll:true})}}}
function bindBackup(){$('#exportBackup').onclick=()=>{let blob=new Blob([JSON.stringify({...db,exportedAt:new Date().toISOString()},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='retskrivningstracker-backup-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Sikkerhedskopi downloadet')};$('#importBackup').onchange=async e=>{let f=e.target.files?.[0];if(!f)return;try{let x=JSON.parse(await f.text());if(!x||!['sessions','students','tests','results'].every(k=>Array.isArray(x[k])))throw Error('Ukendt filformat');if(!confirm('Erstat ALLE data i denne browser med sikkerhedskopien?'))return;db={version:1,sessions:x.sessions,students:x.students,tests:x.tests,results:x.results};selectedSession=db.sessions[0]?.id||'';selectedStudent='';selectedTest='';save();render();toast('Sikkerhedskopien er gendannet')}catch(err){alert('Filen kunne ikke indlæses: '+err.message)}}}

// Prøvetracker: fælles elevdata, men adskilte prøvetyper og statistikker.
let activeKind='spelling';
const kindOf=t=>t?.kind==='reading'?'reading':'spelling';
const allTests=tests;
tests=function(){return allTests().filter(t=>kindOf(t)===activeKind)};
const allResults=results;
results=function(){return allResults().filter(r=>kindOf(testBy(r.testId))===activeKind)};
const originalRender=render;
render=function(){
  if(selectedTest&&!tests().some(t=>t.id===selectedTest))selectedTest='';
  originalRender();
  const root=$('#view');
  if(!session())return;
  const selector=document.createElement('div');
  selector.className='kind-selector';
  selector.innerHTML=`<button type="button" data-kind="spelling" class="${activeKind==='spelling'?'chosen':''}">✎ Retskrivning</button><button type="button" data-kind="reading" class="${activeKind==='reading'?'chosen':''}">▤ Læsning</button>`;
  root.prepend(selector);
  selector.querySelectorAll('button').forEach(b=>b.onclick=()=>{
    if(!canLeave())return;
    activeKind=b.dataset.kind;selectedTest='';render();
  });
};
const originalTestEditor=testEditor;
testEditor=function(id){
  if(activeKind==='spelling')return originalTestEditor(id);
  let t=id?testBy(id):null;
  modal(t?'Rediger læseprøve':'Opret læseprøve',`
    <div class="field"><label>Prøvens navn</label><input id="readingName" value="${esc(t?.name||'')}" placeholder="Fx: Prøve 1 – 7. klasse"></div>
    <div class="field"><label>Prøvedato</label><input id="readingDate" type="date" value="${esc(t?.date||today())}"></div>
    <div class="field"><label>Karaktergrænser (valgfrit indtil resultater registreres)</label>
    <textarea id="readingGrades" rows="7" placeholder="Fx: 0 - 10    00&#10;11 - 20    02">${esc((t?.grades||[]).map(g=>`${g.min} - ${g.max}    ${g.grade}`).join('\n'))}</textarea></div>
    <p class="hint">Tekst 1, Tekst 2 osv. samt pointtal hentes automatisk fra den første elevs Alinea-resultat. Ingen faste pointtal.</p>`,()=>{
      let name=$('#readingName').value.trim(),date=$('#readingDate').value,g=parseGrades($('#readingGrades').value);
      if(!name)return alert('Angiv prøvens navn.');
      if($('#readingGrades').value.trim()&&!g.length)return alert('Karaktergrænserne blev ikke genkendt.');
      if(t){Object.assign(t,{name,date,grades:g,kind:'reading'})}
      else {t={id:uid(),sessionId:selectedSession,name,date,kind:'reading',categories:[],grades:g};db.tests.push(t)}
      selectedTest=t.id;if(!save())return;$('#modal').remove();page='entry';render();toast(old?'Elevens resultat er opdateret':'Læseprøven er gemt');
  },t?'Gem ændringer':'Opret læseprøve');
};
const originalRenderEntry=renderEntry;
renderEntry=function(){
  if(activeKind!=='reading')return originalRenderEntry();
  if(!session())return renderClasses();
  let ss=students(),tt=tests();
  if(!ss.length||!tt.length)return head('Registrering · læsning','Opret elever og en læseprøve først.')+`<div class="card">${empty('Klar til at komme i gang','Opret elever og en læseprøve.',!ss.length?'Tilføj elever':'Opret læseprøve',!ss.length?'add-students':'new-test')}</div>`;
  if(!ss.some(x=>x.id===selectedStudent))selectedStudent=ss[0].id;
  if(!tt.some(x=>x.id===selectedTest))selectedTest=tt[tt.length-1].id;
  let t=testBy(selectedTest),idx=ss.findIndex(x=>x.id===selectedStudent),r=resultOf(selectedStudent,selectedTest);
  let cats=t.categories||[];
  return head('Registrering · læsning','Kopiér elevens resultatoversigt fra Alinea, kontrollér og gem.',`<span class="pill">${results().filter(x=>x.testId===t.id).length} af ${ss.length} registreret</span>`)+`
  <div class="grid entry-layout"><section class="card entry-form">
    <div class="field"><label>Prøve</label><select id="readingTest">${opts(tt,t.id)}</select></div>
    <div class="field"><label>Elev</label><div class="navstudent"><button class="btn outline" id="readingPrev" ${idx===0?'disabled':''}>‹</button><select id="readingStudent">${opts(ss,selectedStudent)}</select><button class="btn outline" id="readingNext" ${idx===ss.length-1?'disabled':''}>›</button></div><div class="hint right">Elev ${idx+1} af ${ss.length}</div></div>
    <div class="formgrid"><div class="field"><label>Registrering</label><select id="readingStatus"><option value="">Gennemført</option><option value="FRAVÆR" ${isAbsentStatus(r?.status)?'selected':''}>Fraværende – mangler prøven</option><option value="TEKNISK_FEJL" ${r?.status==='TEKNISK_FEJL'?'selected':''}>Teknisk fejl – resultat gået tabt</option></select></div>
    <div class="field"><label>Elevens prøvedato</label><input type="date" id="readingDateTaken" value="${esc(r?.takenDate||t.date||today())}"></div>
    <div class="field"><label>Tidsforbrug (mm:ss)</label><input id="readingDuration" placeholder="Fx: 26:37" value="${esc(r?.duration||'')}"></div></div>
    <div class="field"><label>Indsæt resultat fra Alinea</label><textarea id="readingPaste" rows="8" placeholder="Fx: Unge bruger mobil på cyklen (artikel)    0/10    9/10&#10;Djævelens tre guldhår (eventyr)    0/10    10/10"></textarea>
    <div class="hint">Første pointbrøk = blanke svar, anden = rigtige svar. Rækkefølgen bestemmer Tekst 1, Tekst 2 osv. Titler og genrer bruges ikke til sammenligning.</div></div>
    ${r?`<div class="notice">Du redigerer en eksisterende registrering. Indsæt et nyt, komplet Alinea-resultat, eller ret tallene nedenfor. Først når du gemmer, erstattes elevens tidligere resultat.</div>`:''}<div id="readingFeedback" class="hint"></div>
    <div id="readingRows">${cats.map((c,i)=>readingRow(c,i,r,readingDisplayTitle(t,i,r))).join('')}</div>
    ${r&&!r.status&&cats.some(c=>r.errors?.[c.id]===undefined)?'<p class="hint warning-text">Denne ældre registrering mangler resultater for en eller flere tekster. Indsæt det komplette resultat fra Alinea, og gem igen.</p>':''}<div id="readingPreview"></div>
    <div class="actions">${idx<ss.length-1?'<button class="btn" id="readingSaveNext">Gem og næste elev →</button><button class="btn outline" id="readingSave">Gem resultat</button>':'<button class="btn" id="readingSave">Gem resultat</button>'}${r?'<button class="btn danger" id="readingDelete">Slet registrering</button>':''}</div>
  </section><aside class="card entry-overview"><div class="cardtop"><h2>Prøveoverblik</h2><span class="pill">${cats.reduce((sum,c)=>sum+(c.max||0),0)} point</span></div><p class="hint">${esc(t.name)} · ${esc(dkDate(t.date)||'Ingen dato')}</p><div class="divider"></div>${cats.length?cats.map((c,i)=>`<div class="row between" style="padding:8px 0"><span>Tekst ${i+1}</span><span class="tag">${c.max} point</span></div>`).join(''):'<p class="hint">Tekster og point fastlægges ved første gennemførte prøve.</p>'}<div class="divider"></div><h3>Registreringsstatus</h3>${ss.map(student=>{let entry=resultOf(student.id,t.id);return `<div class="row between" style="padding:6px 0"><span class="mini">${esc(student.name)}</span><span class="tag">${entry?.status?esc(statusLabel(entry.status)):entry?'✓ Registreret':'Afventer'}</span></div>`}).join('')}</aside></div>`;
};
// Display-only reading titles: latest library metadata can correct earlier
// registrations without changing category IDs, points, grades or chart series.
function libraryForReadingTest(t){
 if(!t||kindOf(t)!=='reading')return null;
 const all=db.libraryTests||[];
 if(t.libraryId){const exact=all.find(l=>l.id===t.libraryId&&l.kind==='reading');if(exact)return exact;}
 // Only infer a link when the name uniquely identifies a reading template.
 // Never use a different class's template merely because its title is similar.
 const same=all.filter(l=>l.kind==='reading'&&norm(l.name)===norm(t.name));
 return same.length===1?same[0]:null;
}
function readingDisplayTitle(t,i,r){
 const library=libraryForReadingTest(t);
 const latest=library?libraryLatest(library):null;
 const latestCat=latest?.categories?.[i];
 const savedCat=t?.categories?.[i];
 // Never overlay metadata from a differently structured test.
 const matching=latestCat&&savedCat&&Number(latestCat.max)===Number(savedCat.max);
 const title=matching?String(latestCat.name||'').trim():'';
 const isGeneric=x=>/^tekst\s*\d+$/i.test(String(x||'').trim());
 if(title&&!isGeneric(title))return title;
 const recorded=String(r?.textTitles?.[i]||'').trim();
 if(recorded&&!isGeneric(recorded))return recorded;
 const original=String(savedCat?.name||'').trim();
 return original&&!isGeneric(original)?original:'';
}
function readingRow(c,i,r,title){
  let max=c.max||0,blank=r?.blanks?.[c.id]??'',right=r&&!r.status&&r.errors?.[c.id]!==undefined?max-r.errors[c.id]:'';
  return `<div class="reading-input-row"><strong>Tekst ${i+1}${title?` – ${esc(title)}`:""}</strong><label>Blanke <input type="number" min="0" max="${max}" data-blank="${c.id}" value="${blank}"></label><label>Rigtige <input type="number" min="0" max="${max}" data-right="${c.id}" value="${right}"></label><span>af ${max}</span></div>`;
}
function parseReading(raw){
  const clean=String(raw||'').replace(/\r/g,'').replace(/\*\*/g,'')
    .replace(/<br\s*\/?>/gi,'\n').replace(/\|/g,' ');
  const duration=(clean.match(/\b(\d{1,2}:\d{2}:\d{2}|\d{1,2}:\d{2})\b/)||[])[1]||'';
  const rows=[],issues=[];
  // Each numbered heading begins a new section. Do not rely on the number
  // of texts or on title/score line breaks in the copied Alinea output.
  const heading=/\bTekst\s*(\d+)\s*:\s*/gi;
  const found=[...clean.matchAll(heading)];
  for(let i=0;i<found.length;i++){
    const index=Number(found[i][1]);
    const body=clean.slice(found[i].index+found[i][0].length,
      i+1<found.length?found[i+1].index:clean.length);
    const matches=[...body.matchAll(/(\d+)\s*\/\s*(\d+)/g)];
    if(matches.length<2){
      issues.push('Tekst '+index+' mangler '+(2-matches.length)+' pointtal fra Alinea.');
      continue;
    }
    const [a,b]=matches;
    const blank={n:Number(a[1]),max:Number(a[2])};
    const right={n:Number(b[1]),max:Number(b[2])};
    if(blank.max!==right.max||blank.max<=0||
       blank.n+right.n>blank.max){
      issues.push('Tekst '+index+' har en ugyldig pointfordeling.');
      continue;
    }
    const name=('Tekst '+index+': '+body.slice(0,a.index).replace(/\s+/g,' ').trim()).trim();
    rows.push({index,name,blank:blank.n,right:right.n,max:right.max});
  }
  if(found.length){
    for(let i=0;i<found.length;i++){
      const expected=i+1,actual=Number(found[i][1]);
      if(actual!==expected)issues.push('Tekstnumrene er ikke fortløbende ved Tekst '+actual+'.');
    }
  }
  if(!found.length){
    const lines=clean.split('\n').map(x=>x.trim()).filter(Boolean);
    const fraction=/(\d+)\s*\/\s*(\d+)/g;
    const ignore=/^(prøve|i alt|total|blanks?|rigtige svar|opgave|dato|tid|karakter|samlet resultat)\b/i;
    for(let i=0;i<lines.length;i++){
      let line=lines[i], matches=[...line.matchAll(fraction)], title=line;
      if(matches.length){title=line.slice(0,matches[0].index).trim();}
      else if(!ignore.test(line)&&i+1<lines.length){
        const next=lines[i+1], pairs=[...next.matchAll(fraction)];
        if(pairs.length&&next.slice(0,pairs[0].index).trim()===''){matches=pairs;i++;}
      }
      if(!matches.length||ignore.test(title))continue;
      if(!title||matches.length!==2){issues.push('Ufuldstændige pointtal ved '+(title||'ukendt tekst')+'.');continue;}
      const [a,b]=matches,blank=+a[1],right=+b[1],max=+a[2];
      if(max<=0||max!==+b[2]||blank+right>max){issues.push('Ugyldig pointfordeling ved '+title+'.');continue;}
      rows.push({index:rows.length+1,name:title,blank,right,max});
    }
  }
  return {rows,duration,issues,expected:found.length||rows.length+issues.length};
}
// Unknown maxima are placeholders, not zero-point texts.
function readingResolvedCategories(t,rows){
  const cats=t.categories||[], locked=db.results.some(r=>r.testId===t.id&&!r.status);
  if(rows.length<cats.length||cats.some((c,i)=>Number(c.max)>0?Number(c.max)!==rows[i]?.max:locked)|| (locked&&rows.length!==cats.length))return null;
  return rows.map((x,i)=>cats[i]?{...cats[i],max:x.max}:{id:'new-'+i,max:x.max,name:'Tekst '+(i+1)});
}
const originalBind=bind;
bind=function(){
  if(page!=='entry'||activeKind!=='reading')return originalBind();
  document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>{if(!canLeave())return;page=b.dataset.page;render()});
  document.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>action(b.dataset.action,b.dataset.id));
  if(!$('#readingStudent'))return;
  $('#readingStudent').onchange=e=>{selectedStudent=e.target.value;render()};
  $('#readingTest').onchange=e=>{selectedTest=e.target.value;render()};
  let ss=students(),idx=ss.findIndex(s=>s.id===selectedStudent);
  $('#readingPrev').onclick=()=>{if(idx>0){selectedStudent=ss[idx-1].id;render()}};
  $('#readingNext').onclick=()=>{if(idx<ss.length-1){selectedStudent=ss[idx+1].id;render()}};
  $('#readingStatus').onchange=updateReadingPreview;
  $('#readingPaste').oninput=()=>{
    let {rows,duration,issues,expected}=parseReading($('#readingPaste').value),t=testBy(selectedTest),feedback=$('#readingFeedback');
    if(issues.length){feedback.textContent='Kun '+rows.length+' af '+expected+' tekster kunne aflæses. '+issues.join(' ');$('#readingPaste').dataset.invalid='1';return;}
    if(!rows.length){delete $('#readingPaste').dataset.invalid;feedback.textContent='Ingen læsetekster genkendt endnu. Indsæt både blanke og rigtige svar fra Alinea.';return}
    if(!t.categories.length){
      feedback.textContent=`${rows.length} tekster fundet. Pointfordelingen fastlægges, når du gemmer første resultat.`;
      $('#readingRows').innerHTML=rows.map((x,i)=>readingRow({id:'new-'+i,max:x.max},i,null,x.name)).join('');
    }else if(!readingResolvedCategories(t,rows)){
      feedback.textContent='Teksternes antal eller pointfordeling passer ikke til denne prøve. Kontrollér den indsatte tekst.';
      $('#readingRows').innerHTML=t.categories.map((c,i)=>readingRow(c,i,resultOf(selectedStudent,selectedTest),readingDisplayTitle(t,i,resultOf(selectedStudent,selectedTest)))).join('');
      $('#readingPaste').dataset.invalid='1';return;
    }else if(t.categories.some(c=>!(Number(c.max)>0))){
      feedback.textContent="Pointfordelingen aflæst fra Alinea og gemmes med første resultat.";
      $('#readingRows').innerHTML=readingResolvedCategories(t,rows).map((c,i)=>readingRow(c,i,null,readingDisplayTitle(t,i,null)||rows[i].name)).join('');
    }else if(rows.length>t.categories.length){
      // An older test may have been saved with only four categories. Add the
      // missing input rows in the preview; preserve existing category IDs.
      feedback.textContent=`${rows.length} tekster genkendt. Prøven har kun ${t.categories.length} gemte tekster. De manglende tilføjes, når resultatet gemmes.`;
      $('#readingRows').innerHTML=rows.map((x,i)=>readingRow(t.categories[i]||{id:'new-'+i,max:x.max},i,i<t.categories.length?resultOf(selectedStudent,selectedTest):null,x.name)).join('');
    }else {feedback.textContent=`${rows.length} tekster genkendt. Kontrollér tallene nedenfor.`}
    delete $('#readingPaste').dataset.invalid;
    rows.forEach((x,i)=>{
      let id=t.categories[i]?.id||'new-'+i;
      let b=document.querySelector(`[data-blank="${id}"]`),r=document.querySelector(`[data-right="${id}"]`);
      if(b)b.value=x.blank;if(r)r.value=x.right;
    });
    if(duration&&!($('#resultDuration')||$('#readingDuration')).value)($('#resultDuration')||$('#readingDuration')).value=duration;
    updateReadingPreview();
  };
  $('#readingRows').oninput=updateReadingPreview;
  $('#readingSave').onclick=()=>saveReading(false);
  if($('#readingSaveNext'))$('#readingSaveNext').onclick=()=>saveReading(true);
  if($('#readingDelete'))$('#readingDelete').onclick=()=>{
    if(!confirm('Slet denne registrering?'))return;
    db.results=db.results.filter(r=>!(r.sessionId===selectedSession&&r.studentId===selectedStudent&&r.testId===selectedTest));
    if(!save())return;render();toast('Registreringen er slettet');
  };
  updateReadingPreview();
};
function readReading(){
  let t=testBy(selectedTest),status=$('#readingStatus').value;
  if(status)return {status,errors:{},blanks:{},duration:'',takenDate:$('#readingDateTaken').value||t.date};
  if($('#readingPaste').dataset.invalid)return {error:'Resultatets pointfordeling passer ikke til prøven.'};
  let parsedResult=parseReading($('#readingPaste').value);
  if($('#readingPaste').value.trim()&&parsedResult.issues.length)return {error:'Alinea-resultatet er ufuldstændigt: '+parsedResult.issues.join(' ')};
  let parsed=parsedResult.rows;
  let cats=parsed.length?readingResolvedCategories(t,parsed):t.categories;
  if(!cats)return {error:'Teksternes antal eller pointfordeling passer ikke til prøven.'};
  if(cats.some(c=>!(Number(c.max)>0)))return {error:'Indsæt et resultat fra Alinea for at fastlægge pointfordelingen.'};
  if(!cats.length)return {error:'Indsæt først et resultat fra Alinea.'};
  let errors={},blanks={};
  for(let c of cats){
    let b=document.querySelector(`[data-blank="${c.id}"]`),r=document.querySelector(`[data-right="${c.id}"]`);
    if(!b||!r||b.value.trim()===''||r.value.trim()==='')return {error:'Udfyld både blanke og rigtige svar for hver tekst.'};
    let blank=Number(b.value),right=Number(r.value);
    if(!Number.isInteger(blank)||!Number.isInteger(right)||blank<0||right<0||blank+right>c.max)return {error:'Kontrollér antallet af blanke og rigtige svar.'};
    blanks[c.id]=blank;errors[c.id]=c.max-right;
  }
  let duration=($('#resultDuration')||$('#readingDuration')).value.trim();
  if(duration&&!/^\d{1,2}:\d{2}(?::\d{2})?$/.test(duration))return {error:'Skriv tidsforbrug som mm:ss, fx 26:37.'};
  return {status:'',errors,blanks,duration,takenDate:$('#readingDateTaken').value||t.date,categories:cats,textTitles:parsed.length?parsed.map(x=>x.name):resultOf(selectedStudent,selectedTest)?.textTitles||[]};
}
function updateReadingPreview(){
  let e=$('#readingPreview'),r=readReading();
  if(r.error){e.innerHTML=`<p class="hint">${esc(r.error)}</p>`;return}
  if(r.status){e.innerHTML='<p class="hint">'+esc(statusLabel(r.status))+' registreres uden point eller karakter.</p>';return}
  let max=r.categories.reduce((a,c)=>a+c.max,0),errors=Object.values(r.errors).reduce((a,b)=>a+b,0),blanks=Object.values(r.blanks).reduce((a,b)=>a+b,0),correct=max-errors;
  e.innerHTML=`<div class="subtlebox"><strong>${correct}/${max} rigtige · ${errors-blanks} forkerte · ${blanks} blanke · ${pct(correct/max*100)}</strong></div>`;
}
function saveReading(next){
  let data=readReading();if(data.error)return alert(data.error);
  let t=testBy(selectedTest);
  if(!data.status&&data.categories.length>t.categories.length&&db.results.some(r=>r.testId===t.id&&!r.status))return alert("Prøven har allerede resultater. Antallet af tekster kan ikke ændres med tilbagevirkende kraft.");
  if(!data.status&&data.categories.length>t.categories.length){
    const oldCount=t.categories.length;
    const added=data.categories.slice(oldCount);
    if(!confirm((oldCount?'Udvid prøven fra '+oldCount+' til ':'Opret prøven med ')+data.categories.length+' tekster?\n\nPointfordeling: '+data.categories.map(c=>c.max).join(', ')+'\n\nEksisterende elevresultater bevares.'))return;
    added.forEach((c,j)=>{
      const i=oldCount+j,id=uid();
      t.categories.push({id,name:'Tekst '+(i+1),max:c.max});
      data.errors[id]=data.errors['new-'+i];data.blanks[id]=data.blanks['new-'+i];
      delete data.errors['new-'+i];delete data.blanks['new-'+i];
    });
  }
  if(!data.status)for(let i=0;i<t.categories.length;i++)if(!(Number(t.categories[i].max)>0))t.categories[i].max=data.categories[i].max;
  delete data.categories;
  let old=resultOf(selectedStudent,selectedTest);
  if(old)Object.assign(old,data);else {commitDeferredTest();db.results.push({id:uid(),sessionId:selectedSession,studentId:selectedStudent,testId:selectedTest,...data})};
  if(!save())return;
  toast(old?'Elevens resultat er opdateret':'Læseprøven er gemt');
  if(next){let ss=students(),i=ss.findIndex(s=>s.id===selectedStudent);if(ss[i+1])selectedStudent=ss[i+1].id}
  render();if(next)$('#readingPaste')?.focus();
}
const originalStudentDetails=studentDetails;
studentDetails=function(){
  let html=originalStudentDetails(),s=studentBy(selectedStudent);
  if(!s)return html;
  let rr=results().filter(r=>r.studentId===s.id).sort((a,b)=>(a.takenDate||effectiveTestDate(testBy(a.testId))).localeCompare(b.takenDate||effectiveTestDate(testBy(b.testId))));
  let cards=rr.map(r=>resultCard(r)).join('');
  // Resultatkortene er den detaljerede prøveoversigt; det samlede diagram står øverst.
  return html+`<div class="divider"></div><h3>Resultatkort – hver prøve</h3>${cards||'<p class="hint">Ingen prøver registreret endnu.</p>'}`;
};
function resultCard(r){
  let t=testBy(r.testId);if(!t)return '';
  if(r.status)return `<details class="result-card"><summary>${esc(t.name)} · ${esc(statusLabel(r.status))}</summary><p>${r.status==='TEKNISK_FEJL'?'Resultatet er gået tabt ved en teknisk fejl. Prøven skal ikke aflægges igen, og registreringen indgår ikke i statistikken.':'Eleven mangler at gennemføre prøven.'}</p></details>`;
  let c=computed(r);if(!c)return '';
  let blank=kindOf(t)==='reading'?Object.values(r.blanks||{}).reduce((a,b)=>a+Number(b||0),0):0;
  let wrong=c.errors-blank,correct=c.correct,max=c.max;
  let segment=(n,color)=>n>0?`<span style="background:${color};flex:${n}"></span>`:'';
  let parts=t.categories.map((cat,i)=>{
    let errors=Number(r.errors?.[cat.id]||0),b=kindOf(t)==='reading'?Number(r.blanks?.[cat.id]||0):0,right=cat.max-errors;
    return `<div class="result-segment-row"><span>${kindOf(t)==='reading'?'Tekst '+(i+1)+(readingDisplayTitle(t,i,r)?' – '+esc(readingDisplayTitle(t,i,r)):''):esc(cat.name)}</span><div class="segbar">${segment(right,'#29956c')}${segment(errors-b,'#db9347')}${segment(b,'#b6becb')}</div><strong>${right}/${cat.max}</strong></div>`;
  }).join('');
  return `<details class="result-card"><summary><strong>${esc(t.name)}</strong> <span>${esc(r.takenDate||t.date||'')} · ${correct}/${max} · ${pct(c.percent)} · Karakter ${esc(c.grade??'—')}</span></summary>
  <div class="result-card-body"><div class="result-metrics"><div><strong>${correct}</strong><small>Rigtige</small></div><div><strong>${wrong}</strong><small>Forkerte</small></div><div><strong>${kindOf(t)==='reading'?blank:pct(c.percent)}</strong><small>${kindOf(t)==='reading'?'Blanke':'Rigtighed'}</small></div></div>
  <div class="segbar mainbar">${segment(correct,'#29956c')}${segment(wrong,'#db9347')}${segment(blank,'#b6becb')}</div>
  ${parts}<div class="result-legend"><span>🟩 Rigtige</span><span>🟧 Forkerte</span>${kindOf(t)==='reading'?'<span>⬜ Blanke</span>':''}</div></div></details>`;
}
const originalRenderOverview=renderOverview;
renderOverview=function(){return originalRenderOverview().replace('Retskrivningstrackeren','Prøvetrackeren')};


// Prøvevilkår er daterede elevindstillinger. Resultater gemmer et uforanderligt
// øjebliksbillede af de vilkår, der gjaldt, da resultatet blev registreret.
const allowedMinutes=(kind,special)=>kind==='reading'?(special?45:30):(special?90:60);
function termsOn(student,date){
  let history=(student?.conditionsHistory||[]).filter(h=>/^\d{4}-\d{2}-\d{2}$/.test(h.from)&&h.from<=date).sort((a,b)=>a.from.localeCompare(b.from));
  return history.length?!!history[history.length-1].special:false;
}
function timeSnapshot(sid,tid,date,special){let t=testBy(tid);return {specialConditions:!!special,allowedMinutes:allowedMinutes(kindOf(t),special),conditionsDate:date||t?.date||today()}}
function defaultTimeSnapshot(sid,tid,date){let d=date||testBy(tid)?.date||today();return timeSnapshot(sid,tid,d,termsOn(studentBy(sid),d))}
function snapshotPreviousResults(){
  // Backfill før en elevs historik ændres. Eksisterende prøver må ikke omskrives.
  db.results.forEach(r=>{if(!r.allowedMinutes){let snap=defaultTimeSnapshot(r.studentId,r.testId,r.takenDate||testBy(r.testId)?.date);Object.assign(r,snap)}});
}
function showConditions(){
  let ss=students();if(!ss.length)return alert('Tilføj først elever til klassen.');
  modal('Prøvevilkår for klassen',`<p class="hint">Markér elever med særlige prøvevilkår, og vælg den dato, ændringen gælder fra. Tidligere gemte prøver ændres ikke. Registrér kun vilkår – ikke diagnoser eller begrundelser.</p>
    <div class="field"><label>Ændringen gælder fra</label><input id="termsEffective" type="date" value="${today()}"></div>
    <div class="terms-roster">${ss.map(st=>`<label class="terms-roster-row"><span>${esc(st.name)}</span><input type="checkbox" data-term-student="${st.id}" ${termsOn(st,today())?'checked':''}><span class="hint">Særlige vilkår</span></label>`).join('')}</div>
    <p class="hint">Sæt datoen først. Markeringerne viser vilkårene på den valgte dato. Gem kun de ændringer, du ønsker fra denne dato.</p>`,()=>{
      let date=$('#termsEffective').value;if(!date)return alert('Vælg en ikrafttrædelsesdato.');
      let changes=[];document.querySelectorAll('[data-term-student]').forEach(el=>{
        let st=studentBy(el.dataset.termStudent),newValue=el.checked,oldValue=termsOn(st,date);
        if(newValue!==oldValue)changes.push({st,newValue});
      });
      if(!changes.length){$('#modal').remove();toast('Ingen ændringer i prøvevilkår');return}
      snapshotPreviousResults();
      changes.forEach(({st,newValue})=>{
        st.conditionsHistory=(st.conditionsHistory||[]).filter(h=>h.from!==date);
        st.conditionsHistory.push({from:date,special:newValue});
        st.conditionsHistory.sort((a,b)=>a.from.localeCompare(b.from));
      });
      if(!save())return;$('#modal').remove();render();toast('Prøvevilkårene er opdateret fra '+date);
    },'Gem prøvevilkår');
  const effective=$('#termsEffective');
  effective.onchange=()=>{document.querySelectorAll('[data-term-student]').forEach(el=>{el.checked=termsOn(studentBy(el.dataset.termStudent),effective.value)})};
}
const previousAction=action;
action=function(a,id){if(a==='student-conditions')return showConditions();return previousAction(a,id)};
const previousRenderStudents=renderStudents;
renderStudents=function(){return previousRenderStudents().replace('Vælg en elev for at se alle prøver i skoleåret.','Vælg en elev for at se alle prøver i skoleåret.').replace('id="studentPicker"', 'id="studentPicker"') .replace('<div id="studentDetails">','<div class="terms-action"><button class="btn outline" data-action="student-conditions">⚙ Prøvevilkår for klassen</button></div><div id="studentDetails">')};
const previousRenderClasses=renderClasses;
renderClasses=function(){return previousRenderClasses()+ (students().length?`<div class="card"><h2>Prøvevilkår</h2><p class="hint">Registrér elever med særlige vilkår fra en bestemt dato. Vilkårene bruges automatisk ved nye resultater.</p><button class="btn soft" data-action="student-conditions">Administrer prøvevilkår</button></div>`:'')};
function secondsFromTime(value){
  if(!value)return null;let a=value.trim().split(':');if(a.length<2||a.length>3||a.some(v=>!/^\d+$/.test(v)))return NaN;
  let n=a.map(Number);if(n[n.length-1]>59||(a.length===3&&n[1]>59))return NaN;
  return a.length===2?n[0]*60+n[1]:n[0]*3600+n[1]*60+n[2];
}
function formatSeconds(sec){if(!Number.isFinite(sec))return '—';let h=Math.floor(sec/3600),m=Math.floor(sec%3600/60),s=sec%60;return h?`${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`:`${m}:${String(s).padStart(2,'0')}`}
function currentTimeFields(){
  let t=testBy(selectedTest),r=resultOf(selectedStudent,selectedTest),date=$('#readingDateTaken')?.value||$('#entryTakenDate')?.value||t?.date||today();
  let special=r?.specialConditions!==undefined?!!r.specialConditions:(r?false:termsOn(studentBy(selectedStudent),date));
  let minutes=r?.allowedMinutes||allowedMinutes(kindOf(t),special);
  return {date,special,minutes};
}
function timeFieldsMarkup(){
  let r=resultOf(selectedStudent,selectedTest),info=currentTimeFields(),duration=r?.duration||'';
  return `<div class="time-settings"><h3>Tid og prøvevilkår</h3><div class="formgrid">
    <div class="field"><label>Prøvevilkår</label><select id="resultConditions"><option value="regular" ${!info.special?'selected':''}>Ordinær tid</option><option value="special" ${info.special?'selected':''}>Særlige vilkår</option></select></div>
    <div class="field"><label>Faktisk tidsforbrug (mm:ss eller tt:mm:ss)</label><input id="resultDuration" value="${esc(duration)}" placeholder="Fx: 26:37"></div>
  </div><div id="timeAllowance" class="hint">Tilladt prøvetid: ${info.minutes} minutter.</div><p class="hint">Prøvevilkårene foreslås automatisk ud fra elevens historik på prøvedatoen. Du kan ændre dem for netop denne prøve.</p></div>`;
}
function appendTimeFields(html){
  if(!selectedStudent||!selectedTest||!testBy(selectedTest))return html;
  // Registreringsformularerne har hver sin struktur, men samme tidsfelter.
  let section=timeFieldsMarkup();
  if(activeKind==='reading'){
    // Reading already has a legacy duration field; replace it with shared fields.
    html=html.replace(/<div class="field"><label>Tidsforbrug \(mm:ss\)<\/label><input id="readingDuration"[^>]*><\/div>/,'');
    return html.replace('<div id="readingFeedback"',section+'<div id="readingFeedback"');
  }
  if(html.includes('id="entryTakenDate"'))return html.replace('<div id="entryPreview"',section+'<div id="entryPreview"');
  return html;
}
const beforeTimeRenderEntry=renderEntry;
renderEntry=function(){return appendTimeFields(beforeTimeRenderEntry())};
function refreshTimeAllowance(){
  let el=$('#timeAllowance');if(!el)return;
  let special=$('#resultConditions').value==='special',kind=kindOf(testBy(selectedTest));
  el.textContent=`Tilladt prøvetid: ${allowedMinutes(kind,special)} minutter.`;
}
function syncTimeOnDate(){
  let el=$('#resultConditions'),r=resultOf(selectedStudent,selectedTest);if(!el||r?.allowedMinutes)return;
  let date=$('#readingDateTaken')?.value||$('#entryTakenDate')?.value||testBy(selectedTest)?.date||today();
  el.value=termsOn(studentBy(selectedStudent),date)?'special':'regular';refreshTimeAllowance();
}
function bindTimeFields(){
  let el=$('#resultConditions');if(!el)return;
  el.onchange=refreshTimeAllowance;
  let date=$('#readingDateTaken')||$('#entryTakenDate');if(date)date.addEventListener('change',syncTimeOnDate);
  let paste=$('#readingPaste');if(paste)paste.addEventListener('input',()=>{
    let duration=parseReading(paste.value).duration;
    if(duration&&$('#resultDuration')&&!$('#resultDuration').value)$('#resultDuration').value=duration;
  });
}
const beforeTimeBind=bind;
bind=function(){beforeTimeBind();if(page==='entry')bindTimeFields()};
function timeData(){
  let special=$('#resultConditions')?.value==='special',duration=$('#resultDuration')?.value.trim()||'';
  let secs=secondsFromTime(duration);
  if(!Number.isFinite(secs)&&duration)return {error:'Kontrollér tidsforbruget. Brug mm:ss eller tt:mm:ss.'};
  let date=$('#readingDateTaken')?.value||$('#entryTakenDate')?.value||testBy(selectedTest)?.date||today();
  return {...timeSnapshot(selectedStudent,selectedTest,date,special),duration};
}
const previousReadEntry=readEntry;
readEntry=function(){let d=previousReadEntry();if(d.error||!$('#resultConditions'))return d;let time=timeData();return time.error?time:{...d,...time}};
const previousReadReading=readReading;
readReading=function(){let d=previousReadReading();if(d.error||!$('#resultConditions'))return d;let time=timeData();return time.error?time:{...d,...time}};
const previousResultCard=resultCard;
resultCard=function(r){
  let html=previousResultCard(r);if(r.status||!computed(r))return html;
  let t=testBy(r.testId),date=r.takenDate||t?.date||today();
  let special=r.specialConditions!==undefined?!!r.specialConditions:false;
  let limit=r.allowedMinutes||allowedMinutes(kindOf(t),special),spent=secondsFromTime(r.duration||'');
  let label=special?'Særlige vilkår':'Ordinær tid';
  let timeInfo=`<div class="time-result"><strong>Tidsforbrug</strong><span>${Number.isFinite(spent)?formatSeconds(spent):'Ikke registreret'} af ${limit}:00 · ${label}</span>`;
  if(Number.isFinite(spent)){
    let fraction=spent/(limit*60),remaining=limit*60-spent;
    timeInfo+=`<div class="time-progress"><span style="width:${Math.min(100,Math.max(0,fraction*100))}%"></span></div><small>${fmt(fraction*100)} % af prøvetiden anvendt · ${remaining>=0?formatSeconds(remaining)+' tilbage':formatSeconds(-remaining)+' over tidsgrænsen'}</small>`;
  }
  timeInfo+='</div>';
  return html.replace('<div class="segbar mainbar">',timeInfo+'<div class="segbar mainbar">');
};
// Nye skoleår arver prøvevilkår, men ikke resultater. Gamle historikdatoer bevares.
const previousPromote=promote;
promote=function(id){
  // Lad den eksisterende oprykningsdialog oprette eleverne; kopiér derefter historikken.
  let old=db.sessions.find(s=>s.id===id);previousPromote(id);
  let saveButton=$('#modalSave');if(!saveButton||!old)return;
  let previousClick=saveButton.onclick;
  saveButton.onclick=()=>{
    let before=new Set(db.sessions.map(s=>s.id));previousClick();
    let newSession=db.sessions.find(s=>!before.has(s.id));if(!newSession)return;
    db.students.filter(s=>s.sessionId===newSession.id).forEach(st=>{
      let original=db.students.find(x=>x.id===st.previousStudentId);
      if(original?.conditionsHistory)st.conditionsHistory=original.conditionsHistory.map(x=>({...x}));
    });save();
  };
};

$('#sessionPicker').onchange=e=>{if(!canLeave()){e.target.value=selectedSession;return}selectedSession=e.target.value;selectedStudent='';selectedTest='';render()};$('#addSessionTop').onclick=newSession;

// Fraværshuskeliste: vis kun parentes når samtlige elever er registreret,
// men en eller flere endnu ikke har gennemført prøven.
function registrationSummary(t){
  const rr=results().filter(r=>r.testId===t.id);
  const count=rr.length, total=students().length;
  const missing=students().filter(s=>{
    const r=rr.find(x=>x.studentId===s.id);
    return r && isAbsentStatus(r.status);
  });
  const summary=`${count}/${total}`;
  if(count!==total||!missing.length)return summary;
  return `${summary} <button type="button" class="absent-count" data-absent-test="${esc(t.id)}" title="Se elever, der mangler prøven" aria-label="Vis ${missing.length} fraværende elever">(${missing.length})</button>`;
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-absent-test]');
  if(!b)return;
  const t=testBy(b.dataset.absentTest);
  if(!t)return;
  const missing=students().filter(s=>isAbsentStatus(resultOf(s.id,t.id)?.status));
  if(!missing.length)return;
  alert('Mangler at gennemføre '+t.name+':\n\n'+missing.map(s=>'• '+s.name).join('\n'));
});

function isAbsentStatus(status){return ['FRAVÆR','SYG','EID'].includes(status)}
function statusLabel(status){return status==='TEKNISK_FEJL'?'Teknisk fejl':isAbsentStatus(status)?'Fraværende':status||'Gennemført'}

// Faste, kontrasterende farver på tværs af prøver og elever.
function categoryColor(key){
 const name=String(key||'').toLocaleLowerCase('da').trim();
 const fixed=[
  [/indsæt|indsaet|diktat/,'#DC2626'],
  [/komma|tegnsæt/,'#EAB308'],
  [/rigtig form/,'#16A34A'],
  [/ordklass/,'#9333EA'],
  [/ret tekst/,'#0891B2'],
  [/datid|nutid/,'#EC4899'],
  [/grammatisk/,'#7a55ce'],
  [/ét eller flere|et eller flere|sammensæt/,'#8a5b35']
 ];
 for(const [pattern,color] of fixed)if(pattern.test(name))return color;
 const palette=['#b62b68','#0c7d72','#7552bd','#9c5b12','#477a19','#b04427','#3765b5','#8c377c','#008b93','#805b26'];
 let hash=2166136261;for(const ch of name){hash^=ch.codePointAt(0);hash=Math.imul(hash,16777619)}
 return palette[(hash>>>0)%palette.length];
}

// Tidsforbrug i diagrammets blå søjler og elevens prøvehistorik.
// Brug gemt prøvevilkårs-snapshot; ældre resultater uden snapshot får
// ordinær tidsgrænse, men ingen opdigtet faktisk tid.
function timeDetailsForResult(r,t){
  if(!r||r.status||!computed(r))return null;
  const limit=Number(r.allowedMinutes)||allowedMinutes(kindOf(t),!!r.specialConditions);
  const spent=secondsFromTime(r.duration||'');
  return {limit,spent,valid:Number.isFinite(spent)&&spent!==null};
}
function historyTimeLabel(r,t){
  const d=timeDetailsForResult(r,t);
  if(!d)return '—';
  return d.valid?`${formatSeconds(d.spent)} / ${d.limit}:00`:'Tid ikke registreret';
}
function chartTimeTooltip(r,t){
  const d=timeDetailsForResult(r,t);
  if(!d||!d.valid)return 'Tid ikke registreret';
  const remaining=d.limit*60-d.spent;
  return `Tid brugt: ${formatSeconds(d.spent)} · Tid til rådighed: ${d.limit}:00 · ${remaining>=0?'Tid tilbage: '+formatSeconds(remaining):'Over tidsgrænsen: '+formatSeconds(-remaining)} · ${fmt(d.spent/(d.limit*60)*100)} % af prøvetiden brugt`;
}

// Sammenligninger i elevoversigten. Udelad fravær og tekniske fejl.
function classTestAverage(testId,field){
 const values=results().filter(r=>r.testId===testId).map(r=>computed(r)?.[field]).filter(Number.isFinite);
 return values.length?values.reduce((a,b)=>a+b,0)/values.length:NaN;
}
function classCategoryErrorRate(categoryName){
 const key=alias(categoryName);let errors=0,max=0;
 for(const r of results()){
  if(!computed(r))continue;
  const t=testBy(r.testId);if(!t)continue;
  for(const c of t.categories||[]){
   if(alias(c.name)!==key||!c.max)continue;
   const e=r.errors?.[c.id];if(e===undefined||e===null||e==='')continue;
   errors+=Number(e);max+=Number(c.max);
  }
 }
 return max?errors/max*100:NaN;
}
function comparisonCell(value,average,isPercent,isError,display){
 if(!Number.isFinite(value))return '—';
 const diff=value-average;
 const tone=!Number.isFinite(average)||Math.abs(diff)<1e-9?'neutral':((isError?-diff:diff)>0?'better':'worse');
 const own=display!==undefined&&display!==null?String(display):(isPercent||isError?pct(value):String(value));
 const avg=Number.isFinite(average)?` <span class="class-average">(klasse: ${average.toLocaleString('da-DK',{minimumFractionDigits:2,maximumFractionDigits:2})}${isPercent||isError?' %':''})</span>`:'';
 return `<span class="student-comparison ${tone}">${esc(own)}</span>${avg}`;
}


// Samlet klasseoverblik pr. opgavetype/tekstposition for aktiv prøvetype.
// Ingen ændringer i gemte data: beregnes direkte af gyldige resultater.
function classTrainingRows(){
 const map=new Map();
 for(const r of results()){
  if(!computed(r))continue; // udelukker fravær, tekniske fejl og ugyldige resultater
  const t=testBy(r.testId);
  if(!t)continue;
  for(const c of t.categories||[]){
   const max=Number(c.max),error=Number(r.errors?.[c.id]);
   if(!Number.isFinite(max)||max<=0||!Number.isFinite(error)||error<0||error>max)continue;
   // Læseprøver sammenlignes efter tekstens position, aldrig dens titel.
   // Dermed samles gamle 'Tekst 1' og nyere Alinea-titler i samme række.
   const index=t.categories.indexOf(c);
   const name=activeKind==='reading'?'Tekst '+(index+1):c.name;
   const key=alias(name);
   if(!map.has(key))map.set(key,{name,totalErrors:0,totalMax:0,students:new Map()});
   const row=map.get(key);row.totalErrors+=error;row.totalMax+=max;
   if(!row.students.has(r.studentId))row.students.set(r.studentId,{errors:0,max:0,tests:new Set()});
   const person=row.students.get(r.studentId);person.errors+=error;person.max+=max;person.tests.add(t.id);
  }
 }
 return [...map.values()].map(row=>({
  ...row,rate:row.totalMax?row.totalErrors/row.totalMax*100:0,
  needs:[...row.students.entries()].map(([id,p])=>({
   id,name:studentBy(id)?.name||'Ukendt elev',rate:p.errors/p.max*100,
   errors:p.errors,max:p.max,tests:p.tests.size
  })).filter(p=>p.rate>50+1e-9).sort((a,b)=>b.rate-a.rate||a.name.localeCompare(b.name,'da'))
 })).sort((a,b)=>b.rate-a.rate||a.name.localeCompare(b.name,'da'));
}
function trainingOverview(){
 const rows=sortTrainingRows(classTrainingRows());
 const heading=activeKind==='reading'?'Teksttyper – klassens samlede resultater':'Opgavetyper – klassens samlede resultater';
 if(!rows.length)return `<section class="card training-overview"><h2>${heading}</h2><p class="hint">Overblikket vises, når der er gemt gennemførte prøver.</p></section>`;
 return `<section class="card training-overview"><h2>${heading}</h2><p class="hint">Samlet fejlprocent for skoleårets prøver. Klik på en række for at se elever med over 50 % fejl i den pågældende opgavetype.</p>
 <div class="tablewrap"><table class="training-table"><thead><tr><th><button type="button" class="training-sort" data-training-sort="name">Opgavetype ${trainingSort.key==='name'?(trainingSort.dir===1?'↑':'↓'):''}</button></th><th class="right"><button type="button" class="training-sort" data-training-sort="rate">Fejlprocent ${trainingSort.key==='rate'?(trainingSort.dir===1?'↑':'↓'):''}</button></th><th class="right"><button type="button" class="training-sort" data-training-sort="needs">Træningsbehov ${trainingSort.key==='needs'?(trainingSort.dir===1?'↑':'↓'):''}</button></th></tr></thead><tbody>
 ${rows.map((row,i)=>`<tr class="training-trigger" data-training-row="${i}" tabindex="0" role="button" aria-expanded="false" aria-controls="training-detail-${i}"><td><span class="training-chevron" aria-hidden="true">▸</span> ${esc(row.name)}</td><td class="right">${row.rate.toLocaleString('da-DK',{minimumFractionDigits:2,maximumFractionDigits:2})} %</td><td class="right"><span class="${row.needs.length?'training-count':''}">${row.needs.length} ${row.needs.length===1?'elev':'elever'}</span></td></tr>
 <tr class="training-detail-row" id="training-detail-${i}" hidden><td colspan="3"><div class="training-detail">${row.needs.length?`<p class="hint">Elever med over 50 % fejl · sorteret efter fejlprocent</p><div class="training-people">${row.needs.map(p=>`<div class="training-person"><span>${esc(p.name)} <small class="hint">(${p.tests} ${p.tests===1?'prøve':'prøver'})</small></span><strong>${pct(p.rate)} fejl</strong></div>`).join('')}</div>`:'<p class="hint">Ingen elever har over 50 % fejl i denne opgavetype.</p>'}</div></td></tr>`).join('')}
 </tbody></table></div></section>`;
}
const beforeTrainingOverview=renderOverview;
renderOverview=function(){return beforeTrainingOverview()+ (session()?trainingOverview():'')};
document.addEventListener('click',e=>{
 const tr=e.target.closest('.training-trigger');if(!tr)return;
 const detail=document.getElementById('training-detail-'+tr.dataset.trainingRow);if(!detail)return;
 detail.hidden=!detail.hidden;
 tr.setAttribute('aria-expanded',String(!detail.hidden));
});
document.addEventListener('keydown',e=>{
 if((e.key==='Enter'||e.key===' ')&&e.target.matches('.training-trigger')){e.preventDefault();e.target.click()}
});


// Klasse- og elevtidsstatistik. Kun gennemførte resultater med registreret tid.
function recordedTimeRows(testId=null,studentId=null){
 return results().filter(r=>(!testId||r.testId===testId)&&(!studentId||r.studentId===studentId))
  .map(r=>({r,t:testBy(r.testId),sec:secondsFromTime(r.duration||'')}))
  .filter(x=>x.t&&computed(x.r)&&Number.isFinite(x.sec)&&x.sec!==null&&x.sec>=0);
}
function meanTime(rows){return rows.length?formatSeconds(Math.round(rows.reduce((sum,x)=>sum+x.sec,0)/rows.length)):'—'}
function timeGroups(testId=null){
 const rows=recordedTimeRows(testId);
 const ordinary=rows.filter(x=>!x.r.specialConditions),special=rows.filter(x=>!!x.r.specialConditions);
 return {ordinary,special,label:`${meanTime(ordinary)}/${meanTime(special)}`};
}
function testClassSummary(t){
 const valid=results().filter(r=>r.testId===t.id&&computed(r));
 const percents=valid.map(r=>computed(r).percent).filter(Number.isFinite);
 const grades=valid.map(r=>computed(r).numericGrade).filter(Number.isFinite);
 const avg=arr=>arr.length?arr.reduce((a,b)=>a+b,0)/arr.length:NaN;
 const num=x=>Number.isFinite(x)?x.toLocaleString('da-DK',{minimumFractionDigits:2,maximumFractionDigits:2}):'—';
 const times=timeGroups(t.id);
 const categories=(t.categories||[]).map(c=>{
  let errors=0,max=0,people=[];
  for(const r of valid){const e=Number(r.errors?.[c.id]);if(!Number.isFinite(e)||e<0||!Number(c.max))continue;
   errors+=e;max+=Number(c.max);
   if(e/Number(c.max)>0.5+1e-9)people.push({name:studentBy(r.studentId)?.name||'Ukendt elev',rate:e/Number(c.max)*100});
  }
  people.sort((a,b)=>b.rate-a.rate||a.name.localeCompare(b.name,'da'));
  return {name:c.name,errors,max,people,rate:max?errors/max*100:NaN};
 }).filter(c=>c.max>0).sort((a,b)=>b.rate-a.rate);
 return `<div class="test-class-summary"><div class="test-summary-kpis">
  <div class="subtlebox"><div class="hint">Gns. rigtighed</div><div class="kpi">${num(avg(percents))}${percents.length?' %':''}</div></div>
  <div class="subtlebox"><div class="hint">Gns. karakter</div><div class="kpi">${num(avg(grades))}</div></div>
  <div class="subtlebox"><div class="hint">Gns. tid · ordinær</div><div class="kpi">${meanTime(times.ordinary)}</div><div class="hint">${times.ordinary.length} tidsregistreringer</div></div>
  <div class="subtlebox"><div class="hint">Gns. tid · særlige vilkår</div><div class="kpi">${meanTime(times.special)}</div><div class="hint">${times.special.length} tidsregistreringer</div></div>
 </div><div class="hint">${valid.length} gennemførte prøver · fravær og tekniske fejl er udeladt</div>
 <h3>${kindOf(t)==='reading'?'Teksttyper':'Opgavetyper'} – klassens resultater</h3>
 ${categories.length?`<table class="training-table"><thead><tr><th>Opgavetype</th><th class="right">Rigtighed</th><th class="right">Fejlprocent</th><th class="right">Træningsbehov</th></tr></thead><tbody>
 ${categories.map((c,i)=>`<tr class="test-cat-trigger" data-testcat="${esc(t.id)}-${i}" tabindex="0" role="button" aria-expanded="false"><td><span class="training-chevron">▸</span> ${esc(c.name)}</td><td class="right">${num(100-c.rate)} %</td><td class="right">${num(c.rate)} %</td><td class="right"><span class="${c.people.length?'training-count':''}">${c.people.length} ${c.people.length===1?'elev':'elever'}</span></td></tr><tr class="training-detail-row" data-testcat-detail="${esc(t.id)}-${i}" hidden><td colspan="4"><div class="training-detail">${c.people.length?c.people.map(p=>`<div class="training-person"><span>${esc(p.name)}</span><strong>${pct(p.rate)} fejl</strong></div>`).join(''):'<p class="hint">Ingen elever med over 50 % fejl.</p>'}</div></td></tr>`).join('')}
 </tbody></table>`:'<p class="hint">Opgavetyper fastlægges ved første gennemførte prøve.</p>'}</div>`;
}
// Behold den eksisterende prøvebibliotekstabel; tilføj et kompakt udfoldeligt
// klasseoverblik direkte under hver prøve, uden en ny side.
const beforeClassTestSummary=renderTests;
renderTests=function(){
 let html=beforeClassTestSummary();
 for(const t of tests()){
  const target=`<strong>${esc(t.name)}</strong>`;
  const replacement=`<button type="button" class="test-summary-toggle" data-test-summary="${esc(t.id)}" aria-expanded="false" title="Vis klassens resultater for prøven"><span class="training-chevron">▸</span> <strong>${esc(t.name)}</strong></button>`;
  const at=html.indexOf(target);if(at<0)continue;
  html=html.slice(0,at)+replacement+html.slice(at+target.length);
  const rowEnd=html.indexOf('</tr>',at);if(rowEnd<0)continue;
  html=html.slice(0,rowEnd+5)+`<tr class="training-detail-row" data-test-summary-detail="${esc(t.id)}" hidden><td colspan="6">${testClassSummary(t)}</td></tr>`+html.slice(rowEnd+5);
 }
 return html;
};
// Tilføj tredje nøgletal på elevens eksisterende oversigt.
const beforeStudentTimeKpi=studentDetails;
studentDetails=function(){
 let html=beforeStudentTimeKpi();
 const avg=meanTime(recordedTimeRows(null,selectedStudent));
 const marker='</div></div><h3>Individuel';
 if(html.includes(marker))return html.replace(marker,`</div><div class="subtlebox"><div class="hint">Gns. tidsforbrug</div><div class="kpi">${avg}</div></div></div><h3>Individuel`);
 return html;
};
// Genbrug den eksisterende oversigts KPI'er, så den første elevboks erstattes
// af tidsboksen uden at påvirke resten af siden.
const beforeClassTimeKpi=renderOverview;
renderOverview=function(){
 let html=beforeClassTimeKpi();
 if(!session())return html;
 const groups=timeGroups();
 html=html.replace(/<div class="card"><div class="stat-label">Elever<\/div><div class="stat-value">\$\{students\(\)\.length\}<\/div><div class="stat-foot">I denne klasse<\/div><\/div>/,'');
 // Originalen er allerede interpoleret, så erstat den første faktiske KPI-boks.
 html=html.replace(/<div class="grid stats"><div class="card"><div class="stat-label">Elever<\/div><div class="stat-value">\d+<\/div><div class="stat-foot">I denne klasse<\/div><\/div>/,'<div class="grid stats">');
 html=html.replace('Kun dette skoleårs resultater indgår i statistikken.',`${students().length} elever. Kun dette skoleårs resultater indgår i statistikken.`);
 const insert=`<div class="card"><div class="stat-label">Gns. tidsforbrug</div><div class="stat-value time-stat-value">${groups.label}</div><div class="stat-foot">Ordinær tid / Særlige vilkår</div></div>`;
 const end=html.indexOf('</div><div class="grid two">');
 if(end>=0)html=html.slice(0,end)+insert+html.slice(end);
 return html;
};
document.addEventListener('click',e=>{
 const btn=e.target.closest('[data-test-summary]');
 if(btn){const detail=document.querySelector(`[data-test-summary-detail="${btn.dataset.testSummary}"]`);if(detail){detail.hidden=!detail.hidden;btn.setAttribute('aria-expanded',String(!detail.hidden))}return}
 const row=e.target.closest('[data-testcat]');if(!row)return;
 const detail=document.querySelector(`[data-testcat-detail="${row.dataset.testcat}"]`);
 if(detail){detail.hidden=!detail.hidden;row.setAttribute('aria-expanded',String(!detail.hidden))}
});
document.addEventListener('keydown',e=>{
 if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-testcat]')){e.preventDefault();e.target.click()}
});


// === Samlet klasse- og prøveadministration ===
let expandedAdminClass=null;
function classRoster(s){
  const people=db.students.filter(x=>x.sessionId===s.id).sort((a,b)=>a.name.localeCompare(b.name,'da'));
  const roster=people.map(st=>`<tr><td>${esc(st.name)}</td><td>${termsOn(st,today())?'Særlige vilkår':'Ordinære'}${(st.conditionsHistory||[]).length?` <small class="hint">(${esc([...st.conditionsHistory].sort((a,b)=>b.from.localeCompare(a.from))[0].from)})</small>`:''}</td><td class="right"><button class="btn small outline" data-action="edit-admin-student" data-id="${st.id}">Rediger</button> <button class="btn small danger" data-action="delete-admin-student" data-id="${st.id}">Slet</button></td></tr>`).join('');
  return `<div class="admin-roster"><div class="row between" style="gap:10px;flex-wrap:wrap;margin-bottom:12px"><strong>Elever og prøvevilkår</strong><button class="btn small" data-action="add-admin-students" data-id="${s.id}">+ Tilføj elever</button></div>${people.length?`<div class="tablewrap"><table><thead><tr><th>Elev</th><th>Prøvevilkår</th><th class="right">Handling</th></tr></thead><tbody>${roster}</tbody></table></div>`:'<p class="hint">Ingen elever endnu.</p>'}<div class="actions"><button class="btn outline small" data-action="edit-admin-class" data-id="${s.id}">Rediger klasse</button><button class="btn danger small" data-action="delete-admin-class" data-id="${s.id}">Slet klasse</button></div></div>`;
}
renderClasses=function(){
  return head('Klasser & skoleår','Opret og administrer klasser, elever og prøvevilkår samme sted.',`<button class="btn" data-action="new-session">+ Ny klasse / skoleår</button>`)+
  `<div class="card">${db.sessions.length?db.sessions.map(s=>{
    const n=db.students.filter(x=>x.sessionId===s.id).length,nt=db.tests.filter(x=>x.sessionId===s.id).length;
    const opened=expandedAdminClass===s.id;
    return `<section class="admin-class"><div class="admin-class-head"><button class="admin-expand" data-action="expand-admin-class" data-id="${s.id}" aria-expanded="${opened}"><span>${opened?'⌄':'›'} &nbsp;<strong>${esc(s.name)}</strong> · ${esc(s.year)}</span><span class="hint">${n} elever · ${nt} prøver</span></button><button class="btn small outline" data-action="switch-session" data-id="${s.id}">Åbn overblik</button><button class="btn small outline" data-action="promote" data-id="${s.id}">Nyt skoleår ↗</button></div>${opened?classRoster(s):''}</section>`;
  }).join(''):empty('Ingen klasser endnu','Opret din første klasse med eleverne med det samme.','Opret klasse','new-session')}</div>`;
};
newSession=function(){
  modal('Ny klasse / skoleår',`<div class="formgrid"><div class="field"><label>Klasse</label><input id="newClass" placeholder="Fx: 7.B"></div><div class="field"><label>Skoleår</label><input id="newYear" placeholder="Fx: 2026/27" value="2026/27"></div></div><div class="field"><label>Elever (valgfrit)</label><textarea id="newRoster" rows="9" placeholder="Ét elevnavn pr. linje"></textarea><div class="hint">Du kan indsætte hele elevlisten nu og redigere prøvevilkår direkte i klasseoversigten bagefter.</div></div>`,()=>{
    const name=$('#newClass').value.trim(),year=$('#newYear').value.trim(),names=uniqueAdminNames($('#newRoster').value);
    if(!name||!year)return alert('Udfyld både klasse og skoleår.');
    const ss={id:uid(),name,year};
    db.sessions.push(ss);names.forEach(n=>db.students.push({id:uid(),sessionId:ss.id,name:n}));
    selectedSession=ss.id;selectedStudent='';selectedTest='';expandedAdminClass=ss.id;
    if(!save())return;$('#modal').remove();page='classes';render();toast(`Klassen er oprettet med ${names.length} elever`);
  },'Opret klasse');
};
function uniqueAdminNames(raw){const seen=new Set();return String(raw||'').split(/\r?\n/).map(x=>x.trim()).filter(n=>{const key=n.toLocaleLowerCase('da');if(!n||seen.has(key))return false;seen.add(key);return true})}
function addAdminStudents(id){
  const ss=db.sessions.find(x=>x.id===id);if(!ss)return;
  modal('Tilføj elever til '+esc(ss.name),`<div class="field"><label>Elevnavne – ét pr. linje</label><textarea id="adminNames" rows="11" placeholder="Fx: Elev 1&#10;Elev 2"></textarea></div>`,()=>{
    const names=uniqueAdminNames($('#adminNames').value),existing=new Set(db.students.filter(x=>x.sessionId===id).map(x=>x.name.toLocaleLowerCase('da')));
    if(!names.length)return alert('Indsæt mindst ét navn.');
    let added=0;names.forEach(n=>{if(!existing.has(n.toLocaleLowerCase('da'))){db.students.push({id:uid(),sessionId:id,name:n});added++}});
    if(!save())return;expandedAdminClass=id;$('#modal').remove();render();toast(`${added} elever tilføjet`);
  },'Tilføj elever');
}
function editAdminStudent(id){
  const st=studentBy(id);if(!st)return;
  modal('Rediger elev',`<div class="field"><label>Navn</label><input id="adminStudentName" value="${esc(st.name)}"></div><div class="formgrid"><div class="field"><label>Prøvevilkår fra dato</label><input type="date" id="adminTermsDate" value="${today()}"></div><div class="field"><label>Vilkår</label><select id="adminSpecial"><option value="0">Ordinære</option><option value="1" ${termsOn(st,today())?'selected':''}>Særlige vilkår</option></select></div></div><p class="hint">Ændringer i prøvevilkår gælder fra den valgte dato. Allerede gemte prøveresultater bevarer deres oprindelige vilkår.</p>`,()=>{
    const name=$('#adminStudentName').value.trim(),date=$('#adminTermsDate').value,special=$('#adminSpecial').value==='1';
    if(!name||!date)return alert('Udfyld navn og dato.');
    if(db.students.some(x=>x.sessionId===st.sessionId&&x.id!==id&&x.name.toLocaleLowerCase('da')===name.toLocaleLowerCase('da')))return alert('Der findes allerede en elev med det navn i klassen.');
    snapshotPreviousResults();st.name=name;
    if(termsOn(st,date)!==special){
      st.conditionsHistory=(st.conditionsHistory||[]).filter(h=>h.from!==date);
      st.conditionsHistory.push({from:date,special});
      st.conditionsHistory.sort((a,b)=>a.from.localeCompare(b.from));
    }
    if(!save())return;expandedAdminClass=st.sessionId;$('#modal').remove();render();toast('Elevens oplysninger er opdateret');
  },'Gem ændringer');
  $('#adminTermsDate').onchange=()=>{$('#adminSpecial').value=termsOn(st,$('#adminTermsDate').value)?'1':'0'};
}
function editAdminClass(id){
 const ss=db.sessions.find(x=>x.id===id);if(!ss)return;
 modal('Rediger klasse',`<div class="formgrid"><div class="field"><label>Klassenavn</label><input id="editClassName" value="${esc(ss.name)}"></div><div class="field"><label>Skoleår</label><input id="editClassYear" value="${esc(ss.year)}"></div></div>`,()=>{
  const name=$('#editClassName').value.trim(),year=$('#editClassYear').value.trim();if(!name||!year)return alert('Udfyld begge felter.');
  ss.name=name;ss.year=year;if(!save())return;$('#modal').remove();render();toast('Klassen er opdateret');
 });
}
function deleteAdminStudent(id){
 const st=studentBy(id);if(!st)return;
 const n=db.results.filter(r=>r.studentId===id).length+(db.speed?.results||[]).filter(r=>r.studentId===id).length;
 if(!confirm(`Slet ${st.name}?\n\n${n} registrering(er) og elevens historik slettes permanent.\n\nTag gerne en sikkerhedskopi først.`))return;
 db.students=db.students.filter(x=>x.id!==id);db.results=db.results.filter(x=>x.studentId!==id);if(db.speed)db.speed.results=db.speed.results.filter(r=>r.studentId!==id);
 if(selectedStudent===id)selectedStudent='';if(!save())return;render();toast('Eleven og tilhørende registreringer er slettet');
}
function deleteAdminClass(id){
 const ss=db.sessions.find(x=>x.id===id);if(!ss)return;
 const n=db.students.filter(x=>x.sessionId===id).length,t=db.tests.filter(x=>x.sessionId===id).length+(db.speed?.tests||[]).filter(x=>x.sessionId===id).length,r=db.results.filter(x=>x.sessionId===id).length+(db.speed?.results||[]).filter(x=>x.sessionId===id).length;
 if(!confirm(`Slet klassen ${ss.name} (${ss.year})?\n\nDet sletter ${n} elever, ${t} prøver og ${r} registreringer permanent.\n\nEksportér en sikkerhedskopi først, hvis oplysningerne skal bevares.`))return;
 if(prompt(`Skriv SLET for at bekræfte sletning af ${ss.name}:`)!=='SLET')return;
 db.sessions=db.sessions.filter(x=>x.id!==id);db.students=db.students.filter(x=>x.sessionId!==id);
 db.tests=db.tests.filter(x=>x.sessionId!==id);db.results=db.results.filter(x=>x.sessionId!==id);if(db.speed){const removed=new Set(db.speed.tests.filter(t=>t.sessionId===id).map(t=>t.id));db.speed.tests=db.speed.tests.filter(t=>t.sessionId!==id);db.speed.results=db.speed.results.filter(r=>r.sessionId!==id&&!removed.has(r.testId));}
 if(selectedSession===id){selectedSession=db.sessions[0]?.id||'';selectedStudent='';selectedTest=''}
 expandedAdminClass=null;if(!save())return;render();toast('Klassen er slettet');
}
function deleteAdminTest(id){
 const t=testBy(id);if(!t)return;
 const n=db.results.filter(r=>r.testId===id).length;
 if(!confirm(`Slet prøven "${t.name}"?\n\n${n} elevregistrering(er) slettes også permanent.\n\nTag gerne en sikkerhedskopi først.`))return;
 db.tests=db.tests.filter(x=>x.id!==id);db.results=db.results.filter(x=>x.testId!==id);
 if(selectedTest===id)selectedTest='';if(!save())return;render();toast('Prøven og dens registreringer er slettet');
}
const previousAdminAction=action;
action=function(a,id){
 if(a==='expand-admin-class'){expandedAdminClass=expandedAdminClass===id?null:id;return render()}
 if(a==='add-admin-students')return addAdminStudents(id);
 if(a==='edit-admin-student')return editAdminStudent(id);
 if(a==='delete-admin-student')return deleteAdminStudent(id);
 if(a==='edit-admin-class')return editAdminClass(id);
 if(a==='delete-admin-class')return deleteAdminClass(id);
 if(a==='delete-admin-test')return deleteAdminTest(id);
 if(a==='add-students'){page='classes';expandedAdminClass=selectedSession;return render()}
 return previousAdminAction(a,id);
};
const oldAdminTests=renderTests;
renderTests=function(){
 return oldAdminTests().replace(/(<button class="linkbtn" data-action="edit-test" data-id="([^"]+)">Rediger<\/button>)/g,'$1 <button class="btn small danger" data-action="delete-admin-test" data-id="$2">Slet</button>');
};
const oldAdminStudents=renderStudents;
renderStudents=function(){
 return oldAdminStudents().replace(/<button class="btn" data-action="add-students">\+ Tilføj elever<\/button>/g,'<button class="btn outline" data-page="classes">Administrer elever</button>');
};

// Fælles prøvebibliotek. Klassetilknytninger er selvstændige snapshots,
// så ændringer i biblioteket aldrig ændrer historiske elevresultater.
const cloneTestData=x=>JSON.parse(JSON.stringify(x));
const libraryGrade=t=>{const s=db.sessions.find(x=>x.id===t.sessionId);return (s?.name||'').match(/\b([789])\b/)?.[1]||'7'};
function ensureLibrary(){
 if(!Array.isArray(db.libraryTests))db.libraryTests=[];
 // Tag eksisterende prøver med, også dem der er oprettet før biblioteket fandtes.
 let changed=false;
 for(const t of db.tests){
  if(t.libraryId&&db.libraryTests.some(l=>l.id===t.libraryId))continue;
  const gradeLevel=libraryGrade(t),kind=kindOf(t);
  let lib=db.libraryTests.find(l=>l.gradeLevel===gradeLevel&&l.kind===kind&&norm(l.name)===norm(t.name));
  if(!lib){lib={id:uid(),name:t.name,kind,gradeLevel,versions:[{number:1,name:t.name,categories:cloneTestData(t.categories||[]),grades:cloneTestData(t.grades||[]),createdAt:today()}]};db.libraryTests.push(lib)}
  else if((t.categories||[]).filter(c=>c.max>0).length>(lib.versions.at(-1).categories||[]).filter(c=>c.max>0).length){
   // Foretræk den udfyldte prøveopsætning, hvis en tidligere prøve kun var en kladde.
   if(!db.tests.some(x=>x.libraryId===lib.id&&x.libraryVersion===1&&db.results.some(r=>r.testId===x.id))){
    lib.versions[0].categories=cloneTestData(t.categories||[]);lib.versions[0].grades=cloneTestData(t.grades||[]);
   }
  }
  t.libraryId=lib.id;t.libraryVersion=1;changed=true;
 }
 if(changed)save();
}
function libraryLatest(l){return l.versions[l.versions.length-1]}
function libraryCounts(l){return db.tests.filter(t=>t.libraryId===l.id).length}
function libraryRow(l){const v=libraryLatest(l);return `<section class="lib-row"><div class="lib-row-main"><div><strong>${esc(l.name)}</strong><div class="hint">${l.kind==='reading'?'Læsning':'Retskrivning'} · ${esc(l.gradeLevel)}. klasse · ${libraryCounts(l)} klassetilknytning(er)</div></div><div class="lib-actions"><button class="btn small" data-action="library-use" data-id="${l.id}">Brug prøve i klasse</button><button class="btn small outline" data-action="library-edit" data-id="${l.id}">Rediger</button><button class="btn small danger" data-action="library-delete" data-id="${l.id}">Slet</button></div></div></section>`}
let libraryGradeFilter='all';
const oldLibraryRenderTests=renderTests;
renderTests=function(){
 ensureLibrary();
 const current=oldLibraryRenderTests();
 const list=db.libraryTests.filter(l=>l.kind===activeKind&&(libraryGradeFilter==='all'||l.gradeLevel===libraryGradeFilter)).sort((a,b)=>a.gradeLevel.localeCompare(b.gradeLevel)||a.name.localeCompare(b.name,'da'));
 const library=`<section class="card library-card"><div class="cardtop"><div><h2>Fælles prøvebibliotek</h2><p class="hint">Prøver kan genbruges på tværs af klasser og skoleår. Resultater holdes adskilt.</p></div></div><div class="lib-filter"><label for="libraryGradeFilter">Klassetrin</label><select id="libraryGradeFilter"><option value="all" ${libraryGradeFilter==='all'?'selected':''}>Alle klassetrin</option>${[7,8,9].map(g=>`<option value="${g}" ${libraryGradeFilter===String(g)?'selected':''}>${g}. klasse</option>`).join('')}</select></div>${list.length?list.map(libraryRow).join(''):'<p class="hint">Ingen gemte prøver for dette fag og klassetrin endnu.</p>'}</section>`;
 return current.replace(/<div class="card">/,library+'<h2 style="margin:0 0 14px">Denne klasses prøver</h2><div class="card">');
};
const oldLibraryBind=bind;
bind=function(){oldLibraryBind();const filter=$('#libraryGradeFilter');if(filter)filter.onchange=e=>{libraryGradeFilter=e.target.value;render()}};
function useLibrary(id,versionNumber){
 const l=db.libraryTests.find(x=>x.id===id);if(!l||!session())return;
 const v=versionNumber?l.versions.find(x=>x.number===versionNumber):libraryLatest(l);
 if(!v)return;
 modal('Brug prøve i '+esc(session().name),`<p><strong>${esc(l.name)}</strong></p><p class="hint">Prøvens opgavetyper og karaktergrænser kopieres til denne klasse. Tidligere klassers resultater følger ikke med.</p><div class="field"><label>Dato (valgfri)</label><input id="libraryUseDate" type="date"><div class="hint">Kan udfyldes senere. Elevernes faktiske prøvedato registreres særskilt.</div></div>`,()=>{
  const t={id:uid(),sessionId:selectedSession,name:v.name||l.name,date:$('#libraryUseDate').value,kind:l.kind,categories:cloneTestData(v.categories||[]).map(c=>({...c,id:uid()})),grades:cloneTestData(v.grades||[]),libraryId:l.id,libraryVersion:v.number};
  db.tests.push(t);selectedTest=t.id;if(!save())return;$('#modal').remove();page='tests';render();toast('Prøven er tilføjet klassen uden tidligere resultater');
 },'Tilføj til klassen');
}

function validCategoryPaste(raw){
 const rows=String(raw||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 if(!rows.length)return true;
 let recognized=0;
 for(let i=0;i<rows.length;i++){
  if(/^.+?\s+\d+\s*\/\s*\d+$/.test(rows[i])){recognized++;continue}
  if(i+1<rows.length&&/^\d+\s*\/\s*\d+$/.test(rows[i+1])){recognized++;i++;continue}
  // If any point totals are pasted, every row must be a valid category/total pair.
  if(rows.some(x=>/\d+\s*\/\s*\d+/.test(x)))return false;
 }
 return true;
}

// Vis altid en separat bekræftelse, før prøveopsætningen gemmes i biblioteket.
// Tilbage og ret lukker kun kontrollen, så den indsatte Alinea-tekst bevares.
function confirmLibraryPoints(categories, onApprove){
 const total=categories.reduce((sum,c)=>sum+Number(c.max||0),0);
 const rows=categories.length?categories.map(c=>`<tr><td>${esc(c.name)}</td><td style="text-align:right;white-space:nowrap">${Number(c.max||0)} point</td></tr>`).join(''):'<tr><td colspan="2">Ingen opgavetyper angivet</td></tr>';
 const overlay=document.createElement('div');
 overlay.id='libraryPointsConfirm';
 overlay.style='position:fixed;inset:0;background:#13213ab8;display:grid;place-items:center;padding:16px;z-index:50;overflow:auto';
 overlay.innerHTML=`<section class="card narrow" role="dialog" aria-modal="true" aria-labelledby="pointsConfirmTitle" style="width:min(100%,540px);max-height:90vh;overflow:auto;box-shadow:0 24px 100px #09142d50"><h2 id="pointsConfirmTitle">Kontrollér prøvens pointfordeling</h2><p class="hint">Er opgavetyperne og deres maksimale point aflæst korrekt?</p><div class="tablewrap"><table><thead><tr><th>Opgavetype</th><th style="text-align:right">Maks. point</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><th>I alt</th><th style="text-align:right">${total} point</th></tr></tfoot></table></div>${!total?'<p class="hint">Der er ikke registreret maksimale point. Du kan stadig gemme prøven og tilføje dem senere.</p>':''}<div class="actions"><button class="btn" id="pointsApprove">Godkend og gem</button><button class="btn outline" id="pointsBack">Tilbage og ret</button></div></section>`;
 document.body.appendChild(overlay);
 const close=()=>overlay.remove();
 overlay.querySelector('#pointsBack').onclick=close;
 overlay.querySelector('#pointsApprove').onclick=()=>{close();onApprove()};
 overlay.onclick=e=>{if(e.target===overlay)close()};
 overlay.querySelector('#pointsBack').focus();
}

function libraryEditor(id){
 const l=db.libraryTests.find(x=>x.id===id);if(!l)return;
 const v=libraryLatest(l),rawCats=(v.categories||[]).map(c=>c.max?`${c.name} 0/${c.max}`:c.name).join('\n');
 const rawGrades=(v.grades||[]).map(g=>`${g.min} - ${g.max}    ${g.grade}`).join('\n');
 modal('Rediger prøve i biblioteket',`<div class="field"><label>Prøvens navn</label><input id="libName" value="${esc(l.name)}"></div><div class="formgrid"><div class="field"><label>Fag</label><select id="libKind"><option value="spelling" ${l.kind==='spelling'?'selected':''}>Retskrivning</option><option value="reading" ${l.kind==='reading'?'selected':''}>Læsning</option></select></div><div class="field"><label>Klassetrin</label><select id="libGrade">${[7,8,9].map(g=>`<option value="${g}" ${l.gradeLevel===String(g)?'selected':''}>${g}. klasse</option>`).join('')}</select></div></div>${providerInput("libProvider",l.provider||"")}<div class="field"><label>Opgavetyper og pointfordeling (valgfrit)</label><textarea id="libCats" rows="6" placeholder="Fx: Komma 0/10&#10;Indsætningsdiktat 0/44">${esc(rawCats)}</textarea></div><div class="field"><label>Karaktergrænser (valgfrit)</label><textarea id="libGrades" rows="6" placeholder="Fx: 0 - 10    00&#10;11 - 20    02">${esc(rawGrades)}</textarea></div><p class="hint">Ændringer gælder nye prøver og klassetilknytninger uden elevregistreringer. Tidligere registrerede prøver bevares uændret.</p>`,()=>{
  const name=$('#libName').value.trim(),kind=$('#libKind').value,gradeLevel=$('#libGrade').value,raw=$('#libCats').value.trim(),gRaw=$('#libGrades').value.trim();
  if(!name)return alert('Angiv prøvens navn.');
  const parsed=parsePairs(raw),lines=raw.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  if(!validCategoryPaste(raw))return alert('Kontrollér opgavetyperne. Du kan indsætte direkte fra Alinea med navn og 0/point på hver sin linje.');
  const categories=parsed.length?parsed.map(x=>({id:uid(),name:x.name,max:x.max})):lines.map(x=>({id:uid(),name:x,max:0}));
  if(new Set(categories.map(c=>norm(c.name))).size!==categories.length)return alert('Der er gentagne opgavetyper.');
  const grades=parseGrades(gRaw);if(gRaw&&!grades.length)return alert('Karaktergrænserne blev ikke genkendt.');
  const max=categories.reduce((sum,c)=>sum+c.max,0);if(max&&grades.length){const err=validateGrades(grades,max);if(err)return alert(err)}
  const oldCats=(v.categories||[]).map(c=>[c.name,c.max]);const newCats=categories.map(c=>[c.name,c.max]);
  const contentChanged=JSON.stringify(oldCats)!==JSON.stringify(newCats)||JSON.stringify(v.grades||[])!==JSON.stringify(grades)||l.kind!==kind;
  confirmLibraryPoints(categories,()=>{
  // A rename is metadata, not a new assessment. Keep all class copies and
  // historical student results, but update the displayed test name everywhere.
  const previousName=l.name;
  if(name!==previousName){
    db.tests.filter(t=>t.libraryId===l.id&&!db.results.some(r=>r.testId===t.id)).forEach(t=>{t.name=name});
  }
  l.name=name;l.provider=$('#libProvider').value.trim();l.gradeLevel=gradeLevel;l.kind=kind;
  if(contentChanged)l.versions.push({number:v.number+1,name,categories,grades,createdAt:today()});
  else v.name=name;
  // Refresh only unused class copies, including copies left behind by earlier edits.
  const latest=libraryLatest(l);
  for(const t of db.tests){
   if(t.libraryId!==l.id||db.results.some(r=>r.testId===t.id))continue;
   t.categories=cloneTestData(latest.categories||[]).map(c=>({...c,id:uid()}));
   t.grades=cloneTestData(latest.grades||[]);
   t.libraryVersion=latest.number;t.kind=l.kind;
  }
  if(!save())return;$('#modal').remove();render();toast('Prøven er opdateret – tidligere resultater er uændrede');
  });
 },'Gem prøve');
}
function deleteLibrary(id){const l=db.libraryTests.find(x=>x.id===id);if(!l)return;
 if(!confirm(`Slet "${l.name}" fra det fælles prøvebibliotek?\n\nPrøver, som allerede er knyttet til klasser, og alle deres resultater bevares.`))return;
 db.libraryTests=db.libraryTests.filter(x=>x.id!==id);db.tests.filter(t=>t.libraryId===id).forEach(t=>{delete t.libraryId;delete t.libraryVersion});if(!save())return;render();toast('Prøven er fjernet fra biblioteket; klassernes data er bevaret');
}
const previousLibraryAction=action;
action=function(a,id){if(a==='library-use')return useLibrary(id);if(a==='library-edit')return libraryEditor(id);if(a==='library-delete')return deleteLibrary(id);return previousLibraryAction(a,id)};
// Oprettelse/redigering af klassens prøve: dato er ikke obligatorisk.
const oldLibraryTestEditor=testEditor;
testEditor=function(id){
 oldLibraryTestEditor(id);
 const date=$('#testDate')||$('#readingDate');if(date){date.value=id?(testBy(id)?.date||''):'';date.required=false;const lab=date.closest('.field')?.querySelector('label');if(lab)lab.textContent='Dato (valgfri)'}
 const btn=$('#modalSave');if(!btn)return;
 const oldSave=btn.onclick;
 btn.onclick=()=>{
  const before=new Set(db.tests.map(t=>t.id));const oldT=id?testBy(id):null;
  oldSave();
  const t=id?oldT:db.tests.find(x=>!before.has(x.id));if(!t||!db.tests.includes(t))return;
  if(!t.libraryId){
   const l={id:uid(),name:t.name,kind:kindOf(t),gradeLevel:libraryGrade(t),versions:[{number:1,name:t.name,categories:cloneTestData(t.categories||[]),grades:cloneTestData(t.grades||[]),createdAt:today()}]};
   db.libraryTests.push(l);t.libraryId=l.id;t.libraryVersion=1;save();
  }
 };
};
// Når pointfordelingen automatisk aflæses fra første resultat,
// udfyldes en endnu tom biblioteksskabelon uden at påvirke andre klasser.
const originalLibrarySave=save;
save=function(){
 if(Array.isArray(db.libraryTests))for(const t of db.tests){
  const l=db.libraryTests.find(x=>x.id===t.libraryId);if(!l)continue;
  const v=l.versions.find(x=>x.number===t.libraryVersion);
  if(v&&!(v.categories||[]).some(c=>c.max>0)&&(t.categories||[]).some(c=>c.max>0)){
   v.categories=cloneTestData(t.categories);if(!(v.grades||[]).length)v.grades=cloneTestData(t.grades||[]);
  }
 }
 return originalLibrarySave();
};
// Biblioteket er med i sikkerhedskopien og gendannes også ved import.
const originalLibraryBindBackup=bindBackup;
bindBackup=function(){originalLibraryBindBackup();const inp=$('#importBackup');if(!inp)return;
 inp.onchange=async e=>{const f=e.target.files?.[0];if(!f)return;try{
  const x=JSON.parse(await f.text());if(!x||!['sessions','students','tests','results'].every(k=>Array.isArray(x[k])))throw Error('Ukendt filformat');
  if(!confirm('Erstat ALLE data i denne browser med sikkerhedskopien?'))return;
  db={version:x.version||1,sessions:x.sessions,students:x.students,tests:x.tests,results:x.results,libraryTests:Array.isArray(x.libraryTests)?x.libraryTests:[],speed:x.speed&&["library","tests","results"].every(k=>Array.isArray(x.speed[k]))?x.speed:{library:[],tests:[],results:[]}};
  selectedSession=db.sessions[0]?.id||'';selectedStudent='';selectedTest='';ensureLibrary();save();render();toast('Sikkerhedskopien er gendannet, inklusive prøvebiblioteket');
 }catch(err){alert('Filen kunne ikke indlæses: '+err.message)}};
};
ensureLibrary();


// === SIKKER, BAGUDKOMPATIBEL OPRETTELSE AF PRØVER I BIBLIOTEKET ===
// Ingen eksisterende klassetilknytninger, prøver eller resultater flyttes eller slettes.
// Oprettelse her er helt uafhængig af valgt klasse og skoleår.
let libraryProviderFilter='all';
function providerNames(){
 return [...new Set((db.libraryTests||[]).map(l=>String(l.provider||'').trim()).filter(Boolean))]
  .sort((a,b)=>a.localeCompare(b,'da'));
}
function providerInput(id,value=''){
 return `<div class="field"><label for="${id}">Prøveudbyder (valgfrit)</label><input id="${id}" list="knownTestProviders" value="${esc(value)}" placeholder="Fx: Alinea" autocomplete="off"><datalist id="knownTestProviders">${providerNames().map(x=>`<option value="${esc(x)}"></option>`).join('')}</datalist><div class="hint">Skriv en ny udbyder, eller vælg et tidligere anvendt navn. Nye navne huskes automatisk, når prøven gemmes.</div></div>`;
}
function providerFilterMarkup(){
 const providers=providerNames();
 return `<div class="field"><label for="libraryProviderFilter">Prøveudbyder</label><select id="libraryProviderFilter"><option value="all" ${libraryProviderFilter==='all'?'selected':''}>Alle udbydere</option><option value="none" ${libraryProviderFilter==='none'?'selected':''}>Uden udbyder</option>${providers.map(x=>`<option value="${esc(x)}" ${libraryProviderFilter===x?'selected':''}>${esc(x)}</option>`).join('')}</select></div>`;
}
function providerMatches(l){return libraryProviderFilter==='all'||(libraryProviderFilter==='none'?!String(l.provider||'').trim():String(l.provider||'').trim()===libraryProviderFilter)}
function createStandaloneLibraryTest(){
 modal('Opret prøve i biblioteket',`<div class="formgrid"><div class="field"><label>Prøvens navn</label><input id="standaloneName" placeholder="Fx: Tandpasta og tandbørster"></div><div class="field"><label>Klassetrin</label><select id="standaloneGrade"><option value="7">7. klasse</option><option value="8">8. klasse</option><option value="9">9. klasse</option></select></div></div>
 ${providerInput("standaloneProvider")}<div class="field"><label>Opgavetyper (valgfrit)</label><textarea id="standaloneCats" rows="6" placeholder="Fx: Indsætningsdiktat&#10;Komma&#10;Fra nutid til datid"></textarea><div class="hint">Angiv eventuelt én opgavetype pr. linje. Du kan også skrive pointfordelingen som fx Komma 0/10. Manglende opgavetyper og point kan forsøges hentet fra første elevs resultat.</div></div>
 <div class="field"><label>Karaktergrænser (valgfrit)</label><textarea id="standaloneGrades" rows="5" placeholder="Fx: 0    -3&#10;1 - 22    00&#10;23 - 38    02"></textarea></div>
 <p class="hint">Prøven gemmes kun i biblioteket. Den knyttes først til en klasse, når du vælger »Brug prøve i klasse«.</p>`,()=>{
  const name=$('#standaloneName').value.trim(),gradeLevel=$('#standaloneGrade').value;
  const raw=$('#standaloneCats').value.trim(),gradeRaw=$('#standaloneGrades').value.trim();
  if(!name)return alert('Angiv prøvens navn.');
  const lines=raw.split(/\r?\n/).map(x=>x.trim()).filter(Boolean),pairs=parsePairs(raw);
  if(!validCategoryPaste(raw))return alert('Kontrollér opgavetyperne. Du kan indsætte direkte fra Alinea med navn og 0/point på hver sin linje.');
  const categories=pairs.length?pairs.map(x=>({id:uid(),name:x.name,max:x.max})):lines.map(x=>({id:uid(),name:x,max:0}));
  if(new Set(categories.map(x=>norm(x.name))).size!==categories.length)return alert('En opgavetype står flere gange.');
  const grades=parseGrades(gradeRaw);
  if(gradeRaw&&!grades.length)return alert('Karaktergrænserne blev ikke genkendt.');
  const max=categories.reduce((a,c)=>a+c.max,0);
  if(max&&grades.length){const err=validateGrades(grades,max);if(err)return alert(err)}
  confirmLibraryPoints(categories,()=>{
  const lib={id:uid(),name,provider:$('#standaloneProvider').value.trim(),kind:activeKind,gradeLevel,versions:[{number:1,name,categories,grades,createdAt:today()}]};
  if(!Array.isArray(db.libraryTests))db.libraryTests=[];
  db.libraryTests.push(lib);
  if(!save()){db.libraryTests.pop();return}
  $('#modal').remove();page='tests';render();toast('Prøven er gemt i biblioteket uden klassetilknytning');
  });
 },'Gem i biblioteket');
}
// Erstat kun bibliotekets visning. Bevar klassens prøver og registreringer.
renderTests=function(){
 ensureLibrary();
 const libs=db.libraryTests.filter(l=>l.kind===activeKind&&(libraryGradeFilter==='all'||l.gradeLevel===libraryGradeFilter))
  .sort((a,b)=>String(a.gradeLevel).localeCompare(String(b.gradeLevel))||a.name.localeCompare(b.name,'da'));
 const libView=head('Prøvebibliotek','Opret og genbrug prøver uafhængigt af klasser og skoleår.',
  `<button class="btn" data-action="standalone-library-create">+ Opret prøve</button>`)+
 `<section class="card library-card"><div class="lib-filter"><label for="libraryGradeFilter">Klassetrin</label><select id="libraryGradeFilter"><option value="all" ${libraryGradeFilter==='all'?'selected':''}>Alle klassetrin</option>${[7,8,9].map(g=>`<option value="${g}" ${libraryGradeFilter===String(g)?'selected':''}>${g}. klasse</option>`).join('')}</select></div>${libs.length?libs.map(libraryRow).join(''):'<p class="hint">Ingen prøver i biblioteket endnu.</p>'}</section>`;
 if(!session())return libView+'<p class="hint">Du kan oprette prøver uden at have valgt en klasse.</p>';
 const ts=tests().filter(t=>kindOf(t)===activeKind);
 return libView+`<h2 style="margin:22px 0 12px">Denne klasses prøver · ${esc(session().name)}</h2><div class="card">`+
 (ts.length?`<div class="tablewrap"><table><thead><tr><th>Prøve</th><th>Dato</th><th>Opgavetyper</th><th>Registreret</th><th></th></tr></thead><tbody>${ts.map(t=>`<tr><td><strong>${esc(t.name)}</strong></td><td>${esc(dkDate(t.date)||'—')}</td><td>${t.categories.length}</td><td>${registrationSummary(t)}</td><td><button class="linkbtn" data-action="edit-test" data-id="${t.id}">Rediger</button> <button class="btn small danger" data-action="delete-admin-test" data-id="${t.id}">Slet</button></td></tr>`).join('')}</tbody></table></div>`:'<p class="hint">Ingen prøver er knyttet til denne klasse endnu. Vælg »Brug prøve i klasse« i biblioteket.</p>')+'</div>';
};
// Klasse vælges eksplicit ved tilknytning; tidligere resultater kopieres aldrig.
useLibrary=function(id){
 const lib=db.libraryTests.find(l=>l.id===id);if(!lib)return;
 if(!db.sessions.length)return alert('Opret først en klasse under Klasser & skoleår.');
 const version=libraryLatest(lib);
 modal('Brug prøve i klasse',`<p><strong>${esc(lib.name)}</strong> · ${esc(lib.gradeLevel)}. klasse</p>
 <div class="field"><label>Klasse</label><select id="standaloneTarget">${opts(db.sessions,selectedSession,s=>s.name+' · '+s.year)}</select></div>
 <div class="field"><label>Planlagt dato (valgfri)</label><input id="standaloneDate" type="date"></div>
 <p class="hint">Prøveopsætningen kopieres til klassen. Andre klassers resultater ændres ikke.</p>`,()=>{
  const target=$('#standaloneTarget').value;
  if(!db.sessions.some(s=>s.id===target))return alert('Vælg en klasse.');
  if(db.tests.some(t=>t.sessionId===target&&t.libraryId===lib.id))return alert('Prøven er allerede knyttet til denne klasse.');
  const t={id:uid(),sessionId:target,name:version.name||lib.name,date:$('#standaloneDate').value,kind:lib.kind,
   categories:cloneTestData(version.categories||[]).map(c=>({...c,id:uid()})),
   grades:cloneTestData(version.grades||[]),libraryId:lib.id,libraryVersion:version.number};
  db.tests.push(t);
  if(!save()){db.tests.pop();return}
  selectedSession=target;selectedTest=t.id;$('#modal').remove();page='tests';render();toast('Prøven er knyttet til klassen');
 },'Tilføj til klassen');
};
const safePreviousAction=action;
action=function(a,id){
 if(a==='standalone-library-create'||a==='new-test')return createStandaloneLibraryTest();
 return safePreviousAction(a,id);
};
// Eksisterende backup/import fra forrige udgave bevares; libraryTests indgår i begge.
// Ingen engangsmigration eller automatisk frigørelse af tidligere klasseprøver.


// Klasseprøver uden registreringer kan frigøres manuelt.
// Intet flyttes automatisk ved indlæsning eller import af sikkerhedskopier.
function detachUnusedClassTests(){
 const ss=session();if(!ss)return alert('Vælg først en klasse.');
 ensureLibrary();
 const unused=db.tests.filter(t=>t.sessionId===ss.id&&!db.results.some(r=>r.testId===t.id));
 if(!unused.length)return alert('Der er ingen ubrugte prøver at frigøre i denne klasse.');
 const names=unused.map(t=>'• '+t.name).join('\n');
 if(!confirm(`Frigør ${unused.length} ubrugte prøve(r) fra ${ss.name}?\n\n${names}\n\nPrøverne bliver liggende i det fælles bibliotek, men fjernes fra denne klasses prøveliste. Ingen prøver med elevregistreringer berøres.`))return;
 // Tag snapshot før ændring; rollback hvis browserlagring fejler.
 const oldTests=db.tests;
 db.tests=db.tests.filter(t=>!unused.some(u=>u.id===t.id));
 if(!save()){db.tests=oldTests;return}
 if(unused.some(t=>t.id===selectedTest))selectedTest='';
 render();toast(`${unused.length} ubrugte prøver frigjort fra klassen`);
}
const oldSafeAction=action;
action=function(a,id){
 if(a==='detach-unused-tests')return detachUnusedClassTests();
 return oldSafeAction(a,id);
};
const safeClassRenderTests=renderTests;
renderTests=function(){
 const html=safeClassRenderTests();
 const ss=session();
 if(!ss)return html;
 const unused=db.tests.filter(t=>t.sessionId===ss.id&&!db.results.some(r=>r.testId===t.id));
 if(!unused.length)return html;
 const marker='<h2 style="margin:22px 0 12px">Denne klasses prøver';
 const btn=`<div class="unused-test-tools"><button class="btn small outline" data-action="detach-unused-tests">Frigør ${unused.length} ubrugte prøve${unused.length===1?'':'r'} fra klassen</button><span class="hint">Kun prøver uden elevregistreringer. De bevares i biblioteket.</span></div>`;
 const at=html.indexOf(marker);
 return at>=0?html.slice(0,at)+btn+html.slice(at):html;
};
// Diagrammet skal bruge hele den tilgængelige bredde og rulle vandret ved mange prøver.
// Det oprindelige SVG-viewBox bevares, så søjler, kurver og median ikke forskydes.
const fullWidthComboChart=comboChart;
comboChart=function(studentId){
 const html=fullWidthComboChart(studentId);
 const n=tests().length;
 if(!n)return html;
 const minWidth=Math.max(860,n*115);
 return html.replace('<div class="student-chart-scroll"><svg ',
 `<div class="student-chart-scroll"><svg style="width:100%;min-width:${minWidth}px;height:auto" `);
};


// === Adskilt bibliotek og registrering uden mellemtrin ===
// Ingen migrering eller sletning af klassers eksisterende prøver og resultater.
const focusedLibraryRow=libraryRow;
libraryRow=function(l){
 const label=l.kind==='reading'?'Læsning':'Retskrivning';
 return `<section class="lib-row"><div class="lib-row-main"><div><strong>${esc(l.name)}</strong><div class="hint">${label} · ${esc(l.gradeLevel)}. klasse${l.provider?` · ${esc(l.provider)}`:""}</div></div><div class="lib-actions"><button class="btn small outline" data-action="library-edit" data-id="${l.id}">Rediger</button><button class="btn small danger" data-action="library-delete" data-id="${l.id}">Slet</button></div></div></section>`;
};
renderTests=function(){
 ensureLibrary();
 const libs=db.libraryTests.filter(l=>l.kind===activeKind&&(libraryGradeFilter==='all'||l.gradeLevel===libraryGradeFilter)&&providerMatches(l))
  .sort((a,b)=>String(a.gradeLevel).localeCompare(String(b.gradeLevel))||a.name.localeCompare(b.name,'da'));
 return head('Prøvebibliotek','Prøveskabeloner til alle klasser og skoleår.',`<button class="btn" data-action="standalone-library-create">+ Opret prøve</button>`)+
 `<section class="card library-card"><div class="lib-filter"><div class="field"><label for="libraryGradeFilter">Klassetrin</label><select id="libraryGradeFilter"><option value="all" ${libraryGradeFilter==='all'?'selected':''}>Alle klassetrin</option>${[7,8,9].map(g=>`<option value="${g}" ${libraryGradeFilter===String(g)?'selected':''}>${g}. klasse</option>`).join('')}</select></div>${providerFilterMarkup()}</div>${libs.length?libs.map(libraryRow).join(''):'<p class="hint">Ingen prøver matcher de valgte filtre.</p>'}</section>`;
};
function entryLibraryOptions(){
 ensureLibrary();
 const attached=tests().filter(t=>kindOf(t)===activeKind);
 const library=db.libraryTests.filter(l=>l.kind===activeKind).sort((a,b)=>String(a.gradeLevel).localeCompare(String(b.gradeLevel))||a.name.localeCompare(b.name,'da'));
 return `<div class="entry-library-chooser card"><div class="field"><label for="entryLibraryPicker">Vælg prøve til registrering</label><select id="entryLibraryPicker"><option value="">Vælg en prøve…</option>${attached.length?`<optgroup label="Allerede brugt i klassen">${attached.map(t=>`<option value="test:${t.id}" ${selectedTest===t.id?'selected':''}>${esc(t.name)}</option>`).join('')}</optgroup>`:''}${library.length?`<optgroup label="Fra prøvebiblioteket">${library.map(l=>`<option value="lib:${l.id}">${esc(l.name)} (${esc(l.gradeLevel)}. klasse)</option>`).join('')}</optgroup>`:''}</select><div class="hint">En prøve fra biblioteket bliver automatisk knyttet til klassen, når du vælger den. Tidligere registreringer bevares.</div></div></div>`;
}
const entryBeforeLibraryPicker=renderEntry;
renderEntry=function(){
 if(!session())return entryBeforeLibraryPicker();
 if(!students().length)return entryBeforeLibraryPicker();
 const attached=tests().filter(t=>kindOf(t)===activeKind);
 const original=attached.length?entryBeforeLibraryPicker():head('Registrering','Vælg en prøve fra biblioteket for at begynde.');
 // Vælg prøve først, så det fungerer også for en klasse uden tidligere prøver.
 const chooser=entryLibraryOptions();
 const headEnd=original.indexOf('</header>');
 if(headEnd>=0)return original.slice(0,headEnd+9)+chooser+original.slice(headEnd+9);
 const gridStart=original.indexOf('<div class="grid entry-layout">');
 if(gridStart>=0)return original.slice(0,gridStart)+chooser+original.slice(gridStart);
 return original+chooser;
};
const bindBeforeLibraryPicker=bind;
bind=function(){
 bindBeforeLibraryPicker();
 const picker=$('#entryLibraryPicker');if(!picker)return;
 picker.onchange=()=>{
  const value=picker.value;if(!value)return;
  if(!canLeave()){picker.value=selectedTest?'test:'+selectedTest:'';return}
  if(value.startsWith('test:')){selectedTest=value.slice(5);render();return}
  if(!value.startsWith('lib:'))return;
  const lib=db.libraryTests.find(l=>l.id===value.slice(4));if(!lib)return;
  const existing=db.tests.find(t=>t.sessionId===selectedSession&&t.libraryId===lib.id&&db.results.some(r=>r.testId===t.id));
  if(existing){selectedTest=existing.id;render();return}
  // A temporary in-memory test is needed by the existing registration form.
  // It is NOT persisted until the first student result is saved.
  db.tests=db.tests.filter(t=>!t._registrationDraft);
  const v=libraryLatest(lib);
  const t={id:uid(),sessionId:selectedSession,name:v.name||lib.name,date:'',kind:lib.kind,
   categories:cloneTestData(v.categories||[]).map(c=>({...c,id:uid()})),grades:cloneTestData(v.grades||[]),
   libraryId:lib.id,libraryVersion:v.number,_registrationDraft:true};
  db.tests.push(t);selectedTest=t.id;dirty=false;render();
 };
};
// Slet den midlertidige oprydningsknap fra grænsefladen; ingen data ændres.


// Registrering: kun én synlig prøvevælger; allerede registrerede prøver vises med dato.
function entryDisplayDate(date){
 if(!date)return '';
 const m=String(date).match(/^(\d{4})-(\d{2})-(\d{2})$/);
 return m?`${m[3]}.${m[2]}.${m[1]}`:String(date);
}
entryLibraryOptions=function(){
 ensureLibrary();
 const attached=tests().filter(t=>kindOf(t)===activeKind);
 const linked=new Set(attached.map(t=>t.libraryId).filter(Boolean));
 const library=db.libraryTests.filter(l=>l.kind===activeKind&&!linked.has(l.id))
  .sort((a,b)=>String(a.gradeLevel).localeCompare(String(b.gradeLevel))||a.name.localeCompare(b.name,'da'));
 const used=attached.filter(t=>db.results.some(r=>r.testId===t.id));
 const pending=attached.filter(t=>!db.results.some(r=>r.testId===t.id));
 const option=t=>{
  const resultDates=db.results.filter(r=>r.testId===t.id).map(r=>r.takenDate).filter(Boolean).sort();
  const date=t.date||resultDates[0]||'';
  return `<option value="test:${esc(t.id)}" ${selectedTest===t.id?'selected':''}>${esc(t.name)}${date?' – '+esc(dkDate(date)):''}</option>`;
 };
 return `<div class="entry-library-chooser card"><div class="field"><label for="entryLibraryPicker">Vælg prøve til registrering</label><select id="entryLibraryPicker"><option value="">Vælg en prøve…</option>${used.length?`<optgroup label="Allerede registreret i klassen">${used.map(option).join('')}</optgroup>`:''}${pending.length?`<optgroup label="Klar til registrering">${pending.map(option).join('')}</optgroup>`:''}${library.length?`<optgroup label="Fra prøvebiblioteket">${library.map(l=>`<option value="lib:${esc(l.id)}">${esc(l.name)} (${esc(l.gradeLevel)}. klasse)</option>`).join('')}</optgroup>`:''}</select><div class="hint">Vælg en prøve direkte her. Prøver med registreringer vises med prøvedato, hvis den er kendt.</div></div></div>`;
};
const entryWithTwoSelectors=renderEntry;
renderEntry=function(){
 const html=entryWithTwoSelectors();
 // Den gamle prøvevælger er kun bevaret skjult af hensyn til eksisterende
 // registreringshændelser. Der er kun én synlig dropdown.
 return html.replace(/<div class="field"><label>Prøve<\/label><select id="entryTest">([\s\S]*?)<\/select><\/div>/,
  '<div hidden aria-hidden="true"><select id="entryTest">$1</select></div>');
};


// Sortér prøvebiblioteket i registrering efter den aktuelt valgte klasses trin.
// Allerede anvendte klasseprøver forbliver øverst med deres prøvedato.
function selectedRegistrationGrade(){
 const name=String(session()?.name||'').trim();
 const m=name.match(/^(?:klasse\s*)?(7|8|9)(?=\D|$)/i);
 return m?m[1]:null;
}

// A library choice is a transient draft. Only saving an actual student
// registration commits it to the class. Legacy unused class tests remain
// untouched in storage for backward compatibility.
const persistBeforeDeferredTests=save;
save=function(){
 const drafts=db.tests.filter(t=>t._registrationDraft);
 if(!drafts.length)return persistBeforeDeferredTests();
 db.tests=db.tests.filter(t=>!t._registrationDraft);
 try{return persistBeforeDeferredTests()}
 finally{db.tests.push(...drafts)}
};
const commitDeferredTest=()=>{
 const t=testBy(selectedTest);
 if(t?._registrationDraft){delete t._registrationDraft;return t}
 return null;
};
const originalSaveEntryDeferred=saveEntry;
saveEntry=function(next){
 // The original handler validates before writing; wrap the result write
 // instead of committing a draft before validation.
 return originalSaveEntryDeferred(next);
};
const originalSaveReadingDeferred=saveReading;
saveReading=function(next){return originalSaveReadingDeferred(next)};
const previousRenderEntryDeferred=renderEntry;
renderEntry=function(){
 // Prevent old unused class tests from being presented as used.
 return previousRenderEntryDeferred();
};
entryLibraryOptions=function(){
 ensureLibrary();
 const grade=selectedRegistrationGrade();
 const all=db.tests.filter(t=>t.sessionId===selectedSession&&kindOf(t)===activeKind);
 const used=all.filter(t=>!t._registrationDraft&&db.results.some(r=>r.testId===t.id));
 const linked=new Set(used.map(t=>t.libraryId).filter(Boolean));
 const library=db.libraryTests.filter(l=>l.kind===activeKind&&!linked.has(l.id))
  .sort((a,b)=>String(a.name).localeCompare(String(b.name),'da'));
 const matching=grade?library.filter(l=>String(l.gradeLevel)===grade):library;
 const other=grade?library.filter(l=>String(l.gradeLevel)!==grade):[];
 const option=t=>{
  const dates=db.results.filter(r=>r.testId===t.id).map(r=>r.takenDate).filter(Boolean).sort();
  const date=t.date||dates[0]||'';
  return `<option value="test:${esc(t.id)}" ${selectedTest===t.id?'selected':''}>${esc(t.name)}${date?' – '+esc(dkDate(date)):''}</option>`;
 };
 const libOption=l=>`<option value="lib:${esc(l.id)}" ${db.tests.some(t=>t._registrationDraft&&t.libraryId===l.id&&t.id===selectedTest)?'selected':''}>${esc(l.name)} (${esc(l.gradeLevel)}. klasse)</option>`;
 const group=(label,arr,format)=>arr.length?`<optgroup label="${label}">${arr.map(format).join('')}</optgroup>`:'';
 return `<div class="entry-library-chooser card"><div class="field"><label for="entryLibraryPicker">Vælg prøve til registrering</label><select id="entryLibraryPicker"><option value="">Vælg en prøve…</option>${group('Allerede anvendte prøver',used,option)}${group(grade?`Fra prøvebiblioteket – ${grade}. klasse`:'Fra prøvebiblioteket',matching,libOption)}${group('Fra prøvebiblioteket – andre klassetrin',other,libOption)}</select><div class="hint">En prøve fra biblioteket knyttes først til klassen, når du gemmer den første elevregistrering.</div></div></div>`;
};

// Bind provider filtering alongside the existing grade filter.
const bindBeforeProviderFilter=bind;
bind=function(){
 bindBeforeProviderFilter();
 const filter=$('#libraryProviderFilter');
 if(filter)filter.onchange=()=>{libraryProviderFilter=filter.value;render()};
};


// Vis prøvedato fra første gemte elevregistrering, også for biblioteksprøver
// uden dato på selve skabelonen. Ryd samtidig de overflødige KPI-tekster.
const overviewBeforeCleanup=renderOverview;
renderOverview=function(){
 let html=overviewBeforeCleanup();
 if(!session())return html;
 // Fjern kun hele kortet "Registreringer" – ikke de øvrige nøgletal.
 html=html.replace(/<div class="card"><div class="stat-label">Registreringer<\/div><div class="stat-value">[^<]*<\/div><div class="stat-foot">Inkl\. fravær<\/div><\/div>/,'');
 html=html.replace(/<div class="stat-foot">Oprettet i skoleåret<\/div>/,'');
 html=html.replace(/<div class="stat-foot">Registrerede prøver<\/div>/,'');
 // Opdater dato-kolonnen i "Seneste prøver" ud fra gemte resultater.
 const start=html.indexOf('<h2>Seneste prøver</h2>');
 if(start>=0){
  const tableStart=html.indexOf('<tbody>',start);
  const tableEnd=html.indexOf('</tbody>',tableStart);
  if(tableStart>=0&&tableEnd>=0){
   const rows=[...tests()].reverse().slice(0,6);
   let section=html.slice(tableStart,tableEnd);
   rows.forEach(t=>{
    const d=effectiveTestDate(t);
    if(!d)return;
    const needle=`<tr><td>${esc(t.name)}</td><td>${esc(dkDate(t.date)||'—')}</td>`;
    const replacement=`<tr><td>${esc(t.name)}</td><td>${esc(d)}</td>`;
    section=section.replace(needle,replacement);
   });
   html=html.slice(0,tableStart)+section+html.slice(tableEnd);
  }
 }
 return html;
};

document.addEventListener('click',e=>{
 const button=e.target.closest('[data-training-sort]');
 if(!button)return;
 const key=button.dataset.trainingSort;
 if(!['name','rate','needs'].includes(key))return;
 trainingSort=trainingSort.key===key?
  {...trainingSort,dir:-trainingSort.dir,kind:activeKind}:
  {key,dir:key==='name'?1:-1,kind:activeKind};
 const section=document.querySelector('.training-overview');
 if(section)section.outerHTML=trainingOverview();
});

const originalRenderDanishDates=render;
render=function(){
 originalRenderDanishDates();
 const root=document.querySelector('#view');
 if(!root)return;
 const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
 const nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);
 for(const node of nodes){
  if(node.parentElement?.closest('script,style,textarea,option'))continue;
  node.textContent=node.textContent.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g,(_,y,m,d)=>`${d}.${m}.${y}`);
 }
};

// Klasseoverblik: resultatkort pr. afholdt prøve. Skabeloner i biblioteket ændres ikke.
function classTestResultCard(t){
 const rr=results().filter(r=>r.testId===t.id);
 const valid=rr.filter(r=>computed(r));
 const classStudentIds=new Set(students().map(s=>s.id));
 const completedStudentIds=new Set(valid.filter(r=>classStudentIds.has(r.studentId)).map(r=>r.studentId));
 const registeredStudentIds=new Set(rr.filter(r=>classStudentIds.has(r.studentId)).map(r=>r.studentId));
 const withoutResult=Math.max(0,registeredStudentIds.size-completedStudentIds.size);
 const notRegistered=Math.max(0,classStudentIds.size-registeredStudentIds.size);
 const statusExplanation=[withoutResult?`${withoutResult} registreret uden resultat`:null,notRegistered?`${notRegistered} endnu ikke registreret`:null].filter(Boolean).join(' · ');
 const date=effectiveTestDate(t);
 const segment=(n,color)=>n>0?`<span style="background:${color};flex:${n}"></span>`:'';
 const totals=(t.categories||[]).map((cat,i)=>{
  let right=0,wrong=0,blank=0,participants=0;
  for(const r of valid){
   const err=Number(r.errors?.[cat.id]);
   if(!Number.isFinite(err)||err<0||err>Number(cat.max))continue;
   const b=kindOf(t)==='reading'?Number(r.blanks?.[cat.id]||0):0;
   if(!Number.isFinite(b)||b<0||b>err)continue;
   right+=Number(cat.max)-err;wrong+=err-b;blank+=b;participants++;
  }
  return {name:kindOf(t)==='reading'?`Tekst ${i+1}`:cat.name,right,wrong,blank,participants,max:participants*Number(cat.max)};
 });
 const right=totals.reduce((s,x)=>s+x.right,0),wrong=totals.reduce((s,x)=>s+x.wrong,0),blank=totals.reduce((s,x)=>s+x.blank,0);
 const total=right+wrong+blank;
 const percent=total?right/total*100:NaN;
 const rows=totals.map(x=>`<div class="result-segment-row"><span>${esc(x.name)}</span><div class="segbar">${segment(x.right,'#29956c')}${segment(x.wrong,'#db9347')}${segment(x.blank,'#b6becb')}</div><strong>${x.max?`${pct(x.right/x.max*100)}`:'—'}</strong></div>`).join('');
 return `<details class="result-card class-test-card" data-class-test="${esc(t.id)}"><summary><strong>${esc(t.name)}</strong><span>${esc(dkDate(date)||'Ingen dato')} · ${valid.length} gennemført · ${pct(percent)} rigtige</span></summary>
 <div class="result-card-body"><div class="row between" style="gap:12px;flex-wrap:wrap;margin-bottom:14px"><p class="hint" style="margin:0">${completedStudentIds.size} af ${classStudentIds.size} elever har gennemført prøven.${statusExplanation?` ${statusExplanation}. Disse elever indgår ikke i statistikken.`:''} Resultaterne nedenfor bygger kun på gennemførte prøver.</p><button type="button" class="btn small outline" data-edit-class-test="${esc(t.id)}">Rediger prøve</button></div>
 ${valid.length?`<div class="result-metrics"><div><strong>${pct(right/total*100)}</strong><small>Rigtige</small></div><div><strong>${pct(wrong/total*100)}</strong><small>Forkerte</small></div><div><strong>${pct(blank/total*100)}</strong><small>Blanke</small></div></div><div class="segbar mainbar">${segment(right,'#29956c')}${segment(wrong,'#db9347')}${segment(blank,'#b6becb')}</div>${rows}<div class="result-legend"><span>🟩 Rigtige</span><span>🟧 Forkerte</span><span>⬜ Blanke</span></div><p class="hint">Procenten ved hver ${kindOf(t)==='reading'?'tekst':'opgavetype'} er klassens samlede rigtighed.</p>`:'<p class="hint">Ingen gennemførte elevresultater endnu.</p>'}</div></details>`;
}
const overviewBeforeClassTestCards=renderOverview;
renderOverview=function(){
 const html=overviewBeforeClassTestCards();
 if(!session())return html;
 const tt=tests();
 return html+`<section class="card class-test-overview"><h2>Resultatkort – hver prøve</h2><p class="hint">Åbn en prøve for at se klassens samlede resultater fordelt på ${activeKind==='reading'?'tekster':'opgavetyper'} og rette oplysninger om prøveafholdelsen.</p>${tt.length?tt.map(classTestResultCard).join(''):'<p class="hint">Ingen prøver endnu.</p>'}</section>`;
};
function editClassTestDetails(id){
 const t=testBy(id);
 if(!t||t.sessionId!==selectedSession||kindOf(t)!==activeKind)return;
 const existing=results().filter(r=>r.testId===id);
 const dates=[...new Set(existing.map(r=>r.takenDate).filter(Boolean))];
 const oldDate=effectiveTestDate(t)||today();
 modal('Rediger prøve',`<p class="hint">Ændringerne gælder kun denne klasses afholdelse – ikke prøveskabelonen i biblioteket.</p>
 <div class="field"><label for="classTestName">Prøvens navn</label><input id="classTestName" value="${esc(t.name)}"></div>
 <div class="field"><label for="classTestDate">Prøvedato</label><input type="date" id="classTestDate" value="${esc(oldDate)}"></div>
 <p class="hint">${existing.length} elevregistreringer er knyttet til prøven.${dates.length>1?' Eleverne har forskellige registrerede prøvedatoer.':''} Hvis du ændrer datoen, bliver du spurgt, om alle registreringer skal opdateres.</p>`,()=>{
  const name=$('#classTestName').value.trim(),newDate=$('#classTestDate').value;
  if(!name)return alert('Skriv prøvens navn.');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(newDate))return alert('Vælg en gyldig prøvedato.');
  const dateChanged=newDate!==oldDate;
  let updateResults=false;
  if(dateChanged&&existing.length){
   updateResults=confirm(`Vil du ændre prøvedatoen til ${dkDate(newDate)} for alle ${existing.length} elevregistreringer på denne prøve?\n\nDet overskriver også eventuelle individuelle prøvedatoer.\n\nOK = opdater alle datoer. Annuller = afbryd uden at gemme.`);
   if(!updateResults)return;
  }
  const previous={name:t.name,date:t.date,dates:existing.map(r=>r.takenDate)};
  t.name=name;t.date=newDate;
  if(updateResults)existing.forEach(r=>r.takenDate=newDate);
  if(!save()){
   t.name=previous.name;t.date=previous.date;
   existing.forEach((r,i)=>r.takenDate=previous.dates[i]);
   return;
  }
  $('#modal')?.remove();render();toast('Prøvens oplysninger er opdateret');
 },'Gem ændringer');
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-edit-class-test]');
 if(!b)return;
 e.preventDefault();e.stopPropagation();
 editClassTestDetails(b.dataset.editClassTest);
});

// Klasseoverblik: sorterbare elevtabeller (skoleår og hver prøve).
// Kun læsning af eksisterende data; ændrer ikke registreringer eller skabeloner.
const studentOverviewSort={all:{key:'name',dir:1},byTest:{}};
function studentOverviewRows(testId){
 const ts=testId?[testBy(testId)].filter(Boolean):tests();
 return students().map(s=>{
  const entries=ts.map(t=>resultOf(s.id,t.id));
  const completed=entries.map(r=>r?computed(r):null).filter(c=>c&&Number.isFinite(c.max)&&c.max>0);
  const correct=completed.reduce((n,c)=>n+c.correct,0),max=completed.reduce((n,c)=>n+c.max,0);
  const grades=entries.map((r,i)=>{if(!r||r.status)return null;const c=computed(r);return c?.grade!=null&&c.grade!==''&&Number.isFinite(Number(c.grade))?Number(c.grade):null}).filter(n=>n!==null);
  const present=entries.filter(Boolean).length;
  const status=testId?(entries[0]?.status?statusLabel(entries[0].status):completed.length?'Gennemført':entries[0]?'Uden resultat':'Ikke registreret'):(completed.length===0?(present?'Ingen gennemførte':'Ikke registreret'):'');
  return {name:s.name,completed:completed.length,total:ts.length,percent:max?correct/max*100:null,grade:grades.length?grades.reduce((a,b)=>a+b,0)/grades.length:null,gradeLabel:testId&&grades.length?String(computed(entries[0]).grade):grades.length?fmt(grades.reduce((a,b)=>a+b,0)/grades.length):'—',status};
 });
}
function studentOverviewTable(testId=''){
 const key=testId||'all',sort=testId?(studentOverviewSort.byTest[key]||{key:'name',dir:1}):studentOverviewSort.all;
 const rows=studentOverviewRows(testId).sort((a,b)=>{
  let d=0;
  if(sort.key==='name')d=a.name.localeCompare(b.name,'da');
  else if(sort.key==='completed')d=a.completed-b.completed;
  else if(sort.key==='percent'||sort.key==='grade'){
   const av=a[sort.key],bv=b[sort.key];
   if(av===null&&bv!==null)return 1;
   if(bv===null&&av!==null)return -1;
   d=av===null?0:av-bv;
  }
  return d*sort.dir||a.name.localeCompare(b.name,'da');
 });
 const heading=(key,label)=>`<button type="button" class="training-sort" data-student-overview-sort="${key}" data-student-overview-test="${esc(testId)}" aria-label="Sortér efter ${label}">${label}${sort.key===key?(sort.dir===1?' ↑':' ↓'):' ↕'}</button>`;
 return `<div class="tablewrap student-overview-table" data-student-overview-table="${esc(testId||'all')}"><table><thead><tr><th>${heading('name','Elev')}</th><th class="right">${heading('completed',testId?'Gennemført':'Prøver')}</th><th class="right">${heading('percent','Rigtighed')}</th><th class="right">${heading('grade',testId?'Karakter':'Gns. karakter')}</th></tr></thead><tbody>${rows.map(r=>`<tr><td><strong>${esc(r.name)}</strong>${r.status?`<div class="hint" style="font-size:.78rem">${esc(r.status)}</div>`:''}</td><td class="right">${r.completed}/${r.total}</td><td class="right">${r.percent===null?'—':pct(r.percent)}</td><td class="right">${esc(r.gradeLabel)}</td></tr>`).join('')}</tbody></table></div>`;
}
const classTestCardBeforeStudentTables=classTestResultCard;
classTestResultCard=function(t){
 const html=classTestCardBeforeStudentTables(t);
 const extra=`<div class="divider"></div><details class="student-overview-disclosure"><summary style="cursor:pointer;font-weight:650;padding:12px 0">Elevernes resultater – vis oversigt</summary><p class="hint">Klik på en kolonneoverskrift for at sortere eleverne.</p>${studentOverviewTable(t.id)}</details>`;
 return html.replace('</div></details>',extra+'</div></details>');
};
const overviewBeforeStudentTables=renderOverview;
renderOverview=function(){
 const html=overviewBeforeStudentTables();
 if(!session())return html;
 const section=`<section class="card"><details class="student-overview-disclosure"><summary style="cursor:pointer;font-weight:650;font-size:1.2rem;padding:6px 0">Elevernes samlede resultater – vis oversigt</summary><p class="hint">Alle prøver i det valgte skoleår. Rigtighed beregnes ud fra samlede point; karakteren er gennemsnittet af de prøver, der har en karakter. Klik på kolonneoverskrifterne for at sortere.</p>${studentOverviewTable()}</details></section>`;
 return html.replace('<section class="card class-test-overview">',section+'<section class="card class-test-overview">');
};
document.addEventListener('click',event=>{
 const btn=event.target.closest('[data-student-overview-sort]');
 if(!btn)return;
 event.preventDefault();event.stopPropagation();
 const id=btn.dataset.studentOverviewTest||'',key=btn.dataset.studentOverviewSort;
 const current=id?(studentOverviewSort.byTest[id]||{key:'name',dir:1}):studentOverviewSort.all;
 const next={key,dir:current.key===key?-current.dir:(key==='name'?1:-1)};
 if(id)studentOverviewSort.byTest[id]=next;else studentOverviewSort.all=next;
 const table=btn.closest('[data-student-overview-table]');
 if(table)table.outerHTML=studentOverviewTable(id);
});

// Tegn først siden, når alle udvidelser til Overblik og render er indlæst.
// Læsehastighed: separate data, shared classes and student identities.
let speedMode=false,speedTest='',speedStudent='';
function speedData(){return db.speed||(db.speed={library:[],tests:[],results:[]})}
const speedTests=()=>speedData().tests.filter(t=>t.sessionId===selectedSession).sort((a,b)=>a.date.localeCompare(b.date));
function speedCalc(t,r){if(!t||!r||r.status)return null;const w=Number.isFinite(r.seconds)&&r.seconds>0?t.words*60/r.seconds:null,f=Number.isInteger(r.correct)&&r.correct>=0&&r.correct<=t.questions?r.correct/t.questions*100:null;return w===null&&f===null?null:{w,f,j:w!==null&&f!==null?w*f/100:null}}
function speedStatus(t,r){if(r?.status==='absent')return 'Fraværende';if(r?.status==='technical')return 'Teknisk fejl';const c=speedCalc(t,r);return !c?'Ikke registreret':c.w===null?'Mangler tid':c.f===null?'Mangler svar':'Gennemført'}
function speedValidPartial(t,r){return (!r.raw||Number.isSafeInteger(r.seconds)&&r.seconds>0)&&(r.answer===''||Number.isInteger(r.correct)&&r.correct>=0&&r.correct<=t.questions)}
function speedTime(s){return `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`}
function speedParse(s){const m=String(s).trim().match(/^(\d+):([0-5]\d)$/);return m?Number(m[1])*60+Number(m[2]):0}
function speedHistory(id){const ids=new Set([id]);let changed=true;while(changed){changed=false;for(const s of db.students){if(s.previousStudentId&&(ids.has(s.id)||ids.has(s.previousStudentId))){for(const x of [s.id,s.previousStudentId])if(!ids.has(x)){ids.add(x);changed=true}}}}return speedData().results.filter(r=>ids.has(r.studentId)).map(r=>({r,t:speedData().tests.find(t=>t.id===r.testId)})).filter(x=>x.t&&db.sessions.some(s=>s.id===x.t.sessionId)).sort((a,b)=>a.t.date.localeCompare(b.t.date))}
function speedMedian(t,key){return median(speedData().results.filter(r=>r.testId===t.id&&db.students.some(s=>s.id===r.studentId&&s.sessionId===t.sessionId)).map(r=>speedCalc(t,r)?.[key]).filter(Number.isFinite))}
function speedTable(headers,rows){return `<div style="overflow:auto"><table class="speed-sort"><thead><tr>${headers.map((h,i)=>`<th><button type="button" class="btn outline small" data-speed-sort="${i}">${esc(h)} ↕</button></th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(v=>`<td data-value="${esc(v??'')}">${typeof v==='number'?fmt(v):esc(v??'—')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`}
function speedGoal(t){const name=db.sessions.find(s=>s.id===(t?.sessionId||selectedSession))?.name||'';const grade=Number(t?.gradeLevel||name.match(/(?:^|\b)([789])(?=\D|$)/)?.[1]);return ({7:[200,225],8:[225,250],9:[250,null]})[grade]||null}
function speedChart(points,keys,labels,limit){
 const percent=limit===100, colors=['#2563eb','#059669','#a855f7'];
 const goals=percent?[]:points.map(p=>p.goal||null), fallback=percent?null:speedGoal(null);
 const highest=Math.max(0,...points.flatMap(p=>keys.map(k=>Number.isFinite(p[k])?p[k]:0)),...goals.filter(Boolean).map(g=>g[1]??g[0]),fallback?.[1]??fallback?.[0]??0);
 const max=percent?100:Math.max(300,Math.ceil((highest+10)/50)*50),step=percent?25:Math.max(50,Math.ceil(max/400)*50);
 const width=Math.max(750,points.length*110+120),left=85,right=width-30,top=32,bottom=230;
 const x=i=>left+(right-left)*(i+.5)/Math.max(1,points.length),y=v=>bottom-v/max*(bottom-top);
 const ticks=Array.from({length:Math.floor(max/step)+1},(_,i)=>i*step);if(ticks.at(-1)!==max)ticks.push(max);
 const bands=(points.length?goals:[fallback]).map((g,i)=>{if(!g)return '';const count=Math.max(1,points.length),l=left+(right-left)*i/count,r=left+(right-left)*(i+1)/count,upper=g[1]??max;return `<rect x="${l}" y="${y(upper)}" width="${r-l}" height="${y(g[0])-y(upper)}" fill="#16a34a" opacity=".13"/><line x1="${l}" x2="${r}" y1="${y(g[0])}" y2="${y(g[0])}" stroke="#15803d" stroke-dasharray="4 4"/><text x="${(l+r)/2}" y="${y(g[0])-5}" text-anchor="middle" font-size="11" fill="currentColor">${g[0]}${g[1]?'–'+g[1]:'+'}</text>`}).join('');
 return `<div style="overflow:auto"><svg viewBox="0 0 ${width} 295" style="width:100%;min-width:${Math.max(450,width*.75)}px" role="img" aria-label="${percent?'Læseforståelse i procent':'Læsehastighed i ord pr. minut'}">${bands}${ticks.map(v=>`<line x1="${left}" x2="${right}" y1="${y(v)}" y2="${y(v)}" stroke="#dbe2ea"/><text x="${left-9}" y="${y(v)+4}" text-anchor="end" font-size="11" fill="currentColor">${v}</text>`).join('')}<text transform="translate(19 130) rotate(-90)" text-anchor="middle" font-size="12" fill="currentColor">${percent?'Læseforståelse (%)':'Ord pr. minut'}</text>${keys.map((k,n)=>{let prev=null;return points.map((p,i)=>{if(!Number.isFinite(p[k])){prev=null;return ''}const dash=k==='m'||k==='mf'?'stroke-dasharray="5 4"':'';let line=prev?`<line x1="${prev[0]}" y1="${prev[1]}" x2="${x(i)}" y2="${y(p[k])}" stroke="${colors[n]}" stroke-width="2" ${dash}/>`:'';prev=[x(i),y(p[k])];return line+`<circle cx="${x(i)}" cy="${y(p[k])}" r="4" fill="${colors[n]}"><title>${esc(p.label)}: ${fmt(p[k])}</title></circle>`}).join('')}).join('')}${points.map((p,i)=>`<text x="${x(i)}" y="248" font-size="10" text-anchor="middle" fill="currentColor">${esc(p.label)}</text>`).join('')}<text x="${(left+right)/2}" y="282" text-anchor="middle" font-size="12" fill="currentColor">Prøvedato og klassetrin</text></svg></div><div style="display:flex;gap:15px;flex-wrap:wrap">${labels.map((l,i)=>`<span style="color:${colors[i]}">${keys[i]==='m'||keys[i]==='mf'?'┄':'●'} ${esc(l)}</span>`).join('')}${bands?'<span style="color:#15803d">▧ Vejledende mål (ord/min.)</span>':''}</div>${!points.some(p=>keys.some(k=>Number.isFinite(p[k])))?'<p class="hint">Ingen gennemførte prøver endnu.</p>':''}${bands?'<p class="hint">Vejledende reference for stillelæsning med forståelse, ikke en norm for justeret hastighed. Målområdet følger klassetrinnet uanset teksttype.</p>':''}`;
}
function speedLibrary(){return head('Læsehastighed – prøver','Genbrug tekster på tværs af skoleår.')+`<section class="card"><button class="btn" id="speedNew">+ Opret prøve</button>${speedData().library.map(l=>`<div class="lib-row"><strong>${esc(l.name)}</strong><p class="hint">${l.words} ord · ${l.questions} spørgsmål${l.lix?' · LIX '+esc(l.lix):''}${l.type?' · '+esc(l.type):''}</p><button class="btn small outline" data-speed-edit="${esc(l.id)}">Rediger</button></div>`).join('')}</section>`}
function speedEdit(id){const l=speedData().library.find(x=>x.id===id);modal(l?'Rediger prøve':'Opret læsehastighedsprøve',`<div class="formgrid">${[['name','Navn','text'],['words','Antal ord','number'],['questions','Antal spørgsmål','number'],['lix','LIX (valgfrit)','number'],['type','Teksttype (valgfrit)','text']].map(([k,label,type])=>`<div class="field"><label>${label}</label><input id="sp-${k}" type="${type}" value="${esc(l?.[k]??'')}"></div>`).join('')}</div>`,()=>{const name=$('#sp-name').value.trim(),words=Number($('#sp-words').value),questions=Number($('#sp-questions').value);if(!name||!Number.isInteger(words)||words<1||!Number.isInteger(questions)||questions<1)return alert('Udfyld navn og positive hele antal.');const v={...l,id:l?.id||uid(),name,words,questions,lix:$('#sp-lix').value,type:$('#sp-type').value.trim()};const old=speedData().library.slice();speedData().library=l?old.map(x=>x.id===id?v:x):[...old,v];if(!save()){speedData().library=old;return}$('#modal').remove();render()})}
function speedEntry(){const ts=speedTests();if(!ts.some(t=>t.id===speedTest))speedTest=ts.at(-1)?.id||'';const t=ts.find(t=>t.id===speedTest);return head('Registrering – læsehastighed','Indtast læsetid og antal rigtige svar. Du kan gemme delvise resultater og fortsætte senere.')+`<section class="card"><div class="formgrid"><div class="field"><label>Prøve</label><select id="speedPick"><option value="">Vælg prøve</option>${ts.map(x=>`<option value="${esc(x.id)}" ${x.id===speedTest?'selected':''}>${esc(x.name)} · ${dkDate(x.date)}</option>`).join('')}</select></div><div class="field"><label>Ny prøveafholdelse</label><button class="btn" id="speedAttach">+ Vælg fra bibliotek</button></div></div>${t?`<p>${t.words} ord · ${t.questions} spørgsmål</p><div style="overflow:auto"><table><thead><tr><th>Elev</th><th>Læsetid (min. : sek.)</th><th>Rigtige / ${t.questions}</th><th>Status</th><th>Ord/min.</th><th>Forståelse %</th><th>Justeret (ca.)</th></tr></thead><tbody>${students().map(s=>{const r=speedData().results.find(r=>r.testId===t.id&&r.studentId===s.id),c=speedCalc(t,r);return `<tr data-speed-row="${esc(s.id)}"><td>${esc(s.name)}</td><td><div style="display:flex;align-items:center;gap:4px;white-space:nowrap"><input aria-label="Minutter" data-minutes type="text" inputmode="numeric" placeholder="Min." style="width:58px" value="${r?.seconds?Math.floor(r.seconds/60):''}"><span aria-hidden="true">:</span><input aria-label="Sekunder" data-seconds type="text" inputmode="numeric" placeholder="Sek." style="width:58px" value="${r?.seconds?String(r.seconds%60).padStart(2,'0'):''}"></div></td><td><input aria-label="Rigtige svar" data-correct type="number" min="0" max="${t.questions}" style="width:75px" value="${r?.correct??''}"></td><td><select aria-label="Status" data-status><option value="">Resultat</option><option value="absent" ${r?.status==='absent'?'selected':''}>Fraværende</option><option value="technical" ${r?.status==='technical'?'selected':''}>Teknisk fejl</option></select><div class="hint" data-speed-progress>${speedStatus(t,r)}</div></td>${['w','f','j'].map(k=>`<td data-speed-value="${k}">${fmt(c?.[k])}</td>`).join('')}</tr>`}).join('')}</tbody></table></div><button class="btn" id="speedSave">Gem klassens resultater</button>`:''}</section>`}
function speedAttach(){const libs=speedData().library;if(!libs.length)return alert('Opret først en prøve under Prøver.');modal('Ny prøveafholdelse',`<div class="field"><label>Prøve</label><select id="speedLib">${libs.map(l=>`<option value="${esc(l.id)}">${esc(l.name)}</option>`).join('')}</select></div><div class="field"><label>Dato</label><input type="date" id="speedDate" value="${today()}"></div>`,()=>{const l=libs.find(l=>l.id===$('#speedLib').value),date=$('#speedDate').value;if(!l||!date)return alert('Vælg prøve og dato.');const t={...l,libraryId:l.id,id:uid(),sessionId:selectedSession,date,gradeLevel:Number((session()?.name||'').match(/(?:^|\b)([789])(?=\D|$)/)?.[1])||null};delete t.materials;speedData().tests.push(t);if(!save()){speedData().tests.pop();return}speedTest=t.id;$('#modal').remove();render()})}
function speedReadRow(row){const min=row.querySelector('[data-minutes]').value.trim(),sec=row.querySelector('[data-seconds]').value.trim(),raw=min||sec?min+':'+sec:'',answer=row.querySelector('[data-correct]').value,status=row.querySelector('[data-status]').value;return {studentId:row.dataset.speedRow,seconds:/^\d+$/.test(min)&&/^\d{1,2}$/.test(sec)&&Number(sec)<60&&Number.isSafeInteger(Number(min)*60+Number(sec))?Number(min)*60+Number(sec):0,correct:answer===''?null:Number(answer),status,raw,answer}}
function speedBindEntry(){const t=speedTests().find(t=>t.id===speedTest);$('#speedPick').onchange=e=>{if(!canLeave()){e.target.value=speedTest;return}speedTest=e.target.value;render()};$('#speedAttach').onclick=()=>{if(canLeave())speedAttach()};if(!t)return;const rows=[...document.querySelectorAll('[data-speed-row]')];function update(row){const r=speedReadRow(row),c=speedCalc(t,r);for(const k of ['w','f','j'])row.querySelector(`[data-speed-value="${k}"]`).textContent=fmt(c?.[k]);row.querySelector('[data-speed-progress]').textContent=speedStatus(t,r);for(const el of row.querySelectorAll('input'))el.disabled=!!r.status}for(const row of rows){update(row);row.oninput=()=>{dirty=true;update(row)}}$('#speedSave').onclick=()=>{const next=[];for(const row of rows){const r=speedReadRow(row);if(!r.status&&!r.raw&&r.answer==='')continue;if(!r.status&&!speedValidPartial(t,r))return alert('Kontrollér tid og antal rigtige for '+studentBy(r.studentId)?.name);next.push({studentId:r.studentId,testId:t.id,sessionId:t.sessionId,seconds:r.status||!r.raw?null:r.seconds,correct:r.status?null:r.correct,status:r.status})}const old=speedData().results;const ids=new Set(rows.map(r=>r.dataset.speedRow));speedData().results=old.filter(r=>r.testId!==t.id||!ids.has(r.studentId)).concat(next);if(!save()){speedData().results=old;return}dirty=false;toast('Klassens resultater er gemt');render()}}
let speedOverviewTest='',speedOverviewSort='j';
function speedClassBars(rows,goal,percent=false){const keys=percent?['f']:['w','j'],max=percent?100:Math.max(300,Math.ceil(Math.max(0,...rows.flatMap(r=>[r.w,r.j].filter(Number.isFinite)),goal?.[1]||0)/50)*50),left=150,right=950,top=30,h=rows.length*36+65,x=v=>left+v/max*(right-left);let svg='';if(!percent&&goal)svg+=`<rect x="${x(goal[0])}" y="${top}" width="${x(goal[1]||max)-x(goal[0])}" height="${rows.length*36}" fill="#45966b" opacity=".18"/><text x="${x(goal[0])}" y="18" fill="#45966b" font-size="12">${goal[0]}${goal[1]?'–'+goal[1]:'+'}</text>`;for(let v=0;v<=max;v+=percent?25:50)svg+=`<line x1="${x(v)}" x2="${x(v)}" y1="${top}" y2="${h-35}" stroke="currentColor" opacity=".12"/><text x="${x(v)}" y="${h-15}" text-anchor="middle" font-size="12" fill="currentColor">${v}</text>`;rows.forEach((r,i)=>{const y=top+i*36;svg+=`<text x="140" y="${y+17}" text-anchor="end" font-size="12" fill="currentColor">${esc(r.name)}</text>`;keys.forEach((k,n)=>{const v=r[k];if(!Number.isFinite(v))return;svg+=`<rect x="${left}" y="${y+3+n*15}" width="${x(v)-left}" height="12" rx="2" fill="${n?'#bd8c38':'#397fc4'}"/><text x="${x(v)+5}" y="${y+13+n*15}" font-size="11" fill="currentColor">${fmt(v)}${!percent&&k==='j'&&Number.isFinite(r.f)?' · '+fmt(r.f)+' %':''}</text>`});if(!percent&&!Number.isFinite(r.j)&&Number.isFinite(r.f))svg+=`<text x="${left+5}" y="${y+28}" font-size="11" fill="currentColor">Forståelse: ${fmt(r.f)} %</text>`;if(!keys.some(k=>Number.isFinite(r[k])))svg+=`<text x="${left+5}" y="${y+17}" font-size="11" fill="currentColor">${!percent&&Number.isFinite(r.f)?'Mangler tid':'Ikke registreret'}</text>`});return `<div style="overflow:auto"><svg viewBox="0 0 1080 ${h}" style="width:100%;min-width:650px">${svg}</svg></div>`}
function speedClassHistory(){const ids=new Set([selectedSession]);let changed=true;while(changed){changed=false;for(const x of db.sessions)if(x.previousId&&ids.has(x.id)&&!ids.has(x.previousId)){ids.add(x.previousId);changed=true}}return speedData().tests.filter(t=>ids.has(t.sessionId)).sort((a,b)=>a.date.localeCompare(b.date))}
function speedClassRows(t){return db.students.filter(s=>s.sessionId===t.sessionId).map(s=>{const r=speedData().results.find(r=>r.testId===t.id&&r.studentId===s.id);return {name:s.name,r,...(speedCalc(t,r)||{})}})}
function speedDistribution(t,rows){const g=speedGoal(t),valid=rows.filter(r=>Number.isFinite(r.w));if(!g)return '<p class="hint">Intet målområde for klassetrinnet.</p>';const below=valid.filter(r=>r.w<g[0]).length,above=g[1]?valid.filter(r=>r.w>g[1]).length:0,within=valid.length-below-above;return `<p class="hint">Under: ${below} · ${g[1]?'Inden for':'På/over mål'}: ${within}${g[1]?' · Over: '+above:''} · Mangler tid: ${rows.length-valid.length}</p><div class="segbar mainbar">${[[below,'#ce8c83'],[within,'#80b69b'],[above,'#6496bd']].filter(([n])=>n).map(([n,c])=>`<span style="flex:${n};background:${c}"></span>`).join('')}</div>`}
function speedSortRows(rows,key){return rows.slice().sort((a,b)=>key==='name'?a.name.localeCompare(b.name,'da'):(b[key]??-1)-(a[key]??-1))}
function speedResultCard(t){const rows=speedClassRows(t),g=speedGoal(t);return `<details class="result-card class-test-card"><summary><strong>${esc(t.name)}</strong><span>${dkDate(t.date)} · ${rows.filter(r=>Number.isFinite(r.j)).length}/${rows.length} gennemført · ${fmt(speedMedian(t,'j'))} justeret median (ca.)</span></summary><div class="result-card-body"><div class="result-metrics">${[['Reel median',speedMedian(t,'w')],['Justeret median (ca.)',speedMedian(t,'j')],['Forståelse %',speedMedian(t,'f')]].map(([k,v])=>`<div><strong>${fmt(v)}</strong><small>${k}</small></div>`).join('')}</div><h3>Placering i forhold til målområdet</h3>${speedDistribution(t,rows)}<h3>Elevernes læsehastighed og læseforståelse</h3><label>Sortér efter <select data-speed-card-sort="${esc(t.id)}">${[['name','Navn'],['w','Reel læsehastighed'],['j','Justeret læsehastighed'],['f','Læseforståelse']].map(([k,v])=>`<option value="${k}" ${k==='j'?'selected':''}>${v}</option>`).join('')}</select></label><p class="hint">Blå: reel · Okkergul: justeret (vejledende skøn) · Procent: forståelse · Grøn: målområde</p><div data-speed-card-chart>${speedClassBars(speedSortRows(rows,'j'),g)}</div>${speedTable(['Elev','Tid','Rigtige','Ord/min.','Forståelse %','Justeret (ca.)','Status'],rows.map(s=>[s.name,s.r?.seconds?speedTime(s.r.seconds):null,s.r?.correct??null,s.w,s.f,s.j,speedStatus(t,s.r)]))}</div></details>`}
function speedOverview(){const ts=speedClassHistory(),ids=new Set(ts.map(t=>t.id)),avg=(cs,k)=>{const vals=cs.map(c=>c[k]).filter(Number.isFinite);return vals.length?vals.reduce((a,v)=>a+v,0)/vals.length:null};const rows=students().map(s=>{const cs=speedHistory(s.id).filter(({t})=>ids.has(t.id)).map(({t,r})=>speedCalc(t,r)).filter(Boolean);return [s.name,cs.filter(c=>c.j!==null).length,avg(cs,'w'),avg(cs,'f'),avg(cs,'j')]});const points=ts.map(t=>({label:dkDate(t.date,true),group:t.sessionId,grade:t.gradeLevel||db.sessions.find(s=>s.id===t.sessionId)?.name||'',goal:speedGoal(t),w:speedMedian(t,'w'),j:speedMedian(t,'j'),f:speedMedian(t,'f'),name:t.name}));const groups=[...new Set(ts.slice().reverse().map(t=>t.sessionId))];return head('Overblik – læsehastighed','Klassens udvikling frem til det valgte skoleår. Den justerede læsehastighed er et vejledende skøn.')+`<section class="card"><h2>Klassens udvikling (median)</h2>${ts.length?speedStudentBars(points,false,true)+'<h3>Læseforståelse (%)</h3>'+speedStudentBars(points,true,true):'<p class="hint">Ingen prøver endnu.</p>'}<h3>Placering i forhold til klassetrinnets mål</h3>${ts.map(t=>`<div><strong>${esc(db.sessions.find(s=>s.id===t.sessionId)?.name||'')} · ${dkDate(t.date)}</strong>${speedDistribution(t,speedClassRows(t))}</div>`).join('')}<p class="hint">Fordelingen bygger på reel læsehastighed blandt elever med registreret tid.</p></section><section class="card"><details><summary>Elevernes samlede resultater</summary><p class="hint">Gennemsnit på tværs af prøver for elever i den valgte klasse. Delvise resultater indgår kun i relevante kolonner.</p>${speedTable(['Elev','Prøver','Ord/min.','Forståelse %','Justeret (ca.)'],rows)}</details></section><section class="card class-test-overview"><h2>Resultatkort – hver prøve</h2>${groups.map(id=>{const ss=db.sessions.find(s=>s.id===id);return `<h3>${esc(ss?.name||'')} · ${esc(ss?.year||'')}</h3>${ts.filter(t=>t.sessionId===id).reverse().map(speedResultCard).join('')}`}).join('')||'<p class="hint">Ingen prøver endnu.</p>'}</section>`}
function speedTextReference(t){const g=speedGoal(t);if(!g||!Number.isFinite(t.words)||t.words<=0)return null;return {low:Math.round(t.words*60/(g[1]||g[0])),high:Math.round(t.words*60/g[0]),rate:g[1]?(g[0]+g[1])/2:g[0],open:!g[1]}}
function speedReferenceLabel(r){return !r?'':r.open?'≤ '+speedTime(r.high):speedTime(r.low)+'–'+speedTime(r.high)}
function speedStudentBars(points,percent,classMode=false){
 if(!points.length)return '<p class="hint">Ingen registrerede resultater endnu.</p>';
 const keys=percent?['f']:['w','j'], medianKey=percent?'mf':'m', colors=['#397fc4','#bd8c38'];
 const max=percent?100:Math.max(300,Math.ceil(Math.max(0,...points.flatMap(p=>[p.w,p.j,p.m,p.goal?.[1],p.goal?.[0]].filter(Number.isFinite)))/50)*50);
 const step=percent?25:Math.max(50,Math.ceil(max/400)*50),width=Math.max(1000,points.length*155+85),left=65,right=width-15,top=30,bottom=250,slot=(right-left)/points.length,y=v=>bottom-v/max*(bottom-top),x=i=>left+slot*(i+.5);
 const groups=[];points.forEach((p,i)=>{const last=groups.at(-1);if(last&&last.group===p.group)last.end=i;else groups.push({group:p.group,start:i,end:i,grade:p.grade,goal:p.goal})});
 let svg='';for(const g of groups){const l=left+slot*g.start,w=slot*(g.end-g.start+1);if(!percent&&g.goal){const upper=g.goal[1]??max;svg+=`<rect x="${l}" y="${y(upper)}" width="${w}" height="${y(g.goal[0])-y(upper)}" fill="#45966b" opacity=".17"/><text x="${l+12}" y="${y(upper)-6}" text-anchor="start" font-size="11" fill="#45966b">${g.goal[0]}${g.goal[1]?'–'+g.goal[1]:'+'}</text>`}if(g.start)svg+=`<line x1="${l}" x2="${l}" y1="${top}" y2="${bottom}" stroke="currentColor" opacity=".2" stroke-dasharray="3 3"/>`;svg+=`<text x="${l+w/2}" y="310" text-anchor="middle" font-size="12" font-weight="bold" fill="currentColor">${esc(/^\d$/.test(String(g.grade))?g.grade+'. klasse':g.grade)}</text>`}
 for(let v=0;v<=max;v+=step)svg+=`<line x1="${left}" x2="${right}" y1="${y(v)}" y2="${y(v)}" stroke="currentColor" opacity=".13"/><text x="${left-8}" y="${y(v)+4}" text-anchor="end" font-size="11" fill="currentColor">${v}</text>`;
 points.forEach((p,i)=>{const cx=x(i),bw=Math.min(34,slot*.23);keys.forEach((k,n)=>{if(!Number.isFinite(p[k]))return;const bx=percent?cx-bw/2:cx+(n?3:-bw-3);svg+=`<rect x="${bx}" y="${y(p[k])}" width="${bw}" height="${Math.max(0,bottom-y(p[k]))}" rx="2" fill="${colors[n]}"><title>${esc(p.name)}: ${fmt(p[k])}</title></rect><text x="${bx+bw/2}" y="${y(p[k])-5}" text-anchor="middle" font-size="11" fill="currentColor">${fmt(p[k])}</text>`});if(Number.isFinite(p[medianKey]))svg+=`<line x1="${cx-bw-10}" x2="${cx+bw+10}" y1="${y(p[medianKey])}" y2="${y(p[medianKey])}" stroke="#8c63b5" stroke-width="2.5" stroke-dasharray="5 3"><title>Klassens median: ${fmt(p[medianKey])}</title></line>`;
 if(!percent&&p.reference){const label=speedReferenceLabel(p.reference);svg+=`<circle cx="${cx}" cy="${y(p.reference.rate)}" r="4.5" fill="#d36a43" stroke="white" stroke-width="1" tabindex="0" aria-label="${esc('Forventet læsetid '+label)}"><title>${esc(p.name)} · ${p.words} ord · Forventet læsetid: ${label} · Faktisk: ${p.actual?speedTime(p.actual):'—'} · Mål: ${p.questions}/${p.questions} rigtige</title></circle><text x="${cx}" y="288" text-anchor="middle" font-size="11" fill="#d36a43">Mål: ${label}</text>`}svg+=`<text x="${cx}" y="270" text-anchor="middle" font-size="11" fill="currentColor">${esc(p.label)}</text>`});
 const legend=(color,label,kind='square')=>`<span style="display:inline-flex;align-items:center;gap:6px;margin:4px 12px 4px 0"><span style="display:inline-block;width:15px;height:10px;${kind==='line'?'border-top:2px dashed '+color:'background:'+color+';border-radius:'+(kind==='dot'?'50%':'2px')}"></span>${label}</span>`;
 return `<div style="overflow:auto"><svg viewBox="0 0 ${width} 325" style="width:100%;min-width:${Math.max(500,points.length*155+85)}px;max-width:none" role="img" aria-label="${percent?'Læseforståelse i procent':'Læsehastighed i ord pr. minut'}">${svg}<text transform="translate(15 140) rotate(-90)" text-anchor="middle" font-size="12" fill="currentColor">${percent?'Læseforståelse (%)':'Ord pr. minut'}</text></svg></div><div class="hint">${legend(colors[0],percent?'Læseforståelse':'Reel læsehastighed')}${percent?'':legend(colors[1],'Justeret læsehastighed (vejledende skøn)')}${classMode?'':legend('#8c63b5',percent?'Klassens median':'Klassens justerede median (ca.)','line')}${percent?'':legend('#45966b33','Klassetrinnets målområde')+(classMode?'':legend('#d36a43','Forventet læsetid (min:sek) ved 100 % forståelse','dot'))}</div>${percent||classMode?'':'<p class="hint">Læsetidsmålet er vejledende og beregnet ud fra tekstens længde og klassetrinnets mål; svartid er ikke medregnet.</p>'}`;
}
function speedStudents(){const ss=students();if(!ss.some(s=>s.id===speedStudent))speedStudent=ss[0]?.id||'';const hist=speedHistory(speedStudent);const points=hist.filter(({r,t})=>speedCalc(t,r)).map(({r,t})=>({...speedCalc(t,r),goal:speedGoal(t),grade:t.gradeLevel||db.sessions.find(s=>s.id===t.sessionId)?.name||'',group:t.sessionId,reference:speedTextReference(t),actual:r.seconds,correct:r.correct,questions:t.questions,words:t.words,name:t.name,m:speedMedian(t,'j'),mf:speedMedian(t,'f'),label:dkDate(t.date,true)}));return head('Elever – læsehastighed','Hele elevens historik på tværs af skoleår. Den justerede læsehastighed er et vejledende skøn.')+`<section class="card"><select id="speedStudent">${ss.map(s=>`<option value="${esc(s.id)}" ${s.id===speedStudent?'selected':''}>${esc(s.name)}</option>`).join('')}</select><h2>Læsehastighed</h2>${speedStudentBars(points,false)}<h2>Læseforståelse (%)</h2>${speedStudentBars(points,true)}<h2>Prøvehistorik</h2>${speedTable(['Skoleår','Klasse','Dato','Prøve','Ord/min.','Forståelse %','Justeret (ca.)'],hist.map(({r,t})=>{const s=db.sessions.find(s=>s.id===t.sessionId),c=speedCalc(t,r);return [s?.year,s?.name,dkDate(t.date),t.name,c?.w,c?.f,c?.j]}))}</section>`}
const speedOldRender=render;
render=function(){if(!speedMode||!session()||!['overview','entry','students','tests'].includes(page)){speedOldRender()}else{nav();$('#view').innerHTML=({overview:speedOverview,entry:speedEntry,students:speedStudents,tests:speedLibrary}[page])();document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>{if(canLeave()){page=b.dataset.page;render()}});if(page==='overview'){document.querySelectorAll('[data-speed-card-sort]').forEach(el=>el.onchange=()=>{const t=speedData().tests.find(t=>t.id===el.dataset.speedCardSort);if(t)el.closest('details').querySelector('[data-speed-card-chart]').innerHTML=speedClassBars(speedSortRows(speedClassRows(t),el.value),speedGoal(t))})}if(page==='entry')speedBindEntry();if(page==='tests'){$('#speedNew').onclick=()=>speedEdit();document.querySelectorAll('[data-speed-edit]').forEach(b=>b.onclick=()=>speedEdit(b.dataset.speedEdit))}if(page==='students')$('#speedStudent').onchange=e=>{speedStudent=e.target.value;render()}}if(!session())return;let selector=$('#view .kind-selector');if(!selector){selector=document.createElement('div');selector.className='kind-selector';$('#view').prepend(selector)}selector.innerHTML=`<button data-speed-kind="spelling" class="${!speedMode&&activeKind==='spelling'?'chosen':''}">✎ Retskrivning</button><button data-speed-kind="reading" class="${!speedMode&&activeKind==='reading'?'chosen':''}">▤ Læsning</button><button data-speed-kind="speed" class="${speedMode?'chosen':''}">◷ Læsehastighed</button>`;selector.querySelectorAll('button').forEach(b=>b.onclick=()=>{if(!canLeave())return;speedMode=b.dataset.speedKind==='speed';if(!speedMode)activeKind=b.dataset.speedKind;selectedTest='';render()})};
document.addEventListener('click',e=>{const b=e.target.closest('[data-speed-sort]');if(!b)return;const table=b.closest('table'),i=Number(b.dataset.speedSort),dir=b.dataset.dir==='1'?-1:1;b.dataset.dir=String(dir);const body=table.tBodies[0];[...body.rows].sort((a,c)=>{const x=a.cells[i].dataset.value,y=c.cells[i].dataset.value;if(!x||!y)return x? -1:y?1:0;return dir*(Number.isFinite(Number(x))&&Number.isFinite(Number(y))?Number(x)-Number(y):x.localeCompare(y,'da',{numeric:true}))}).forEach(r=>body.append(r))});

// Prøvematerialer: lokale filer, adskilt fra elevdata og GitHub.
const materialKinds={text:'Læsetekst',questions:'Spørgsmålsark',answers:'Facit'};
function materialDB(){return new Promise((resolve,reject)=>{const r=indexedDB.open('proevetracker-materialer',1);r.onupgradeneeded=()=>r.result.createObjectStore('files');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
async function materialOp(mode,fn){const d=await materialDB();try{return await new Promise((resolve,reject)=>{const t=d.transaction('files',mode),r=fn(t.objectStore('files'));t.oncomplete=()=>resolve(r?.result);t.onabort=t.onerror=()=>reject(t.error||Error('Lagerfejl'))})}finally{d.close()}}
const materialGet=id=>materialOp('readonly',s=>s.get(id));
const materialPut=(id,file)=>materialOp('readwrite',s=>s.put(file,id));
const materialDelete=id=>materialOp('readwrite',s=>s.delete(id));
function materialDownload(blob,name,open=false){const url=URL.createObjectURL(blob);if(open){const w=window.open(url,'_blank');if(!w){URL.revokeObjectURL(url);throw Error('Tillad pop op-vinduer, eller download filen.')}w.opener=null}else{const a=document.createElement('a');a.href=url;a.download=name;a.click()}setTimeout(()=>URL.revokeObjectURL(url),60000)}
function materialPanel(id){const l=speedData().library.find(x=>x.id===id);if(!l)return;modal('Prøvemateriale – '+esc(l.name),`<p class="hint">Filer gemmes lokalt. Ændringer gemmes med det samme. Husk sikkerhedskopi.</p>${Object.entries(materialKinds).map(([k,label])=>{const m=l.materials?.[k];return `<div class="field" style="margin-bottom:16px"><label>${label}</label><p>${m?esc(m.name):'Ingen fil vedhæftet'}</p>${m?`<button class="btn small outline" data-mat-download="${k}">Download</button> ${/^(application\/pdf|image\/(png|jpeg|gif|webp))$/.test(m.type)?`<button class="btn small outline" data-mat-open="${k}">Åbn</button>`:''} <button class="btn small outline" data-mat-remove="${k}">Fjern</button>`:''}<input aria-label="${label}" type="file" data-mat-upload="${k}" accept=".pdf,.doc,.docx,.odt,.txt,.png,.jpg,.jpeg,.gif,.webp"></div>`}).join('')}`,()=>$('#modal').remove(),'Luk');$('#modalCancel').hidden=true;
const panel=$('#modal');let busy=false;const run=async fn=>{if(busy)return;busy=true;panel.querySelectorAll('button,input').forEach(e=>e.disabled=true);try{await fn()}catch(e){alert('Kunne ikke håndtere filen: '+e.message)}finally{busy=false;panel.querySelectorAll('button,input').forEach(e=>e.disabled=false)}};
const refresh=()=>{if(panel.isConnected){render();materialPanel(id)}};
panel.querySelectorAll('[data-mat-upload]').forEach(el=>el.onchange=()=>run(async()=>{const f=el.files[0],k=el.dataset.matUpload;if(!f)return;if(f.size>20*1024*1024)throw Error('Maks. 20 MB pr. fil.');if(!/\.(pdf|docx?|odt|txt|png|jpe?g|gif|webp)$/i.test(f.name))throw Error('Filtypen understøttes ikke.');const old=l.materials||{},key=uid();await materialPut(key,f);l.materials={...old,[k]:{id:key,name:f.name,type:f.type,size:f.size}};if(!save()){l.materials=old;await materialDelete(key);return}if(old[k])await materialDelete(old[k].id).catch(()=>{});refresh()}));
panel.querySelectorAll('[data-mat-remove]').forEach(el=>el.onclick=()=>run(async()=>{const k=el.dataset.matRemove;if(!confirm('Fjern vedhæftningen?'))return;const old=l.materials;l.materials={...old};delete l.materials[k];if(!save()){l.materials=old;return}await materialDelete(old[k].id).catch(()=>{});refresh()}));
panel.querySelectorAll('[data-mat-download],[data-mat-open]').forEach(el=>el.onclick=()=>run(async()=>{const m=l.materials[el.dataset.matDownload||el.dataset.matOpen],f=await materialGet(m.id);if(!f)throw Error('Filen mangler i browserens lager. Gendan en sikkerhedskopi.');materialDownload(f,m.name,!!el.dataset.matOpen)}));}
const materialOldLibrary=speedLibrary;speedLibrary=function(){return materialOldLibrary().replace(/(<button class="btn small outline" data-speed-edit="([^"]+)">Rediger<\/button>)/g,(all,button,id)=>{const l=speedData().library.find(x=>esc(x.id)===id);return button+` <button class="btn small outline" data-material-id="${id}">Prøvemateriale (${Object.keys(l?.materials||{}).length}/3)</button><p class="hint">${Object.entries(l?.materials||{}).filter(([k])=>materialKinds[k]).map(([k,m])=>materialKinds[k]+': '+esc(m.name)).join(' · ')}</p>`})};
document.addEventListener('click',e=>{const b=e.target.closest('[data-material-id]');if(b)materialPanel(b.dataset.materialId)});
const materialOldBackup=bindBackup;bindBackup=function(){materialOldBackup();const exp=$('#exportBackup'),inp=$('#importBackup');if(!exp||!inp)return;exp.onclick=async()=>{exp.disabled=inp.disabled=true;try{const snapshot=JSON.parse(JSON.stringify(db)),files={};for(const l of snapshot.speed?.library||[])for(const m of Object.values(l.materials||{})){const f=await materialGet(m.id);if(!f)throw Error('Mangler fil: '+m.name);files[m.id]=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.readAsDataURL(f)})}materialDownload(new Blob([JSON.stringify({...snapshot,materialFiles:files,exportedAt:new Date().toISOString()})],{type:'application/json'}),'retskrivningstracker-backup-'+today()+'.json');toast('Sikkerhedskopi downloadet inklusive prøvemateriale')}catch(e){alert('Sikkerhedskopien kunne ikke gemmes: '+e.message)}finally{exp.disabled=inp.disabled=false}};
inp.onchange=async e=>{const f=e.target.files?.[0];if(!f)return;exp.disabled=inp.disabled=true;const created=[];let committed=false;try{const x=JSON.parse(await f.text());if(!x||!['sessions','students','tests','results'].every(k=>Array.isArray(x[k])))throw Error('Ukendt filformat');if(!confirm('Erstat ALLE data i denne browser med sikkerhedskopien?'))return;const old=db,oldIds=(old.speed?.library||[]).flatMap(l=>Object.values(l.materials||{}).map(m=>m.id));const next={version:x.version||1,sessions:x.sessions,students:x.students,tests:x.tests,results:x.results,libraryTests:Array.isArray(x.libraryTests)?x.libraryTests:[],speed:x.speed&&['library','tests','results'].every(k=>Array.isArray(x.speed[k]))?x.speed:{library:[],tests:[],results:[]}};for(const l of next.speed.library)for(const m of Object.values(l.materials||{})){const data=x.materialFiles?.[m.id];if(typeof data!=='string'||!data.startsWith('data:'))throw Error('Mangler vedhæftning: '+m.name);const blob=await (await fetch(data)).blob();const key=uid();await materialPut(key,blob);created.push(key);m.id=key}db=next;try{ensureLibrary();if(!save())throw Error('Data kunne ikke gemmes')}catch(e){db=old;throw e}committed=true;selectedSession=db.sessions[0]?.id||'';selectedStudent='';selectedTest='';for(const key of oldIds)await materialDelete(key).catch(()=>{});render();toast('Sikkerhedskopien er gendannet inklusive prøvemateriale')}catch(e){if(!committed)for(const key of created)await materialDelete(key).catch(()=>{});alert('Filen kunne ikke indlæses: '+e.message)}finally{exp.disabled=inp.disabled=false;inp.value=''}}};

// Elevvenlig udskrift. Kun læsning af elevdata; valg gemmes separat fra databasen.
const PRINT_PREF_KEY='proevetracker_print_v1';
const PRINT_KINDS={speed:'Læsehastighed',reading:'Læsning',spelling:'Retskrivning'};
function printFields(kind){
 const common=[['identity','Elevens navn og klasse'],['title','Prøvens navn'],['date','Prøvedato']];
 return [...common,...(kind==='speed'?
  [['time','Læsetid'],['raw','Reel læsehastighed'],['understanding','Læseforståelse (rigtige svar)'],['adjusted','Justeret læsehastighed (vejledende skøn)'],['goal','Mål for justeret læsehastighed'],['expectedTime','Forventet læsetid for teksten'],['median','Klassens median (justeret hastighed)']]:
  [['total','Samlet antal rigtige og procent'],['categories',kind==='reading'?'Resultat for hver tekst':'Resultat for hver opgavetype'],['grade','Karakter'],['time','Tidsforbrug'],['median','Klassens median (rigtighed)']]),
  ['charts','Små søjlediagrammer'],['development','Udvikling mellem de valgte prøver']];
}
function printPrefs(kind){
 let saved={};try{saved=JSON.parse(localStorage.getItem(PRINT_PREF_KEY)||'{}')?.[kind]||{}}catch{}
 const fields=Object.fromEntries(printFields(kind).map(([k])=>[k,typeof saved.fields?.[k]==='boolean'?saved.fields[k]:k==='expectedTime'&&typeof saved.fields?.goal==='boolean'?saved.fields.goal:!['median','development'].includes(k)]));
 return {fields,notes:[0,3,5,8].includes(saved.notes)?saved.notes:0,written:saved.written!==false};
}
function printSavePrefs(kind,prefs){
 try{const old=JSON.parse(localStorage.getItem(PRINT_PREF_KEY)||'{}')||{};localStorage.setItem(PRINT_PREF_KEY,JSON.stringify({...old,[kind]:prefs}))}catch{}
}
function printSessionChain(id){
 const list=[],seen=new Set();while(id&&!seen.has(id)){const s=db.sessions.find(x=>x.id===id);if(!s)break;seen.add(id);list.push(s);id=s.previousId}return list;
}
function printStudentChain(student){
 const chain=new Map();const sessions=printSessionChain(student.sessionId);let st=student;
 for(const s of sessions){if(!st||st.sessionId!==s.id)break;chain.set(s.id,st.id);st=db.students.find(x=>x.id===st.previousStudentId)}
 return chain;
}
function printTestDate(kind,t){return kind==='speed'?t.date||'':effectiveTestDate(t)}
function printTestsFor(kind,sessionId,scope){
 const ids=new Set((scope==='year'?[{id:sessionId}]:printSessionChain(sessionId)).map(s=>s.id));
 const source=kind==='speed'?(db.speed?.tests||[]):db.tests.filter(t=>kindOf(t)===kind);
 return source.filter(t=>ids.has(t.sessionId)).sort((a,b)=>printTestDate(kind,a).localeCompare(printTestDate(kind,b))||String(a.name).localeCompare(String(b.name),'da'));
}
function printRecord(kind,t,studentId){
 if(!studentId)return null;
 return (kind==='speed'?(db.speed?.results||[]):db.results).find(r=>r.studentId===studentId&&r.testId===t.id&&(!r.sessionId||r.sessionId===t.sessionId))||null;
}
function printMedian(kind,t){
 const ids=new Set(db.students.filter(s=>s.sessionId===t.sessionId).map(s=>s.id));
 const rs=kind==='speed'?db.speed?.results||[]:db.results;
 return median(rs.filter(r=>r.testId===t.id&&ids.has(r.studentId)&&(!r.sessionId||r.sessionId===t.sessionId)).map(r=>kind==='speed'?speedCalc(t,r)?.j:computed(r)?.percent).filter(Number.isFinite));
}
function printNumber(v,unit=''){return Number.isFinite(v)?fmt(v)+unit:'Ikke registreret'}
function printMetric(label,value,detail=''){return '<div class="metric"><div class="metric-label">'+esc(label)+'</div><strong>'+esc(value)+'</strong>'+(detail?'<small>'+esc(detail)+'</small>':'')+'</div>'}
function printBar(label,value,max,unit='',color='blue',markers=[],goalRange=null){
 if(!Number.isFinite(value)||!Number.isFinite(max)||max<=0)return '';
 const pos=v=>Math.max(0,Math.min(100,v/max*100));
 const goalBand=goalRange&&Number.isFinite(goalRange[0])?'<span class="target-band'+(Number.isFinite(goalRange[1])?'':' open')+'" style="left:'+pos(goalRange[0])+'%;width:'+(pos(goalRange[1]??max)-pos(goalRange[0]))+'%"></span>':'';
 return '<div class="bar-row"><div class="bar-caption"><span>'+esc(label)+'</span><b>'+esc(fmt(value)+unit)+'</b></div><div class="bar-track"><div class="bar-fill '+color+'" style="width:'+pos(value)+'%"></div>'+goalBand+markers.filter(m=>Number.isFinite(m.value)).map(m=>'<i class="marker '+m.color+'" style="left:'+pos(m.value)+'%"></i>').join('')+'</div></div>';
}
function printDuration(seconds){return Number.isFinite(seconds)&&seconds>0?Math.floor(seconds/60)+' min. '+String(seconds%60).padStart(2,'0')+' sek.':'Ikke registreret'}
function printTitle(kind,t,r,f,index){
 const s=db.sessions.find(x=>x.id===t.sessionId);
 const date=kind==='speed'?t.date:r?.takenDate||effectiveTestDate(t);
 return '<header class="test-heading"><h2>'+esc(f.title?t.name||'Prøve '+index:'Prøve '+index)+'</h2>'+((f.date&&date)||f.identity?'<div class="test-meta">'+esc([f.date&&date?dkDate(date):'',f.identity?[s?.name,s?.year].filter(Boolean).join(' · '):''].filter(Boolean).join(' · '))+'</div>':'')+'</header>';
}
function printSpeedResult(t,r,f){
 const c=speedCalc(t,r),status=speedStatus(t,r);
 let metrics=[],bars=[],explain=[];
 const g=speedGoal(t),ref=speedTextReference(t),med=f.median?printMedian('speed',t):null;
 const goalLabel=g?(g[1]?fmt(g[0])+'–'+fmt(g[1])+' ord/min.':'Mindst '+fmt(g[0])+' ord/min.'):'Ikke fastsat';
 const showGoalBand=!!(f.goal&&g&&f.charts&&f.adjusted&&Number.isFinite(c?.j));
 if(f.time)metrics.push(printMetric('Din læsetid',printDuration(r?.status?null:r?.seconds)));
 if(f.raw){metrics.push(printMetric('Din reelle læsehastighed',printNumber(c?.w,' ord/min.')));explain.push('Læsehastighed: hvor mange ord du læser på et minut.')}
 if(f.understanding)metrics.push(printMetric('Din læseforståelse',printNumber(c?.f,' %'),Number.isFinite(c?.f)?r.correct+' af '+t.questions+' rigtige svar':''));
 if(f.adjusted)metrics.push(printMetric('Din justerede læsehastighed',printNumber(c?.j,' ord/min.'),'Vejledende skøn'));
 // Mål og forventet tid er uafhængige. Målområdet vises kun én gang:
 // i diagrammet når det kan vises dér, ellers på et resultatkort.
 if(f.goal&&!showGoalBand)metrics.push(printMetric('Mål for justeret læsehastighed',goalLabel));
 if(f.expectedTime){
  metrics.push(printMetric('Forventet tid til denne tekst',ref?speedReferenceLabel(ref)+' min:sek':'Ikke fastsat',ref?'Ved alle svar rigtige':''));
  if(ref)explain.push('Den forventede læsetid er vejledende og gælder selve teksten, ikke tiden til spørgsmålene.');
 }
 if(f.median)metrics.push(printMetric('Klassens justerede median',Number.isFinite(med)?fmt(med)+' ord/min.':'Ikke beregnet','Vejledende skøn – klassens midterste resultat'));
 if(f.charts&&c){
  const highest=Math.max(1,...[f.raw?c.w:null,f.adjusted?c.j:null,showGoalBand?(g[1]??g[0]):null,f.adjusted&&f.median?med:null].filter(Number.isFinite));
  // Samme skala for de to hastigheder og lidt luft efter målområdet.
  const max=Math.max(50,Math.ceil(highest*1.08/25)*25);
  if(f.raw)bars.push(printBar('Reel hastighed',c.w,max,' ord/min.'));
  if(f.adjusted){
   const markers=f.median&&Number.isFinite(med)?[{value:med,color:'purple'}]:[];
   bars.push(printBar('Justeret hastighed (ca.)',c.j,max,' ord/min.','teal',markers,showGoalBand?g:null));
   if(Number.isFinite(c.j)&&(showGoalBand||markers.length))bars.push('<div class="chart-key speed-goal-key">'+(showGoalBand?'<span class="green-key">Mål for justeret læsehastighed: <b>'+esc(goalLabel)+'</b></span>':'')+(markers.length?'<span class="purple-key">Klassens median</span>':'')+'</div>');
  }
  if(f.understanding)bars.push(printBar('Læseforståelse',c.f,100,' %','teal'));
 }
 return (status!=='Gennemført'?'<p class="status">'+esc(status)+'</p>':'')+(c||!r||!r.status?'<div class="metrics">'+metrics.join('')+'</div>':'')+(bars.some(Boolean)?'<div class="bars">'+bars.join('')+'</div>':'')+(explain.length&&(c||!r||!r.status)?'<div class="explanation">'+explain.map(s=>'<p>'+esc(s)+'</p>').join('')+'</div>':'');
}
function printRegularResult(kind,t,r,f){
 const c=r?computed(r):null;
 if(!c)return '<p class="status">'+esc(r?.status?statusLabel(r.status):'Ikke registreret')+'</p>';
 const metrics=[],bars=[];
 if(f.total){metrics.push(printMetric('Dit samlede resultat',fmt(c.correct)+' af '+fmt(c.max)+' rigtige',pct(c.percent)+' rigtige'));if(f.charts)bars.push(printBar('Samlet rigtighed',c.percent,100,' %','blue',f.median?[{value:printMedian(kind,t),color:'purple'}]:[]))}
 if(f.grade)metrics.push(printMetric('Din karakter',c.grade??'Ikke fastsat'));
 if(f.time){const d=timeDetailsForResult(r,t);metrics.push(printMetric('Dit tidsforbrug',d?.valid?formatSeconds(d.spent)+' min:sek':'Ikke registreret',d?.limit?'Tid til rådighed: '+d.limit+' min.':''))}
 if(f.median){const m=printMedian(kind,t);metrics.push(printMetric('Klassens median',Number.isFinite(m)?pct(m):'Ikke beregnet','Klassens midterste resultat'))}
 let catRows='';
 if(f.categories){
  catRows=(t.categories||[]).filter(cat=>Number(cat.max)>0).map(cat=>{
   const i=t.categories.indexOf(cat),title=kind==='reading'?'Tekst '+(i+1)+(readingDisplayTitle(t,i,r)?' – '+readingDisplayTitle(t,i,r):''):cat.name;
   const e=r.errors?.[cat.id],valid=e!==null&&e!==undefined&&e!==''&&Number.isFinite(Number(e));const right=valid?Number(cat.max)-Number(e):null,rate=valid?100*right/Number(cat.max):null;
   return '<tr><td>'+esc(title)+'</td><td class="numeric">'+esc(valid?fmt(right)+' / '+fmt(cat.max):'–')+'</td><td class="numeric">'+esc(valid?pct(rate):'–')+'</td>'+(f.charts?'<td class="category-bar">'+(valid?'<div class="bar-track"><div class="bar-fill blue" style="width:'+Math.max(0,Math.min(100,rate))+'%"></div></div>':'')+'</td>':'')+'</tr>';
  }).join('');
 }
 return '<div class="metrics">'+metrics.join('')+'</div>'+(bars.length?'<div class="bars">'+bars.join('')+(f.median&&Number.isFinite(printMedian(kind,t))?'<div class="chart-key"><span class="purple-key">Klassens median</span></div>':'')+'</div>':'')+(catRows?'<h3>'+esc(kind==='reading'?'Dine resultater pr. tekst':'Dine resultater pr. opgavetype')+'</h3><table class="categories"><thead><tr><th>'+esc(kind==='reading'?'Tekst':'Opgavetype')+'</th><th class="numeric">Rigtige</th><th class="numeric">Procent</th>'+(f.charts?'<th aria-label="Diagram"></th>':'')+'</tr></thead><tbody>'+catRows+'</tbody></table>':'');
}
function printDevelopment(kind,entries,f){
 const labels=kind==='speed'?[['adjusted','Justeret hastighed (ca.)','j',' ord/min.'],['raw','Læsehastighed','w',' ord/min.'],['understanding','Læseforståelse','f',' %']]:[['total','Samlet rigtighed','percent',' %']];
 const rows=labels.filter(([k])=>f[k]).map(([,label,key,unit])=>{
  const vals=entries.map(({t,r,index})=>({t,r,index,v:kind==='speed'?speedCalc(t,r)?.[key]:r?computed(r)?.[key]:null})).filter(x=>Number.isFinite(x.v));
  if(vals.length<2)return '';
  const first=vals[0],last=vals.at(-1),delta=last.v-first.v,changeUnit=unit===' %'?' procentpoint':unit;
  return '<div class="development-row"><b>'+esc(label)+'</b><span>'+esc(fmt(first.v)+unit+' → '+fmt(last.v)+unit)+'</span><strong>'+esc((delta>0?'+':'')+fmt(delta)+changeUnit)+'</strong></div>';
 }).filter(Boolean);
 return rows.length?'<section class="development"><h2>Din udvikling</h2><p>Fra dit første til dit seneste registrerede resultat blandt de valgte prøver.</p>'+rows.join('')+'</section>':'';
}
function printReport(kind,student,tests,prefs,comment=''){
 const f=prefs.fields,chain=printStudentChain(student),s=db.sessions.find(x=>x.id===student.sessionId);
 const entries=tests.map((t,i)=>({t,index:i+1,sid:chain.get(t.sessionId),r:printRecord(kind,t,chain.get(t.sessionId))})).filter(e=>e.sid||tests.length===1);
 const title=kind==='speed'?'Mine læsehastighedsresultater':kind==='reading'?'Mine læseresultater':'Mine retskrivningsresultater';
 const body=entries.map(({t,r,sid,index})=>'<section class="test">'+printTitle(kind,t,r,f,index)+(sid?(kind==='speed'?printSpeedResult(t,r,f):printRegularResult(kind,t,r,f)):'<p class="status">Du var ikke tilknyttet klassen ved denne prøve.</p>')+'</section>').join('');
 const learningNote=kind==='speed'?'<div class="speed-learning-note"><strong>Husk:</strong> Justeret læsehastighed er et vejledende skøn, der tager højde for din læseforståelse. Din reelle og justerede læsehastighed skal helst være nogenlunde ens.</div>':'';
 const typed=prefs.written!==false?String(comment??'').trim():'';
 const noteLines=prefs.notes?'<div class="note-lines">'+Array.from({length:prefs.notes},()=>'<div class="note-line"></div>').join('')+'</div>':'';
 const notes=typed||noteLines?'<section class="notes"><h2>Min lærers kommentar</h2>'+(typed?'<div class="teacher-comment">'+esc(typed)+'</div>':'')+noteLines+'</section>':'';
 return '<article class="report"><header class="report-header"><h1>'+title+'</h1>'+(f.identity?'<div class="student-name">'+esc(student.name)+'</div><div class="student-class">'+esc([s?.name,s?.year].filter(Boolean).join(' · '))+'</div>':'')+'</header>'+(body||'<p class="status">Ingen prøver i den valgte periode.</p>')+(f.development?printDevelopment(kind,entries,f):'')+learningNote+notes+'</article>';
}
const PRINT_CSS=`
@page{size:A4 portrait;margin:13mm 12mm}
*{box-sizing:border-box}html{background:#e8ecf1}body{margin:0;color:#17283b;font:10.5pt/1.35 Arial,sans-serif;overflow-wrap:anywhere;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.report{max-width:210mm;margin:16px auto;padding:13mm 12mm;min-height:297mm;background:#fff;box-shadow:0 2px 12px #20304026}
.report-header{border-bottom:2px solid #244e67;padding-bottom:4mm;margin-bottom:4mm;break-inside:avoid}
h1{font-size:23pt;line-height:1.13;color:#244e67;margin:0 0 2.5mm;font-weight:700}
.student-name{font-size:18pt;font-weight:bold}.student-class,.test-meta{color:#536578;font-size:10pt}
h2{font-size:13pt;margin:0 0 1.5mm;line-height:1.2;color:#244e67}h3{font-size:11pt;margin:3mm 0 1mm;color:#244e67}
.test{margin:0 0 4mm;padding:0 0 3mm;border-bottom:1px solid #d6dfe6}
.test-heading{margin-bottom:2.5mm;break-after:avoid}.test-meta{margin-top:1mm}
.metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:2mm;margin-bottom:2mm;break-inside:avoid}
.metrics:empty{display:none}.metric{border:1px solid #d6dfe6;border-radius:2mm;padding:2.5mm;background:#f8fafb;min-width:0}
.metric-label{color:#425568;font-size:9pt;line-height:1.2;margin-bottom:1mm}.metric strong{display:block;font-size:12pt;line-height:1.2;color:#17384b}.metric small{display:block;color:#536578;font-size:8.7pt;margin-top:1mm}
.bars{margin:2.7mm 0;break-inside:avoid}.bar-row{margin:1.5mm 0}.bar-caption{display:flex;justify-content:space-between;gap:3mm;font-size:9pt}.bar-track{height:2.5mm;border:1px solid #b9c9d4;background:#edf2f5;border-radius:1mm;position:relative;margin:0.6mm 0 0}.bar-fill{height:100%;border-radius:.7mm}.blue{background:#527dba}.teal{background:#287b77}.marker{position:absolute;top:-.7mm;height:3.7mm;width:0;border-left:1mm solid}.marker.green{border-color:#277b42}.marker.purple{border-color:#8352a0}.chart-key{font-size:8.4pt;display:flex;gap:4mm;color:#536578;margin-top:1mm}.chart-key span:before{content:'';display:inline-block;width:2mm;height:2mm;margin-right:1mm;border-radius:.3mm;background:#8352a0}.chart-key .green-key:before{background:#d6ead8;border:1px solid #277b42;vertical-align:-.2mm}.target-band{position:absolute;top:-.65mm;bottom:-.65mm;background:#6fbf7b50;border:1px solid #277b42;border-left:1mm solid #277b42;border-right:1mm solid #277b42;z-index:2;print-color-adjust:exact}.target-band.open{border-right:0}.marker{z-index:3}.speed-goal-key{margin:1mm 0 2mm;flex-wrap:wrap;color:#345a40}.speed-learning-note{break-inside:avoid;margin:3mm 0 4mm;padding:2.5mm 3mm;border:1px solid #bad2c2;border-left:3px solid #287b77;background:#f2f8f4;font-size:9.5pt;line-height:1.35;color:#254838}
.explanation{font-size:9pt;color:#425568;border-left:2px solid #aebfc9;padding-left:2.5mm;margin:2.5mm 0 0;break-inside:avoid}.explanation p{margin:1mm 0}
.status{color:#536578;font-weight:700;margin:2mm 0}.categories{width:100%;border-collapse:collapse;font-size:9.5pt}.categories th{text-align:left;color:#536578;font-size:9pt;font-weight:600}.categories th,.categories td{padding:1.5mm 1mm;border-bottom:1px solid #d6dfe6;vertical-align:middle}.categories .numeric{text-align:right;white-space:nowrap}.category-bar{width:24%}.categories tr{break-inside:avoid}.categories thead{display:table-header-group}
.development{margin:3mm 0 4mm;break-inside:avoid}.development p{margin:0 0 2mm;font-size:9pt;color:#536578}.development-row{display:flex;justify-content:space-between;gap:3mm;border-bottom:1px solid #d6dfe6;padding:1.5mm 0;flex-wrap:wrap;font-size:9.5pt}
.notes{margin-top:5mm}.notes h2{break-after:avoid}.teacher-comment{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.55;margin:2mm 0 3mm;color:#17283b}.note-lines{break-inside:avoid}.note-line{height:8mm;border-bottom:1px solid #a9b5b9}
@media print{html,body{background:#fff;margin:0;padding:0}.report{max-width:none;margin:0;padding:0;min-height:0;box-shadow:none;break-before:page}.report:first-child{break-before:auto}.test-heading,h3{break-after:avoid}h1,h2,h3{break-after:avoid}.note-line{break-inside:avoid}}
@media screen and (max-width:600px){.report{padding:16px 12px;margin:6px;min-height:0}.metrics{grid-template-columns:repeat(2,minmax(0,1fr))}h1{font-size:19pt}.student-name{font-size:15pt}}
`;
function printDocument(kind,roster,tests,prefs,comments=new Map()){return '<!doctype html><html lang="da"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Elevresultater</title><style>'+PRINT_CSS+'</style></head><body>'+roster.map(s=>printReport(kind,s,tests,prefs,comments.get(s.id)||'')).join('')+'</body></html>'}
function printPreview(html,count){
 const old=$('#printPreview');if(old)old.remove();
 const panel=document.createElement('div');panel.id='printPreview';panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label','Forhåndsvisning af elevresultater');panel.style.cssText='position:fixed;inset:0;z-index:40;background:#e8ecf1;display:flex;flex-direction:column';
 panel.innerHTML='<header style="background:white;padding:12px 18px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;border-bottom:1px solid #cdd7de"><div><strong>Forhåndsvisning · '+count+' elev(er)</strong><div class="hint">A4 · Hver elev starter på en ny side. Du kan også vælge Gem som PDF i printdialogen.</div></div><div style="display:flex;gap:8px"><button type="button" class="btn outline" id="printBack">Tilbage til valg</button><button type="button" class="btn" id="printNow" disabled>Print / gem som PDF</button></div></header><iframe title="Forhåndsvisning af elevark" style="border:0;width:100%;flex:1;min-height:0" id="printFrame"></iframe>';
 document.body.appendChild(panel);
 const iframe=panel.querySelector('iframe'),button=panel.querySelector('#printNow'),previousFocus=document.activeElement;
 function close(){panel.remove();previousFocus?.focus()}
 panel.querySelector('#printBack').onclick=close;
 iframe.onload=()=>{button.disabled=false};
 iframe.srcdoc=html;
 button.onclick=()=>{if(!iframe.contentWindow)return;iframe.contentWindow.focus();iframe.contentWindow.print()};
 panel.addEventListener('keydown',e=>{if(e.key==='Escape')close()});panel.querySelector('#printBack').focus();
}
// Kladder er lokale og knyttet til klasse, prøvetype og præcis de valgte prøver.
const PRINT_COMMENT_PREFIX='proevetracker_print_comments_v1:';
function printCommentKey(kind,sessionId,tests){
 if(!tests.length)return '';
 return PRINT_COMMENT_PREFIX+JSON.stringify([sessionId,kind,tests.map(t=>t.id).sort()]);
}
function printLoadComments(key){
 if(!key)return new Map();
 try{
  const v=JSON.parse(localStorage.getItem(key)||'{}');
  return new Map(Object.entries(v||{}).filter(([,text])=>typeof text==='string'&&text.trim()));
 }catch{return new Map()}
}
function printSaveComments(key,comments){
 if(!key)return false;
 try{
  if(comments.size)localStorage.setItem(key,JSON.stringify(Object.fromEntries(comments)));
  else localStorage.removeItem(key);
  return true;
 }catch{return false}
}
function printSetComment(comments,id,value){
 const text=String(value??'');
 if(text.trim())comments.set(id,text);else comments.delete(id);
}
// Find gemte kommentarer for den viste klasse, også fra andre prøvetyper.
function printCommentDrafts(sessionId,roster){
 const drafts=[],pupilIds=new Set(roster.map(s=>s.id));
 try{
  for(let i=0;i<localStorage.length;i++){
   const key=localStorage.key(i);if(!key?.startsWith(PRINT_COMMENT_PREFIX))continue;
   let context;try{context=JSON.parse(key.slice(PRINT_COMMENT_PREFIX.length))}catch{continue}
   if(!Array.isArray(context)||context[0]!==sessionId||!Object.hasOwn(PRINT_KINDS,context[1])||!Array.isArray(context[2])||!context[2].length)continue;
   const [,kind,ids]=context,tests=printTestsFor(kind,sessionId,'history').filter(t=>ids.includes(t.id));
   if(tests.length!==ids.length||printCommentKey(kind,sessionId,tests)!==key)continue;
   const comments=printLoadComments(key),count=[...comments.keys()].filter(id=>pupilIds.has(id)).length;
   if(count)drafts.push({key,kind,tests,count,total:roster.length});
  }
 }catch{}
 const currentKind=speedMode?'speed':activeKind;
 return drafts.sort((a,b)=>Number(b.kind===currentKind)-Number(a.kind===currentKind)||printTestDate(b.kind,b.tests.at(-1)).localeCompare(printTestDate(a.kind,a.tests.at(-1)))||a.key.localeCompare(b.key));
}
function printDraftLabel(draft){
 return PRINT_KINDS[draft.kind]+' · '+draft.tests.map(t=>t.name||'Prøve').join(' / ')+' · '+draft.count+' af '+draft.total+' elever med kommentar';
}
function printDraftButtonText(drafts){
 if(!drafts.length)return '';
 const incomplete=drafts.some(d=>d.count<d.total),label=incomplete?'Fortsæt lærerkommentarer':'Åbn lærerkommentarer';
 return label+' ('+(drafts.length===1?drafts[0].count+' af '+drafts[0].total:drafts.length+' prøveudvalg')+')';
}
function printResumeComments(){
 const drafts=printCommentDrafts(selectedSession,students());
 if(!drafts.length){printRefreshCommentsShortcut();return}
 if(drafts.length===1){printOpen(false,drafts[0]);return}
 modal('Gemte lærerkommentarer – '+esc(session()?.name||''),`
  <p class="hint">Vælg de prøver, du vil fortsætte med.</p>
  <div class="field"><label for="commentDraftChoice">Prøveudvalg</label><select id="commentDraftChoice">${drafts.map((d,i)=>'<option value="'+i+'">'+esc(printDraftLabel(d))+'</option>').join('')}</select></div>
 `,()=>{const draft=drafts[Number($('#commentDraftChoice').value)];if(draft)printOpen(false,draft)},'Åbn kommentarer');
}
function printRefreshCommentsShortcut(){
 const printButton=$('#studentPrint'),previous=$('#resumeComments');
 if(page!=='overview'||!session()||!printButton?.parentElement){previous?.remove();return}
 const drafts=printCommentDrafts(selectedSession,students()),label=printDraftButtonText(drafts);
 if(!label){previous?.remove();return}
 const button=previous||document.createElement('button');button.type='button';button.className='btn outline';button.id='resumeComments';button.textContent=label;
 button.onclick=printResumeComments;
 if(!previous)printButton.parentElement.insertBefore(button,printButton);
}
// Genbrug teksten fra andre prøvekladder, men flyt aldrig elevens kommentar automatisk.
function printReusableComments(comments,sessionId,currentKey){
 const seen=new Set(),current=[],earlier=[];
 const add=(list,value)=>{const text=typeof value==='string'?value.trim():'';if(text&&!seen.has(text)){seen.add(text);list.push(text)}};
 for(const value of comments.values())add(current,value);
 const allowed=new Set(printSessionChain(sessionId).map(s=>s.id));
 try{
  for(let i=0;i<localStorage.length;i++){
   const key=localStorage.key(i);
   if(!key||key===currentKey||!key.startsWith(PRINT_COMMENT_PREFIX))continue;
   let context;try{context=JSON.parse(key.slice(PRINT_COMMENT_PREFIX.length))}catch{continue}
   if(!Array.isArray(context)||!allowed.has(context[0])||!Object.hasOwn(PRINT_KINDS,context[1])||!Array.isArray(context[2]))continue;
   for(const value of printLoadComments(key).values())add(earlier,value);
  }
 }catch{}
 return {current,earlier};
}
function printCommentResults(kind,student,tests){
 const chain=printStudentChain(student);
 const entries=tests.map(t=>({t,sid:chain.get(t.sessionId)})).filter(e=>e.sid||tests.length===1);
 const stat=(label,value)=>'<div style="min-width:0"><span class="hint" style="display:block;font-size:12px">'+esc(label)+'</span><strong style="font-size:15px;overflow-wrap:anywhere">'+esc(value)+'</strong></div>';
 const summary=metrics=>'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,115px),1fr));gap:7px 12px;margin:6px 0">'+metrics.join('')+'</div>';
 return entries.map(({t,sid})=>{
  const r=printRecord(kind,t,sid),sessionName=db.sessions.find(s=>s.id===t.sessionId)?.name||'',date=kind==='speed'?t.date:r?.takenDate||effectiveTestDate(t);
  const title='<div style="font-size:13px;font-weight:650;overflow-wrap:anywhere">'+esc(t.name||'Prøve')+'</div><div class="hint" style="font-size:12px">'+esc([dkDate(date),sessionName].filter(Boolean).join(' · '))+'</div>';
  let result='';
  if(!sid)result='<div class="hint">Ikke tilknyttet klassen ved prøven.</div>';
  else if(kind==='speed'){
   const c=speedCalc(t,r),status=speedStatus(t,r);
   if(c){
    const g=speedGoal(t),ref=speedTextReference(t);
    result=summary([stat('Reel hastighed',printNumber(c.w,' ord/min.')),stat('Justeret (ca.)',printNumber(c.j,' ord/min.')),stat('Læseforståelse',Number.isFinite(c.f)?pct(c.f)+' · '+r.correct+'/'+t.questions:'Ikke registreret'),stat('Læsetid',printDuration(r.seconds))]);
    if(g)result+='<div class="hint" style="font-size:12px">Mål: '+esc(g[1]?fmt(g[0])+'–'+fmt(g[1])+' ord/min.':'Mindst '+fmt(g[0])+' ord/min.')+(ref?' · Forventet tid: '+esc(speedReferenceLabel(ref)):'')+'</div>';
   }
   if(status!=='Gennemført')result+='<div class="hint">'+esc(status)+'</div>';
  }else{
   const c=r?computed(r):null;
   if(c){
    const d=timeDetailsForResult(r,t);
    result=summary([stat('Samlet resultat',fmt(c.correct)+'/'+fmt(c.max)+' · '+pct(c.percent)),stat('Karakter',c.grade??'Ikke fastsat'),stat('Tidsforbrug',d?.valid?formatSeconds(d.spent)+' min:sek':'Ikke registreret')]);
    const categories=(t.categories||[]).filter(cat=>Number(cat.max)>0).map(cat=>{
     const i=t.categories.indexOf(cat),readingTitle=kind==='reading'?readingDisplayTitle(t,i,r):'';
     const label=kind==='reading'?'Tekst '+(i+1)+(readingTitle?' – '+readingTitle:''):cat.name;
     const e=r.errors?.[cat.id],valid=e!==undefined&&e!==null&&e!==''&&Number.isFinite(Number(e));
     return '<div style="display:flex;justify-content:space-between;gap:8px;font-size:12px;align-items:flex-start"><span style="overflow-wrap:anywhere">'+esc(label)+'</span><b style="white-space:nowrap">'+esc(valid?fmt(Number(cat.max)-Number(e))+'/'+fmt(cat.max):'–')+'</b></div>';
    }).join('');
    if(categories)result+='<details style="margin-top:5px"><summary class="hint" style="cursor:pointer;font-size:12px">'+(kind==='reading'?'Vis resultater pr. tekst':'Vis resultater pr. opgavetype')+'</summary><div style="display:grid;gap:4px;padding-top:5px">'+categories+'</div></details>';
   }else result='<div class="hint">'+esc(r?.status?statusLabel(r.status):'Ikke registreret')+'</div>';
  }
  return '<div style="padding:8px 0;border-bottom:1px solid var(--line);min-width:0">'+title+result+'</div>';
 }).join('')||'<p class="hint">Ingen prøver i valget.</p>';
}
function printCommentEditor(roster,comments,contextLabel,onChange,onPreview,initialSaveOK=true,options={}){
 const old=$('#printCommentEditor');if(old)old.remove();
 const panel=document.createElement('div');panel.id='printCommentEditor';panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label','Skriv lærerkommentarer');
 panel.style.cssText='position:fixed;inset:0;z-index:35;display:grid;place-items:center;padding:12px;background:#13213a90;overflow:auto';
 const beforeFocus=document.activeElement,containsComment=s=>!!comments.get(s.id)?.trim();
 panel.innerHTML=`
 <section class="card" style="width:min(100%,1180px);max-height:94vh;padding:0;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 100px #09142d50">
  <header style="padding:18px 22px 12px;display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;flex:none;border-bottom:1px solid var(--line);background:white">
   <div><h2>Skriv lærerkommentarer</h2><p class="hint" style="margin:3px 0 0">${esc(contextLabel)} · <span id="writtenCommentCount"></span></p><p id="commentSaveStatus" aria-live="polite" style="margin:8px 0 0;font-size:13px;font-weight:600"></p></div>
   <button type="button" class="btn small outline" id="commentBack">Gem og tilbage til valg</button>
  </header>
  <div id="commentRows" style="padding:16px 22px;display:grid;gap:12px;align-content:start;flex:1;min-height:0;overflow:auto">
   ${roster.map((s,i)=>`<section style="border:1px solid var(--line);border-radius:11px;padding:13px 15px;display:grid;gap:8px;min-width:0">
    <strong style="font-size:16px">${esc(s.name)}</strong>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,350px),1fr));gap:18px;align-items:start">
      <div style="min-width:0;background:#f8fafc;padding:0 10px 4px;border-radius:8px">${printCommentResults(options.kind||'speed',s,options.tests||[])}</div>
      <div style="min-width:0;display:grid;gap:8px">
       <div class="field"><label for="comment-reuse-${i}">Genbrug en kommentar</label><select id="comment-reuse-${i}" data-comment-reuse="${i}" aria-label="Genbrug en kommentar til ${esc(s.name)}"><option value="">Vælg en tidligere kommentar</option></select></div>
       <div class="field"><label for="comment-text-${i}">Lærerkommentar</label><textarea id="comment-text-${i}" rows="3" data-comment-text="${i}" aria-label="Lærerkommentar til ${esc(s.name)}" placeholder="Skriv en kommentar..." style="width:100%;resize:vertical;min-height:68px">${esc(comments.get(s.id)||'')}</textarea></div>
      </div>
    </div>
   </section>`).join('')}
  </div>
  <footer style="flex:none;background:white;border-top:1px solid var(--line);padding:12px 22px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
   <div style="display:flex;gap:8px;flex-wrap:wrap;margin-left:auto"><button type="button" class="btn outline" id="commentClearAll">Ryd kommentarer for disse elever</button><button type="button" class="btn" id="commentPreview">Forhåndsvis udskrift</button></div>
  </footer>
 </section>`;
 document.body.appendChild(panel);
 const get=id=>panel.querySelector('#'+id),selectors=[...panel.querySelectorAll('[data-comment-reuse]')],inputs=[...panel.querySelectorAll('[data-comment-text]')];
 let reusable=[],saveOK=initialSaveOK;
 function updateCounts(){
  get('writtenCommentCount').textContent=roster.filter(containsComment).length+' af '+roster.length+' med kommentar';
  get('commentClearAll').disabled=!roster.some(containsComment);
 }
 function updateReuse(){
  const {current,earlier}=printReusableComments(comments,options.sessionId||selectedSession,options.currentKey||'');
  reusable=[...current,...earlier];
  const htmlOption=(v,i)=>'<option value="'+i+'">'+esc(v.replace(/\s+/g,' ').slice(0,120)+(v.length>120?'…':''))+'</option>';
  const html='<option value="">Vælg en tidligere kommentar</option>'+(current.length?'<optgroup label="Valgte prøver">'+current.map(htmlOption).join('')+'</optgroup>':'')+(earlier.length?'<optgroup label="Tidligere prøver">'+earlier.map((v,i)=>htmlOption(v,i+current.length)).join('')+'</optgroup>':'');
  selectors.forEach(sel=>{sel.innerHTML=html;sel.disabled=!reusable.length;sel.value=''});
 }
 function status(){
  get('commentSaveStatus').textContent=saveOK?'Kommentarerne gemmes automatisk. Du kan fortsætte senere i samme browser uden at printe.':'Kommentarerne kunne ikke gemmes. Prøv igen med Gem og tilbage til valg.';
 }
 function changed(){saveOK=onChange(comments)!==false;updateCounts();updateReuse();status()}
 function close(){panel.remove();beforeFocus?.focus()}
 function saveAndBack(){
  saveOK=onChange(comments)!==false;status();
  if(!saveOK){alert('Kommentarerne kunne ikke gemmes. Lad vinduet være åbent, og prøv igen.');return}
  close();
 }
 get('commentBack').onclick=saveAndBack;
 get('commentPreview').onclick=()=>{close();onPreview()};
 inputs.forEach((input,i)=>input.oninput=()=>{printSetComment(comments,roster[i].id,input.value);changed()});
 selectors.forEach((sel,i)=>sel.onchange=()=>{
  if(sel.value==='')return;
  const text=reusable[Number(sel.value)];sel.value='';
  if(!text)return;
  const id=roster[i].id,oldText=(comments.get(id)||'').trim();
  if(oldText&&oldText!==text&&!confirm('Erstat den eksisterende kommentar til '+roster[i].name+'?'))return;
  inputs[i].value=text;printSetComment(comments,id,text);changed();inputs[i].focus();
 });
 get('commentClearAll').onclick=()=>{
  if(!roster.some(containsComment)||!confirm('Ryd de skrevne kommentarer for de viste elever?'))return;
  roster.forEach((s,i)=>{comments.delete(s.id);inputs[i].value=''});changed();
 };
 panel.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();saveAndBack()}});
 updateCounts();updateReuse();status();inputs[0]?.focus();
}

function printOpen(fromStudent=false,resumeDraft=null){
 const roster=students();if(!roster.length)return;
 let kind=resumeDraft?.kind||(speedMode?'speed':activeKind),scope=resumeDraft?.tests.length>1?'saved':'single',initial=speedMode?speedStudent:selectedStudent,active=printPrefs(kind),chosen=new Set(fromStudent?[roster.find(s=>s.id===initial)?.id||roster[0].id]:roster.map(s=>s.id));
 let tid=resumeDraft?.tests.length===1?resumeDraft.tests[0].id:'',currentTests=[],commentCache=new Map(),commentSaveState=new Map();
 const resumeIds=new Set(resumeDraft?.tests.map(t=>t.id)||[]);
 const pickedTests=()=>scope==='single'?currentTests.filter(t=>t.id===tid):currentTests;
 function getDraft(){
  const key=printCommentKey(kind,selectedSession,pickedTests());
  if(!commentCache.has(key))commentCache.set(key,printLoadComments(key));
  return {key,comments:commentCache.get(key)};
 }
 const checkbox=(id,label,on)=>'<label style="display:flex;align-items:center;gap:9px;cursor:pointer;margin:0;font-weight:500;line-height:1.3"><input type="checkbox" '+id+' '+(on?'checked':'')+' style="width:17px;height:17px;flex:none;margin:0">'+esc(label)+'</label>';
 modal('Print elevresultater – '+esc(session()?.name||''),`
 <p class="hint">Vælg elever, prøver og indhold. Udskriften viser kun den enkelte elevs resultater.</p>
 <div class="formgrid"><div class="field"><label for="printKind">Prøvetype</label><select id="printKind">${Object.entries(PRINT_KINDS).map(([k,v])=>'<option value="'+k+'" '+(kind===k?'selected':'')+'>'+v+'</option>').join('')}</select></div><div class="field"><label for="printScope">Periode</label><select id="printScope"><option value="single">Én bestemt prøve</option><option value="year">Alle prøver i dette skoleår</option><option value="history">Alle prøver i klassens historik</option>${resumeDraft?.tests.length>1?'<option value="saved">Gemt prøveudvalg ('+resumeDraft.tests.length+' prøver)</option>':''}</select></div></div>
 <div class="field" id="printTestField" style="margin-top:12px"><label for="printTest">Prøve</label><select id="printTest"></select></div>
 <div style="margin-top:18px"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><strong>Elever <span id="printCount" class="hint"></span></strong><div><button type="button" class="btn small outline" id="printAll">Vælg alle</button> <button type="button" class="btn small outline" id="printNone">Fravælg alle</button></div></div><div id="printRoster" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px 12px;max-height:150px;overflow:auto;border:1px solid var(--line);border-radius:8px;margin-top:8px;padding:10px">${roster.map((s,i)=>checkbox('data-print-student="'+i+'"',s.name,chosen.has(s.id))).join('')}</div></div>
 <div style="margin-top:18px"><strong>Hvad skal med?</strong><div id="printFields" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px 12px;margin-top:10px"></div></div>
 <div style="margin-top:18px;border-top:1px solid var(--line);padding-top:14px;display:grid;gap:9px"><strong>Lærerkommentarer</strong><div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><button type="button" class="btn small outline" id="printWriteComments">Skriv kommentarer</button><span id="printWrittenCount" class="hint"></span></div>${checkbox('id="printWritten"','Medtag skrevne kommentarer',active.written)}<div class="field"><label for="printNotes">Ekstra linjer til håndskrift</label><select id="printNotes"><option value="0">Ingen linjer</option><option value="3">3 linjer</option><option value="5">5 linjer</option><option value="8">8 linjer</option></select></div></div>
 <p class="hint" id="printSummary" style="margin-top:12px" aria-live="polite"></p>`,()=>{
  if(!chosen.size||!currentTests.length)return;
  const picked=pickedTests();
  if(!picked.length)return;
  printSavePrefs(kind,active);
  const html=printDocument(kind,roster.filter(s=>chosen.has(s.id)),picked,active,getDraft().comments);
  printPreview(html,chosen.size);
 },'Forhåndsvis udskrift');
 const wrap=$('#modal');wrap.setAttribute('role','dialog');wrap.setAttribute('aria-modal','true');wrap.setAttribute('aria-label','Print elevresultater');
 function summary(){
  $('#printCount').textContent='('+chosen.size+' af '+roster.length+')';
  const n=scope==='single'?(tid?1:0):currentTests.length;
  $('#printSummary').textContent=chosen.size&&n?chosen.size+' elevark · '+n+' prøve(r) · Hver elev starter på en ny side.':!chosen.size?'Vælg mindst én elev.':'Ingen prøver i den valgte periode.';
  $('#modalSave').disabled=!chosen.size||!n;
  $('#printWriteComments').disabled=!chosen.size||!n;
  const {comments}=getDraft(),written=roster.filter(s=>chosen.has(s.id)&&comments.get(s.id)?.trim()).length;
  $('#printWrittenCount').textContent=written+' af '+chosen.size+' valgte elever med kommentar';
 }
 function fillFields(){
  $('#printFields').innerHTML=printFields(kind).map(([k,label])=>checkbox('data-print-field="'+k+'"',label,active.fields[k])).join('');
  $('#printFields').querySelectorAll('input').forEach(el=>el.onchange=()=>{active.fields[el.dataset.printField]=el.checked});
  $('#printNotes').value=String(active.notes);$('#printWritten').checked=active.written;
 }
 function fillTests(reset=false){
  currentTests=printTestsFor(kind,selectedSession,scope);
  if(scope==='saved')currentTests=currentTests.filter(t=>resumeIds.has(t.id));
  if(reset||!currentTests.some(t=>t.id===tid))tid=currentTests.filter(t=>t.sessionId===selectedSession).at(-1)?.id||currentTests.at(-1)?.id||'';
  const sel=$('#printTest');sel.innerHTML=currentTests.length?currentTests.slice().reverse().map(t=>'<option value="'+esc(t.id)+'">'+esc([t.name,dkDate(printTestDate(kind,t)),db.sessions.find(s=>s.id===t.sessionId)?.name].filter(Boolean).join(' · '))+'</option>').join(''):'<option value="">Ingen prøver</option>';sel.value=tid;
  $('#printTestField').style.display=scope==='single'?'':'none';
  summary();
 }
 wrap.querySelectorAll('[data-print-student]').forEach(el=>el.onchange=()=>{const id=roster[Number(el.dataset.printStudent)].id;if(el.checked)chosen.add(id);else chosen.delete(id);summary()});
 function chooseAll(on){chosen=new Set(on?roster.map(s=>s.id):[]);wrap.querySelectorAll('[data-print-student]').forEach(el=>{el.checked=on});summary()}
 $('#printAll').onclick=()=>chooseAll(true);$('#printNone').onclick=()=>chooseAll(false);
 $('#printKind').onchange=e=>{printSavePrefs(kind,active);kind=e.target.value;active=printPrefs(kind);if(resumeDraft){scope='single';$('#printScope').value=scope;$('#printScope').querySelector('option[value="saved"]')?.remove();resumeDraft=null}fillFields();fillTests(true)};
 $('#printScope').onchange=e=>{scope=e.target.value;fillTests()};
 $('#printTest').onchange=e=>{tid=e.target.value;summary()};
 $('#printNotes').onchange=e=>{active.notes=Number(e.target.value)};
 $('#printWritten').onchange=e=>{active.written=e.target.checked};
 $('#printWriteComments').onclick=()=>{
  const selected=roster.filter(s=>chosen.has(s.id)),picked=pickedTests(),{key,comments}=getDraft();
  if(!selected.length||!picked.length)return;
  const contextLabel=[session()?.name,PRINT_KINDS[kind],picked.length===1?picked[0].name:picked.length+' valgte prøver'].filter(Boolean).join(' · ');
  active.written=true;$('#printWritten').checked=true;
  printCommentEditor(selected,comments,contextLabel,updated=>{
   const ok=printSaveComments(key,updated);commentSaveState.set(key,ok);summary();if(ok)printRefreshCommentsShortcut();return ok;
  },()=>$('#modalSave').click(),commentSaveState.get(key)!==false,{kind,tests:picked,sessionId:selectedSession,currentKey:key});
 };
 $('#printScope').value=scope;fillFields();fillTests(!resumeDraft);
 if(resumeDraft)$('#printWriteComments').click();
}
const beforeStudentPrintRender=render;
render=function(){
 beforeStudentPrintRender();
 if(!session()||!['overview','students'].includes(page)||!students().length)return;
 const header=$('#view .pagehead');if(!header)return;
 const actions=document.createElement('div');actions.style.cssText='display:flex;flex-wrap:wrap;justify-content:flex-end;align-items:center;gap:8px';
 [...header.children].slice(1).forEach(el=>actions.appendChild(el));
 const button=document.createElement('button');button.type='button';button.className='btn outline';button.id='studentPrint';button.textContent=page==='students'?'Print elevresultat':'Print elevresultater';button.onclick=()=>printOpen(page==='students');actions.appendChild(button);header.appendChild(actions);
 printRefreshCommentsShortcut();
};

render();
