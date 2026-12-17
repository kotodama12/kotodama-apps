"use strict";
const byId = id => document.getElementById(id);
const form = byId("deadlineForm");
const dialog = byId("deadlineDialog");
const removeDialog = byId("deleteDialog");
const filter = byId("categoryFilter");
const categories = new Map(Array.from(byId("category").options, o => [o.value, o.text]));
const key = "kotodama.due-keeper.v1";
let records = [], editing = null, removing = null, original;

function load() {
  try {
    original = localStorage.getItem(key);
    const list = JSON.parse(original ?? "[]");
    if (!Array.isArray(list) || !list.every(r => r && typeof r.id === "string" &&
      typeof r.name === "string" && categories.has(r.category) &&
      Number.isFinite(Date.parse(r.date)) && Number.isFinite(r.days))) throw Error();
    records = list;
    render();
  } catch {
    byId("openFormButton").disabled = true;
    document.querySelector(".storage-note").textContent = "保存データを読み込めません。上書きを防ぐため登録を停止しました。";
    alert("保存データを読み込めません。ブラウザの保存設定をご確認ください。");
  }
}
// 新規登録の完了音と光
const announceClock = (() => {
  if (!document.body || !document.getElementById?.("deadlineForm")) return () => {};
  const preference = "kotodama.due-keeper.sound";
  let enabled = true, audio, timeout;
  try { enabled = localStorage.getItem(preference) !== "off"; } catch {}
  const toggle = element("button","");
  toggle.type = "button";
  toggle.style.cssText = "display:block;margin:0 0 14px auto;padding:9px 14px;background:#10293f;color:#ffe4ae;border:1px solid #cfad7466;border-radius:20px;font-size:14px;cursor:pointer";
  function label(){
    toggle.textContent = "登録時の鐘　" + (enabled ? "オン" : "オフ");
    toggle.setAttribute("aria-pressed",String(enabled));
  }
  label();
  toggle.onclick = () => {
    enabled = !enabled;
    label();
    try { localStorage.setItem(preference,enabled?"on":"off"); } catch {}
  };
  form.querySelector(".form-actions").before(toggle);
  const notice = element("div","");
  notice.setAttribute("role","status");
  notice.style.cssText="position:fixed;z-index:9999;bottom:calc(26px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);pointer-events:none;white-space:nowrap;padding:14px 20px;border:1px solid #e1bd76;border-radius:30px;background:#0a2138f7;color:#ffe5ad;box-shadow:0 0 26px #ffc05f55;font-size:16px";
  notice.hidden=true;
  document.body.append(notice);

  async function ring(){
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!enabled || !Audio) return;
    audio ??= new Audio();
    if (audio.state !== "running") await audio.resume();
    if (!enabled || document.hidden) return;
    const start=audio.currentTime+.015;
    for (const [frequency,level,duration] of [[261.63,.036,2.6],[523.25,.049,2.25],[526,.012,2],[623,.011,1.15],[784,.014,1.45],[1051,.008,.9],[1386,.004,.45]]){
      const tone=audio.createOscillator(), env=audio.createGain();
      tone.frequency.value=frequency;
      env.gain.setValueAtTime(0,start);
      env.gain.linearRampToValueAtTime(level,start+.012);
      env.gain.exponentialRampToValueAtTime(.00001,start+duration);
      tone.connect(env);
      env.connect(audio.destination);
      tone.onended=()=>{ tone.disconnect(); env.disconnect(); };
      tone.start(start);
      tone.stop(start+duration+.02);
    }
  }
  return () => {
    ring().catch(()=>{});
    clearTimeout(timeout);
    notice.textContent="✦　時計をセットしました";
    notice.hidden=false;
    timeout=setTimeout(()=>{notice.hidden=true;notice.textContent="";},2400);
    if(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    notice.animate?.([{opacity:0},{opacity:1,offset:.12,boxShadow:"0 0 44px #ffce7899"},{opacity:1,offset:.8},{opacity:0}],2400);
    const light=byId("dkLight");
    if(!light?.parentNode) return;
    const flash=document.createElementNS("http://www.w3.org/2000/svg","circle");
    for(const [attr,val] of Object.entries({cx:813.6,cy:373.1,r:155,fill:"url(#dkSpark)",opacity:0,"aria-hidden":true})) flash.setAttribute(attr,val);
    light.after(flash);
    flash.animate?.([{opacity:0},{opacity:.95,offset:.16},{opacity:0}],1800);
    setTimeout(()=>flash.remove(),1900);
  };
})();
function save(next, modal) {
  try {
    if (original !== localStorage.getItem(key)) {
      alert("別の画面で変更されました。再読み込みしてから操作してください。");
      return;
    }
    const data = JSON.stringify(next);
    localStorage.setItem(key, data);
    original = data;
  } catch {
    alert("保存できませんでした。ブラウザの空き容量と保存設定をご確認ください。");
    return;
  }
  const created = modal === dialog && next.length > records.length;
  records = next;
  modal.close();
  render();
  if (created) announceClock();
}
function openForm(record) {
  editing = record?.id ?? null;
  form.reset();
  byId("itemName").setCustomValidity("");
  dialog.querySelector("h2").textContent = record ? "時計を編集" : "新しい時計をセット";
  dialog.querySelector(".section-label").textContent = record ? "EDIT CLOCK" : "SET A NEW CLOCK";
  form.querySelector(".save-button").textContent = record ? "変更を保存" : "この時計をセット";
  if (record) {
    byId("itemName").value = record.name;
    byId("category").value = record.category;
    byId("deadlineDate").value = record.date;
    byId("notificationDays").value = record.days;
    byId("memo").value = record.memo || "";
  }
  dialog.showModal();
  dialog.scrollTop = 0;
}
byId("openFormButton").onclick = () => openForm();
byId("closeFormButton").onclick = byId("cancelButton").onclick = () => dialog.close();
byId("itemName").oninput = e => e.target.setCustomValidity("");
form.onsubmit = event => {
  event.preventDefault();
  const name = byId("itemName").value.trim();
  if (!name) {
    byId("itemName").setCustomValidity("名前を入力してください");
    form.reportValidity();
    return;
  }
  const item = { id: editing ?? crypto.randomUUID(), name,
    category: byId("category").value, date: byId("deadlineDate").value,
    days: Number(byId("notificationDays").value), memo: byId("memo").value.trim() };
  if (!editing) filter.value = "all";
  save(editing ? records.map(r => r.id === editing ? item : r) : [...records,item], dialog);
};
byId("cancelDeleteButton").onclick = () => removeDialog.close();
byId("confirmDeleteButton").onclick = () => save(records.filter(r => r.id !== removing), removeDialog);
function element(tag, cls, text = "") {
  const node = document.createElement(tag);
  node.className = cls;
  node.textContent = text;
  return node;
}
function updateTowerLight(items) {
  const light = byId("dkLight");
  if (!light) return;
  const todayCount = items.filter(r=>r.left===0).length;
  const nearCount = items.filter(r=>r.left>0 && r.left<=r.days).length;
  const mode = todayCount ? "today" : nearCount ? "near" : "off";
  light.dataset.mode = nearCount ? "near" : "off";
  light.style.color = "#ffba31";
  const status = byId("dkStatus");
  if (!status) return;
  status.hidden = mode==="off";
  status.style.color = "#ffe0a3";
  status.textContent = [
    todayCount && "今日が期限 "+todayCount+"件",
    nearCount && "期限間近 "+nearCount+"件"
  ].filter(Boolean).join(" · ");
}
function render() {
  const now = new Date();
  // 端末の今日の日付をUTCの午前0時に揃え、夏時間の影響を避ける
  const today = Date.UTC(now.getFullYear(),now.getMonth(),now.getDate());
  const sorted = records.map(r => ({...r, left:(Date.parse(r.date)-today)/86400000}))
    .sort((a,b) => a.left-b.left);
  updateTowerLight(sorted);
  const near = sorted.filter(r => r.left >= 0).slice(0,3);
  const shown = sorted.filter(r => filter.value === "all" || filter.value === r.category);
  const priority = byId("priorityList"), all = byId("allDeadlineList");
  priority.replaceChildren();
  all.replaceChildren();
  byId("emptyPriority").hidden = !!near.length;
  byId("emptyPriority").textContent = records.length ? "今後の期限はありません。期限切れの項目は下の一覧で確認できます。" : "最初の期限を登録してみましょう。";
  byId("emptyAllDeadlines").hidden = !!shown.length;
  byId("deadlineCount").textContent = shown.length + "件";
  for (const r of sorted) {
    const n = r.left;
    const state = n < 0 ? "is-expired" : n === 0 ? "is-today" : n <= r.days ? "is-near" : "";
    const remaining = n < 0 ? "期限切れ（" + -n + "日経過）" : n === 0 ? "今日が期限" : "あと" + n + "日";
    const date = r.date.replaceAll("-", "/");
    const category = categories.get(r.category);
    if (near.includes(r)) {
      const card = element("article","deadline-card "+state);
      const count = element("p","remaining-days");
      count.append(element("strong","",remaining));
      card.append(element("p","card-category",category),element("h3","card-title",r.name),count,element("p","deadline-row-date",date));
      priority.append(card);
    }
    if (!shown.includes(r)) continue;
    const row = element("article","deadline-row "+state);
    const info = element("div","");
    info.append(element("h3","deadline-row-title",r.name),element("p","deadline-row-category",category));
    if (r.memo) info.append(element("p","memo",r.memo));
    const actions = element("div","row-buttons");
    const edit = element("button","edit-button","編集");
    const remove = element("button","row-delete-button","削除");
    edit.onclick = () => openForm(r);
    remove.onclick = () => {
      removing = r.id;
      byId("deleteTargetName").textContent = r.name;
      removeDialog.showModal();
    };
    actions.append(edit,remove);
    row.append(info,element("p","deadline-row-date",date),element("p","deadline-row-remaining",state === "is-near" ? "期限間近・"+remaining : remaining),actions);
    all.append(row);
  }
}
filter.onchange = render;
load();
function refreshAtMidnight() {
  const next = new Date();
  next.setHours(24,0,0,0);
  setTimeout(() => { render(); refreshAtMidnight(); }, Math.max(100,next-Date.now()));
}
refreshAtMidnight();
window.addEventListener("pageshow", render);

