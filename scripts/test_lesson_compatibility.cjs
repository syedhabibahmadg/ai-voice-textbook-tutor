const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('../mobile/node_modules/typescript');

require.extensions['.ts'] = (module, filename) => {
 const input = fs.readFileSync(filename,'utf8');
 module._compile(ts.transpileModule(input,{
  compilerOptions:{module:ts.ModuleKind.CommonJS,esModuleInterop:true,target:ts.ScriptTarget.ES2022},
 }).outputText,filename);
};

const {prepareLesson} = require('../mobile/prepareLesson.ts');
const {sceneAt} = require('../mobile/teachingScene.ts');
const text = 'A covalent bond forms when two atoms share one or more pairs of electrons.';
const reply = {
 answer:text,grounded:true,citations:[{id:'chem:49',text}],
 workflow:{
  title:'Covalent Bond Formation',subject:'Chemistry',introduction:text,
  steps:[{label:'Electron sharing',detail:'The atoms share electrons.',source_id:'chem:49'}],
  simulation:{kind:'bond',mode:'illustrative'},diagram:{version:1,parts:[],arrows:[]},
 },
};

const prepare = response => prepareLesson(response, 'Explain covalent bonding', 'Chemistry', 'English');
const upgraded = prepare(reply).workflow.teaching;
assert.deepEqual([...sceneAt(upgraded,-1,0).revealed],['atoms','sharing']);
assert.equal(sceneAt(upgraded,-1,-1).command,undefined);
assert.equal(sceneAt(upgraded,0,0).command.source_id,'chem:49');
assert.deepEqual(prepare({...reply,citations:[{id:'chem:49'}]}).workflow.teaching.beats,[
 [{text:'The atoms share electrons.'}],
]);
assert.equal(prepare({...reply,grounded:false}).workflow.teaching,undefined);
assert.equal(sceneAt(prepare({...reply,workflow:null}).workflow.teaching,0,0).command.kind,'covalent');
assert.equal(sceneAt(prepare({...reply,workflow:{...reply.workflow,teaching:{version:1,beats:[[
 {text:'Invented command',command:{kind:'unknown',source_id:'chem:49',focus:['x']}},
]]}}}).workflow.teaching,0,0).command.kind,'covalent');
console.log('PASS legacy replies, opening cues, partial evidence, and invalid visual commands');

const reproduction = {
 answer:'Meiosis creates gametes. The sperm and egg fuse into a zygote. The zygote divides.',
 grounded:true,
 citations:[{id:'cells',text:'Meiosis creates gametes for sexual reproduction.'},
  {id:'embryo',text:'The zygote and the cells produced by the first few divisions in zygote.'}],
 workflow:{title:'Reproduction System Overview',subject:'Biology',steps:[
  {label:'Gamete Production',detail:'Cells produce gametes through meiosis.',source_id:'cells'},
  {label:'Fertilization',detail:'The sperm and egg fuse to form a zygote.',source_id:'cells'},
  {label:'Development',detail:'The zygote divides.',source_id:'cells'},
 ]},
};
const prepareReproduction=reply=>prepareLesson(reply,'What is reproduction?', 'Biology','English').workflow.teaching;
const limited=prepareReproduction(reproduction);
assert.deepEqual(limited.beats.map(row=>row[0].command?.focus.at(-1)),['gametes',undefined,'division']);
assert.equal(limited.beats[2][0].command.source_id,'embryo');
const full=prepareReproduction({...reproduction,citations:[...reproduction.citations,
 {id:'fusion',text:'When sperm and egg fuse, they combine their unique alleles to form a genetically unique zygote.'}]});
assert.deepEqual(full.beats.map(row=>row[0].command?.focus.at(-1)),['gametes','fusion','division']);
console.log('PASS reproduction stages follow the narration and stay within cited coverage');

