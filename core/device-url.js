// Adapted from iphone-agent-harness core/device.js; only local addresses are accepted.
export function isLocalDeviceHost(value){
 const host=String(value).toLowerCase();
 if(host.endsWith('.local')&&host.length>6)return /^[a-z0-9.-]+$/.test(host);
 const m=/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(host);if(!m)return false;
 const n=m.slice(1).map(Number);return n.every(x=>x<=255)&&(n[0]===10||n[0]===192&&n[1]===168||n[0]===172&&n[1]>=16&&n[1]<=31);
}
export function createDeviceURL(value){
 let u;try{u=new URL(value);}catch{throw new Error('设备地址无效');}
 if(!['http:','https:'].includes(u.protocol)||!isLocalDeviceHost(u.hostname)||u.username||u.password||u.search||u.hash||!['','/'].includes(u.pathname))throw new Error('请输入局域网 IP 或 .local 地址');
 return u.origin;
}