// 星空の演出。期限データとは独立して動作する。
(() => {
  const tower = document.querySelector(".clock-tower-section");
  if (!tower || !tower.appendChild || !window.ResizeObserver) return;
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden","true");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none";
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  tower.appendChild(canvas);
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const random = (a,b) => a + Math.random()*(b-a);
  const tau = Math.PI*2;
  let width, height, stars, lights, visible=false, frame=0, previous=0, time=0;
  let meteor=null, next=3;

  function resize(){
    width = tower.clientWidth;
    height = tower.clientHeight;
    const scale = Math.min(devicePixelRatio || 1,2);
    canvas.width = Math.round(width*scale);
    canvas.height = Math.round(height*scale);
    ctx.setTransform(scale,0,0,scale,0,0);
    const spread = Math.min(width*.44,height*.69);
    stars = Array.from({length: Math.min(88,Math.round(width/14))},(_,i)=>{
      const side = i%2 ? 1 : -1;
      const y = random(.035,.65);
      return {
        x:width/2 + side*random(height*(.055+y*.16),spread),
        y:height*y, radius:random(.55,1.45), speed:random(.75,1.85), phase:random(0,tau)
      };
    }).filter(s=> s.y > (width<761 ? 155 : 180) || (s.x>width*.36 && s.x<width*.81));
    lights = Array.from({length:width<761 ? 14 : 29},(_,i)=>({
      x:width/2+(i%2?1:-1)*random(height*.13,Math.min(width*.46,height*.49)),
      phase:Math.random(), speed:random(.045,.095), radius:random(.75,1.85)
    }));
    meteor=null;
  }

  function glow(x,y,r,color,alpha){
    ctx.globalAlpha=alpha;
    ctx.fillStyle=color;
    ctx.beginPath();
    ctx.arc(x,y,r,0,tau);
    ctx.fill();
    ctx.globalAlpha=alpha*.14;
    ctx.beginPath();
    ctx.arc(x,y,r*2.9,0,tau);
    ctx.fill();
  }
  function draw(now){
    frame=requestAnimationFrame(draw);
    if(now-previous<32) return;
    time+=Math.min(.08,(now-previous)/1000);
    previous=now;
    ctx.clearRect(0,0,width,height);
    for(const s of stars){
      const k=(1+Math.cos(time*s.speed+s.phase))/2;
      glow(s.x,s.y,s.radius*(.6+.45*k),"#e0f5ff",.1+.85*k*k);
    }
    for(const p of lights){
      const u=(time*p.speed+p.phase)%1;
      const x=p.x+Math.sin(u*tau+p.phase*9)*13;
      glow(x,height*(.96-u*.53),p.radius,"#ffdb8b",Math.sin(Math.PI*u)*.79);
    }
    if(time>=next && !meteor){
      meteor={start:time,x:width/2+Math.min(width*.47,height*.65),y:width<761?165:height*random(.06,.17)};
    }
    if(meteor){
      const u=(time-meteor.start)/1.25;
      if(u>=1){
        meteor=null;
        next=time+random(9,20);
      } else {
        const distance=Math.min(width*.33,height*.49);
        const x=meteor.x-u*distance, y=meteor.y+u*distance*.54;
        const tail=Math.min(105,distance*.42,u*distance);
        const fade=Math.sin(Math.PI*u);
        if(tail>0){
          const gradient=ctx.createLinearGradient(x,y,x+tail,y-tail*.54);
          gradient.addColorStop(0,"#f7fcff");
          gradient.addColorStop(1,"rgba(149,210,255,0)");
          ctx.globalAlpha=fade*.87;
          ctx.strokeStyle=gradient;
          ctx.lineWidth=1.35;
          ctx.beginPath();
          ctx.moveTo(x,y);
          ctx.lineTo(x+tail,y-tail*.54);
          ctx.stroke();
          glow(x,y,1.65,"#ffffff",fade);
        }
      }
    }
    ctx.globalAlpha=1;
  }
  function sync(){
    cancelAnimationFrame(frame);
    if(motion.matches || document.hidden || !visible || (tower.dataset?.sky && tower.dataset.sky !== "night")){
      ctx.clearRect(0,0,width,height);
      return;
    }
    previous=performance.now();
    frame=requestAnimationFrame(draw);
  }
  resize();
  new ResizeObserver(resize).observe(tower);
  new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    sync();
  }).observe(tower);
  document.addEventListener("visibilitychange",sync);
  motion.addEventListener("change",sync);
  tower.addEventListener?.("skychange",sync);
})();

