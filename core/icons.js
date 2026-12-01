// Conservative filled and hollow icon recognition for light toolbars only.
const SHAPES={
 heart:['00110001100','01111011110','11111111111','11111111111','11111111111','01111111110','01111111110','00111111100','00011111000','00001110000','00000100000'],
 star:['00000100000','00001110000','00001110000','11111111111','01111111110','00111111100','00111111100','01111111110','01110001110','01100000110','01000000010']
};
const color=(d,i,kind)=>{const r=d[i],g=d[i+1],b=d[i+2];return d[i+3]>=240&&(kind==='heart'?r>=180&&r>g*1.5&&r>b*1.35:r>=190&&g>=125&&g>=r*.55&&b<=125&&g>b*1.5);};
function detect(pixels,box,kind,outline=false){
 const {data:d,width:w,height:h}=pixels,cy=(box.y0+box.y1)/2;
 const left=Math.max(0,Math.floor(box.x0-w*.10)),right=Math.min(w,Math.ceil(box.x0-w*.005)),top=Math.max(0,Math.floor(cy-h*.03)),bottom=Math.min(h,Math.ceil(cy+h*.03));
 if(right-left<12||bottom-top<12)return false;
 // The sampled ROI boundary must be an ordinary light, near-neutral toolbar.
 let neutral=0,n=0;
 for(let x=left;x<right;x+=3)for(const y of [top,bottom-1]){const i=(y*w+x)*4;n++;if(d[i]>190&&d[i+1]>190&&d[i+2]>190&&Math.max(d[i],d[i+1],d[i+2])-Math.min(d[i],d[i+1],d[i+2])<35)neutral++;}
 for(let y=top;y<bottom;y+=3)for(const x of [left,right-1]){const i=(y*w+x)*4;n++;if(d[i]>190&&d[i+1]>190&&d[i+2]>190&&Math.max(d[i],d[i+1],d[i+2])-Math.min(d[i],d[i+1],d[i+2])<35)neutral++;}
 if(neutral/n<.85)return false;
 const rw=right-left,rh=bottom-top,mask=new Uint8Array(rw*rh),visited=new Uint8Array(rw*rh);
 for(let y=0;y<rh;y++)for(let x=0;x<rw;x++){const i=((top+y)*w+left+x)*4,r=d[i],g=d[i+1],b=d[i+2];if(outline?d[i+3]>=240&&r<150&&g<150&&b<150&&Math.max(r,g,b)-Math.min(r,g,b)<25:color(d,i,kind))mask[y*rw+x]=1;}
 const components=[];
 for(let i=0;i<mask.length;i++)if(mask[i]&&!visited[i]){
  const queue=[i];visited[i]=1;let minX=rw,minY=rh,maxX=0,maxY=0,count=0;
  for(let q=0;q<queue.length;q++){const p=queue[q],x=p%rw,y=Math.floor(p/rw);count++;minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=rw||ny>=rh)continue;const v=ny*rw+nx;if(mask[v]&&!visited[v]){visited[v]=1;queue.push(v);}}
  }
  if(count>=Math.max(20,w*h*.000015))components.push({minX,minY,maxX,maxY,count});
 }
 if(components.length!==1)return false;
 const c=components[0],cw=c.maxX-c.minX+1,ch=c.maxY-c.minY+1;
 if(cw<w*.015||cw>w*.075||ch<h*.006||ch>h*.045||cw/ch<.65||cw/ch>1.65||c.minX<1||c.maxX>=rw-1||c.minY<1||c.maxY>=rh-1)return false;
 // A hollow outline must enclose a large, light interior. Flood from the ROI
 // perimeter using four-connected background against the eight-connected outline.
 if(outline){
  let chromatic=0;for(let y=c.minY;y<=c.maxY;y++)for(let x=c.minX;x<=c.maxX;x++){const i=((top+y)*w+left+x)*4,r=d[i],g=d[i+1],b=d[i+2];if(Math.max(r,g,b)>100&&Math.max(r,g,b)-Math.min(r,g,b)>30)chromatic++;}
  if(chromatic>Math.max(2,cw*ch*.01))return false;
  const outside=new Uint8Array(rw*rh),queue=[];
  const push=(x,y)=>{const i=y*rw+x;if(!mask[i]&&!outside[i]){outside[i]=1;queue.push(i);}};
  for(let x=0;x<rw;x++){push(x,0);push(x,rh-1);}for(let y=0;y<rh;y++){push(0,y);push(rw-1,y);}
  for(let i=0;i<queue.length;i++){const p=queue[i],x=p%rw,y=Math.floor(p/rw);if(x)push(x-1,y);if(x+1<rw)push(x+1,y);if(y)push(x,y-1);if(y+1<rh)push(x,y+1);}
  let inside=0,light=0;for(let y=c.minY;y<=c.maxY;y++)for(let x=c.minX;x<=c.maxX;x++){const p=y*rw+x;if(!mask[p]&&!outside[p]){inside++;const i=((top+y)*w+left+x)*4;if(d[i]>190&&d[i+1]>190&&d[i+2]>190&&Math.max(d[i],d[i+1],d[i+2])-Math.min(d[i],d[i+1],d[i+2])<35)light++;}}
  if(inside<cw*ch*.15||light/inside<.95||c.count>cw*ch*.55)return false;
 }
 // Compare normalized occupied cells with a filled or perimeter template.
 let intersection=0,union=0;const shape=SHAPES[kind];
 for(let gy=0;gy<11;gy++)for(let gx=0;gx<11;gx++){
  const x=Math.min(c.maxX,c.minX+Math.floor((gx+.5)*cw/11)),y=Math.min(c.maxY,c.minY+Math.floor((gy+.5)*ch/11));
  const inside=(xx,yy)=>xx>=0&&xx<11&&yy>=0&&yy<11&&shape[yy][xx]==='1';
  const actual=!!mask[y*rw+x],expected=inside(gx,gy)&&(!outline||!inside(gx-1,gy)||!inside(gx+1,gy)||!inside(gx,gy-1)||!inside(gx,gy+1));if(actual&&expected)intersection++;if(actual||expected)union++;
 }
 if(!union||intersection/union<(outline?.72:.8))return false;
 return [Math.round((2*left+c.minX+c.maxX+1)*5000/w),Math.round((2*top+c.minY+c.maxY+1)*5000/h)];
}
// Pixel data is full-frame RGBA, exactly matching the OCR source dimensions.
export function selectedFooterIcons(pixels,width,height,anchor,lines){
 if(!pixels||pixels.width!==width||pixels.height!==height||!(pixels.data instanceof Uint8ClampedArray)||pixels.data.length!==width*height*4)return {};
 const a=anchor.bbox,ay=(a.y0+a.y1)/2;
 const counts=lines.filter(l=>l.confidence>=85&&/^\d+(?:\.\d+)?(?:万|w|W)?$/.test(String(l.text).replace(/\s+/g,''))&&l.bbox.x0>a.x1+width*.03&&l.bbox.x0>=width*.45&&l.bbox.x1<=width*.99&&Math.abs((l.bbox.y0+l.bbox.y1)/2-ay)<height*.012).sort((x,y)=>x.bbox.x0-y.bbox.x0);
 if(counts.length!==3)return {};
 for(let i=1;i<3;i++){const gap=counts[i].bbox.x0-counts[i-1].bbox.x0;if(gap<width*.10||gap>width*.30||counts[i-1].bbox.x1>=counts[i].bbox.x0-width*.03)return {};}
 const result={};
 for(const [index,kind,field,key] of [[0,'heart','liked','like'],[1,'star','collected','collect']]){
  const filled=detect(pixels,counts[index].bbox,kind),hollow=detect(pixels,counts[index].bbox,kind,true);
  if(filled&&!hollow)result[field]='yes';
  if(hollow&&!filled){result[field]='no';(result.buttons??={})[key]=hollow;}
 }
 return result;
}
