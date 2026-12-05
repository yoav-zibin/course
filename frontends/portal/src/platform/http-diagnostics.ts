import {reportHttpError} from '../core/reporting';

export function observeHttpResponses(transport:typeof fetch):typeof fetch {
  return (input,options)=>transport(input,options).then(response=>{
    try {
      if(response.status>=400&&response.status<600){
        const url=typeof input==='string'||input instanceof URL?String(input):input.url;
        const method=options?.method||(typeof input==='object'&&'method' in input?input.method:'GET');
        reportHttpError(method,url,response.status);
      }
    }catch{/* Diagnostics must not change the outcome of the request. */}
    return response;
  });
}

export function installNativeHttpDiagnostics() {
  globalThis.fetch=observeHttpResponses(globalThis.fetch);

  const open=XMLHttpRequest.prototype.open;
  const send=XMLHttpRequest.prototype.send;
  const requests=new WeakMap<XMLHttpRequest,{method:string;url:string}>();
  XMLHttpRequest.prototype.open=function(this:XMLHttpRequest,...args:[method:string,url:string|URL,async?:boolean,username?:string|null,password?:string|null]){
    Reflect.apply(open,this,args);
    requests.set(this,{method:args[0],url:String(args[1])});
  };
  XMLHttpRequest.prototype.send=function(this:XMLHttpRequest,...args:Parameters<typeof send>){
    const request=requests.get(this);
    if(!request)return send.apply(this,args);
    const completed=()=>{
      try {reportHttpError(request.method,request.url,this.status);}
      catch {/* Diagnostics must not interrupt app callbacks. */}
    };
    this.addEventListener('loadend',completed,{once:true});
    try {send.apply(this,args);}
    catch(error){this.removeEventListener('loadend',completed);throw error;}
  };
}