// 時計塔の現地時刻。背景と同じ高さ・中央基準で文字盤を配置する。
(() => {
  const tower = document.querySelector(".clock-tower-section");
  if (!tower?.appendChild || !document.createElementNS) return;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 1672 941");
  svg.setAttribute("role", "img");
  svg.style.cssText = "position:absolute;top:0;left:50%;transform:translateX(-50%);height:100%;width:auto;max-width:none;pointer-events:none";
  tower.style.overflow = "hidden";
  const numbers = ["XII","I","II","III","IV","V","VI","VII","VIII","IX","X","XI"];
  svg.innerHTML = `
    <defs>
      <radialGradient id="dkIvory">
        <stop stop-color="#fffcdf"/>
        <stop offset=".8" stop-color="#fff3cc"/>
        <stop offset="1" stop-color="#edc68e"/>
      </radialGradient>
    </defs>
    <defs>
      <radialGradient id="dkSpark">
        <stop stop-color="#fff9d2"/>
        <stop offset=".28" stop-color="#ffcb61" stop-opacity=".88"/>
        <stop offset="1" stop-color="#ffbc47" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="dkAura">
        <stop stop-color="currentColor" stop-opacity=".95"/>
        <stop offset=".43" stop-color="currentColor" stop-opacity=".59"/>
        <stop offset="1" stop-color="currentColor" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <style>
      #dkLight {opacity:0}
      #dkLight[data-mode="near"] {opacity:.84}
      @media (prefers-reduced-motion:no-preference){
        #dkLight[data-mode="near"] {animation:dkBreathe 5s ease-in-out infinite}
      }
      @keyframes dkBreathe {0%,100%{opacity:.56}50%{opacity:1}}
    </style>
    <g id="dkLight" fill="url(#dkAura)" aria-hidden="true">
      <circle cx="855" cy="57" r="28"/>
      <ellipse cx="814" cy="373" rx="94" ry="104"/>
      <ellipse cx="829" cy="521" rx="77" ry="139" opacity=".78"/>
      <ellipse cx="829" cy="707" rx="94" ry="159" opacity=".56"/>
    </g>
    <g transform="matrix(.292 -0.094 0 .346 813.6 373.1)">
      <circle r="100" fill="url(#dkIvory)" stroke="#bb834c" stroke-width="3"/>
      <circle r="65" fill="none" stroke="#d9ad6f" stroke-width="1.5"/>
      ${numbers.map((n,i)=>`<g transform="rotate(${i*30})">
        <path d="M0 -97 V-91" stroke="#84522c" stroke-width="3"/>
        <text y="-70" text-anchor="middle" font-family="Georgia,serif" font-size="21" fill="#885329">${n}</text></g>`).join("")}
      <path class="hours" fill="#492719" d="M0 -59 L8 -41 L5 -28 L5 8 H-5 V-28 L-8 -41 Z"/>
      <path class="minutes" fill="#60321c" d="M0 -88 L5 -65 L3.5 13 H-3.5 L-5 -65 Z"/>
      <path class="seconds" stroke="#ad4421" stroke-width="2.8" d="M0 20 V-87"/>
      <circle r="8" fill="#5c311d"/><circle r="3.5" fill="#edbb6c"/>
    </g>`;
  tower.appendChild(svg);
  const hands = ["hours","minutes","seconds"].map(name=>svg.querySelector("."+name));
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let timer;
  function tick(){
    clearTimeout(timer);
    if(document.hidden) return;
    const now = new Date();
    const seconds = reduced.matches ? 0 : now.getSeconds();
    const minutes = now.getMinutes() + seconds/60;
    const hours = now.getHours()%12 + minutes/60;
    hands[2].style.display = reduced.matches ? "none" : "";
    [hours*30, minutes*6, seconds*6].forEach((angle,i)=>{
      hands[i].setAttribute("transform", "rotate("+angle+")");
    });
    svg.setAttribute("aria-label","現在時刻 "+now.getHours()+"時"+now.getMinutes()+"分");
    const interval = reduced.matches ? 60000 : 1000;
    timer = setTimeout(tick,interval-now.getTime()%interval);
  }
  document.addEventListener("visibilitychange",tick);
  window.addEventListener("pageshow",tick);
  reduced.addEventListener("change",tick);
  tick();
})();
// 時間帯と空の色。背景画像と同じ座標系で描画する。
(() => {
  const tower = document.querySelector(".clock-tower-section");
  if (!tower?.prepend || !document.createElementNS) return;
  function phase(h) {
    return h<5 ? "night" : h<10 ? "morning" : h<16 ? "day" : h<19 ? "evening" : "night";
  }
  const names = {morning:"朝",day:"昼",evening:"夕方",night:"夜"};
  const sky = document.createElement("canvas");
  sky.setAttribute("aria-hidden","true");
  sky.style.cssText="position:absolute;top:0;left:50%;transform:translateX(-50%);height:100%;width:auto;max-width:none;pointer-events:none;opacity:0";
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) sky.style.transition="opacity .65s";
  tower.prepend(sky);
  const ctx = sky.getContext("2d");
  const picker = document.createElement("select");
  picker.setAttribute("aria-label","背景の時間帯をプレビュー");
  picker.style.cssText="position:absolute;bottom:16px;right:5%;z-index:3;padding:9px 12px;border-radius:24px;background:#071929cc;color:#fff5db;border:1px solid #ffefcf70;font:inherit;font-size:16px;cursor:pointer;color-scheme:dark";
  picker.add(new Option("自動","auto"));
  for(const [value,label] of Object.entries(names)) picker.add(new Option(label,value));
  picker.value="auto";
  tower.appendChild(picker);
  const palettes = {
    morning:[[87,148,201],[255,201,164],[255,245,208],.68,.61],
    day:[[28,132,215],[173,231,255],[255,255,242],.68,.22],
    evening:[[65,47,121],[255,129,71],[255,204,103],.29,.69]
  };
  const img = new Image();
  let ready=false, last="";
  const clamp = x=>Math.min(1,Math.max(0,x));
  function paint(mode){
    const [top,horizon,sun,sx,sy]=palettes[mode];
    const w=sky.width,h=sky.height;
    ctx.drawImage(img,0,0);
    const frame=ctx.getImageData(0,0,w,h), data=frame.data;
    for(let y=0;y<h;y++){
      const v=y/h, t=clamp(v*1.25);
      const base=top.map((c,i)=>c+(horizon[i]-c)*t);
      for(let x=0;x<w;x++){
        const j=(y*w+x)*4, r=data[j],g=data[j+1],b=data[j+2];
        const d=Math.hypot((x/w-sx)*w/h,v-sy);
        const glow=Math.min(1,Math.exp(-d*5)*.88+clamp((.035-d)*250));
        const air=clamp((b-r-6)/36)*clamp((b-24)/43)*clamp((.97-v)*5);
        const clouds=clamp((r-48)/145)*.54;
        for(let k=0;k<3;k++){
          const light=base[k]+(sun[k]-base[k])*glow;
          const color=light+(255-light)*clouds;
          const original=data[j+k];
          const stone=mode==="evening" ? original*[1.28,.93,.82][k]+6 :
            original*(mode==="day"?1.25:1.14)+Math.min(1,original/44)*(mode==="day"?31:23);
          data[j+k]=stone+(color-stone)*air;
        }
      }
    }
    ctx.putImageData(frame,0,0);
    const shade=ctx.createRadialGradient(160,90,0,160,90,640);
    shade.addColorStop(0,"#031329bc");shade.addColorStop(1,"transparent");
    ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
  }
  function refresh(){
    const now=phase(new Date().getHours());
    picker.options[0].text="自動・"+names[now];
    const mode=picker.value==="auto"?now:picker.value;
    if(!ready || last===mode) return;
    if(mode!=="night") {
      try { paint(mode); } catch {
        const [a,b]=palettes[mode];
        sky.style.background="linear-gradient(rgb("+a+"),rgb("+b+"))";
        sky.style.mixBlendMode="screen";
        sky.style.filter="brightness(.55)";
      }
    }
    sky.style.opacity=mode==="night"?"0":"1";
    last=mode;
    tower.dataset.sky=mode;
    tower.dispatchEvent(new Event("skychange"));
  }
  img.onload=()=>{
    sky.width=img.naturalWidth;sky.height=img.naturalHeight;
    ready=true;refresh();
  };
  img.src="due-keeper-background.webp";
  picker.onchange=refresh;
  window.addEventListener("pageshow",refresh);
  document.addEventListener("visibilitychange",refresh);
  setInterval(refresh,15000);
  refresh();
})();

// 発光の意味を文字でも表示
(() => {
  const tower = document.querySelector(".clock-tower-section");
  if (!tower?.appendChild || !document.getElementById?.("dkLight")) return;
  const status = document.createElement("span");
  status.id="dkStatus";
  status.setAttribute("role","status");
  status.style.cssText="position:absolute;bottom:16px;left:5%;z-index:3;max-width:calc(90% - 132px);background:#061525e6;border:1px solid currentColor;border-radius:18px;padding:8px 12px;font:500 clamp(12px,1.1vw,15px)/1.5 sans-serif;pointer-events:none";
  tower.appendChild(status);
  render();
  document.addEventListener("visibilitychange",()=>{if(!document.hidden) render()});
})();
