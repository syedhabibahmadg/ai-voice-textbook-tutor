/** Speech text is separate from the written notation. Apply only in a math context. */
export function mathSpeech(text:string,language='English'):string{
 const urdu=language==='Urdu',roman=language==='Roman Urdu';
 const word=(en:string,ur:string,ro:string)=>urdu?ur:roman?ro:en;
 let result=text.replace(/\((\d+(?:\.\d+)?)\)/g,'$1').replace(/\*\*/g,'^').replace(/x₁/g,word('ex one','ایکس ایک','ex aik')).replace(/x₂/g,word('ex two','ایکس دو','ex do'));
 result=result.replace(/d\/dx/gi,word('derivative with respect to ex','ایکس کے لحاظ سے مشتق','ex ke lihaz se derivative'))
  .replace(/%/g,' '+word('percent','فیصد','feesad')+' ')
  .replace(/(\d|\))\s*(?=y\b)/g,'$1 '+word('multiplied by','ضرب','zarb')+' ')
  .replace(/\by\b/g,word('why','وائی','wai'));
 // A letter x between numbers denotes multiplication; 2x is a coefficient of the variable.
 result=result.replace(/(\d|\))\s+x\s+(?=\d|\()/gi,`$1 ${word('multiplied by','ضرب','zarb')} `);
 result=result.replace(/(\d|\))\s*(?=x\b|x[²³^])/g,`$1 ${word('multiplied by','ضرب','zarb')} `);
 result=result.replace(/\^\s*2\b|²/g,` ${word('squared','کا مربع','ka murabba')} `).replace(/\^\s*3\b|³/g,` ${word('cubed','کا مکعب','ka mukaab')} `).replace(/\^/g,` ${word('to the power of','کی طاقت','ki taqat')} `);
 result=result.replace(/√/g,` ${word('square root of','جذر','jazar')} `).replace(/±/g,` ${word('plus or minus','جمع یا منفی','jama ya manfi')} `);
 result=result.replace(/[×*·]/g,` ${word('multiplied by','ضرب','zarb')} `).replace(/[\/÷]/g,` ${word('divided by','تقسیم','taqseem')} `);
 result=result.replace(/≠/g,' '+word('does not equal','برابر نہیں','barabar nahi')+' ');
 result=result.replace(/≈/g,` ${word('approximately equals','تقریباً برابر','taqreeban barabar')} `).replace(/=/g,` ${word('equals','برابر','barabar')} `).replace(/→/g,` ${word('therefore','اس لیے','is liye')} `);
 result=result.replace(/\+/g,` ${word('plus','جمع','jama')} `).replace(/−|(?<![A-Za-z])-(?![A-Za-z])|-(?=\d|\()/g,` ${word('minus','منفی','manfi')} `);
 result=result.replace(/\bx\b/g,word('ex','ایکس','ex'));
 // Preserve grouping in spoken fractions and substitutions; never say “slash” or “asterisk”.
 result=result.replace(/\(/g,` ${word('open bracket','بریکٹ کھولیں','bracket kholein')} `).replace(/\)/g,` ${word('close bracket','بریکٹ بند','bracket band')} `);
 result=result.replace(/</g,` ${word('less than','سے کم','se kam')} `).replace(/>/g,` ${word('greater than','سے زیادہ','se zyada')} `);
 return result.replace(/[^\S\n]+/g,' ').replace(/ *\n */g,'. ').trim();
}

export function mathStepText(step:{label:string;detail:string;explanation?:string;formula?:string}){return `${step.label}. ${step.explanation??[step.detail,step.formula].filter(Boolean).join(' ')}`;}
