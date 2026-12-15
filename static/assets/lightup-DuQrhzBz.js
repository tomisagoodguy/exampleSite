import{Bn as e,Gn as t,Hn as n,J as r,Jn as i,K as a,Kn as o,Ln as s,Rn as c,Un as l,Vn as u,Wn as d,i as f,l as p,p as m,q as h,qn as g,zn as _}from"./ui-ChMLIfmm.js";import"./taste-Bo7FuXQ1.js";var v=e=>e.filter(e=>!!e).sort()[0]??null,y=(e,t)=>{let n=[...new Set(e)];return n.length>3?`${n.slice(0,3).join(`、`)} 等 ${n.length} ${t}`:n.join(`、`)};function b(n){let r=new Map,i=(e,t,n,i)=>{r.has(e)||r.set(e,[]),r.get(e)?.push({via:t,date:n||null,name:i})},a=new Map(n.places.map(e=>[e.id,e]));n.places.filter(e=>e.status===`done`).forEach(e=>l(e.area).forEach(t=>i(t,`place`,e.visit_date,e.name)));let o=new Map;n.trips.forEach(e=>{let t=g(e.date_text);o.set(e.slug,t),!(!e.area_prefix||!t||t>n.today)&&l(e.area_prefix).forEach(n=>i(n,`trip`,t,`${e.emoji||`✈️`} ${e.title}`))});let s=new Map(n.trips.map(e=>[e.slug,e]));n.ledger.filter(e=>e.kind===`expense`).forEach(e=>{let t=new Set;e.place_id!=null&&l(a.get(e.place_id)?.area).forEach(e=>t.add(e));let n=e.trip_slug?s.get(e.trip_slug):void 0,r=n?o.get(n.slug):null;n?.area_prefix&&(!r||e.spent_on>=r)&&l(n.area_prefix).forEach(e=>t.add(e)),t.forEach(t=>i(t,`ledger`,e.spent_on,e.note||`記帳`))}),n.achievements.forEach(e=>{let t=new Set;e.place_ids.forEach(e=>l(a.get(e)?.area).forEach(e=>t.add(e))),t.forEach(t=>i(t,`achievement`,e.date,`${e.emoji||`🏆`} ${e.title}`))});let u=new Map;n.stamps.forEach(e=>{let n=t(e.county);u.set(n,e),i(n,`stamp`,e.stamped_on,e.stamped_by||``)}),e.forEach(e=>{let t=r.get(e.key);t?.length&&i(e.parent,`badge`,v(t.map(e=>e.date)),`${e.stamp} ${e.key}`)});let d=new Map;return[...c,...e.map(e=>e.key)].forEach(e=>{let t=r.get(e)??[],n=u.get(e)??null,i=e=>t.filter(t=>t.via===e),a=[],o=i(`place`);o.length&&a.push({via:`place`,date:v(o.map(e=>e.date)),text:`🏁 去過 ${y(o.map(e=>e.name),`個地點`)}`}),i(`trip`).forEach(e=>a.push({via:`trip`,date:e.date,text:`${e.name}（旅行出發）`}));let s=i(`ledger`);s.length&&a.push({via:`ledger`,date:v(s.map(e=>e.date)),text:`💰 在這裡記過 ${s.length} 筆帳`}),i(`achievement`).forEach(e=>a.push({via:`achievement`,date:e.date,text:`${e.name}（成就解鎖）`})),i(`badge`).forEach(e=>a.push({via:`badge`,date:e.date,text:`${e.name} 的章`})),n&&a.push({via:`stamp`,date:n.stamped_on,text:`🏮 手動蓋章${n.stamped_by?` · ${n.stamped_by}`:``}${n.note?`：${n.note}`:``}`}),a.sort((e,t)=>(e.date||`9999`).localeCompare(t.date||`9999`)),d.set(e,{key:e,evidence:a,first:v(a.map(e=>e.date)),stamp:n})}),d}var x=e=>!!e&&e.evidence.length>0;function S(e){return c.filter(t=>x(e.get(t))).length}function C(e,t,n=3){let r=new Map(e.places.map(e=>[e.id,e]));return o(e.guides.map(e=>({id:e.id,trip_key:e.trip_key,seasons:e.seasons,areas:e.stops.map(e=>e.place_id==null?null:r.get(e.place_id)?.area)})),new Set(c.filter(e=>x(t.get(e)))),e.today).slice(0,n).map(e=>({key:e.key,guides:e.units,guideIds:e.list.map(e=>e.id),km:e.km,window:e.window,score:e.score,why:e.why}))}var w=e=>s[e]?.short??e,T=t=>s[t]?.stamp??e.find(e=>e.key===t)?.stamp??`🏮`,E=t=>s[t]?.motif??e.find(e=>e.key===t)?.motif??``;function D(e){let t=h.map(e=>`<g class="adv-cmap-inset adv-light-inset" data-light-key="${e.name}">
      <rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" rx="8" />
      <text x="${e.x+6}" y="${e.y+e.h-6}">${e.name===`連江縣`?`馬祖`:`金門`}</text>
    </g>`).join(``),n=a.map(t=>{let n=x(e.get(t.name));return`<path class="adv-light-county ${n?`is-lit`:``}" d="${t.d}" data-light-key="${t.name}" role="button" tabindex="0"
      aria-label="${w(t.name)}${n?` 已點亮`:` 還沒點亮`}"><title>${w(t.name)}${n?` 🏮`:``}</title></path>`}).join(``),i=new Set;return`<svg class="adv-cmap-svg adv-light-svg" viewBox="${r}" role="group" aria-label="點亮台灣地圖">${t}${n}${a.filter(t=>x(e.get(t.name))&&!i.has(t.name)&&i.add(t.name)).map(e=>`<text class="adv-light-lantern" x="${e.x}" y="${e.y}" aria-hidden="true">🏮</text>`).join(``)}</svg>`}function O(e,t,n=``){let r=x(t);return`<button type="button" class="adv-light-tile ${r?`is-lit`:``} ${n}" data-light-key="${f(e)}" aria-label="${f(w(e))}${r?` 已點亮`:` 還沒點亮`}">
    <span class="adv-light-stamp" aria-hidden="true">${r?T(e):`・`}</span>
    <span class="adv-light-tile-name">${f(w(e))}</span>
    <span class="adv-light-tile-date">${r?f(t?.first?t.first.slice(0,7).replace(`-`,`/`):`🏮`):`未點亮`}</span>
  </button>`}function k(e,t){return`<div class="adv-light-next">
    <div class="adv-light-next-head">
      <span class="adv-light-next-rank" aria-hidden="true">${t}</span>
      <span class="adv-light-next-stamp" aria-hidden="true">${T(e.key)}</span>
      <b>${f(w(e.key))}</b>
      <span class="adv-light-next-when">${f(i(e.window))}</span>
    </div>
    <ul class="adv-light-why">${e.why.map(e=>`<li>${f(e)}</li>`).join(``)}</ul>
    <div class="adv-card-actions">
      ${e.guides?`<button type="button" class="adv-card-btn adv-card-btn--primary" data-light-guides="${f(e.key)}">📚 看這裡的懶人包</button>`:``}
      <button type="button" class="adv-card-btn adv-card-btn--ghost" data-light-key="${f(e.key)}">🏮 看集章卡</button>
    </div>
  </div>`}function A(t,n,r){let i=b(n),a=S(i),o=C(n,i),s=i.get(_);t.innerHTML=`
    <div class="adv-light">
      <div class="adv-ach-rank">
        <span class="adv-ach-rank-title">🏮 已點亮 ${a}／22</span>
        <span class="adv-ach-rank-count">離島徽章 ${e.filter(e=>x(i.get(e.key))).length}／${e.length}</span>
      </div>
      <div class="adv-ach-progress adv-light-progress"><span style="width:${a/22*100}%"></span></div>
      <div class="adv-cmap adv-light-map">
        ${D(i)}
        <div class="adv-cmap-side">
          <p class="adv-cmap-hint">點縣市看集章卡。去過的地點、出發過的旅行、在當地記的帳、解鎖的成就都會自動點亮，也可以手動蓋章</p>
          ${x(s)?``:`<p class="adv-cmap-hint">🏠 ${_}是我們的主場，<button type="button" class="adv-cmap-clear" data-light-key="${_}">直接蓋章</button></p>`}
        </div>
      </div>
      <div class="adv-ach-subhead">🏝️ 離島徽章</div>
      <div class="adv-light-badges">
        ${[`澎湖縣`,`金門縣`,`連江縣`].map(e=>O(e,i.get(e),`is-island`)).join(``)}
        ${e.map(e=>O(e.key,i.get(e.key),`is-island is-extra`)).join(``)}
      </div>
      <div class="adv-ach-subhead">🧩 下一塊拼圖</div>
      ${o.length?`<div class="adv-light-nexts">${o.map((e,t)=>k(e,t+1)).join(``)}</div>
           ${o.some(e=>!e.window.official)?`<p class="adv-light-note">當天來回、兩天一夜配最近的週末；要排三天的才配國定連假（人事行政總處 116 年辦公日曆表）</p>`:``}`:`<p class="adv-empty">22 縣市全部點亮了 🎉</p>`}
      <div class="adv-ach-subhead">📮 集章冊 <span class="adv-ach-subhead-count">${a}</span></div>
      <div class="adv-light-grid">${c.map(e=>O(e,i.get(e))).join(``)}</div>
    </div>`;let l=e=>M(e,i.get(e),n.today,r);t.querySelectorAll(`[data-light-key]`).forEach(e=>{let t=e.dataset.lightKey;e.addEventListener(`click`,()=>l(t)),e.addEventListener(`keydown`,n=>{let r=n.key;e.tagName.toLowerCase()===`button`||r!==`Enter`&&r!==` `||(n.preventDefault(),l(t))})}),t.querySelectorAll(`[data-light-guides]`).forEach(e=>{e.addEventListener(`click`,()=>r.onShowGuides(e.dataset.lightGuides))})}var j={place:`去過的地點`,trip:`旅行`,ledger:`記帳`,achievement:`成就`,stamp:`手動蓋章`,badge:`離島徽章`};function M(t,n,r,i){let a=x(n),o=e.find(e=>e.key===t),c=s[t],l=n?.evidence??[],{root:u,close:d}=m(`
    <div class="adv-light-card ${a?`is-lit`:``}">
      <div class="adv-light-card-stamp" aria-hidden="true">
        <span class="adv-light-card-emoji">${T(t)}</span>
        <span class="adv-light-card-motif">${f(E(t))}</span>
      </div>
      <h3>${f(w(t))}${c?.short?`<small>（${f(t)}）</small>`:``}${o?`<small>（${f(o.parent)}）</small>`:``}</h3>
      <p class="adv-light-card-first">${a?`🏮 ${n?.first?`${f(n.first)} 第一次點亮`:`已點亮（日期不詳）`}`:`還沒點亮`}</p>
      ${l.length?`<ul class="adv-light-evidence">${l.map(e=>`<li><span class="adv-light-via">${j[e.via]}</span>${f(e.text)}${e.date?`<small> · ${f(e.date)}</small>`:``}</li>`).join(``)}</ul>`:`<p class="adv-light-card-hint">${f(c?.transport??o?.transport??``)}</p>`}
      <div class="adv-light-stamp-form" hidden>
        <label for="adv-light-date">哪天去的</label>
        <input type="date" id="adv-light-date" value="${f(n?.stamp?.stamped_on??r)}" max="${f(r)}" />
        <label for="adv-light-note">一句話記錄（可不填）</label>
        <textarea id="adv-light-note" maxlength="200" placeholder="例如：第一次一起吃到的那家">${f(n?.stamp?.note??``)}</textarea>
      </div>
      <div class="adv-modal-actions">
        <button class="adv-modal-btn adv-modal-btn--ghost" data-light-act="close">關閉</button>
        ${n?.stamp?`<button class="adv-modal-btn adv-modal-btn--ghost" data-light-act="unstamp">撤銷手動章</button>`:``}
        <button class="adv-modal-btn adv-modal-btn--primary" data-light-act="stamp">${n?.stamp?`✏️ 改章`:`🏮 蓋章`}</button>
      </div>
    </div>`),h=u.querySelector(`.adv-light-stamp-form`),g=u.querySelector(`[data-light-act="stamp"]`);u.querySelector(`[data-light-act="close"]`)?.addEventListener(`click`,d),g?.addEventListener(`click`,async()=>{if(h?.hidden){h.hidden=!1,g.textContent=`✅ 確定蓋章`;return}let e=u.querySelector(`#adv-light-date`)?.value||r,n=u.querySelector(`#adv-light-note`)?.value.trim()||``;e>r||(g.disabled=!0,await i.onStamp(t,e,n)?d():g.disabled=!1)}),u.querySelector(`[data-light-act="unstamp"]`)?.addEventListener(`click`,async()=>{let e=l.filter(e=>e.via!==`stamp`).length;await p(`撤銷「${f(w(t))}」的手動章？${e?`其他證據點亮的部分不受影響。`:`沒有其他證據，撤銷後會變回未點亮。`}`)&&await i.onUnstamp(t)&&d()})}export{s as COUNTY_INFO,c as COUNTY_KEYS,_ as HOME_COUNTY,e as ISLAND_BADGES,u as badgeOf,b as computeLights,n as countyKeyOf,x as isLit,S as litCount,d as nextWindow,t as normArea,A as renderLightUp,C as suggestNext,g as tripStartDate,i as windowText};