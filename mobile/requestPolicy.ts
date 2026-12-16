// Include backend queue time as well as provider generation in mobile deadlines.
export function requestTimeout(path:string):number {
 if(path==='/api/v1/chat')return 240000;
 if(path==='/api/v1/speech/synthesize')return 120000;
 return 20000;
}
export async function prepareDemo<T>(check:()=>Promise<unknown>,download:()=>Promise<T>,signal:AbortSignal,wait:(ms:number)=>Promise<void>=ms=>new Promise(resolve=>setTimeout(resolve,ms))):Promise<T>{
 for(let attempt=0;;attempt++){
  if(signal.aborted)throw new Error('Test cancelled');
  try{await check();if(signal.aborted)throw new Error('Test cancelled');return await download();}
  catch(error){
   if(signal.aborted||attempt>=2||!/network|cannot reach|timed out|503|502|504/i.test((error as Error).message))throw error;
   await wait(attempt===0?500:1500);
  }
 }
}
