import * as FileSystem from 'expo-file-system/legacy';
import {Platform} from 'react-native';
import {requestTimeout} from './requestPolicy';
export function normalizeServer(value: string): string {
  const input = value.trim();
  if (!input) throw new Error('Enter your laptop server IP or URL.');
  let url: URL;
  try { url = new URL(input.includes('://') ? input : `http://${input}`); }
  catch { throw new Error('Use a server URL such as http://192.168.1.5:8000'); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash || !['', '/'].includes(url.pathname)) {
    throw new Error('Enter only an HTTP(S) server address and port, without credentials or a path.');
  }
  const host = url.hostname;
  const privateHost = /^(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(host);
  if (!privateHost || url.protocol !== 'http:') throw new Error('Local mode: use http:// followed by your laptop IP and port 8000. Do not use https or Cloudflare links.');
  if (url.protocol === 'http:' && !privateHost) throw new Error('HTTP is restricted to private LAN addresses. Use HTTPS for other servers.');
  return url.origin;
}

export async function requestServer(base: string, path: string, body?: unknown, externalSignal?:AbortSignal) {
  if (!base) throw new Error('Configure and save your laptop server address in Settings first.');
  const controller = new AbortController();
  const onAbort=()=>controller.abort();
  externalSignal?.addEventListener('abort',onAbort);if(externalSignal?.aborted)controller.abort();
  const timer = setTimeout(() => controller.abort(), requestTimeout(path));
  try {
    const response = await fetch(base + path, {
      credentials:'omit', method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined, signal: controller.signal,
    });
    let data;
    try { data = await response.json(); }
    catch { throw new Error('The server returned invalid JSON. Check the address and server logs.'); }
    if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : `Server error ${response.status}. Check your selection or server logs.`);
    return data;
  } catch (error) {
    const e = error as Error;
    if (e.name === 'AbortError') throw new Error('Connection timed out. Check that the laptop is on and both devices share the same Wi-Fi.');
    if (e instanceof TypeError) throw new Error('Cannot reach the server. Check the saved IP, port 8000, server launcher and Private-network firewall rule.');
    throw e;
  } finally { clearTimeout(timer);externalSignal?.removeEventListener('abort',onAbort); }
}

export async function transcribeAudio(base: string, uri: string, language: string, startSeconds=0, externalSignal?:AbortSignal) {
  if (!base) throw new Error('Configure your server first.');
  if(Platform.OS!=='web'){
    if(externalSignal?.aborted)throw new Error('Audio upload cancelled.');
    const file=await FileSystem.getInfoAsync(uri);
    if(!file.exists)throw new Error('Recorded audio file is missing. Please record again.');
    const extension=uri.match(/\.(mp3|wav|webm|m4a)(?:\?|$)/)?.[1]??'m4a';
    const mime=extension==='mp3'?'audio/mpeg':extension==='wav'?'audio/wav':extension==='webm'?'audio/webm':'audio/mp4';
    const upload=FileSystem.createUploadTask(base+'/api/v1/speech/transcribe',uri,{httpMethod:'POST',uploadType:FileSystem.FileSystemUploadType.MULTIPART,fieldName:'file',mimeType:mime,parameters:{language,start_seconds:String(startSeconds)}});
    let timedOut=false;
    const cancel=()=>{void upload.cancelAsync().catch(()=>{});};
    const timer=setTimeout(()=>{timedOut=true;cancel();},60000);
    externalSignal?.addEventListener('abort',cancel);
    try{
      if(externalSignal?.aborted)throw new Error('Audio upload cancelled.');
      const response=await upload.uploadAsync();
      if(!response)throw new Error(timedOut?'Audio upload timed out.':'Audio upload cancelled.');
      const data=JSON.parse(response.body);
      if(response.status<200||response.status>=300)throw new Error(typeof data.detail==='string'?data.detail:`Transcription server error ${response.status}`);
      if(typeof data.text!=='string')throw new Error('Invalid transcription response.');
      return data.text as string;
    }catch(error){throw new Error('Audio upload: '+(error as Error).message);}
    finally{clearTimeout(timer);externalSignal?.removeEventListener('abort',cancel);}
  }
  const form = new FormData();
  if(Platform.OS==='web'){
    const audio=await fetch(uri).then(response=>response.blob());
    form.append('file',audio,'question.'+(audio.type.includes('wav')?'wav':audio.type.includes('webm')?'webm':'m4a'));
  }else {
    const extension=uri.match(/\.(mp3|wav|webm|m4a)(?:\?|$)/)?.[1]??'m4a';
    const type=extension==='mp3'?'audio/mpeg':extension==='wav'?'audio/wav':extension==='webm'?'audio/webm':'audio/mp4';
    form.append('file', { uri, name:`question.${extension}`, type } as unknown as Blob);
  }
  form.append('language',language);form.append('start_seconds',String(startSeconds));
  const controller=new AbortController();const onAbort=()=>controller.abort();externalSignal?.addEventListener('abort',onAbort);if(externalSignal?.aborted)controller.abort();const timer=setTimeout(()=>controller.abort(),60000);
  try {
    const response=await fetch(base+'/api/v1/speech/transcribe',{method:'POST',credentials:'omit',body:form,signal:controller.signal});
    const data=await response.json();
    if(!response.ok)throw new Error(typeof data.detail==='string'?data.detail:'Transcription failed. Use text input.');
    if(typeof data.text!=='string')throw new Error('Invalid transcription response.');
    return data.text as string;
  }catch(e){if((e as Error).name==='AbortError')throw new Error('Transcription timed out. Please type your question.');throw e;}
  finally{clearTimeout(timer);externalSignal?.removeEventListener('abort',onAbort);}
}
