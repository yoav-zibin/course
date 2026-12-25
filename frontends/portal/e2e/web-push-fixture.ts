import type {Page} from '@playwright/test';

export async function fakeWebPush(page:Page, {stubPermission = true} = {}) {
  const vapid=Buffer.alloc(65).toString('base64url');
  await page.route('**/push/config',route=>route.fulfill({json:{enabled:true,native_enabled:false,vapid_public_key:vapid}}));
  await page.addInitScript(stubPermission=>{
    let subscription:any=null;
    (window as any).__notificationPrompts=0;
    class NotificationStub {
      static permission='default';
      static async requestPermission(){(window as any).__notificationPrompts++;this.permission='granted';return 'granted';}
    }
    if (stubPermission) Object.defineProperty(window,'Notification',{configurable:true,value:NotificationStub});
    Object.defineProperty(window,'PushManager',{configurable:true,value:class {}});
    const b64=(length:number)=>btoa(String.fromCharCode(...new Uint8Array(length))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
    const registration={pushManager:{
      getSubscription:async()=>subscription,
      subscribe:async(options:any)=>subscription={endpoint:`https://fcm.googleapis.com/fcm/send/e2e-${Math.random().toString(16).slice(2)}`,options,expirationTime:null,toJSON(){return {endpoint:this.endpoint,keys:{p256dh:b64(65),auth:b64(16)}};},async unsubscribe(){subscription=null;return true;}},
    }};
    const worker=new EventTarget() as any;
    worker.register=async()=>registration;worker.getRegistration=async()=>registration;worker.ready=Promise.resolve(registration);
    Object.defineProperty(navigator,'serviceWorker',{configurable:true,value:worker});
  },stubPermission);
}
