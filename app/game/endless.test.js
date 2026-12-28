// The robot plays endless. It must get far on many different courses, so no piece is a dead end.
require('./sim.js');require('./endless.js');const {clone,drive,DT}=TT,E=ENDLESS;
const cp=(s)=>{const c=clone(s);c.L={...s.L,map:s.L.map.slice(),balls:s.L.balls.slice(),bars:s.L.bars.slice()};c.P={...s.P};c.plan=s.plan.map(q=>q.slice());return c};
const seen=new Set();let min=1e9;for(let seed=1;seed<=+(process.argv[2]||12);seed++){let s=E.start(seed*977),i=0,stuck='';while(!s.over&&s.metres!==undefined?s.metres<400:true){
 let done=null;for(let w=0;w<10;w+=.25){const c=cp(s);let st=c.plan[i];if(w>=5)st=st.concat([{first:Math.floor(w*4)%2,tol:9}]);let bad=0;for(const x of drive(c,st,w>=5?0:w)){E.tick(c,x);if(c.over){bad=1;break}}if(!bad){const st2=c.plan[i];const e=Math.max(Math.hypot(c.T[0].x/30-.5-st2[0],c.T[0].y/30-.5-st2[1]),Math.hypot(c.T[1].x/30-.5-st2[2],c.T[1].y/30-.5-st2[3]));if(e<2.5){done=c;break}stuck='stuck '+c.T.map(a=>(a.x/30-.5).toFixed(1)+','+(a.y/30-.5).toFixed(1))+' from '+s.T.map(a=>(a.x/30-.5).toFixed(1)+','+(a.y/30-.5).toFixed(1))+' to '+st2}else stuck=c.why}
 if(!done)break;s=done;i++}
 min=Math.min(min,s.metres||0);if((s.metres||0)<400)console.log('seed',seed,'stopped at',s.metres,stuck,'plan',s.plan[i],s.L.map.slice(Math.max(0,s.plan[i][1]-4),s.plan[i][1]+4))}
console.log('shortest run',min);
