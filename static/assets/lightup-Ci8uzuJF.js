import{Bn as e,Gn as t,Hn as n,In as r,J as i,K as a,Kn as o,Ln as s,Rn as c,Un as l,Vn as u,Wn as d,i as f,l as p,p as m,q as h,qn as g,zn as _}from"./ui-BUJTB4yI.js";import"./taste-BPyenE5f.js";var v=e=>e.filter(e=>!!e).sort()[0]??null,y=(e,t)=>{let n=[...new Set(e)];return n.length>3?`${n.slice(0,3).join(`、`)} 等 ${n.length} ${t}`:n.join(`、`)};function b(e){let t=new Map,r=(e,n,r,i)=>{t.has(e)||t.set(e,[]),t.get(e)?.push({via:n,date:r||null,name:i})},i=new Map(e.places.map(e=>[e.id,e]));e.places.filter(e=>e.status===`done`).forEach(e=>n(e.area).forEach(t=>r(t,`place`,e.visit_date,e.name)));let a=new Map;e.trips.forEach(t=>{let i=o(t.date_text);a.set(t.slug,i),!(!t.area_prefix||!i||i>e.today)&&n(t.area_prefix).forEach(e=>r(e,`trip`,i,`${t.emoji||`✈️`} ${t.title}`))});let c=new Map(e.trips.map(e=>[e.slug,e]));e.ledger.filter(e=>e.kind===`expense`).forEach(e=>{let t=new Set;e.place_id!=null&&n(i.get(e.place_id)?.area).forEach(e=>t.add(e));let o=e.trip_slug?c.get(e.trip_slug):void 0,s=o?a.get(o.slug):null;o?.area_prefix&&(!s||e.spent_on>=s)&&n(o.area_prefix).forEach(e=>t.add(e)),t.forEach(t=>r(t,`ledger`,e.spent_on,e.note||`記帳`))}),e.achievements.forEach(e=>{let t=new Set;e.place_ids.forEach(e=>n(i.get(e)?.area).forEach(e=>t.add(e))),t.forEach(t=>r(t,`achievement`,e.date,`${e.emoji||`🏆`} ${e.title}`))});let l=new Map;e.stamps.forEach(e=>{let t=d(e.county);l.set(t,e),r(t,`stamp`,e.stamped_on,e.stamped_by||``)}),_.forEach(e=>{let n=t.get(e.key);n?.length&&r(e.parent,`badge`,v(n.map(e=>e.date)),`${e.stamp} ${e.key}`)});let u=new Map;return[...s,..._.map(e=>e.key)].forEach(e=>{let n=t.get(e)??[],r=l.get(e)??null,i=e=>n.filter(t=>t.via===e),a=[],o=i(`place`);o.length&&a.push({via:`place`,date:v(o.map(e=>e.date)),text:`🏁 去過 ${y(o.map(e=>e.name),`個地點`)}`}),i(`trip`).forEach(e=>a.push({via:`trip`,date:e.date,text:`${e.name}（旅行出發）`}));let s=i(`ledger`);s.length&&a.push({via:`ledger`,date:v(s.map(e=>e.date)),text:`💰 在這裡記過 ${s.length} 筆帳`}),i(`achievement`).forEach(e=>a.push({via:`achievement`,date:e.date,text:`${e.name}（成就解鎖）`})),i(`badge`).forEach(e=>a.push({via:`badge`,date:e.date,text:`${e.name} 的章`})),r&&a.push({via:`stamp`,date:r.stamped_on,text:`🏮 手動蓋章${r.stamped_by?` · ${r.stamped_by}`:``}${r.note?`：${r.note}`:``}`}),a.sort((e,t)=>(e.date||`9999`).localeCompare(t.date||`9999`)),u.set(e,{key:e,evidence:a,first:v(a.map(e=>e.date)),stamp:r})}),u}var x=e=>!!e&&e.evidence.length>0;function S(e){return s.filter(t=>x(e.get(t))).length}function C(e,n,r=3){let i=new Map(e.places.map(e=>[e.id,e]));return t(e.guides.map(e=>({id:e.id,trip_key:e.trip_key,seasons:e.seasons,areas:e.stops.map(e=>e.place_id==null?null:i.get(e.place_id)?.area)})),new Set(s.filter(e=>x(n.get(e)))),e.today).slice(0,r).map(e=>({key:e.key,guides:e.units,guideIds:e.list.map(e=>e.id),km:e.km,window:e.window,score:e.score,why:e.why}))}var w=e=>r[e]?.short??e,T=e=>r[e]?.stamp??_.find(t=>t.key===e)?.stamp??`🏮`,E=e=>r[e]?.motif??_.find(t=>t.key===e)?.motif??``;function D(e){let t=h.map(e=>`<g class="adv-cmap-inset adv-light-inset" data-light-key="${e.name}">
      <rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" rx="8" />
      <text x="${e.x+6}" y="${e.y+e.h-6}">${e.name===`連江縣`?`馬祖`:`金門`}</text>
    </g>`).join(``),n=a.map(t=>{let n=x(e.get(t.name));return`<path class="adv-light-county ${n?`is-lit`:``}" d="${t.d}" data-light-key="${t.name}" role="button" tabindex="0"
      aria-label="${w(t.name)}${n?` 已點亮`:` 還沒點亮`}"><title>${w(t.name)}${n?` 🏮`:``}</title></path>`}).join(``),r=new Set;return`<svg class="adv-cmap-svg adv-light-svg" viewBox="${i}" role="group" aria-label="點亮台灣地圖">${t}${n}${a.filter(t=>x(e.get(t.name))&&!r.has(t.name)&&r.add(t.name)).map(e=>`<text class="adv-light-lantern" x="${e.x}" y="${e.y}" aria-hidden="true">🏮</text>`).join(``)}</svg>`}function O(e,t,n=``){let r=x(t);return`<button type="button" class="adv-light-tile ${r?`is-lit`:``} ${n}" data-light-key="${f(e)}" aria-label="${f(w(e))}${r?` 已點亮`:` 還沒點亮`}">
    <span class="adv-light-stamp" aria-hidden="true">${r?T(e):`・`}</span>
    <span class="adv-light-tile-name">${f(w(e))}</span>
    <span class="adv-light-tile-date">${r?f(t?.first?t.first.slice(0,7).replace(`-`,`/`):`🏮`):`未點亮`}</span>
  </button>`}function k(e,t){return`<div class="adv-light-next">
    <div class="adv-light-next-head">
      <span class="adv-light-next-rank" aria-hidden="true">${t}</span>
      <span class="adv-light-next-stamp" aria-hidden="true">${T(e.key)}</span>
      <b>${f(w(e.key))}</b>
      <span class="adv-light-next-when">${f(g(e.window))}</span>
    </div>
    <ul class="adv-light-why">${e.why.map(e=>`<li>${f(e)}</li>`).join(``)}</ul>
    <div class="adv-card-actions">
      ${e.guides?`<button type="button" class="adv-card-btn adv-card-btn--primary" data-light-guides="${f(e.key)}">📚 看這裡的懶人包</button>`:``}
      <button type="button" class="adv-card-btn adv-card-btn--ghost" data-light-key="${f(e.key)}">🏮 看集章卡</button>
    </div>
  </div>`}function A(e,t,n){let r=b(t),i=S(r),a=C(t,r),o=r.get(c);e.innerHTML=`
    <div class="adv-light">
      <div class="adv-ach-rank">
        <span class="adv-ach-rank-title">🏮 已點亮 ${i}／22</span>
        <span class="adv-ach-rank-count">離島徽章 ${_.filter(e=>x(r.get(e.key))).length}／${_.length}</span>
      </div>
      <div class="adv-ach-progress adv-light-progress"><span style="width:${i/22*100}%"></span></div>
      <div class="adv-cmap adv-light-map">
        ${D(r)}
        <div class="adv-cmap-side">
          <p class="adv-cmap-hint">點縣市看集章卡。去過的地點、出發過的旅行、在當地記的帳、解鎖的成就都會自動點亮，也可以手動蓋章</p>
          ${x(o)?``:`<p class="adv-cmap-hint">🏠 ${c}是我們的主場，<button type="button" class="adv-cmap-clear" data-light-key="${c}">直接蓋章</button></p>`}
        </div>
      </div>
      <div class="adv-ach-subhead">🏝️ 離島徽章</div>
      <div class="adv-light-badges">
        ${[`澎湖縣`,`金門縣`,`連江縣`].map(e=>O(e,r.get(e),`is-island`)).join(``)}
        ${_.map(e=>O(e.key,r.get(e.key),`is-island is-extra`)).join(``)}
      </div>
      <div class="adv-ach-subhead">🧩 下一塊拼圖</div>
      ${a.length?`<div class="adv-light-nexts">${a.map((e,t)=>k(e,t+1)).join(``)}</div>
           ${a.some(e=>!e.window.official)?`<p class="adv-light-note">當天來回、兩天一夜配最近的週末；要排三天的才配國定連假（人事行政總處 116 年辦公日曆表）</p>`:``}`:`<p class="adv-empty">22 縣市全部點亮了 🎉</p>`}
      <div class="adv-ach-subhead">📮 集章冊 <span class="adv-ach-subhead-count">${i}</span></div>
      <div class="adv-light-grid">${s.map(e=>O(e,r.get(e))).join(``)}</div>
    </div>`;let l=e=>M(e,r.get(e),t.today,n);e.querySelectorAll(`[data-light-key]`).forEach(e=>{let t=e.dataset.lightKey;e.addEventListener(`click`,()=>l(t)),e.addEventListener(`keydown`,n=>{let r=n.key;e.tagName.toLowerCase()===`button`||r!==`Enter`&&r!==` `||(n.preventDefault(),l(t))})}),e.querySelectorAll(`[data-light-guides]`).forEach(e=>{e.addEventListener(`click`,()=>n.onShowGuides(e.dataset.lightGuides))})}var j={place:`去過的地點`,trip:`旅行`,ledger:`記帳`,achievement:`成就`,stamp:`手動蓋章`,badge:`離島徽章`};function M(e,t,n,i){let a=x(t),o=_.find(t=>t.key===e),s=r[e],c=t?.evidence??[],{root:l,close:u}=m(`
    <div class="adv-light-card ${a?`is-lit`:``}">
      <div class="adv-light-card-stamp" aria-hidden="true">
        <span class="adv-light-card-emoji">${T(e)}</span>
        <span class="adv-light-card-motif">${f(E(e))}</span>
      </div>
      <h3>${f(w(e))}${s?.short?`<small>（${f(e)}）</small>`:``}${o?`<small>（${f(o.parent)}）</small>`:``}</h3>
      <p class="adv-light-card-first">${a?`🏮 ${t?.first?`${f(t.first)} 第一次點亮`:`已點亮（日期不詳）`}`:`還沒點亮`}</p>
      ${c.length?`<ul class="adv-light-evidence">${c.map(e=>`<li><span class="adv-light-via">${j[e.via]}</span>${f(e.text)}${e.date?`<small> · ${f(e.date)}</small>`:``}</li>`).join(``)}</ul>`:`<p class="adv-light-card-hint">${f(s?.transport??o?.transport??``)}</p>`}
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
    </div>`),d=l.querySelector(`.adv-light-stamp-form`),h=l.querySelector(`[data-light-act="stamp"]`);l.querySelector(`[data-light-act="close"]`)?.addEventListener(`click`,u),h?.addEventListener(`click`,async()=>{if(d?.hidden){d.hidden=!1,h.textContent=`✅ 確定蓋章`;return}let t=l.querySelector(`#adv-light-date`)?.value||n,r=l.querySelector(`#adv-light-note`)?.value.trim()||``;t>n||(h.disabled=!0,await i.onStamp(e,t,r)?u():h.disabled=!1)}),l.querySelector(`[data-light-act="unstamp"]`)?.addEventListener(`click`,async()=>{let t=c.filter(e=>e.via!==`stamp`).length;await p(`撤銷「${f(w(e))}」的手動章？${t?`其他證據點亮的部分不受影響。`:`沒有其他證據，撤銷後會變回未點亮。`}`)&&await i.onUnstamp(e)&&u()})}export{r as COUNTY_INFO,s as COUNTY_KEYS,c as HOME_COUNTY,_ as ISLAND_BADGES,e as badgeOf,b as computeLights,u as countyKeyOf,x as isLit,S as litCount,l as nextWindow,d as normArea,A as renderLightUp,C as suggestNext,o as tripStartDate,g as windowText};