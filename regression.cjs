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
test('Invalid reading speed',String.raw`speedCalc({words:1000,questions:10},{seconds:0,correct:8})===null`);
test('Historical grade snapshot',String.raw`(()=>{db.sessions=[{id:'s',name:'8.B'}];return speedGoal({sessionId:'s',gradeLevel:7})[0]===200&&speedGoal({sessionId:'s'})[0]===225})()`);
test('Median',String.raw`median([10,30,20,40])===25`);
console.log(count+' tests');
