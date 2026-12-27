// Shared by the Worker, Companion and portable review. Run world_engine/package_review.py after editing.
export const worldScript = String.raw`
function forgeDesk(host, initial) {
  const root=host.attachShadow({mode:'open'});
  root.innerHTML='<style>'+
    ':host{display:block;color:#edece8;font:14px/1.5 system-ui;margin:16px 0}details{background:#121619;border:1px solid #34393d;border-radius:14px;overflow:hidden}summary{cursor:pointer;padding:17px 20px;font-weight:600}small,output{color:#e6bb85;font:12px monospace;letter-spacing:1px}small{float:right}'+
    'section{padding:0 20px 20px}.desk{display:grid;grid-template-columns: minmax(0,2fr) minmax(235px,1fr);gap:20px;margin-top:14px}figure{margin:0;aspect-ratio:16/9;overflow:hidden;background:#050708;border-radius:8px}img,video{width:100%;height:100%;display:block}[hidden]{display:none!important}'+
    'nav,footer{display:flex;gap:6px;flex-wrap:wrap;margin:12px 0}button,.pick{cursor:pointer;color:inherit;background:#242a30;border:1px solid #3b4146;border-radius:7px;padding:9px 12px;font:inherit}button:hover,.pick:hover{border-color:#e6bb85}button[aria-pressed=true],.save{color:#1d1710;background:#e6bb85}nav button{flex:1;min-width:80px;padding:8px;font-size:12px}'+
    'h2{font:26px Georgia;margin:4px 0}p{color:#abb7bf;margin:7px 0 15px}label{display:block;margin:10px 0}output{float:right}input{width:100%;accent-color:#e6bb85;margin:8px 0}aside{padding:4px} @media(max-width:760px){.desk{grid-template-columns:1fr}small{float:none;display:block}}</style>'+
    '<details><summary><small>EP 91 · 20 SEC · C++</small>World Engine 0.2 &nbsp; / &nbsp; The Forge</summary><section>'+
    '<label class="pick">Open Forge review (.html)<input hidden type="file" accept=".html,video/mp4"></label><div role="status">Open the portable review to scout 65 angles, or load a rendered MP4.</div>'+
    '<div class="desk" hidden><div><figure><video playsinline controls></video><img hidden alt="Camera scout"></figure><nav></nav><p class="note"></p></div>'+
    '<aside><h2></h2><p class="cast"></p><div class="controls"></div><footer><button class="play">Watch take</button><button class="reset">Reset shot</button><button class="save">Save camera JSON</button></footer>'+
    '<p>Camera edits apply on the next local render. The current take stays unchanged.</p></aside></div></section></details>';
  const el=s=>root.querySelector(s), video=el('video'), image=el('img'), status=el('[role=status]');
  const shots={
  "world":"forge/0.2",
  "episode":91,
  "fps":24,
  "shots":[
    {"id":16,"name":"The offer","frames":108,"cast":[5,4],"orbit":[-6,4],"lens":1.06},
    {"id":17,"name":"The crucible","frames":84,"cast":[],"orbit":[4,-6],"lens":1.03},
    {"id":18,"name":"Two blows","frames":96,"cast":[6],"orbit":[-8,6],"lens":0.97},
    {"id":19,"name":"The band","frames":96,"cast":[],"orbit":[-9,9],"lens":1.09},
    {"id":20,"name":"Recognition","frames":96,"cast":[4],"orbit":[4,-4],"lens":1.04}
  ]
};
  const original=JSON.stringify(shots);
  const starts=[0,4.5,8,12,16];
  const names={4:'Celebrimbor',5:'Annatar',6:'Sauron · armored'};
  let views, index=0, url, edge=0;
  const buttons=shots.shots.map((s,i)=>{
    const b=document.createElement('button');
    b.textContent=s.id+' · '+s.name;
    b.onclick=()=>{video.pause();select(i);watch();video.currentTime=starts[i]};
    el('nav').append(b);
    return b;
  });
  const inputs=['Start orbit','End orbit','Lens scale'].map((name,k)=>{
    const label=document.createElement('label');
    label.innerHTML='<output></output>'+name+'<input type="range" aria-label="'+name+'">';
    const r=label.lastChild;
    Object.assign(r,k===2?{min:.7,max:2,step:.01}:{min:-30,max:30,step:1});
    r.oninput=()=>{
      const shot=shots.shots[index];
      if(k<2){edge=k;shot.orbit[k]=+r.value}else shot.lens=+r.value;
      select(index);
      scout();
    };
    el('.controls').append(label);
    return r;
  });
  function select(i){
    index=i;
    const s=shots.shots[i];
    buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
    el('h2').textContent=s.name;
    el('.cast').textContent=(s.cast.map(c=>names[c]).join(' + ')||'Detail')+'  /  '+s.frames+' frames';
    inputs.forEach((r,k)=>{
      r.value=k<2?s.orbit[k]:s.lens;
      r.previousSibling.textContent=r.value+(k<2?'°':'×');
    });
  }
  function scout(){
    video.pause();
    if(!views)return;
    const s=shots.shots[index], slot=Math.round(s.orbit[edge]/5)+6;
    video.hidden=true;image.hidden=false;
    image.src='data:image/jpeg;base64,'+views[index][slot];
    image.style.transform='scale('+s.lens/.7+')';
    el('.note').textContent='Scout still · '+(slot*5-30)+'° · nearest 5° view at a fixed moment. Lens crop approximates framing.';
  }
  function watch(){
    video.hidden=false;image.hidden=true;
    el('.note').textContent='Rendered take · 24 fps · original Forge mix';
  }
  el('.play').onclick=()=>{watch();video.currentTime=starts[index];video.play()};
  el('.reset').onclick=()=>{shots.shots[index]=JSON.parse(original).shots[index];select(index);scout()};
  el('.save').onclick=()=>{
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify(shots,null,2)],{type:'application/json'}));
    a.download='Forge-cameras.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  };
  video.ontimeupdate=()=>{
    if(!video.paused){const i=starts.filter(t=>t<=video.currentTime).length-1;if(i!==index)select(i)}
  };
  video.onerror=()=>status.textContent='Cannot play this file. Choose the Forge review or an H.264 MP4.';
  function load(data,file){
    if(data && (!Array.isArray(data.views)||data.views.length!==5||
      !data.views.every(row=>Array.isArray(row)&&row.length===13&&row.every(j=>typeof j==='string'&&j.startsWith('/9j/')))||
      typeof data.movie!=='string'||!data.movie.startsWith('AAAA')))throw Error();
    if(url)URL.revokeObjectURL(url);
    views=data?.views;
    video.src=file?(url=URL.createObjectURL(file)):'data:video/mp4;base64,'+data.movie;
    el('.desk').hidden=false;select(0);watch();
    status.textContent=views?'65 C++ scout views · Adjust a slider to inspect an angle.':'Playback only · Open the HTML review for camera scouting.';
  }
  el('input[type=file]').onchange=async e=>{
    try{
      const f=e.target.files[0];if(!f)return;
      if(f.name.toLowerCase().endsWith('.mp4'))return load(null,f);
      if(f.size>150000000)throw Error();
      const raw=(await f.text()).split('<script id="forge-data" type="application/json">')[1];
      load(JSON.parse(raw.split('<'+'/script>')[0]));
    }catch{status.textContent='Choose a MovieTime Forge 0.2 review HTML file.'}
  };
  el('details').ontoggle=e=>{if(!e.target.open)video.pause()};
  if(initial){el('details').open=true;load(initial)}
  return {video,dispose(){video.pause();if(url)URL.revokeObjectURL(url);host.remove()}};
}
`;
