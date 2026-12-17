import{Ct as e,F as t,H as n,K as r,St as i,U as a,V as o,_t as s,bt as c,ft as l,gt as u,ht as d,i as f,l as p,mt as m,p as h,pt as g,q as _,vt as v,xt as y,yt as b}from"./ui-B8N01sZM.js";import"./ranking-Bjp7sA3F.js";import"./taste-CpQZn4UL.js";import"./pairtaste-Cvou0Y3Y.js";import"./supabase-B2U4xGQp.js";var x=[{key:`food`,emoji:`🍜`,label:`美食`,target:30,style:`🍜 吃貨型`,tip:`打卡一家想吃很久的店`},{key:`cafe`,emoji:`☕`,label:`咖啡甜點`,target:15,style:`☕ 甜點控`,tip:`去一家咖啡廳或甜點店`},{key:`shop`,emoji:`🛍️`,label:`逛街`,target:15,style:`🛍️ 逛街型`,tip:`逛一條老街或市集`},{key:`walk`,emoji:`🚶`,label:`城市散步`,target:15,style:`🚶 散步派`,tip:`走一段城市散步路線`},{key:`museum`,emoji:`🏛️`,label:`展覽文化`,target:15,style:`🏛️ 文青型`,tip:`看一場展覽或逛一間博物館`},{key:`diy`,emoji:`🎨`,label:`體驗玩樂`,target:15,style:`🎨 玩樂派`,tip:`玩一個手作或體驗`},{key:`scenery`,emoji:`⛰️`,label:`山海風景`,target:20,style:`⛰️ 山海派`,tip:`走一條步道或去看海`},{key:`county`,emoji:`🗺️`,label:`縣市足跡`,target:g.length,style:`🗺️ 跑遍型`,tip:`點亮一個新縣市`},{key:`island`,emoji:`🏝️`,label:`離島`,target:6,style:`🏝️ 跳島型`,tip:`排一趟離島`},{key:`achievement`,emoji:`🏆`,label:`成就挑戰`,target:`all`,style:`🏆 挑戰型`,tip:`解鎖一個成就`}],ee=[`澎湖縣`,`金門縣`,`連江縣`,`小琉球`,`綠島`,`蘭嶼`],S={place:1,county:3,island:5,achievement:2},C=[{min:0,title:`🌱 剛出發的兩個人`},{min:10,title:`🎒 週末小旅人`},{min:30,title:`🚃 城市探險隊`},{min:60,title:`🗺️ 台灣探索家`},{min:100,title:`🏮 寶島達人`},{min:160,title:`👑 環島傳說`},{min:250,title:`🏯 台灣旅行神`}],w=7,T=.5,E=(e,t)=>t>0?Math.min(1,Math.sqrt(Math.max(0,e)/t)):0;function te(e){let t=0;return C.forEach((n,r)=>{e>=n.min&&(t=r)}),{level:t+1,title:C[t].title,min:C[t].min}}function ne(e){let t=new Set(e.lit),n=new Map;e.doneCategories.filter(e=>!!e).forEach(e=>n.set(e,(n.get(e)??0)+1));let r=e.doneCategories.length,i=g.filter(e=>t.has(e)).length,a=ee.filter(e=>t.has(e)).length,o=Math.max(0,Math.min(e.achievementsUnlocked,e.achievementsTotal)),s=e=>e===`county`?i:e===`island`?a:e===`achievement`?o:n.get(e)??0,c=x.map(t=>{let n=s(t.key),r=t.target===`all`?e.achievementsTotal:t.target;return{...t,count:n,full:r,value:E(n,r)}}),l=r*S.place+i*S.county+a*S.island+o*S.achievement,u=te(l),d=C[u.level],f=d?{level:u.level+1,title:d.title,need:d.min-l}:null,p=d?(l-u.min)/(d.min-u.min):1,m=[...c].sort((e,t)=>t.value-e.value),h=m[0].value?c.filter(e=>e.value>=T).length>=w?`🌈 全能型`:m[0].style:null,_=c.filter(e=>e.key!==`island`&&e.value<1),v=(_.length?_:c).reduce((e,t)=>t.value<e.value?t:e);return{axes:c,points:l,level:u.level,title:u.title,next:f,levelProgress:p,style:h,weakest:v,places:r}}var D=e=>`${e.count}／${e.full}`,O=e=>Math.round(e.value*100);function k(e){let t=`${e.weakest.emoji} ${e.weakest.tip}`;return e.next?`再 ${e.next.need} 點升 Lv${e.next.level}「${e.next.title}」。最快補強：${t}`:`已經是最高等級了。還能補強：${t}`}var re=`去過一個地點 +${S.place}、點亮一個縣市 +${S.county}、一個離島 +${S.island}、解鎖一個成就 +${S.achievement}`;function A(e,t,n,r,i){let a=-Math.PI/2+2*Math.PI*e/t;return[r+n*Math.cos(a),i+n*Math.sin(a)]}var j=.04,M=(e,t,n,r)=>e.map((i,a)=>A(a,e.length,t*Math.max(j,i),n,r).map(e=>e.toFixed(1)).join(`,`)).join(` `);function ie(e){let t=e.axes.length,n=[.25,.5,.75,1].map(e=>`<polygon class="adv-explore-ring" points="${M(Array(t).fill(e),108,170,170)}"/>`).join(``),r=e.axes.map((e,n)=>{let[r,i]=A(n,t,108,170,170);return`<line class="adv-explore-ring" x1="170" y1="170" x2="${r.toFixed(1)}" y2="${i.toFixed(1)}"/>`}).join(``),i=e.axes.map((e,n)=>{let[r,i]=A(n,t,138,170,170);return`<text class="adv-explore-label" x="${r.toFixed(1)}" y="${i.toFixed(1)}"><tspan x="${r.toFixed(1)}" dy="-0.2em">${e.emoji}</tspan><tspan x="${r.toFixed(1)}" dy="1.15em">${f(e.label)}</tspan></text>`}).join(``),a=e.axes.map((e,n)=>{let[r,i]=A(n,t,108*Math.max(j,e.value),170,170);return`<circle class="adv-explore-dot" cx="${r.toFixed(1)}" cy="${i.toFixed(1)}" r="3.5"><title>${f(e.label)} ${D(e)}（${O(e)}%）</title></circle>`}).join(``);return`<svg class="adv-explore-radar" viewBox="0 0 340 340" role="img" aria-label="10 類探索度雷達圖">
    ${n}${r}
    <polygon class="adv-explore-shape" points="${M(e.axes.map(e=>e.value),108,170,170)}"/>
    ${a}${i}
  </svg>`}function ae(e,n,r={}){let i=ne(n),a=(e.querySelector(`details.adv-explore`)?.open??!1)||!!r.focus,o=i.axes.map(e=>`<li>
        <span class="adv-explore-row-name">${e.emoji} ${f(e.label)}</span>
        <span class="adv-explore-bar" aria-hidden="true"><span style="width:${O(e)}%"></span></span>
        <span class="adv-explore-row-count">${D(e)}</span>
      </li>`).join(``);return e.hidden=!1,e.innerHTML=`<details class="adv-explore" ${a?`open`:``}>
    <summary>
      <span class="adv-explore-lv">Lv${i.level}</span>
      <span class="adv-explore-title">${f(i.title)}</span>
      <span class="adv-explore-sub">${i.style?f(i.style):`還沒有足跡`} · ${i.points} 點</span>
      <span class="adv-explore-toggle" aria-hidden="true">📊</span>
    </summary>
    <div class="adv-explore-body">
      <div class="adv-ach-progress adv-explore-progress" title="這一級的進度"><span style="width:${Math.round(i.levelProgress*100)}%"></span></div>
      <p class="adv-explore-next">${f(k(i))}</p>
      <div class="adv-explore-grid">
        ${ie(i)}
        <ul class="adv-explore-rows">${o}</ul>
      </div>
      <p class="adv-explore-rule">點數：${f(re)}。探索度＝√(數量÷滿分)，前幾次就看得到形狀，越後面越難填滿。等級：${C.map((e,t)=>`Lv${t+1} ${e.min}`).join(`・`)} 點</p>
      <div class="adv-explore-actions">
        <button type="button" class="adv-card-btn adv-card-btn--primary" data-explore-share>🖼️ 存成分享圖</button>
      </div>
    </div>
  </details>`,e.querySelector(`[data-explore-share]`)?.addEventListener(`click`,()=>{U(i).catch(e=>{console.error(`探索等級卡產生失敗`,e),t(`圖片產生失敗，再試一次`)})}),r.focus&&requestAnimationFrame(()=>e.scrollIntoView({behavior:`smooth`,block:`start`})),i}var N=1080,P=1350,F=`"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif`,I={paper:`#FAF7F2`,ink:`#5C3D2E`,inkLight:`#8C6A55`,accent:`#C47B5A`,lantern:`#F0894B`,ring:`#E6DCCD`,gold:`#D4A853`,muted:`#B9A797`},L=`定康筆記 · 破關地圖`,R=(e,t)=>`${e} ${t}px ${F}`;function z(e,t,n){e.width=N,e.height=P;let r=e.getContext(`2d`);if(!r)throw Error(`瀏覽器不支援 canvas`);r.fillStyle=I.paper,r.fillRect(0,0,N,P),r.strokeStyle=`rgba(196, 123, 90, 0.5)`,r.lineWidth=3,r.strokeRect(28,28,N-56,P-56),r.strokeStyle=`rgba(196, 123, 90, 0.25)`,r.lineWidth=1,r.strokeRect(40,40,N-80,P-80),r.textAlign=`center`,r.textBaseline=`top`,r.fillStyle=I.inkLight,r.font=R(700,30),r.fillText(`📊 我們的探索等級`,N/2,90),r.fillStyle=I.ink,r.font=R(900,64),r.fillText(`Lv${t.level} ${t.title}`,N/2,140),r.fillStyle=I.accent,r.font=R(700,32),r.fillText(`${t.style?`風格：${t.style}`:`還沒有足跡`} · ${t.points} 點`,N/2,228);let i=N-480;r.fillStyle=I.ring,B(r,240,290,i,16,8),r.fill(),r.fillStyle=I.lantern,B(r,240,290,Math.max(16,i*t.levelProgress),16,8),r.fill(),r.fillStyle=I.inkLight,r.font=R(500,24),r.fillText(t.next?`再 ${t.next.need} 點升 Lv${t.next.level}「${t.next.title}」`:`已經是最高等級`,N/2,322);let a=N/2,o=t.axes.length,s=e=>{r.beginPath(),e.forEach((e,t)=>{let[n,i]=A(t,o,250*e,a,680);t?r.lineTo(n,i):r.moveTo(n,i)}),r.closePath()};r.strokeStyle=I.ring,r.lineWidth=2,[.25,.5,.75,1].forEach(e=>{s(Array(o).fill(e)),r.stroke()}),t.axes.forEach((e,t)=>{let[n,i]=A(t,o,250,a,680);r.beginPath(),r.moveTo(a,680),r.lineTo(n,i),r.stroke()}),s(t.axes.map(e=>Math.max(j,e.value))),r.fillStyle=`rgba(240, 137, 75, 0.35)`,r.fill(),r.strokeStyle=I.lantern,r.lineWidth=5,r.lineJoin=`round`,r.stroke(),t.axes.forEach((e,t)=>{let[n,i]=A(t,o,250*Math.max(j,e.value),a,680);r.beginPath(),r.arc(n,i,8,0,Math.PI*2),r.fillStyle=I.lantern,r.fill()}),r.textBaseline=`middle`,t.axes.forEach((e,t)=>{let[n,i]=A(t,o,322,a,680);r.fillStyle=I.ink,r.font=R(800,28),r.fillText(`${e.emoji} ${e.label}`,n,i-16),r.fillStyle=I.accent,r.font=R(700,24),r.fillText(`${e.count}／${e.full}`,n,i+18)}),r.textBaseline=`top`,r.fillStyle=I.inkLight,r.font=R(600,26),V(r,`🧭 最快補強：${t.weakest.emoji} ${t.weakest.tip}`,N-220).slice(0,2).forEach((e,t)=>r.fillText(e,N/2,1090+t*36)),r.strokeStyle=`rgba(212, 168, 83, 0.7)`,r.lineWidth=2,r.beginPath(),r.moveTo(N/2-80,1180),r.lineTo(N/2+80,1180),r.stroke(),r.textBaseline=`alphabetic`,r.font=R(500,22),r.fillStyle=I.muted,r.textAlign=`left`,r.fillText(`${n} · 去過 ${t.places} 個地點`,72,P-70),r.textAlign=`right`,r.fillStyle=I.inkLight,r.font=R(800,22),r.fillText(L,N-72,P-70)}function B(e,t,n,r,i,a){e.beginPath(),e.moveTo(t+a,n),e.arcTo(t+r,n,t+r,n+i,a),e.arcTo(t+r,n+i,t,n+i,a),e.arcTo(t,n+i,t,n,a),e.arcTo(t,n,t+r,n,a),e.closePath()}function V(e,t,n){let r=[],i=``;for(let a of Array.from(t))i&&e.measureText(i+a).width>n?(r.push(i),i=a):i+=a;return i&&r.push(i),r}var H=()=>{let e=new Date;return`${e.getFullYear()}/${e.getMonth()+1}/${e.getDate()}`};async function U(e){await r();let n=document.createElement(`canvas`);z(n,e,H()),await _(n,`探索等級-Lv${e.level}.png`)===`downloaded`&&t(`分享圖下載好了`)}var W=e=>e.filter(e=>!!e).sort()[0]??null,G=(e,t)=>{let n=[...new Set(e)];return n.length>3?`${n.slice(0,3).join(`、`)} 等 ${n.length} ${t}`:n.join(`、`)};function K(e){let t=new Map,n=(e,n,r,i)=>{t.has(e)||t.set(e,[]),t.get(e)?.push({via:n,date:r||null,name:i})},r=new Map(e.places.map(e=>[e.id,e]));e.places.filter(e=>e.status===`done`).forEach(e=>v(e.area).forEach(t=>n(t,`place`,e.visit_date,e.name)));let a=new Map;e.trips.forEach(t=>{let r=i(t.date_text);a.set(t.slug,r),!(!t.area_prefix||!r||r>e.today)&&v(t.area_prefix).forEach(e=>n(e,`trip`,r,`${t.emoji||`✈️`} ${t.title}`))});let o=new Map(e.trips.map(e=>[e.slug,e]));e.ledger.filter(e=>e.kind===`expense`).forEach(e=>{let t=new Set;e.place_id!=null&&v(r.get(e.place_id)?.area).forEach(e=>t.add(e));let i=e.trip_slug?o.get(e.trip_slug):void 0,s=i?a.get(i.slug):null;i?.area_prefix&&(!s||e.spent_on>=s)&&v(i.area_prefix).forEach(e=>t.add(e)),t.forEach(t=>n(t,`ledger`,e.spent_on,e.note||`記帳`))}),e.achievements.forEach(e=>{let t=new Set;e.place_ids.forEach(e=>v(r.get(e)?.area).forEach(e=>t.add(e))),t.forEach(t=>n(t,`achievement`,e.date,`${e.emoji||`🏆`} ${e.title}`))});let s=new Map;e.stamps.forEach(e=>{let t=c(e.county);s.set(t,e),n(t,`stamp`,e.stamped_on,e.stamped_by||``)}),d.forEach(e=>{let r=t.get(e.key);r?.length&&n(e.parent,`badge`,W(r.map(e=>e.date)),`${e.stamp} ${e.key}`)});let l=new Map;return[...g,...d.map(e=>e.key)].forEach(e=>{let n=t.get(e)??[],r=s.get(e)??null,i=e=>n.filter(t=>t.via===e),a=[],o=i(`place`);o.length&&a.push({via:`place`,date:W(o.map(e=>e.date)),text:`🏁 去過 ${G(o.map(e=>e.name),`個地點`)}`}),i(`trip`).forEach(e=>a.push({via:`trip`,date:e.date,text:`${e.name}（旅行出發）`}));let c=i(`ledger`);c.length&&a.push({via:`ledger`,date:W(c.map(e=>e.date)),text:`💰 在這裡記過 ${c.length} 筆帳`}),i(`achievement`).forEach(e=>a.push({via:`achievement`,date:e.date,text:`${e.name}（成就解鎖）`})),i(`badge`).forEach(e=>a.push({via:`badge`,date:e.date,text:`${e.name} 的章`})),r&&a.push({via:`stamp`,date:r.stamped_on,text:`🏮 手動蓋章${r.stamped_by?` · ${r.stamped_by}`:``}${r.note?`：${r.note}`:``}`}),a.sort((e,t)=>(e.date||`9999`).localeCompare(t.date||`9999`)),l.set(e,{key:e,evidence:a,first:W(a.map(e=>e.date)),stamp:r})}),l}var q=e=>!!e&&e.evidence.length>0;function J(e){return g.filter(t=>q(e.get(t))).length}function oe(e){return new Set([...e.values()].filter(q).map(e=>e.key))}function Y(e,t,n=3){let r=new Map(e.places.map(e=>[e.id,e]));return y(e.guides.map(e=>({id:e.id,trip_key:e.trip_key,seasons:e.seasons,areas:e.stops.map(e=>e.place_id==null?null:r.get(e.place_id)?.area)})),new Set(g.filter(e=>q(t.get(e)))),e.today).slice(0,n).map(e=>({key:e.key,guides:e.units,guideIds:e.list.map(e=>e.id),km:e.km,window:e.window,score:e.score,why:e.why}))}var X=e=>l[e]?.short??e,Z=e=>l[e]?.stamp??d.find(t=>t.key===e)?.stamp??`🏮`,Q=e=>l[e]?.motif??d.find(t=>t.key===e)?.motif??``;function se(e){let t=n.map(e=>`<g class="adv-cmap-inset adv-light-inset" data-light-key="${e.name}">
      <rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" rx="8" />
      <text x="${e.x+6}" y="${e.y+e.h-6}">${e.name===`連江縣`?`馬祖`:`金門`}</text>
    </g>`).join(``),r=o.map(t=>{let n=q(e.get(t.name));return`<path class="adv-light-county ${n?`is-lit`:``}" d="${t.d}" data-light-key="${t.name}" role="button" tabindex="0"
      aria-label="${X(t.name)}${n?` 已點亮`:` 還沒點亮`}"><title>${X(t.name)}${n?` 🏮`:``}</title></path>`}).join(``),i=new Set;return`<svg class="adv-cmap-svg adv-light-svg" viewBox="${a}" role="group" aria-label="點亮台灣地圖">${t}${r}${o.filter(t=>q(e.get(t.name))&&!i.has(t.name)&&i.add(t.name)).map(e=>`<text class="adv-light-lantern" x="${e.x}" y="${e.y}" aria-hidden="true">🏮</text>`).join(``)}</svg>`}function $(e,t,n=``){let r=q(t);return`<button type="button" class="adv-light-tile ${r?`is-lit`:``} ${n}" data-light-key="${f(e)}" aria-label="${f(X(e))}${r?` 已點亮`:` 還沒點亮`}">
    <span class="adv-light-stamp" aria-hidden="true">${r?Z(e):`・`}</span>
    <span class="adv-light-tile-name">${f(X(e))}</span>
    <span class="adv-light-tile-date">${r?f(t?.first?t.first.slice(0,7).replace(`-`,`/`):`🏮`):`未點亮`}</span>
  </button>`}function ce(t,n){return`<div class="adv-light-next">
    <div class="adv-light-next-head">
      <span class="adv-light-next-rank" aria-hidden="true">${n}</span>
      <span class="adv-light-next-stamp" aria-hidden="true">${Z(t.key)}</span>
      <b>${f(X(t.key))}</b>
      <span class="adv-light-next-when">${f(e(t.window))}</span>
    </div>
    <ul class="adv-light-why">${t.why.map(e=>`<li>${f(e)}</li>`).join(``)}</ul>
    <div class="adv-card-actions">
      ${t.guides?`<button type="button" class="adv-card-btn adv-card-btn--primary" data-light-guides="${f(t.key)}">📚 看這裡的懶人包</button>`:``}
      <button type="button" class="adv-card-btn adv-card-btn--ghost" data-light-key="${f(t.key)}">🏮 看集章卡</button>
    </div>
  </div>`}function le(e,t,n){let r=K(t),i=J(r),a=Y(t,r),o=r.get(m);e.innerHTML=`
    <div class="adv-light">
      <div class="adv-ach-rank">
        <span class="adv-ach-rank-title">🏮 已點亮 ${i}／22</span>
        <span class="adv-ach-rank-count">離島徽章 ${d.filter(e=>q(r.get(e.key))).length}／${d.length}</span>
      </div>
      <div class="adv-ach-progress adv-light-progress"><span style="width:${i/22*100}%"></span></div>
      <div class="adv-cmap adv-light-map">
        ${se(r)}
        <div class="adv-cmap-side">
          <p class="adv-cmap-hint">點縣市看集章卡。去過的地點、出發過的旅行、在當地記的帳、解鎖的成就都會自動點亮，也可以手動蓋章</p>
          ${q(o)?``:`<p class="adv-cmap-hint">🏠 ${m}是我們的主場，<button type="button" class="adv-cmap-clear" data-light-key="${m}">直接蓋章</button></p>`}
        </div>
      </div>
      <div class="adv-ach-subhead">🏝️ 離島徽章</div>
      <div class="adv-light-badges">
        ${[`澎湖縣`,`金門縣`,`連江縣`].map(e=>$(e,r.get(e),`is-island`)).join(``)}
        ${d.map(e=>$(e.key,r.get(e.key),`is-island is-extra`)).join(``)}
      </div>
      <div class="adv-ach-subhead">🧩 下一塊拼圖</div>
      ${a.length?`<div class="adv-light-nexts">${a.map((e,t)=>ce(e,t+1)).join(``)}</div>
           ${a.some(e=>!e.window.official)?`<p class="adv-light-note">當天來回、兩天一夜配最近的週末；要排三天的才配國定連假（人事行政總處 116 年辦公日曆表）</p>`:``}`:`<p class="adv-empty">22 縣市全部點亮了 🎉</p>`}
      <div class="adv-ach-subhead">📮 集章冊 <span class="adv-ach-subhead-count">${i}</span></div>
      <div class="adv-light-grid">${g.map(e=>$(e,r.get(e))).join(``)}</div>
    </div>`;let s=e=>de(e,r.get(e),t.today,n);e.querySelectorAll(`[data-light-key]`).forEach(e=>{let t=e.dataset.lightKey;e.addEventListener(`click`,()=>s(t)),e.addEventListener(`keydown`,n=>{let r=n.key;e.tagName.toLowerCase()===`button`||r!==`Enter`&&r!==` `||(n.preventDefault(),s(t))})}),e.querySelectorAll(`[data-light-guides]`).forEach(e=>{e.addEventListener(`click`,()=>n.onShowGuides(e.dataset.lightGuides))})}var ue={place:`去過的地點`,trip:`旅行`,ledger:`記帳`,achievement:`成就`,stamp:`手動蓋章`,badge:`離島徽章`};function de(e,t,n,r){let i=q(t),a=d.find(t=>t.key===e),o=l[e],s=t?.evidence??[],{root:c,close:u}=h(`
    <div class="adv-light-card ${i?`is-lit`:``}">
      <div class="adv-light-card-stamp" aria-hidden="true">
        <span class="adv-light-card-emoji">${Z(e)}</span>
        <span class="adv-light-card-motif">${f(Q(e))}</span>
      </div>
      <h3>${f(X(e))}${o?.short?`<small>（${f(e)}）</small>`:``}${a?`<small>（${f(a.parent)}）</small>`:``}</h3>
      <p class="adv-light-card-first">${i?`🏮 ${t?.first?`${f(t.first)} 第一次點亮`:`已點亮（日期不詳）`}`:`還沒點亮`}</p>
      ${s.length?`<ul class="adv-light-evidence">${s.map(e=>`<li><span class="adv-light-via">${ue[e.via]}</span>${f(e.text)}${e.date?`<small> · ${f(e.date)}</small>`:``}</li>`).join(``)}</ul>`:`<p class="adv-light-card-hint">${f(o?.transport??a?.transport??``)}</p>`}
      <div class="adv-light-stamp-form" hidden>
        <label for="adv-light-date">哪天去的</label>
        <input type="date" id="adv-light-date" value="${f(t?.stamp?.stamped_on??n)}" max="${f(n)}" />
        <label for="adv-light-note">一句話記錄（可不填）</label>
        <textarea id="adv-light-note" maxlength="200" placeholder="例如：第一次一起吃到的那家">${f(t?.stamp?.note??``)}</textarea>
      </div>
      <div class="adv-modal-actions">
        <button class="adv-modal-btn adv-modal-btn--ghost" data-light-act="close">關閉</button>
        ${t?.stamp?`<button class="adv-modal-btn adv-modal-btn--ghost" data-light-act="unstamp">撤銷手動章</button>`:``}
        <button class="adv-modal-btn adv-modal-btn--primary" data-light-act="stamp">${t?.stamp?`✏️ 改章`:`🏮 蓋章`}</button>
      </div>
    </div>`),m=c.querySelector(`.adv-light-stamp-form`),g=c.querySelector(`[data-light-act="stamp"]`);c.querySelector(`[data-light-act="close"]`)?.addEventListener(`click`,u),g?.addEventListener(`click`,async()=>{if(m?.hidden){m.hidden=!1,g.textContent=`✅ 確定蓋章`;return}let t=c.querySelector(`#adv-light-date`)?.value||n,i=c.querySelector(`#adv-light-note`)?.value.trim()||``;t>n||(g.disabled=!0,await r.onStamp(e,t,i)?u():g.disabled=!1)}),c.querySelector(`[data-light-act="unstamp"]`)?.addEventListener(`click`,async()=>{let t=s.filter(e=>e.via!==`stamp`).length;await p(`撤銷「${f(X(e))}」的手動章？${t?`其他證據點亮的部分不受影響。`:`沒有其他證據，撤銷後會變回未點亮。`}`)&&await r.onUnstamp(e)&&u()})}export{l as COUNTY_INFO,g as COUNTY_KEYS,m as HOME_COUNTY,d as ISLAND_BADGES,u as badgeOf,K as computeLights,s as countyKeyOf,q as isLit,J as litCount,oe as litKeys,b as nextWindow,c as normArea,ae as renderExplore,le as renderLightUp,Y as suggestNext,i as tripStartDate,e as windowText};