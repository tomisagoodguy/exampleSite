import{Ct as e,Dt as t,Et as n,G as r,K as i,Ot as a,St as o,Tt as s,X as c,Z as l,_t as u,a as d,bt as f,f as p,g as m,q as h,vt as g,wt as _,xt as v,yt as y,z as b}from"./ui-CJrr42iN.js";import"./ranking-LSi1MEC3.js";import"./taste-CcJ1mOl4.js";import"./pairtaste-Dmznf39P.js";import"./supabase-DMahUh6v.js";var ee=[{key:`food`,emoji:`🍜`,label:`美食`,target:30,style:`🍜 吃貨型`,tip:`打卡一家想吃很久的店`},{key:`cafe`,emoji:`☕`,label:`咖啡甜點`,target:15,style:`☕ 甜點控`,tip:`去一家咖啡廳或甜點店`},{key:`shop`,emoji:`🛍️`,label:`逛街`,target:15,style:`🛍️ 逛街型`,tip:`逛一條老街或市集`},{key:`walk`,emoji:`🚶`,label:`城市散步`,target:15,style:`🚶 散步派`,tip:`走一段城市散步路線`},{key:`museum`,emoji:`🏛️`,label:`展覽文化`,target:15,style:`🏛️ 文青型`,tip:`看一場展覽或逛一間博物館`},{key:`diy`,emoji:`🎨`,label:`體驗玩樂`,target:15,style:`🎨 玩樂派`,tip:`玩一個手作或體驗`},{key:`scenery`,emoji:`⛰️`,label:`山海風景`,target:20,style:`⛰️ 山海派`,tip:`走一條步道或去看海`},{key:`county`,emoji:`🗺️`,label:`縣市足跡`,target:g.length,style:`🗺️ 跑遍型`,tip:`點亮一個新縣市`},{key:`island`,emoji:`🏝️`,label:`離島`,target:6,style:`🏝️ 跳島型`,tip:`排一趟離島`},{key:`achievement`,emoji:`🏆`,label:`成就挑戰`,target:`all`,style:`🏆 挑戰型`,tip:`解鎖一個成就`}],te=[`澎湖縣`,`金門縣`,`連江縣`,`小琉球`,`綠島`,`蘭嶼`],x={place:1,county:3,island:5,achievement:2},S=[{min:0,title:`🌱 剛出發的兩個人`},{min:10,title:`🎒 週末小旅人`},{min:30,title:`🚃 城市探險隊`},{min:60,title:`🗺️ 台灣探索家`},{min:100,title:`🏮 寶島達人`},{min:160,title:`👑 環島傳說`},{min:250,title:`🏯 台灣旅行神`}],ne=7,C=.5,w=(e,t)=>t>0?Math.min(1,Math.sqrt(Math.max(0,e)/t)):0;function T(e){let t=0;return S.forEach((n,r)=>{e>=n.min&&(t=r)}),{level:t+1,title:S[t].title,min:S[t].min}}function re(e){let t=new Set(e.lit),n=new Map;e.doneCategories.filter(e=>!!e).forEach(e=>n.set(e,(n.get(e)??0)+1));let r=e.doneCategories.length,i=g.filter(e=>t.has(e)).length,a=te.filter(e=>t.has(e)).length,o=Math.max(0,Math.min(e.achievementsUnlocked,e.achievementsTotal)),s=e=>e===`county`?i:e===`island`?a:e===`achievement`?o:n.get(e)??0,c=ee.map(t=>{let n=s(t.key),r=t.target===`all`?e.achievementsTotal:t.target;return{...t,count:n,full:r,value:w(n,r)}}),l=r*x.place+i*x.county+a*x.island+o*x.achievement,u=T(l),d=S[u.level],f=d?{level:u.level+1,title:d.title,need:d.min-l}:null,p=d?(l-u.min)/(d.min-u.min):1,m=[...c].sort((e,t)=>t.value-e.value),h=m[0].value?c.filter(e=>e.value>=C).length>=ne?`🌈 全能型`:m[0].style:null,_=c.filter(e=>e.key!==`island`&&e.value<1),v=(_.length?_:c).reduce((e,t)=>t.value<e.value?t:e);return{axes:c,points:l,level:u.level,title:u.title,next:f,levelProgress:p,style:h,weakest:v,places:r}}var E=e=>`${e.count}／${e.full}`,D=e=>Math.round(e.value*100);function O(e){let t=`${e.weakest.emoji} ${e.weakest.tip}`;return e.next?`再 ${e.next.need} 點升 Lv${e.next.level}「${e.next.title}」。最快補強：${t}`:`已經是最高等級了。還能補強：${t}`}var k=`去過一個地點 +${x.place}、點亮一個縣市 +${x.county}、一個離島 +${x.island}、解鎖一個成就 +${x.achievement}`;function A(e,t,n,r,i){let a=-Math.PI/2+2*Math.PI*e/t;return[r+n*Math.cos(a),i+n*Math.sin(a)]}var j=.04,M=(e,t,n,r)=>e.map((i,a)=>A(a,e.length,t*Math.max(j,i),n,r).map(e=>e.toFixed(1)).join(`,`)).join(` `);function N(e){let t=e.axes.length,n=[.25,.5,.75,1].map(e=>`<polygon class="adv-explore-ring" points="${M(Array(t).fill(e),108,170,170)}"/>`).join(``),r=e.axes.map((e,n)=>{let[r,i]=A(n,t,108,170,170);return`<line class="adv-explore-ring" x1="170" y1="170" x2="${r.toFixed(1)}" y2="${i.toFixed(1)}"/>`}).join(``),i=e.axes.map((e,n)=>{let[r,i]=A(n,t,138,170,170);return`<text class="adv-explore-label" x="${r.toFixed(1)}" y="${i.toFixed(1)}"><tspan x="${r.toFixed(1)}" dy="-0.2em">${e.emoji}</tspan><tspan x="${r.toFixed(1)}" dy="1.15em">${d(e.label)}</tspan></text>`}).join(``),a=e.axes.map((e,n)=>{let[r,i]=A(n,t,108*Math.max(j,e.value),170,170);return`<circle class="adv-explore-dot" cx="${r.toFixed(1)}" cy="${i.toFixed(1)}" r="3.5"><title>${d(e.label)} ${E(e)}（${D(e)}%）</title></circle>`}).join(``);return`<svg class="adv-explore-radar" viewBox="0 0 340 340" role="img" aria-label="10 類探索度雷達圖">
    ${n}${r}
    <polygon class="adv-explore-shape" points="${M(e.axes.map(e=>e.value),108,170,170)}"/>
    ${a}${i}
  </svg>`}function P(e,t,n={}){let r=re(t),i=(e.querySelector(`details.adv-explore`)?.open??!1)||!!n.focus,a=r.axes.map(e=>`<li>
        <span class="adv-explore-row-name">${e.emoji} ${d(e.label)}</span>
        <span class="adv-explore-bar" aria-hidden="true"><span style="width:${D(e)}%"></span></span>
        <span class="adv-explore-row-count">${E(e)}</span>
      </li>`).join(``);return e.hidden=!1,e.innerHTML=`<details class="adv-explore" ${i?`open`:``}>
    <summary>
      <span class="adv-explore-lv">Lv${r.level}</span>
      <span class="adv-explore-title">${d(r.title)}</span>
      <span class="adv-explore-sub">${r.style?d(r.style):`還沒有足跡`} · ${r.points} 點</span>
      <span class="adv-explore-toggle" aria-hidden="true">📊</span>
    </summary>
    <div class="adv-explore-body">
      <div class="adv-ach-progress adv-explore-progress" title="這一級的進度"><span style="width:${Math.round(r.levelProgress*100)}%"></span></div>
      <p class="adv-explore-next">${d(O(r))}</p>
      <div class="adv-explore-grid">
        ${N(r)}
        <ul class="adv-explore-rows">${a}</ul>
      </div>
      <p class="adv-explore-rule">點數：${d(k)}。探索度＝√(數量÷滿分)，前幾次就看得到形狀，越後面越難填滿。等級：${S.map((e,t)=>`Lv${t+1} ${e.min}`).join(`・`)} 點</p>
      <div class="adv-explore-actions">
        <button type="button" class="adv-card-btn adv-card-btn--primary" data-explore-share>🖼️ 存成分享圖</button>
      </div>
    </div>
  </details>`,e.querySelector(`[data-explore-share]`)?.addEventListener(`click`,()=>{W(r).catch(e=>{console.error(`探索等級卡產生失敗`,e),b(`圖片產生失敗，再試一次`)})}),n.focus&&requestAnimationFrame(()=>e.scrollIntoView({behavior:`smooth`,block:`start`})),r}var F=1080,I=1350,ie=`"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif`,L={paper:`#FAF7F2`,ink:`#5C3D2E`,inkLight:`#8C6A55`,accent:`#C47B5A`,lantern:`#F0894B`,ring:`#E6DCCD`,gold:`#D4A853`,muted:`#B9A797`},R=`定康筆記 · 破關地圖`,z=(e,t)=>`${e} ${t}px ${ie}`;function B(e,t,n){e.width=F,e.height=I;let r=e.getContext(`2d`);if(!r)throw Error(`瀏覽器不支援 canvas`);r.fillStyle=L.paper,r.fillRect(0,0,F,I),r.strokeStyle=`rgba(196, 123, 90, 0.5)`,r.lineWidth=3,r.strokeRect(28,28,F-56,I-56),r.strokeStyle=`rgba(196, 123, 90, 0.25)`,r.lineWidth=1,r.strokeRect(40,40,F-80,I-80),r.textAlign=`center`,r.textBaseline=`top`,r.fillStyle=L.inkLight,r.font=z(700,30),r.fillText(`📊 我們的探索等級`,F/2,90),r.fillStyle=L.ink,r.font=z(900,64),r.fillText(`Lv${t.level} ${t.title}`,F/2,140),r.fillStyle=L.accent,r.font=z(700,32),r.fillText(`${t.style?`風格：${t.style}`:`還沒有足跡`} · ${t.points} 點`,F/2,228);let i=F-480;r.fillStyle=L.ring,V(r,240,290,i,16,8),r.fill(),r.fillStyle=L.lantern,V(r,240,290,Math.max(16,i*t.levelProgress),16,8),r.fill(),r.fillStyle=L.inkLight,r.font=z(500,24),r.fillText(t.next?`再 ${t.next.need} 點升 Lv${t.next.level}「${t.next.title}」`:`已經是最高等級`,F/2,322);let a=F/2,o=t.axes.length,s=e=>{r.beginPath(),e.forEach((e,t)=>{let[n,i]=A(t,o,250*e,a,680);t?r.lineTo(n,i):r.moveTo(n,i)}),r.closePath()};r.strokeStyle=L.ring,r.lineWidth=2,[.25,.5,.75,1].forEach(e=>{s(Array(o).fill(e)),r.stroke()}),t.axes.forEach((e,t)=>{let[n,i]=A(t,o,250,a,680);r.beginPath(),r.moveTo(a,680),r.lineTo(n,i),r.stroke()}),s(t.axes.map(e=>Math.max(j,e.value))),r.fillStyle=`rgba(240, 137, 75, 0.35)`,r.fill(),r.strokeStyle=L.lantern,r.lineWidth=5,r.lineJoin=`round`,r.stroke(),t.axes.forEach((e,t)=>{let[n,i]=A(t,o,250*Math.max(j,e.value),a,680);r.beginPath(),r.arc(n,i,8,0,Math.PI*2),r.fillStyle=L.lantern,r.fill()}),r.textBaseline=`middle`,t.axes.forEach((e,t)=>{let[n,i]=A(t,o,322,a,680);r.fillStyle=L.ink,r.font=z(800,28),r.fillText(`${e.emoji} ${e.label}`,n,i-16),r.fillStyle=L.accent,r.font=z(700,24),r.fillText(`${e.count}／${e.full}`,n,i+18)}),r.textBaseline=`top`,r.fillStyle=L.inkLight,r.font=z(600,26),H(r,`🧭 最快補強：${t.weakest.emoji} ${t.weakest.tip}`,F-220).slice(0,2).forEach((e,t)=>r.fillText(e,F/2,1090+t*36)),r.strokeStyle=`rgba(212, 168, 83, 0.7)`,r.lineWidth=2,r.beginPath(),r.moveTo(F/2-80,1180),r.lineTo(F/2+80,1180),r.stroke(),r.textBaseline=`alphabetic`,r.font=z(500,22),r.fillStyle=L.muted,r.textAlign=`left`,r.fillText(`${n} · 去過 ${t.places} 個地點`,72,I-70),r.textAlign=`right`,r.fillStyle=L.inkLight,r.font=z(800,22),r.fillText(R,F-72,I-70)}function V(e,t,n,r,i,a){e.beginPath(),e.moveTo(t+a,n),e.arcTo(t+r,n,t+r,n+i,a),e.arcTo(t+r,n+i,t,n+i,a),e.arcTo(t,n+i,t,n,a),e.arcTo(t,n,t+r,n,a),e.closePath()}function H(e,t,n){let r=[],i=``;for(let a of Array.from(t))i&&e.measureText(i+a).width>n?(r.push(i),i=a):i+=a;return i&&r.push(i),r}var U=()=>{let e=new Date;return`${e.getFullYear()}/${e.getMonth()+1}/${e.getDate()}`};async function W(e){await c();let t=document.createElement(`canvas`);B(t,e,U()),await l(t,`探索等級-Lv${e.level}.png`)===`downloaded`&&b(`分享圖下載好了`)}var G=e=>e.filter(e=>!!e).sort()[0]??null,K=(e,t)=>{let n=[...new Set(e)];return n.length>3?`${n.slice(0,3).join(`、`)} 等 ${n.length} ${t}`:n.join(`、`)};function q(n){let r=new Map,i=(e,t,n,i)=>{r.has(e)||r.set(e,[]),r.get(e)?.push({via:t,date:n||null,name:i})},a=new Map(n.places.map(e=>[e.id,e]));n.places.filter(e=>e.status===`done`).forEach(t=>e(t.area).forEach(e=>i(e,`place`,t.visit_date,t.name)));let o=new Map;n.trips.forEach(r=>{let a=t(r.date_text);o.set(r.slug,a),!(!r.area_prefix||!a||a>n.today)&&e(r.area_prefix).forEach(e=>i(e,`trip`,a,`${r.emoji||`✈️`} ${r.title}`))});let c=new Map(n.trips.map(e=>[e.slug,e]));n.ledger.filter(e=>e.kind===`expense`).forEach(t=>{let n=new Set;t.place_id!=null&&e(a.get(t.place_id)?.area).forEach(e=>n.add(e));let r=t.trip_slug?c.get(t.trip_slug):void 0,s=r?o.get(r.slug):null;r?.area_prefix&&(!s||t.spent_on>=s)&&e(r.area_prefix).forEach(e=>n.add(e)),n.forEach(e=>i(e,`ledger`,t.spent_on,t.note||`記帳`))}),n.achievements.forEach(t=>{let n=new Set;t.place_ids.forEach(t=>e(a.get(t)?.area).forEach(e=>n.add(e))),n.forEach(e=>i(e,`achievement`,t.date,`${t.emoji||`🏆`} ${t.title}`))});let l=new Map;n.stamps.forEach(e=>{let t=s(e.county);l.set(t,e),i(t,`stamp`,e.stamped_on,e.stamped_by||``)}),f.forEach(e=>{let t=r.get(e.key);t?.length&&i(e.parent,`badge`,G(t.map(e=>e.date)),`${e.stamp} ${e.key}`)});let u=new Map;return[...g,...f.map(e=>e.key)].forEach(e=>{let t=r.get(e)??[],n=l.get(e)??null,i=e=>t.filter(t=>t.via===e),a=[],o=i(`place`);o.length&&a.push({via:`place`,date:G(o.map(e=>e.date)),text:`🏁 去過 ${K(o.map(e=>e.name),`個地點`)}`}),i(`trip`).forEach(e=>a.push({via:`trip`,date:e.date,text:`${e.name}（旅行出發）`}));let s=i(`ledger`);s.length&&a.push({via:`ledger`,date:G(s.map(e=>e.date)),text:`💰 在這裡記過 ${s.length} 筆帳`}),i(`achievement`).forEach(e=>a.push({via:`achievement`,date:e.date,text:`${e.name}（成就解鎖）`})),i(`badge`).forEach(e=>a.push({via:`badge`,date:e.date,text:`${e.name} 的章`})),n&&a.push({via:`stamp`,date:n.stamped_on,text:`🏮 手動蓋章${n.stamped_by?` · ${n.stamped_by}`:``}${n.note?`：${n.note}`:``}`}),a.sort((e,t)=>(e.date||`9999`).localeCompare(t.date||`9999`)),u.set(e,{key:e,evidence:a,first:G(a.map(e=>e.date)),stamp:n})}),u}var J=e=>!!e&&e.evidence.length>0;function Y(e){return g.filter(t=>J(e.get(t))).length}function ae(e){return new Set([...e.values()].filter(J).map(e=>e.key))}function X(e,t,r=3){let i=new Map(e.places.map(e=>[e.id,e]));return n(e.guides.map(e=>({id:e.id,trip_key:e.trip_key,seasons:e.seasons,areas:e.stops.map(e=>e.place_id==null?null:i.get(e.place_id)?.area)})),new Set(g.filter(e=>J(t.get(e)))),e.today).slice(0,r).map(e=>({key:e.key,guides:e.units,guideIds:e.list.map(e=>e.id),km:e.km,window:e.window,score:e.score,why:e.why}))}var Z=e=>u[e]?.short??e,Q=e=>u[e]?.stamp??f.find(t=>t.key===e)?.stamp??`🏮`,oe=e=>u[e]?.motif??f.find(t=>t.key===e)?.motif??``;function se(e){let t=i.map(e=>`<g class="adv-cmap-inset adv-light-inset" data-light-key="${e.name}">
      <rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" rx="8" />
      <text x="${e.x+6}" y="${e.y+e.h-6}">${e.name===`連江縣`?`馬祖`:`金門`}</text>
    </g>`).join(``),n=r.map(t=>{let n=J(e.get(t.name));return`<path class="adv-light-county ${n?`is-lit`:``}" d="${t.d}" data-light-key="${t.name}" role="button" tabindex="0"
      aria-label="${Z(t.name)}${n?` 已點亮`:` 還沒點亮`}"><title>${Z(t.name)}${n?` 🏮`:``}</title></path>`}).join(``),a=new Set;return`<svg class="adv-cmap-svg adv-light-svg" viewBox="${h}" role="group" aria-label="點亮台灣地圖">${t}${n}${r.filter(t=>J(e.get(t.name))&&!a.has(t.name)&&a.add(t.name)).map(e=>`<text class="adv-light-lantern" x="${e.x}" y="${e.y}" aria-hidden="true">🏮</text>`).join(``)}</svg>`}function $(e,t,n=``){let r=J(t);return`<button type="button" class="adv-light-tile ${r?`is-lit`:``} ${n}" data-light-key="${d(e)}" aria-label="${d(Z(e))}${r?` 已點亮`:` 還沒點亮`}">
    <span class="adv-light-stamp" aria-hidden="true">${r?Q(e):`・`}</span>
    <span class="adv-light-tile-name">${d(Z(e))}</span>
    <span class="adv-light-tile-date">${r?d(t?.first?t.first.slice(0,7).replace(`-`,`/`):`🏮`):`未點亮`}</span>
  </button>`}function ce(e,t){return`<div class="adv-light-next">
    <div class="adv-light-next-head">
      <span class="adv-light-next-rank" aria-hidden="true">${t}</span>
      <span class="adv-light-next-stamp" aria-hidden="true">${Q(e.key)}</span>
      <b>${d(Z(e.key))}</b>
      <span class="adv-light-next-when">${d(a(e.window))}</span>
    </div>
    <ul class="adv-light-why">${e.why.map(e=>`<li>${d(e)}</li>`).join(``)}</ul>
    <div class="adv-card-actions">
      ${e.guides?`<button type="button" class="adv-card-btn adv-card-btn--primary" data-light-guides="${d(e.key)}">📚 看這裡的懶人包</button>`:``}
      <button type="button" class="adv-card-btn adv-card-btn--ghost" data-light-key="${d(e.key)}">🏮 看集章卡</button>
    </div>
  </div>`}function le(e,t,n){let r=q(t),i=Y(r),a=X(t,r),o=r.get(y);e.innerHTML=`
    <div class="adv-light">
      <div class="adv-ach-rank">
        <span class="adv-ach-rank-title">🏮 已點亮 ${i}／22</span>
        <span class="adv-ach-rank-count">離島徽章 ${f.filter(e=>J(r.get(e.key))).length}／${f.length}</span>
      </div>
      <div class="adv-ach-progress adv-light-progress"><span style="width:${i/22*100}%"></span></div>
      <div class="adv-cmap adv-light-map">
        ${se(r)}
        <div class="adv-cmap-side">
          <p class="adv-cmap-hint">點縣市看集章卡。去過的地點、出發過的旅行、在當地記的帳、解鎖的成就都會自動點亮，也可以手動蓋章</p>
          ${J(o)?``:`<p class="adv-cmap-hint">🏠 ${y}是我們的主場，<button type="button" class="adv-cmap-clear" data-light-key="${y}">直接蓋章</button></p>`}
        </div>
      </div>
      <div class="adv-ach-subhead">🏝️ 離島徽章</div>
      <div class="adv-light-badges">
        ${[`澎湖縣`,`金門縣`,`連江縣`].map(e=>$(e,r.get(e),`is-island`)).join(``)}
        ${f.map(e=>$(e.key,r.get(e.key),`is-island is-extra`)).join(``)}
      </div>
      <div class="adv-ach-subhead">🧩 下一塊拼圖</div>
      ${a.length?`<div class="adv-light-nexts">${a.map((e,t)=>ce(e,t+1)).join(``)}</div>
           ${a.some(e=>!e.window.official)?`<p class="adv-light-note">當天來回、兩天一夜配最近的週末；要排三天的才配國定連假（人事行政總處 116 年辦公日曆表）</p>`:``}`:`<p class="adv-empty">22 縣市全部點亮了 🎉</p>`}
      <div class="adv-ach-subhead">📮 集章冊 <span class="adv-ach-subhead-count">${i}</span></div>
      <div class="adv-light-grid">${g.map(e=>$(e,r.get(e))).join(``)}</div>
    </div>`;let s=e=>de(e,r.get(e),t.today,n);e.querySelectorAll(`[data-light-key]`).forEach(e=>{let t=e.dataset.lightKey;e.addEventListener(`click`,()=>s(t)),e.addEventListener(`keydown`,n=>{let r=n.key;e.tagName.toLowerCase()===`button`||r!==`Enter`&&r!==` `||(n.preventDefault(),s(t))})}),e.querySelectorAll(`[data-light-guides]`).forEach(e=>{e.addEventListener(`click`,()=>n.onShowGuides(e.dataset.lightGuides))})}var ue={place:`去過的地點`,trip:`旅行`,ledger:`記帳`,achievement:`成就`,stamp:`手動蓋章`,badge:`離島徽章`};function de(e,t,n,r){let i=J(t),a=f.find(t=>t.key===e),o=u[e],s=t?.evidence??[],{root:c,close:l}=m(`
    <div class="adv-light-card ${i?`is-lit`:``}">
      <div class="adv-light-card-stamp" aria-hidden="true">
        <span class="adv-light-card-emoji">${Q(e)}</span>
        <span class="adv-light-card-motif">${d(oe(e))}</span>
      </div>
      <h3>${d(Z(e))}${o?.short?`<small>（${d(e)}）</small>`:``}${a?`<small>（${d(a.parent)}）</small>`:``}</h3>
      <p class="adv-light-card-first">${i?`🏮 ${t?.first?`${d(t.first)} 第一次點亮`:`已點亮（日期不詳）`}`:`還沒點亮`}</p>
      ${s.length?`<ul class="adv-light-evidence">${s.map(e=>`<li><span class="adv-light-via">${ue[e.via]}</span>${d(e.text)}${e.date?`<small> · ${d(e.date)}</small>`:``}</li>`).join(``)}</ul>`:`<p class="adv-light-card-hint">${d(o?.transport??a?.transport??``)}</p>`}
      <div class="adv-light-stamp-form" hidden>
        <label for="adv-light-date">哪天去的</label>
        <input type="date" id="adv-light-date" value="${d(t?.stamp?.stamped_on??n)}" max="${d(n)}" />
        <label for="adv-light-note">一句話記錄（可不填）</label>
        <textarea id="adv-light-note" maxlength="200" placeholder="例如：第一次一起吃到的那家">${d(t?.stamp?.note??``)}</textarea>
      </div>
      <div class="adv-modal-actions">
        <button class="adv-modal-btn adv-modal-btn--ghost" data-light-act="close">關閉</button>
        ${t?.stamp?`<button class="adv-modal-btn adv-modal-btn--ghost" data-light-act="unstamp">撤銷手動章</button>`:``}
        <button class="adv-modal-btn adv-modal-btn--primary" data-light-act="stamp">${t?.stamp?`✏️ 改章`:`🏮 蓋章`}</button>
      </div>
    </div>`),h=c.querySelector(`.adv-light-stamp-form`),g=c.querySelector(`[data-light-act="stamp"]`);c.querySelector(`[data-light-act="close"]`)?.addEventListener(`click`,l),g?.addEventListener(`click`,async()=>{if(h?.hidden){h.hidden=!1,g.textContent=`✅ 確定蓋章`;return}let t=c.querySelector(`#adv-light-date`)?.value||n,i=c.querySelector(`#adv-light-note`)?.value.trim()||``;t>n||(g.disabled=!0,await r.onStamp(e,t,i)?l():g.disabled=!1)}),c.querySelector(`[data-light-act="unstamp"]`)?.addEventListener(`click`,async()=>{let t=s.filter(e=>e.via!==`stamp`).length;await p(`撤銷「${d(Z(e))}」的手動章？${t?`其他證據點亮的部分不受影響。`:`沒有其他證據，撤銷後會變回未點亮。`}`)&&await r.onUnstamp(e)&&l()})}export{u as COUNTY_INFO,g as COUNTY_KEYS,y as HOME_COUNTY,f as ISLAND_BADGES,v as badgeOf,q as computeLights,o as countyKeyOf,J as isLit,Y as litCount,ae as litKeys,_ as nextWindow,s as normArea,P as renderExplore,le as renderLightUp,X as suggestNext,t as tripStartDate,a as windowText};