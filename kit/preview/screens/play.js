// Inside each screen: passes taps on links up to the preview, and plays the guided taps.
(()=>{
const up=(m)=>parent.postMessage({ht:1,...m},'*');
const spc=Element.prototype.setPointerCapture;Element.prototype.setPointerCapture=function(i){try{spc.call(this,i)}catch{}};
document.addEventListener('pointerdown',(e)=>{if(e.isTrusted)up({k:'touch'})},true);
document.addEventListener('click',(e)=>{const a=e.target.closest('a[href]');if(!a)return;const h=a.getAttribute('href');if(/^https:/.test(h)){a.target='_blank';return}e.preventDefault();const m=h.match(/^(?:\.\/)?(\w+)\.dc\.html/);if(!m)return;
 // the card that opens is the one you touched; for your matches it is the big photo card
 const b=(m[1]==='AppUnblur'&&document.querySelector('.deal')||a).getBoundingClientRect();up({k:'go',to:m[1],back:/^(Back|Close|Leave)/.test(a.getAttribute('aria-label')||''),x:e.clientX||b.left+b.width/2,y:e.clientY||b.top+b.height/2,r:[b.top,b.right,b.bottom,b.left].map(Math.round)})});
document.addEventListener('submit',(e)=>e.preventDefault());
const dot=(x,y,hold)=>{const d=document.createElement('div');d.style.cssText=`position:fixed;left:${x-24}px;top:${y-24}px;width:48px;height:48px;border-radius:50%;background:rgba(255,255,255,.4);border:2px solid rgba(255,255,255,.8);box-sizing:border-box;pointer-events:none;z-index:99`;document.body.append(d);if(!hold){d.animate([{transform:'scale(.4)',opacity:0},{transform:'scale(1)',opacity:1,offset:.3},{transform:'scale(1.5)',opacity:0}],{duration:520,fill:'forwards'}).onfinish=()=>d.remove()}return d};
const find=(q)=>q[0]==='='?[...document.querySelectorAll('button,a,label')].filter((x)=>x.textContent.trim().startsWith(q.slice(1)))[0]:document.querySelector(q);
const ev=(e,n,x,y)=>e.dispatchEvent(new PointerEvent(n,{bubbles:true,cancelable:true,pointerId:1,isPrimary:true,buttons:n==='pointerup'?0:1,clientX:x,clientY:y}));
const drag=(e,pts,ms)=>{const d=dot(pts[0][0],pts[0][1],1);ev(e,'pointerdown',...pts[0]);const N=Math.max(8,Math.round(ms/24));let i=0;const t=setInterval(()=>{i++;const u=i/N*(pts.length-1),k=Math.min(pts.length-2,Math.floor(u)),f=u-k,x=pts[k][0]+(pts[k+1][0]-pts[k][0])*f,y=pts[k][1]+(pts[k+1][1]-pts[k][1])*f;d.style.left=x-24+'px';d.style.top=y-24+'px';ev(e,'pointermove',x,y);if(i>=N){clearInterval(t);ev(e,'pointerup',x,y);d.remove()}},24)};
const act={
 tap(q,fx=.5,fy=.5){const e=find(q);if(!e)return miss(q);const r=e.getBoundingClientRect(),x=r.left+r.width*fx,y=r.top+r.height*fy;dot(x,y);setTimeout(()=>e.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,clientX:x,clientY:y})),140)},
 type(q,text){const e=find(q);if(!e)return miss(q);const P=e.localName==='textarea'?HTMLTextAreaElement:HTMLInputElement,set=Object.getOwnPropertyDescriptor(P.prototype,'value').set;[...text].forEach((_,i)=>setTimeout(()=>{set.call(e,text.slice(0,i+1));e.dispatchEvent(new Event('input',{bubbles:true}))},i*90))},
 slide(q,v){const e=find(q);if(!e)return miss(q);const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set,a=+e.value;let i=0;const t=setInterval(()=>{i++;set.call(e,a+(v-a)*i/24);e.dispatchEvent(new Event('input',{bubbles:true}));if(i>=24)clearInterval(t)},24)},
 cards(){const e=document.querySelector('.deal')?.parentElement;if(!e)return miss('.deal');drag(e,[[270,300],[100,310]],260);setTimeout(()=>{window.__c.mv=false},500)},
 swipe(text,dx){const e=[...document.querySelectorAll('x-dc *')].filter((x)=>!x.children.length&&x.textContent.includes(text)).pop();if(!e)return miss(text);const r=e.getBoundingClientRect(),x=dx<0?300:90,y=r.top+8;drag(e,[[x,y],[x+dx,y]],420)},
 move(q,dy){const e=find(q);if(!e)return miss(q);const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;drag(e,[[x,y],[x,y+dy]],700)},
 draw(){const e=[...document.querySelectorAll('svg')].sort((a,b)=>b.clientWidth*b.clientHeight-a.clientWidth*a.clientHeight)[0];if(!e)return miss('svg');const r=e.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2-10,s=r.width/42,p=[];for(let i=0;i<=40;i++){const t=i/40*Math.PI*2;p.push([cx+16*Math.sin(t)**3*s,cy-(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t))*s])}drag(e,p,1700)}};
// Tabs: only the page moves, the bar at the bottom stays put
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
act.out=(d)=>{const n=document.querySelector('nav');if(!n||calm)return;for(const c of n.parentElement.children)if(c!==n)c.animate([{opacity:1,transform:'none'},{opacity:0,transform:`translateX(${-46*d}px)`}],{duration:130,easing:'ease-in',fill:'both'})};
act.in=(d)=>{const n=document.querySelector('nav');if(!n||calm)return;[...n.parentElement.children].forEach((c)=>{if(c!==n)c.animate([{opacity:0,transform:`translateX(${46*d}px)`},{opacity:1,transform:'none'}],{duration:340,easing:'cubic-bezier(.2,.9,.25,1)',fill:'backwards'})});const t=n.querySelector('[aria-current]')||n.children[0];t.animate([{transform:'scale(.7)'},{transform:'scale(1.12)',offset:.55},{transform:'none'}],{duration:420,easing:'ease-out'})};
act.replay=()=>{for(const a of document.getAnimations()){const t=a.effect?.getComputedTiming();if(t&&t.endTime!==Infinity){a.cancel();a.play()}}};
const miss=(q)=>{(window.__lost=window.__lost||[]).push(q)};
addEventListener('message',(e)=>{const d=e.data;if(e.source!==parent||!d||!d.ht)return;if(d.k==='act'&&act[d.f])act[d.f](...d.a)});
const ready=()=>requestAnimationFrame(()=>up({k:'ready',name:location.pathname.split('/').pop().replace('.html',''),w:innerWidth}));
if(document.readyState==='complete')ready();else addEventListener('load',ready);
})();
