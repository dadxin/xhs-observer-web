import {screenCapture} from './core/capture.js?v=2';
import {DeviceRTCTransport} from './core/device-rtc.js?v=2';
import {createDeviceURL} from './core/device-url.js?v=2';
import {observe} from './core/observe.js?v=2';
import {pinyin} from './vendor/pinyin/pinyin.mjs';
const $=id=>document.getElementById(id);
let transport=null,worker=null,run=0,connectionRun=0,token='',client='',seq=0,feedback={};
const status=message=>{$('status').textContent=message;};
const capture=message=>{$('capture').textContent=message;};
const controls=()=>{
 const active=screenCapture.active;
 $('share').disabled=!transport?.ready||active;
 $('stop').disabled=!active;
 $('stop').hidden=!active;
};
function stop(){run++;screenCapture.stop();capture('未共享');controls();}
screenCapture.subscribe(event=>{if(event.type==='stopped'){run++;capture('共享已停止：'+event.reason);controls();}else if(event.type==='restart_required')capture('取屏卡住，请停止后重新共享');});
$('stop').addEventListener('click',stop);
$('connection').addEventListener('submit',async event=>{
 event.preventDefault();await connectBoard($('code').value);
});
async function connectBoard(code){
 const attempt=++connectionRun;stop();transport?.close();transport=null;token='';controls();
 try{
  const raw=code.trim();let info;
  try{if(raw.length>768)throw Error();info=JSON.parse(raw);}catch{throw new Error('请粘贴设置页的完整连接码');}
  const ip=info?.ip;
  if(typeof ip!=='string'||!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(ip))throw new Error('连接码缺少板子的局域网地址');
  const base=createDeviceURL('http://'+ip),host=new URL(base).hostname;
  const {port,fingerprint,token:secret}=info;
  if(typeof secret!=='string'||!/^[a-f0-9]{32,128}$/i.test(secret))throw new Error('请重新复制连接码');
  token=secret;client=crypto.randomUUID();seq=0;feedback={};
  const current=new DeviceRTCTransport({baseUrl:base,rtc:{host,port,fingerprint},onDisconnect:()=>{if(transport===current){stop();$('manualConnection').open=true;status('设备连接已断开，请重新连接。');}}});transport=current;status('正在连接设备…');
  await current.open();if(transport!==current)return;status('设备已连接，可以共享屏幕。');controls();
 }catch(error){if(attempt!==connectionRun)return;transport?.close();transport=null;token='';$('manualConnection').open=true;status(error.code?.startsWith('DEVICE_')?'连不上设备。确认手机和设备在同一个 Wi-Fi 后再连接。':error.message||'连接失败，请重试。');controls();}
}

