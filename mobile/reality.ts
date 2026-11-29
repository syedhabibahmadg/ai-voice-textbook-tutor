export const REALITY_KINDS=['weight','force','plant','neuron','bond','organic','wave','grammar','story','balance','triangle','computer','network'] as const;
export type RealityKind=typeof REALITY_KINDS[number];
export type RealitySpec={kind:RealityKind;mode:'illustrative'|'calculated';values?:Record<string,number>;sides?:number[];sentence?:{subject:string;verb:string;object:string};caption?:string};
export function validateReality(value:unknown):RealitySpec|null{
 if(!value||typeof value!=='object')return null;
 const v=value as RealitySpec;
 if(!REALITY_KINDS.includes(v.kind)||!['illustrative','calculated'].includes(v.mode))return null;
 if(v.values&&Object.values(v.values).some(n=>!Number.isFinite(n)||Math.abs(n)>1e9))return null;
 if(v.sides&&(!Array.isArray(v.sides)||v.sides.length!==3||v.sides.some(n=>!Number.isFinite(n)||n<=0)||v.sides.reduce((a,b)=>a+b,0)<=Math.max(...v.sides)*2))return null;
 if(v.kind==='triangle'&&v.sides&&Math.abs(v.sides[0]**2+v.sides[1]**2-v.sides[2]**2)>1e-6)return null;
 if(v.sentence&&['subject','verb','object'].some(k=>typeof v.sentence?.[k as keyof typeof v.sentence]!=='string'||v.sentence[k as keyof typeof v.sentence].length>70))return null;
 return v;
}
export function weight(mass:number,g=9.8){return mass*g;}
export function acceleration(force:number,friction:number,mass:number){return mass>0?(force-friction)/mass:0;}
export function fallDistance(time:number,g:number,height:number){return Math.min(height,Math.max(0,.5*g*time*time));}
export function balanceValues(v:Record<string,number>){return v.coefficient>0&&(v.constant??0)>=0&&v.rhs>=0&&v.solution>=0&&Math.abs(v.coefficient*v.solution+(v.constant??0)-v.rhs)<1e-8;}
