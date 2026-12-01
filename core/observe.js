import {selectedFooterIcons} from './icons.js';
const clean=s=>{let text=String(s||'').replace(/\s+/g,' ').trim(),prior;do{prior=text;text=text.replace(/([\u3400-\u9fff])\s+(?=[\u3400-\u9fff])/g,'$1');}while(text!==prior);return text;};
const point=(box,w,h)=>[Math.max(0,Math.min(10000,Math.round((box.x0+box.x1)*5000/w))),Math.max(0,Math.min(10000,Math.round((box.y0+box.y1)*5000/h)))];
const textLine=l=>clean(l.text);
const good=l=>l.bbox&&Number(l.confidence)>=65&&textLine(l);
const isName=s=>s.length>=2&&s.length<=24&&!/[，。！？、：:]/.test(s)&&!/(首页|发现|关注|消息|我的|发布|搜索|评论|收藏|点赞|分享|推荐|赞|登录|刷新)/.test(s);
function textKey(value){let hash=2166136261;for(const c of value)hash=Math.imul(hash^c.charCodeAt(0),16777619);return (hash>>>0).toString(16);}
export function observe(data,width,height,ime={}){
 const lines=(data?.lines||[]).filter(good),words=(data?.words||[]).filter(good),all=lines.map(textLine).join(' ');
 const o={view:'unknown'};
 const inBand=(l,top,bottom)=>{const y=point(l.bbox,width,height)[1];return y>=top&&y<=bottom;};
 const topFollows=lines.filter(l=>/^(?:关注|已关注|互相关注)$/.test(textLine(l))&&inBand(l,300,1800));
 const footer=lines.filter(l=>/^(?:写评论|说点什么|评论)$/.test(textLine(l))&&inBand(l,7800,9800));
 const keyboard=/空格/.test(all)&&(/123/.test(all)||/换行|完成/.test(all))&&(/[qｑ].*[wｗ].*[eｅ]/i.test(all)||/拼音/.test(all));
 const sends=lines.filter(l=>textLine(l)==='发送'&&inBand(l,3000,8000)&&point(l.bbox,width,height)[0]>7000);
 const replyEditor=lines.some(l=>/^回复\s*[@＠：:]?\S+/.test(textLine(l))&&sends.length===1&&Math.abs(point(l.bbox,width,height)[1]-point(sends[0].bbox,width,height)[1])<330);
 const placeholders=lines.filter(l=>/^(?:说点什么|写评论|发布评论|友善评论)$/.test(textLine(l))&&inBand(l,3000,8000));
 // Classify safety dialogs from two independent UI lines, not prose containing a keyword.
 const challenge=lines.some(l=>/^(?:安全验证|操作频繁|访问受限|账号异常|请完成验证)$/.test(textLine(l))&&inBand(l,1500,8500));
 const challengeAction=lines.some(l=>/^(?:去验证|开始验证|点击验证|拖动滑块|完成验证|重试|知道了)$/.test(textLine(l))&&inBand(l,1500,9000));
 if(challenge&&challengeAction)o.view='blocked';
 else if(/小红书号/.test(all)&&/获赞与收藏|粉丝/.test(all))o.view='profile';
 else if(!replyEditor&&keyboard&&sends.length===1&&(placeholders.length===1||topFollows.length===1||lines.some(l=>/^(?:评论|发表评论)$/.test(textLine(l))&&inBand(l,500,5000))))o.view='editor';
 else if(lines.some(l=>/^(?:全部评论|共\s*\d+\s*条评论)$/.test(textLine(l))&&inBand(l,500,4500))&&footer.length===1)o.view='comments';
 else if(topFollows.length===1&&footer.length===1)o.view='detail';
 else if(lines.some(l=>textLine(l)==='发现'&&inBand(l,0,1900))&&
         lines.some(l=>textLine(l)==='首页'&&inBand(l,8400,10000))&&
         lines.some(l=>/^(?:消息|我的)$/.test(textLine(l))&&inBand(l,8400,10000)))o.view='discover';
 const buttons={};
 const add=(key,pattern,region)=>{const candidates=lines.filter(l=>pattern.test(textLine(l))&&region(point(l.bbox,width,height)));if(candidates.length===1)buttons[key]=point(candidates[0].bbox,width,height);};
 if(o.view==='detail'||o.view==='comments'){
  if(footer.length===1)buttons.comment=point(footer[0].bbox,width,height);
  // Exact labels in the same bottom bar only. Unlabeled icons are unknown.
  if(footer.length===1){
   const y=point(footer[0].bbox,width,height)[1];
   for(const [field,key,negative,positive] of [['liked','like',/^点赞$/,/^已点赞$/],['collected','collect',/^收藏$/,/^已收藏$/]]){
    const options=lines.filter(l=>(negative.test(textLine(l))||positive.test(textLine(l)))&&point(l.bbox,width,height)[0]>point(footer[0].bbox,width,height)[0]&&Math.abs(point(l.bbox,width,height)[1]-y)<220&&l.confidence>=85);
    if(options.length===1){o[field]=positive.test(textLine(options[0]))?'yes':'no';buttons[key]=point(options[0].bbox,width,height);}
   }
  }
 }
 if(o.view==='detail'&&footer.length===1&&/^(?:说点什么|写评论)$/.test(textLine(footer[0]))){
  const icons=selectedFooterIcons(ime.pixels,width,height,footer[0],words.length?words:lines);
  for(const [field,key] of [['liked','like'],['collected','collect']]){if(icons[field]&&o[field]!==undefined&&o[field]!==icons[field]){delete o[field];delete buttons[key];}else if(o[field]===undefined&&icons[field]){o[field]=icons[field];if(icons.buttons?.[key])buttons[key]=icons.buttons[key];}}
 }
 if(o.view==='editor'){
  const send=sends[0],sy=point(send.bbox,width,height)[1];buttons.send=point(send.bbox,width,height);
  // Only read the single line directly beside the send button; an empty draft
  // requires its explicit placeholder and no competing text in the field.
  const input=lines.filter(l=>l!==send&&l.confidence>=85&&l.bbox.x0>=width*.02&&l.bbox.x1<send.bbox.x0&&Math.abs(point(l.bbox,width,height)[1]-sy)<220);
  if(input.length===1){const value=textLine(input[0]);if(/^(?:说点什么|写评论|发布评论|友善评论)$/.test(value))o.draft='';else if(value.length<=100&&!/^(?:回复|评论|发送|完成)$/.test(value))o.draft=value;}
 }
 if(['detail','profile','comments'].includes(o.view))
  add('back',/^(?:返回|关闭)$/,(p)=>p[0]<1900&&p[1]>300&&p[1]<2200);
 if(o.view==='discover'){
  add('refresh',/^发现$/,(p)=>p[1]>300&&p[1]<1800);
  const content=lines.filter(l=>inBand(l,1800,8600)&&!/^(?:\d[\d.万wW]*|赞|广告)$/.test(textLine(l))).sort((a,b)=>a.bbox.y0-b.bbox.y0||a.bbox.x0-b.bbox.x0);
  if(content.length)o.scene=textKey(content.map(l=>{const [x,y]=point(l.bbox,width,height);return textLine(l)+':'+Math.round(x/350)+':'+Math.round(y/350)+'|';}).join(''));
  // A name and a separate like count must share a card footer on the same half.
  const cards=[];
  for(const name of lines){const s=textLine(name),p=point(name.bbox,width,height);if(!isName(s)||p[1]<1700||p[1]>8500)continue;
   const counts=lines.filter(c=>{const q=point(c.bbox,width,height);return c!==name&&/^(?:\d+(?:\.\d+)?[万wW]?|赞)$/.test(textLine(c))&&Math.abs(q[1]-p[1])<180&&q[0]>p[0]&&Math.floor(q[0]/5000)===Math.floor(p[0]/5000);});
   if(counts.length!==1)continue;
   const title=lines.filter(l=>{const q=point(l.bbox,width,height),delta=p[1]-q[1];
    return l!==name&&l.confidence>=75&&delta>220&&delta<1150&&Math.floor(q[0]/5000)===Math.floor(p[0]/5000)&&
           Math.abs(l.bbox.x0-name.bbox.x0)<width*.14&&textLine(l).length>=4&&!/^(?:\d+[万wW]?|展开|更多|查看详情)$/.test(textLine(l));})
      .sort((a,b)=>b.bbox.y1-a.bbox.y1)[0];
   if(title){const q=point(title.bbox,width,height);cards.push({author:s,key:textKey(textLine(title)),x:q[0],y:q[1],like:'unknown'});}
  }
  if(cards.length)o.cards=cards.sort((a,b)=>a.y-b.y||a.x-b.x).slice(0,12);
 }
 if(o.view==='detail'){
  // The author must sit to the left of a unique top-bar follow control.
  const follows=topFollows;
  if(follows.length===1){const follow=follows[0],fp=point(follow.bbox,width,height);
   const names=lines.filter(l=>{const p=point(l.bbox,width,height);return l!==follow&&l.confidence>=80&&isName(textLine(l))&&p[0]<fp[0]&&p[0]>800&&p[1]>300&&p[1]<1800&&Math.abs(p[1]-fp[1])<180;});
   if(names.length===1){o.author=textLine(names[0]);buttons.author=point(names[0].bbox,width,height);
    // Prefer visible comment-count or publish metadata as lower boundary; fall back to bottom bar for tall-image notes.
    const ends=lines.filter(l=>/^(?:全部评论|共\s*\d+\s*条评论|\d+\s*条评论)$/.test(textLine(l))&&inBand(l,5000,8500));
    const metas=lines.filter(l=>/^(?:编辑于|发布于|昨天|今天|前天|\d{1,2}-\d{1,2}\b|IP属地)/.test(textLine(l))&&inBand(l,4500,8900));
    const lowerY=ends.length===1?ends[0].bbox.y0:metas.length>=1?metas[0].bbox.y0:(footer.length===1?footer[0].bbox.y0-height*.02:0);
    if(lowerY>height*.35){const candidates=lines.filter(l=>l.confidence>=85&&l.bbox.y0>height*.28&&l.bbox.y1<lowerY&&l.bbox.x0>=width*.03&&l.bbox.x0<width*.20&&l.bbox.x1<=width*.97).sort((a,b)=>a.bbox.y0-b.bbox.y0);
     const valid=candidates.length>=2&&candidates.length<=8&&candidates.every((l,i)=>textLine(l).length>=2&&textLine(l).length<=180&&!/^(?:关注|已关注|分享|展开|收起|编辑于|发布于|\d+条评论|全部评论)$/.test(textLine(l))&&(i===0||l.bbox.y0>=candidates[i-1].bbox.y1&&l.bbox.y0-candidates[i-1].bbox.y1<height*.035))&&candidates[0].bbox.y1-candidates[0].bbox.y0>=.9*(candidates[1].bbox.y1-candidates[1].bbox.y0);
     if(valid){const title=textLine(candidates[0]),body=candidates.slice(1).map(textLine).join('\n');if(title.length<=60&&body.length<=300&&!/(?:…|\.{3}|展开全文|展开更多)/.test(title+' '+body)){o.title=title;o.body=body;}}
    }
   }
  }
 }
 if(o.view==='profile'){
  const ids=lines.map(textLine).map(s=>s.match(/^小红书号\s*[:：]\s*([a-zA-Z0-9_-]{2,32})$/)).filter(Boolean);
  if(ids.length===1)o.profileId=ids[0][1];
 }
 // Require recognizable keyboard controls, and a unique OCR word in the candidate strip.
 if(ime.reading&&typeof ime.target==='string'&&[...ime.target].length===1){
  const matches=words.filter(l=>textLine(l)===ime.target&&point(l.bbox,width,height)[1]>5000&&point(l.bbox,width,height)[1]<8000);
  if(keyboard&&matches.length===1)buttons.ime=point(matches[0].bbox,width,height);
 }
 if(Object.keys(buttons).length)o.buttons=buttons;
 // Require an exact unique self-name followed by one complete line and a metadata line.
 if(o.view==='comments'&&typeof ime.selfName==='string'&&ime.selfName.trim()===ime.selfName&&ime.selfName.length>=2){
  const sorted=[...lines].sort((a,b)=>a.bbox.y0-b.bbox.y0||a.bbox.x0-b.bbox.x0);
  const names=sorted.filter(l=>textLine(l)===clean(ime.selfName)&&l.confidence>=85);
  if(names.length===1){
   const i=sorted.indexOf(names[0]),name=names[0],body=sorted[i+1],meta=sorted[i+2];
   if(body&&meta&&body.confidence>=85&&meta.confidence>=85&&Math.abs(body.bbox.x0-name.bbox.x0)<width*.03&&body.bbox.y0>=name.bbox.y1&&body.bbox.y0-name.bbox.y1<height*.04&&meta.bbox.y0>=body.bbox.y1&&meta.bbox.y0-body.bbox.y1<height*.04&&/^(?:刚刚|1\s*分钟前)(?:\s+.*)?$/.test(textLine(meta))&&textLine(body).length<=200&&!/^(?:回复|点赞|查看|展开|删除|发送|评论)$/.test(textLine(body)))o.ownComment=textLine(body);
  }
 }
 return o;
}