const pageUrl=new URL(location.href);
const linkedCode=new URLSearchParams(pageUrl.hash.slice(1)).get('c3');
if(linkedCode===null){
 status('请在设备面板点「打开屏幕共享」进入。');
}else{
 pageUrl.hash='';
 history.replaceState(history.state,'',pageUrl);
 $('code').value=linkedCode;
 void connectBoard(linkedCode);
}
async function getWorker(){
 if(worker)return worker;
 if(!globalThis.Tesseract?.createWorker)throw new Error('OCR 程序加载失败');
 const base=new URL('./vendor/tesseract/',location.href).href;
 worker=await Tesseract.createWorker('chi_sim',1,{workerPath:base+'worker.min.js',corePath:base,langPath:base,workerBlobURL:false,cacheMethod:'write'});
 return worker;
}
async function framePixels(blob,width,height){
 const bitmap=await createImageBitmap(blob);
 try{
  if(bitmap.width!==width||bitmap.height!==height)return undefined;
  const canvas=new OffscreenCanvas(width,height),ctx=canvas.getContext('2d',{willReadFrequently:true});
  if(!ctx)return undefined;
  ctx.drawImage(bitmap,0,0);
  const pixels=ctx.getImageData(0,0,width,height);
  canvas.width=0;canvas.height=0;
  return pixels;
 }finally{bitmap.close();}
}
$('share').addEventListener('click',()=>{
 // Start before awaiting anything so Safari receives the user gesture.
 const sharing=screenCapture.start();const generation=++run;$('share').disabled=true;capture('正在启动共享');
 void (async()=>{try{
  await sharing;if(generation!==run){screenCapture.stop();return;}controls();capture('正在加载中文识别模型');
  const ocr=await getWorker();if(generation!==run)return;capture('共享中，正在识别');
  while(generation===run&&screenCapture.active&&transport?.ready){
   const epoch=Number.isSafeInteger(feedback.epoch)&&feedback.epoch>=0?feedback.epoch:0;
   const frame=await screenCapture.grab();const result=await ocr.recognize(frame.blob);
   if(generation!==run||!screenCapture.active)break;
   if(frame.orientationEpoch!==screenCapture.orientationEpoch)continue;
   const options={target:feedback.imeTarget,reading:feedback.imeReading===true,selfName:feedback.selfName};
   let observation=observe(result.data,frame.width,frame.height,options);
   if(observation.view==='detail'){
    try{options.pixels=await framePixels(frame.blob,frame.width,frame.height);}catch{}
    if(generation!==run)break;
    if(frame.orientationEpoch!==screenCapture.orientationEpoch)continue;
    if(options.pixels)observation=observe(result.data,frame.width,frame.height,options);
   }
   const target=feedback.imeTarget;
   if(typeof target==='string'&&/^[\u3400-\u9fff]$/.test(target)){
    const roman=pinyin(target,{toneType:'none',type:'string'}).toLowerCase();
    if(/^[a-z]+$/.test(roman)){observation.imeTarget=target;observation.pinyin=roman;}
   }
   const frameAgeMs=Math.min(65535,Math.max(0,Math.ceil(performance.now()-frame.requestedAtMs)));
   const stale=frameAgeMs>7500,landscape=frame.width>=frame.height;
   if(stale||landscape)observation={view:'unknown'};
   const capturedAtMs=Date.now()-frameAgeMs;
   const next=++seq;
   const response=await transport.fetch(new URL('/v1/xhs/frame',transport.baseUrl),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token,client,seq:next,epoch,width:frame.width,height:frame.height,geometry:frame.orientationEpoch,frameAgeMs,capturedAtMs,...observation})});
   if(generation!==run)break;
   if(!response.ok)throw new Error('板端拒绝观测（HTTP '+response.status+'）');
   const data=await response.json();if(generation!==run)break;
   if(!data||typeof data!=='object'||Array.isArray(data))throw new Error('板端状态格式无效');
   if(data.error)throw new Error(data.error==='observer_in_use'?'板子正在使用另一会话':'连接码失效或板端无法接收这帧');
   feedback=data;
   const stateNames={idle:'等待按键',running:'运行中',paused:'已暂停',finished:'本轮结束'};
   const viewNames={discover:'发现页',detail:'笔记详情',profile:'作者主页',comments:'评论区',editor:'评论编辑',blocked:'需检查页面',unknown:'页面待识别'};
   $('board').textContent=[
    stateNames[data.state]||'已连接',
    data.state==='running'?data.phase:data.reason,
    typeof data.count==='number'&&data.count>0?'本轮完成 '+data.count+' 项':''
   ].filter(Boolean).join(' · ');
   const sec=(frameAgeMs/1000).toFixed(1)+'s';
   const authors=Array.isArray(observation.cards)&&observation.cards.length?' · 识别到：'+observation.cards.map(c=>c.author).slice(0,4).join('、'):'';
   const diag=landscape?`横屏 ${frame.width}×${frame.height}，请保持竖屏`:stale?`${frame.width}×${frame.height} · 识别 ${sec} 超时`:`${frame.width}×${frame.height} · ${sec}`;
   capture(`共享中 (${diag}) · ${viewNames[observation.view]||'页面待识别'}${authors}`);
   await new Promise(resolve=>setTimeout(resolve,500));
  }
 }catch(error){if(generation===run){screenCapture.stop('observation_failed');capture('观测已停止：'+(error.message||String(error)));controls();}}
 })();
});
