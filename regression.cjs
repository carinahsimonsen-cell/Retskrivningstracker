const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const src=fs.readFileSync(__dirname+'/app.js','utf8');const el={};const context=vm.createContext({document:{querySelector:()=>el,addEventListener:()=>{}},localStorage:{getItem:()=>null,setItem:()=>{}},crypto:require('node:crypto').webcrypto,alert:()=>{},confirm:()=>true,prompt:()=> 'SLET',console});
vm.runInContext(src.replace(/\nrender\(\);\s*$/,'\n'),context);
let count=0;function test(name,code){assert.ok(vm.runInContext(code,context),name);console.log('PASS '+name);count++}
test('Alinea spelling',String.raw`parsePairs('Indsætningsdiktat\n28/44\nKomma 3/5').length===2`);
test('Alinea reading four texts',String.raw`(()=>{const p=parseReading('Vejret ændrer sig også i Danmark (artikel)\n0/10 5/10\nBros før alting (novelle)\n0/10 2/10\nUndersøisk salatbar (artikel)\n0/10 7/10\nKære brevkasse (brevkasse)\n0/10 8/10');return p.rows.length===4&&!p.issues.length&&p.rows.reduce((a,r)=>a+r.right,0)===22})()`);
test('Alinea numbered',String.raw`parseReading('Tekst 1: A\n0/10 5/10\nTekst 2: B\n0/9 7/9').rows.length===2`);
test('Invalid reading scores',String.raw`parseReading('A\n5/10 7/10').issues.length===1`);
test('Missing grade not 00',String.raw`(()=>{db.tests=[{id:'t',categories:[{id:'c',max:10}],grades:[]}];return Number.isNaN(computed({testId:'t',errors:{c:3}}).numericGrade)})()`);
test('Actual 00 remains valid',String.raw`(()=>{db.tests[0].grades=[{min:0,max:10,grade:'00'}];return computed({testId:'t',errors:{c:3}}).numericGrade===0})()`);
test('Reading speed',String.raw`(()=>{const c=speedCalc({words:1000,questions:10},{seconds:300,correct:8});return c.w===200&&c.f===80&&c.j===160})()`);
test('Invalid reading speed',String.raw`!speedValidPartial({questions:10},{raw:'0:00',seconds:0,answer:'8',correct:8})`);
test('Historical grade snapshot',String.raw`(()=>{db.sessions=[{id:'s',name:'8.B'}];return speedGoal({sessionId:'s',gradeLevel:7})[0]===200&&speedGoal({sessionId:'s'})[0]===225})()`);
test('Median',String.raw`median([10,30,20,40])===25`);
test('Time only',`(()=>{const c=speedCalc({words:1000,questions:10},{seconds:300,correct:null});return c.w===200&&c.f===null&&c.j===null})()`);
test('Answers only including zero',`(()=>{const c=speedCalc({words:1000,questions:10},{seconds:null,correct:0});return c.w===null&&c.f===0&&c.j===null})()`);
test('Partial validation',`speedValidPartial({questions:10},{raw:'5:00',seconds:300,answer:'',correct:null})&&speedValidPartial({questions:10},{raw:'',seconds:0,answer:'0',correct:0})&&!speedValidPartial({questions:10},{raw:'',answer:'11',correct:11})`);
test('Partial status',`speedStatus({words:1000,questions:10},{seconds:300,correct:null})==='Mangler svar'&&speedStatus({words:1000,questions:10},{seconds:null,correct:0})==='Mangler tid'`);
test('Text reference 7th grade',`(()=>{const r=speedTextReference({words:1200,gradeLevel:7});return r.low===320&&r.high===360&&speedReferenceLabel(r)==='5:20–6:00'})()`);
test('Text reference 9th grade',`speedReferenceLabel(speedTextReference({words:1000,gradeLevel:9}))==='≤ 4:00'`);
test('Student bars partial result',`(()=>{const h=speedStudentBars([{w:200,j:null,f:null,goal:[200,225],grade:7,group:'a',label:'Dec.',reference:speedTextReference({words:1200,gradeLevel:7}),questions:10,words:1200,name:'A'}],false);return h.includes('5:20–6:00')&&h.includes('circle')&&!h.includes('NaN')&&!h.includes('height="0"')})()`);
test('Student bars zero comprehension',`speedStudentBars([{f:0,mf:0,group:'a',grade:7,label:'Dec.'}],true).includes('Klassens median: 0')`);
test('Class bars partial and zero',`(()=>{const h=speedClassBars([{name:'A',w:160,j:null},{name:'B',f:0},{name:'C'}],[200,225]);return h.includes('160')&&h.includes('Ikke registreret')&&!h.includes('NaN')})()`);
test('Class comprehension zero',`speedClassBars([{name:'A',f:0}],null,true).includes('>0</text>')`);
test('Student chart no maximum width',`speedStudentBars([{w:400,goal:[200,225],grade:7,group:'a',label:'Dec.'}],false).includes('max-width:none')`);
test('Combined class chart comprehension',`(()=>{const h=speedClassBars([{name:'A',w:200,j:160,f:80},{name:'B',w:100,j:0,f:0},{name:'C',f:50},{name:'D',w:150,j:null,f:null}],[200,225]);return h.includes('160 · 80 %')&&h.includes('0 · 0 %')&&h.includes('Forståelse: 50 %')&&h.includes('Mangler tid')&&!h.includes('null %')&&!h.includes('NaN')})()`);
test("Class history follows promotion only",`(()=>{db.sessions=[{id:"a",name:"7.B"},{id:"b",name:"8.B",previousId:"a"},{id:"c",name:"8.A"}];selectedSession="b";speedData().tests=[{id:"x",sessionId:"a",date:"2026-12-01",gradeLevel:7},{id:"y",sessionId:"b",date:"2027-12-01",gradeLevel:8},{id:"z",sessionId:"c",date:"2027-12-01"}];return speedClassHistory().map(t=>t.id).join(",")==="x,y"&&speedGoal(speedClassHistory()[0])[0]===200&&speedGoal(speedClassHistory()[1])[0]===225})()`);
test("Historical card uses historical roster",`(()=>{db.students=[{id:"old",sessionId:"a",name:"Old"},{id:"new",sessionId:"b",name:"New"}];return speedClassRows(speedClassHistory()[0])[0].name==="Old"&&speedOverview().includes("Resultatkort")&&!speedOverview().includes("NaN")})()`);
test('Named reading texts with unknown maxima',`(()=>{db.results=[];const t={id:'r',categories:['A','B','C','D'].map((name,i)=>({id:'c'+i,name,max:0}))};const rows=parseReading('A\\n0/10 10/10\\nB\\n0/10 8/10\\nC\\n0/10 10/10\\nD\\n0/10 9/10').rows;const c=readingResolvedCategories(t,rows);return c.length===4&&c.every((x,i)=>x.max===10&&x.id==='c'+i&&x.name===t.categories[i].name)&&t.categories[0].max===0})()`);
test('Known maxima and historical results protected',`(()=>{const t={id:'r',categories:[{id:'a',max:10},{id:'b',max:0}]};db.results=[];const rows=[{max:9},{max:10}];if(readingResolvedCategories(t,rows)!==null)return false;rows[0].max=10;if(!readingResolvedCategories(t,rows))return false;db.results=[{testId:'r',status:''}];return readingResolvedCategories(t,rows)===null})()`);
test('Print fixture with promoted pupils and unrelated class',String.raw`(()=>{
 db={version:1,sessions:[{id:'p7',name:'7.B',year:'2026/27'},{id:'p8',name:'8.B',year:'2027/28',previousId:'p7'},{id:'other',name:'8.A'}],
 students:[{id:'a7',sessionId:'p7',name:'Alma'},{id:'a8',sessionId:'p8',name:'Alma' ,previousStudentId:'a7'},{id:'b8',sessionId:'p8',name:'Buster'},{id:'c8',sessionId:'p8',name:'Clara'},{id:'other8',sessionId:'other',name:'Alma'}],
 tests:[{id:'reading8',sessionId:'p8',kind:'reading',name:'Læsning',date:'2027-12-02',categories:[{id:'r1',name:'Tekst om skoven',max:10},{id:'r2',name:'Novelle',max:10}],grades:[{min:0,max:20,grade:'7'}]},{id:'spelling8',sessionId:'p8',kind:'spelling',name:'Stavning',date:'2027-12-03',categories:[{id:'c1',name:'Komma',max:10}],grades:[]}],
 results:[{testId:'reading8',studentId:'a8',sessionId:'p8',errors:{r1:2,r2:1},takenDate:'2027-12-02'},{testId:'reading8',studentId:'b8',sessionId:'p8',status:'FRAVÆR'},{testId:'spelling8',studentId:'a8',sessionId:'p8',errors:{c1:2}}],
 libraryTests:[],speed:{library:[],tests:[{id:'s7',sessionId:'p7',name:'Efterårstekst',date:'2026-12-07',words:1200,questions:10,gradeLevel:7},{id:'s8',sessionId:'p8',name:'Vintertekst',date:'2027-12-07',words:1200,questions:10,gradeLevel:8},{id:'so',sessionId:'other',name:'Hemmelig',date:'2027-12-07',words:1200,questions:10,gradeLevel:8}],results:[{testId:'s7',sessionId:'p7',studentId:'a7',seconds:360,correct:8},{testId:'s8',sessionId:'p8',studentId:'a8',seconds:250,correct:10},{testId:'s8',sessionId:'p8',studentId:'b8',seconds:350,correct:null},{testId:'s8',sessionId:'p8',studentId:'c8',seconds:null,correct:0},{testId:'so',sessionId:'other',studentId:'other8',seconds:10,correct:10}]}};
 selectedSession='p8';return printTestsFor('speed','p8','history').map(t=>t.id).join(',')==='s7,s8'&&printTestsFor('speed','p8','year').map(t=>t.id).join(',')==='s8'
})()`);
test('Print each pupil begins a new report; no names of peers or hidden median',String.raw`(()=>{
 const p=printPrefs('speed'),ts=printTestsFor('speed','p8','year'),ss=students(),h=printDocument('speed',ss,ts,p),a=printReport('speed',ss[0],ts,p);
 return (h.match(/<article class="report">/g)||[]).length===3&&(h.match(/<div class="note-line">/g)||[]).length===15&&!a.includes('Buster')&&!a.includes('Klassens median')&&a.includes('288 ord/min.')&&a.includes('4:48–5:20')&&h.includes('break-before:page');
})()`);
test('Print partial and zero speed values correctly',String.raw`(()=>{
 const p=printPrefs('speed'),ts=printTestsFor('speed','p8','year'),ss=students();
 const b=printReport('speed',ss[1],ts,p),c=printReport('speed',ss[2],ts,p);
 return b.includes('Mangler svar')&&b.includes('Ikke registreret')&&!b.includes('0 %')&&c.includes('Mangler tid')&&c.includes('0 af 10 rigtige svar')&&c.includes('0 %')&&!c.includes('NaN');
})()`);
test('Print historical goal and median, only linked pupils and years',String.raw`(()=>{
 const p=printPrefs('speed');p.fields.median=true;p.fields.development=true;const ts=printTestsFor('speed','p8','history'),ss=students(),a=printReport('speed',ss[0],ts,p),b=printReport('speed',ss[1],ts,p);
 return a.includes('5:20–6:00')&&a.includes('4:48–5:20')&&a.includes('Din udvikling')&&a.includes('Klassens justerede median')&&!a.includes('Hemmelig')&&!b.includes('Efterårstekst')&&printMedian('speed',ts[1])===288;
})()`);
test('Print reading, spelling, absence, missing records',String.raw`(()=>{
 const ss=students(),r=printTestsFor('reading','p8','year'),sp=printTestsFor('spelling','p8','year'),a=printReport('reading',ss[0],r,printPrefs('reading')),b=printReport('reading',ss[1],r,printPrefs('reading')),c=printReport('reading',ss[2],r,printPrefs('reading')),d=printReport('spelling',ss[0],sp,printPrefs('spelling'));
 return a.includes('17 af 20 rigtige')&&a.includes('Tekst 1 – Tekst om skoven')&&b.includes('Fraværende')&&c.includes('Ikke registreret')&&d.includes('Komma')&&d.includes('Ikke fastsat');
})()`);
test('Print unchecked fields do not leak through charts or explanations',String.raw`(()=>{
 const p=printPrefs('speed');for(const k of Object.keys(p.fields))p.fields[k]=false;p.fields.charts=true;p.fields.development=true;p.notes=0;
 const a=printReport('speed',students()[0],printTestsFor('speed','p8','history'),p);
 const s=printPrefs('spelling');s.fields.total=s.fields.categories=s.fields.grade=s.fields.time=false;s.notes=0;
 const b=printReport('spelling',students()[0],printTestsFor('spelling','p8','year'),s);
 return !['Alma','Efterårstekst','288','ord/min.','2027','Din udvikling','note-line','bar-track','Klassens'].some(x=>a.includes(x))&&!b.includes('Komma')&&!b.includes('8 af 10')&&!b.includes('Din karakter')&&!b.includes('note-line');
})()`);
test('Print escaping and no mutation of stored pupil data',String.raw`(()=>{
 const before=JSON.stringify(db),s={...students()[0],name:'<script>alert(1)</script>'},h=printReport('speed',s,printTestsFor('speed','p8','history'),printPrefs('speed'));
 return h.includes('&lt;script&gt;')&&!h.includes('<script>')&&before===JSON.stringify(db);
})()`);
test('Print preferences are independent of data and other test types',String.raw`(()=>{
 const memory={};localStorage.getItem=k=>memory[k]||null;localStorage.setItem=(k,v)=>memory[k]=v;
 const before=JSON.stringify(db),a=printPrefs('speed');a.fields.median=true;a.notes=8;printSavePrefs('speed',a);
 const b=printPrefs('reading');b.fields.grade=false;b.notes=0;printSavePrefs('reading',b);
 return printPrefs('speed').fields.median&&printPrefs('speed').notes===8&&!printPrefs('reading').fields.grade&&printPrefs('reading').notes===0&&printPrefs('spelling').notes===5&&Object.keys(memory).join(',')===PRINT_PREF_KEY&&before===JSON.stringify(db);
})()`);
test('Print historical pupil without matching class is not assigned another pupil',String.raw`(()=>{
 const h=printReport('speed',students()[1],printTestsFor('speed','p8','history').slice(0,1),printPrefs('speed'));
 return h.includes('ikke tilknyttet klassen')&&!h.includes('160 ord/min.');
})()`);
test('Print goal band and expected time are independently selectable',String.raw`(()=>{
 const t=printTestsFor('speed','p8','year')[0],r=printRecord('speed',t,'a8'),p=printPrefs('speed');
 p.fields.goal=true;p.fields.expectedTime=false;
 let h=printSpeedResult(t,r,p.fields);
 if(!h.includes('class="target-band"')||!h.includes('225–250 ord/min.')||h.includes('4:48–5:20')||h.includes('Forventet tid til denne tekst')||h.includes('metric-label">Mål for justeret læsehastighed'))return false;
 p.fields.goal=false;p.fields.expectedTime=true;h=printSpeedResult(t,r,p.fields);
 return !h.includes('target-band')&&!h.includes('225–250 ord/min.')&&h.includes('4:48–5:20')&&h.includes('Forventet tid til denne tekst');
})()`);
test('Print goal falls back to one text card if speed chart is unavailable',String.raw`(()=>{
 const t=printTestsFor('speed','p8','year')[0],r=printRecord('speed',t,'a8'),p=printPrefs('speed');
 p.fields.goal=true;p.fields.expectedTime=false;p.fields.charts=false;
 const a=printSpeedResult(t,r,p.fields);p.fields.charts=true;p.fields.adjusted=false;
 const b=printSpeedResult(t,r,p.fields);p.fields.adjusted=true;
 const c=printSpeedResult(t,printRecord('speed',t,'b8'),p.fields);
 return [a,b,c].every(h=>h.includes('metric-label">Mål for justeret læsehastighed')&&h.includes('225–250 ord/min.')&&!h.includes('class="target-band"')&&!h.includes('Forventet tid til denne tekst'));
})()`);
test('Print grade 9 open-ended target and shared chart scale',String.raw`(()=>{
 const t={id:'g9',sessionId:'p8',gradeLevel:9,words:1200,questions:10},r={seconds:360,correct:10},p=printPrefs('speed');p.fields.goal=true;p.fields.expectedTime=false;
 const h=printSpeedResult(t,r,p.fields),match=h.match(/bar-fill (?:blue|teal)" style="width:([0-9.]+)%"/g);
 return h.includes('class="target-band open"')&&h.includes('Mindst 250 ord/min.')&&match?.length===3&&match[0].split('width:')[1]===match[1].split('width:')[1]&&!h.includes('NaN');
})()`);
test('Print reading-speed reminder always exactly once per pupil, not other test types',String.raw`(()=>{
 const p=printPrefs('speed');for(const k of Object.keys(p.fields))p.fields[k]=false;p.notes=0;
 const t=printTestsFor('speed','p8','history'),a=printReport('speed',students()[0],t,p),b=printReport('speed',students()[1],[],p),c=printReport('reading',students()[0],[],printPrefs('reading'));
 return [a,b].every(h=>(h.match(/class="speed-learning-note"/g)||[]).length===1&&h.includes('skal helst være nogenlunde ens')&&h.includes('tager højde for din læseforståelse'))&&!c.includes('speed-learning-note');
})()`);
test('Print previous combined goal choice migrates without changing saved preferences',String.raw`(()=>{
 localStorage.setItem(PRINT_PREF_KEY,JSON.stringify({speed:{fields:{goal:false},notes:3}}));
 const a=printPrefs('speed');if(a.fields.goal||a.fields.expectedTime||a.notes!==3)return false;
 a.fields.expectedTime=true;printSavePrefs('speed',a);
 const b=printPrefs('speed');return !b.fields.goal&&b.fields.expectedTime&&b.notes===3;
})()`);
test('Print describes adjusted reading speed as a rough estimate without revealing formula',String.raw`(()=>{
 const t=printTestsFor('speed','p8','year')[0],r=printRecord('speed',t,'a8'),p=printPrefs('speed');p.fields.adjusted=true;p.fields.charts=true;
 const h=printReport('speed',students()[0],[t],p),c=speedCalc(t,r);
 return h.includes('vejledende skøn, der tager højde for din læseforståelse')&&h.includes('Vejledende skøn')&&h.includes('Justeret hastighed (ca.)')&&!h.includes('ganget med')&&!h.includes('andelen af rigtige svar')&&c.w===288&&c.j===288;
})()`);
test('Reading speed teacher overviews distinguish estimate from measured reading speed',String.raw`(()=>{
 selectedSession='p8';speedStudent='a8';
 const a=speedOverview(),b=speedStudents();
 return [a,b].every(h=>h.includes('Justeret læsehastighed (vejledende skøn)')&&h.includes('Justeret (ca.)')&&h.includes('Reel læsehastighed'));
})()`);
test('Unchanged adjusted speed formula with wrong answers and different test sizes',String.raw`(()=>{
 const a=speedCalc({words:1100,questions:10},{seconds:300,correct:9}),b=speedCalc({words:1100,questions:5},{seconds:300,correct:4});
 return a.w===220&&a.f===90&&a.j===198&&b.w===220&&b.f===80&&b.j===176;
})()`);
console.log(count+' tests');
