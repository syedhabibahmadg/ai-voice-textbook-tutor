import subjectRules from './subjectSceneRules.json';
import type {Visual} from './illustrations';
type Step={label:string;detail:string;visual?:Visual;scene?:Visual};
// Select the action being taught, not a keyword repeated in every paragraph.
export function stepVisual(step:Step,subject=''):Visual{
 const domain=subject.toLowerCase().replace(/^(math|maths)$/,'mathematics');
 const candidates=(subjectRules as Record<string,string[][]>)[domain]??[];
 for(const text of [step.label,step.detail]){const found=candidates.find(([pattern])=>new RegExp(pattern,'i').test(text));if(found)return found[1] as Visual;}
 if(domain && domain!=='computer')return step.visual??'none';
 if(step.scene && !['none','computer','apple','atom','cell','plant','circuit','book','bulb'].includes(step.scene))return step.scene;
 const label=step.label.toLowerCase();
 if(/genetic|genome|\bdna\b|\brna\b|conduct|ethic|leaf.*node|random.*seed|seed.*value|جینیاتی|اخلاق/.test(label))return step.scene??step.visual??'none';
 if((step.visual==='plant'||step.visual==='cell')&&/پتے|پتیاں|پتوں/.test(label))return 'leaf';
 const rules:Array<[RegExp,Visual]>=[
  [/requirement|gather|ضرورت|چاہیے|جمع/,'requirements'],
  [/analys|تجزی|جائزہ/,'analysis'],
  [/design|blueprint|planning|ڈیزائن|نقشہ|منصوب/,'blueprint'],
  [/coding|implementation|programming|\bcode\b|کوڈ|عملی شکل/,'code'],
  [/test|debug|verify|\bcheck|validation|جانچ|چیک|ٹیسٹ|پرکھ/,'testing'],
  [/deploy|release|launch|install|ڈپلائ|نصب|جاری|پہنچا/,'deployment'],
  [/maintenan|repair|updat|دیکھ بھال|مرمت|بہتری/,'maintenance'],
  [/database|ڈیٹا بیس/,'database'],[/network|نیٹ ورک/,'network'],
  [/\blea(?:f|ves)\b/,'leaf'],[/\bseed|germinat|بیج|انکر/,'seed'],
 ];
 const selected=rules.find(([pattern])=>pattern.test(label));
 if(selected)return selected[1];
 // Do not swap unrelated pictures merely to make a sequence look different.
 return step.scene??step.visual??'none';
}
export function selectStepVisuals(steps:Step[],subject=''):Visual[]{
 const seen=new Set<Visual>(),generic=new Set<Visual>(['computer','apple','atom','cell','plant','circuit','book','bulb']);
 return steps.map(step=>{
  const visual=stepVisual(step,subject);
  if(generic.has(visual)&&seen.has(visual))return 'none';
  seen.add(visual);return visual;
 });
}
