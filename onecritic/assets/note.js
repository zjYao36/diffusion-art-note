'use strict';
const $=id=>document.getElementById(id);
const all=s=>Array.from(document.querySelectorAll(s));
const nav=all('nav a'), targets=nav.map(a=>$(a.hash.slice(1))),toc=$('toc'),shade=document.querySelector('.shade');
function drawer(open){
  toc.classList.toggle('show',open);shade.hidden=!open;
  $('openToc').setAttribute('aria-expanded',String(open));
  document.body.classList.toggle('lock',open);
  if(open)$('closeToc').focus();
}
$('openToc').onclick=()=>drawer(true);
$('closeToc').onclick=shade.onclick=()=>drawer(false);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&toc.classList.contains('show')){drawer(false);$('openToc').focus()}});
window.addEventListener('resize',()=>{if(innerWidth>980)drawer(false);paint()});
toc.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>drawer(false)));
function reveal(id){
  const element=$(id);if(!element)return;
  const detail=element.closest('details');if(detail)detail.open=true;
}
for(const a of all('a[href^="#"]'))a.addEventListener('click',()=>reveal(a.hash.slice(1)));
if(location.hash)reveal(location.hash.slice(1));
window.addEventListener('hashchange',()=>reveal(location.hash.slice(1)));
let active=-1,queued=false;
function paint(){
  queued=false;
  const range=Math.max(1,document.documentElement.scrollHeight-innerHeight);
  $('progress').style.transform='scaleX('+Math.min(1,Math.max(0,scrollY/range))+')';
  let i=0;
  targets.forEach((s,j)=>{if(s.getBoundingClientRect().top<=Math.min(innerHeight*.28,195))i=j});
  if(scrollY>=range-3)i=nav.length-1;
  if(active===i)return;
  active=i;
  nav.forEach((a,j)=>{a.classList.toggle('active',i===j);if(i===j)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current')});
  $('current').textContent=nav[i].textContent.replace(/^\d\d/,'');
  if(innerWidth>980){
    const y=nav[i].offsetTop;
    if(i===0)toc.scrollTop=0;
    else if(y<toc.scrollTop+12||y+44>toc.scrollTop+toc.clientHeight)toc.scrollTop=y-toc.clientHeight*.45;
  }
}
function refresh(){if(!queued){queued=true;requestAnimationFrame(paint)}}
window.addEventListener('scroll',refresh,{passive:true});
all('details').forEach(d=>d.addEventListener('toggle',refresh));
function choose(id,fn){
  const list=Array.from($(id).querySelectorAll('button'));
  const select=n=>{list.forEach((b,i)=>b.setAttribute('aria-pressed',String(n===i)));fn(n)};
  list.forEach((b,i)=>b.onclick=()=>select(i));return select;
}
const rules=[
  [1,'自动评估 · 轻微缺陷','正常速度播放时很难察觉，按轻微问题记一条。','#a35b09'],
  [0,'预训练与继续训练（PT / CT）· 保留','保留素材的多样性。局部瑕疵可以留档，但这套规则不判违规。','#057456'],
  [3,'高质量微调（QT）· 严重缺陷','逐帧检查对车牌文字变形有严格要求。即使持续很短，也会判为严重问题。','#be433b']
];
choose('rules',i=>{
  const [s,title,why,color]=rules[i];$('sev').textContent='s = '+s;$('sev').style.color=color;
  $('decision').textContent=title;$('reason').textContent=why;
});
let scenario=0;
const shift=$('shift'),beta=$('beta');
function calc(){
  let b=+beta.value,h=+shift.value,delay=h/10,t=(6-h)/(6+h);
  const c=scenario;
  const M=[1,1,1,2,0,null][c], N=[1,1,2,1,1,null][c], S=[.6+.4*t,0,1,1,0,null][c];
  const val=c===5?-.5:M===0?Math.max(0,1-.4*N):((1+b*b)*S)/(b*b*M+N);
  $('timepiece').hidden=c>0;beta.disabled=c>=4;
  $('shiftO').textContent='+'+delay.toFixed(1)+' s';$('predBar').style.left=((2+h)/16*100)+'%';
  $('predText').textContent=(1.2+delay).toFixed(1)+'–'+(1.8+delay).toFixed(1)+' s';
  shift.setAttribute('aria-valuetext',delay.toFixed(1)+' 秒');
  $('betaO').textContent=c>=4?'本分支不用 β':b.toFixed(1);
  $('pairing').textContent=[
    '假设语义通过，时间 IoU = '+t.toFixed(3)+'。配对质量为 0.6 + 0.4 × 时间 IoU。',
    '把球拍报成球网。即使预测时间完全重合，语义裁判也会挡下这个配对。',
    '同一次球拍变形报了两遍，其中一条完全匹配，另一条不能重复使用这条真值。',
    '标注有两个独立缺陷。评审准确找到了球拍变形，却遗漏了另一个问题。',
    '人工确认没有缺陷。评审把正常的景深虚化误报成了文字变形。',
    '输出无法按规定格式解析。格式检查在匹配前就结束了本次计分。'
  ][c];
  $('M').textContent=M??'—';$('N').textContent=N??'—';$('S').textContent=S==null?'—':S.toFixed(3);
  $('rewardVal').textContent=val.toFixed(3).replace('-','−');
  $('work').textContent=c===5?'−w_fmt = −0.5':c===4?'max(0, 1 − 0.4 × 1)':'('+ +(1+b*b).toFixed(2)+' × '+S.toFixed(3)+') ÷ '+ +(b*b*M+N).toFixed(2);
  $('rType').textContent=c===5?'格式惩罚':c===4?'干净片奖励':'软 Fβ 奖励';
  $('lesson').textContent=[
    h===0?'现在时段和空间框都吻合。把预测向后移，注意分数会随着时间交集变小而下降。':'时段偏移降低定位分。在仍通过语义判断的前提下，语义和空间项都保留。把时间偏移拖回 0，奖励会恢复到 1。',
    '这条视频确实有问题，但唯一一条证据指错了对象，匹配总分为零。',
    '重复项只增加预测数 N，匹配质量 S 不增加。调高 β 更重视召回，重复带来的扣分就变轻。',
    '漏检降低了召回。调高 β 会让漏掉这一处的代价更大。',
    '干净片没有可匹配的真值，直接从基础分里扣除误报代价。此时 β 不参与计算。',
    '格式无效会触发固定负奖励。不会把解析失败当作“没有预测到缺陷”。'
  ][c];
}
const setCase=choose('cases',i=>{scenario=i;calc()});
shift.oninput=beta.oninput=calc;
$('reset').onclick=()=>{beta.value=1;shift.value=2;setCase(0)};
calc();
const scores=[
  ["动作遵循","Action Adherence",800,923,848,937,918,948],
  ["多镜头遵循","Multi-Shot Adherence",764,885,808,891,877,918],
  ["运镜遵循","Camera-Motion Adherence",755,862,802,867,894,874],
  ["主体遵循","Subject Adherence",731,782,729,774,725,873],
  ["跨镜头一致性","Cross-Shot Consistency",648,771,716,803,null,null],
  ["参考视频一致性","Reference-Video Consistency",665,761,715,789,null,null],
  ["参考图像一致性","Reference-Image Consistency",671,741,724,779,723,835],
  ["运动稳定性","Motion Stability",675,823,753,821,772,842],
  ["物理合理性","Physical Plausibility",555,641,655,736,null,null],
  ["解剖结构完整性","Anatomical Integrity",718,795,778,819,null,null],
  ["文字可辨性","Text Legibility",822,847,844,868,853,876],
  ["对白遵循","Dialogue Adherence",858,889,872,900,820,899],
  ["音乐遵循","Music Adherence",780,879,702,804,null,null],
  ["音效遵循","SFX Adherence",754,816,674,739,null,null],
  ["音画指令遵循","Audio-Visual Adherence",776,851,699,775,null,null],
  ["声音属性准确性","Voice Attribute Accuracy",680,775,636,760,704,798],
  ["语言与方言准确性","Language & Dialect Accuracy",843,869,878,907,null,null],
  ["说话人归属","Speaker Attribution",815,882,833,902,null,null],
  ["跨镜头音频连续性","Multi-Shot Audio Continuity",730,870,666,829,null,null],
  ["发声人与画面对齐","Active-Speaker Alignment",742,910,642,813,740,758],
  ["口型同步","Lip-Sync Synchronization",495,663,468,659,517,646]
];
let model=0;
const fmt=n=>(Math.round(n)/1000).toFixed(3),pp=x=>(x>0?'+':'')+(Math.round(x)/10).toFixed(1).replace('-','−');
function table(){
  let p=[6,2,4][model],filter=$('subset').value;
  const list=scores.map((r,i)=>({name:r[0],english:r[1],v:i<11,rl:r[6]!=null,lo:r[p],hi:r[p+1],d:r[p+1]-r[p]}))
    .filter(r=>r.lo!=null&&(filter==='all'||(filter==='v'&&r.v)||(filter==='a'&&!r.v)||(filter==='shared'&&r.rl)));
  if($('sort').value==='diff')list.sort((a,b)=>b.d-a.d);
  if($('sort').value==='post')list.sort((a,b)=>a.hi-b.hi);
  const mean=k=>list.reduce((s,r)=>s+r[k],0)/list.length;
  $('before').textContent=model?'直评':'Mid';$('after').textContent=model?'+ 流程':'RLVR';
  $('avg').textContent=list.length+' 项宏平均　'+fmt(mean('lo'))+' → '+fmt(mean('hi'))+'　'+pp(mean('d'))+' 个百分点';
  $('data').innerHTML=list.map(r=>'<tr><td title="'+r.english+'">'+r.name+'<span class="lang">'+(r.v?'视觉':'音频')+'</span></td><td>'+fmt(r.lo)+'</td><td>'+fmt(r.hi)+'</td><td><div class="delta '+(r.d<0?'minus':'')+'"><i style="width:'+Math.abs(r.d)*.34+'%"></i><span>'+pp(r.d)+'</span></div></td></tr>').join('');
  refresh();
}
choose('models',i=>{model=i;table()});$('subset').onchange=$('sort').onchange=table;table();
const viewer=$('viewer'),pan=$('pan'),large=$('large');
let pic=1;
function renderFigure(n){
  pic=(n+14)%15+1;
  const f=$('fig'+pic),img=f.querySelector('img');
  $('figlabel').textContent='图 '+pic+'　'+img.alt;$('counter').textContent=pic+' / 15';
  $('readfig').textContent=f.querySelector('figcaption span').textContent;
  pan.classList.remove('expanded');large.src=img.src;large.alt=img.alt;
  large.style.setProperty('--imgw',Math.max(+img.getAttribute('width'),innerWidth*1.35)+'px');
  pan.scrollTo(0,0);
}
function show(n){
  renderFigure(n);
  viewer.showModal();document.body.classList.add('lock');$('dismiss').focus();
}
all('[data-fig]').forEach(b=>b.onclick=()=>show(+b.dataset.fig));
$('dismiss').onclick=()=>viewer.close();
viewer.addEventListener('close',()=>{document.body.classList.remove('lock');large.removeAttribute('src')});
viewer.addEventListener('click',e=>{if(e.target===viewer)viewer.close()});
$('prev').onclick=()=>renderFigure(pic-1);$('next').onclick=()=>renderFigure(pic+1);
function zoom(e){
  const box=large.getBoundingClientRect();
  const x=e.target===large?(e.clientX-box.left)/box.width:.5,y=e.target===large?(e.clientY-box.top)/box.height:.5;
  pan.classList.toggle('expanded');
  pan.scrollLeft=x*large.clientWidth-pan.clientWidth/2;pan.scrollTop=y*large.clientHeight-pan.clientHeight/2;
}
large.onclick=$('zoom').onclick=zoom;
viewer.addEventListener('keydown',e=>{if(e.key==='ArrowLeft')renderFigure(pic-1);if(e.key==='ArrowRight')renderFigure(pic+1)});
let closed=[];
window.addEventListener('beforeprint',()=>{closed=all('details:not([open])');closed.forEach(d=>d.open=true)});
window.addEventListener('afterprint',()=>closed.forEach(d=>d.open=false));
paint();
