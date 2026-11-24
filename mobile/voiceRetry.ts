function delay(ms:number,signal:AbortSignal){
 return new Promise<void>((resolve,reject)=>{
  const abort=()=>{clearTimeout(timer);reject(new Error('Voice cancelled'));};
  const timer=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve();},ms);
  signal.addEventListener('abort',abort,{once:true});if(signal.aborted)abort();
 });
}
export async function retryVoice<T>(send:()=>Promise<T>,signal:AbortSignal,wait:(ms:number,signal:AbortSignal)=>Promise<void>=delay):Promise<T>{
 for(let attempt=0;;attempt++){
  if(signal.aborted)throw new Error('Voice cancelled');
  try{return await send();}catch(error){
   if(signal.aborted||attempt>=2||!/unavailable|timed out|cannot reach|503|429|network/i.test((error as Error).message))throw error;
   await wait(attempt===0?500:1500,signal);
  }
 }
}
