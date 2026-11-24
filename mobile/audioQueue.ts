// Share one request between prefetch and playback; never let abandoned lessons play.
export class AudioQueue<T>{
 private entries=new Map<string,{controller:AbortController;promise:Promise<T>;expires:number}>();
 get(key:string,load:(signal:AbortSignal)=>Promise<T>,consume=true):Promise<T>{
  let entry=this.entries.get(key);
  if(entry&&entry.expires<Date.now()){entry.controller.abort();this.entries.delete(key);entry=undefined;}
  if(!entry){
   if(this.entries.size>=12){const oldest=this.entries.keys().next().value;if(oldest!==undefined){this.entries.get(oldest)?.controller.abort();this.entries.delete(oldest);}}
   const controller=new AbortController();
   const item:{controller:AbortController;promise:Promise<T>;expires:number}={controller,promise:Promise.resolve(null as T) as Promise<T>,expires:Date.now()+120000};
   item.promise=load(controller.signal).catch(error=>{if(this.entries.get(key)===item)this.entries.delete(key);throw error;});
   this.entries.set(key,item);entry=item;
  }
  const current=entry;
  return current.promise.then(value=>{if(consume&&this.entries.get(key)===current)this.entries.delete(key);return value;});
 }
 clear(){for(const item of this.entries.values())item.controller.abort();this.entries.clear();}
}