const {indexStudySources,planStudyScene,formulaInBoth} = require('../mobile/studyScene.ts');
function study(subject,source,spoken=source,heading='') {
 const citations=[{id:'source:1',text:source}];
 const result=prepareLesson({answer:spoken,grounded:true,citations,workflow:{
  subject,title:heading,steps:[{label:heading,detail:spoken,source_id:'source:1'}],
 }},heading,subject,'English');
 return result.workflow.teaching.beats[0][0].study;
}
const cases=[
 ['Biology','The tissues include xylem, phloem and ground tissue.','parts',['xylem','phloem','ground tissue']],
 ['Computer','First receive the input, then run the algorithm, finally return the result.','sequence',
  ['receive the input','run the algorithm','return the result']],
 ['English','The poet watches the clouds, whereas the narrator follows the river.','comparison',
  ['The poet watches the clouds','the narrator follows the river']],
 ['Chemistry','Condensation is caused by cooling.','cause',['cooling','Condensation']],
 ['Physics','The first cart has a mass of 2 kg and the second has a mass of 5 kg.','quantity',['2 kg','5 kg']],
 ['Math','The formula is P = 2(a + b).','equation',['P = 2(a + b)']],
 ['Biology','Through ostia, water enters the body.','action',['water','the body']],
 ['Computer','A database is a collection of organized data.','definition',['A database','a collection of organized data']],
];
for (const [subject,line,kind,anchors] of cases) {
 const output=study(subject,line);
 assert.equal(output.kind,kind,subject);
 assert.deepEqual(output.anchors,anchors);
 assert.equal(output.source_id,'source:1');
 assert.equal(output.symbols.length,anchors.length);
 for (const label of output.anchors) assert(line.includes(label));
}
assert.deepEqual(study('Physics',cases[4][1]).values,[2,5]);
assert.equal(study('Computer',cases[1][1]).symbols[1],'code');
assert.equal(formulaInBoth('P = 2(a + b)',cases[5][1],cases[5][1]),true);
assert.equal(formulaInBoth('x = 2','x = 2 + 1.','x = 2.'),false);
assert.equal(study('Math','2 + 3 = 5.').kind,'equation');
assert.notEqual(study('Math','2 + 3 = 6.')?.kind,'equation');
assert.equal(study('Biology',cases[6][1]).relation,'enters');
assert.notEqual(study('Biology','Water enters the cell.','Water leaves the cell.')?.kind,'action');
assert.notEqual(study('Physics','An object moved 12 kg then 5 kg.','It moved 2 kg then 5 kg.')?.kind,'quantity');
assert.notEqual(study('Physics','Light takes 2 s and moves 5 m.')?.kind,'quantity');
assert.notEqual(study('Chemistry','Cooling causes condensation.','Condensation causes cooling.')?.kind,'cause');
assert.notEqual(study('Chemistry','Cooling does not cause evaporation.')?.kind,'cause');
assert.equal(study('Biology','The cell contains water.','Freewriting improves narration.'),undefined);
assert.notEqual(study('Computer','The algorithm stores a leaf node.').symbols.includes('leaf'),true);
assert.equal(study('Physics','The wave carries energy.','لہر توانائی لے جاتی ہے۔').symbols[0],'wave');
assert.equal(study('Physics','The wave carries energy.','ਤਰੰਗ ਊਰਜਾ ਲੈ ਜਾਂਦੀ ਹੈ।').symbols[0],'wave');
assert.equal(study('English','بادل آ رہے ہیں جبکہ دریا بہہ رہا ہے۔').kind,'comparison');
assert.equal(study('English','ਕਵੀ ਲਿਖਦਾ ਹੈ ਜਦਕਿ ਪਾਠਕ ਪੜ੍ਹਦਾ ਹੈ।').kind,'comparison');
const multi=indexStudySources([{id:'a',text:'Magnetic force acts here.'},{id:'b',text:'The poem describes a mountain.'}]);
assert.equal(planStudyScene(multi,'A mountain is described in the poem.','The poem','english','a').source_id,'b');
const stable=prepareLesson({...reply,workflow:{...reply.workflow,conclusion:text}},'Explain covalent bonding','Chemistry','English');
assert.equal(stable.workflow.teaching.closing[0].command.kind,'covalent');
assert.equal(sceneAt(stable.workflow.teaching,stable.workflow.steps.length,0).command.kind,'covalent');
console.log('PASS all six subjects, relationship direction, exact units and equations, bilingual cue matching, and closing cues');
