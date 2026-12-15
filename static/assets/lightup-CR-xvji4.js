import{$ as e,G as t,J as n,K as r,Q as i,X as a,Y as o,Z as s,_ as c,et as l,g as u,h as d,i as f,nt as p,o as m,q as h,s as g,tt as _}from"./adventure-map-1CfYXPhc.js";var v=e=>e.filter(e=>!!e).sort()[0]??null,y=(e,t)=>{let n=[...new Set(e)];return n.length>3?`${n.slice(0,3).join(`、`)} 等 ${n.length} ${t}`:n.join(`、`)};function b(t){let i=new Map,a=(e,t,n,r)=>{i.has(e)||i.set(e,[]),i.get(e)?.push({via:t,date:n||null,name:r})},o=new Map(t.places.map(e=>[e.id,e]));t.places.filter(e=>e.status===`done`).forEach(e=>s(e.area).forEach(t=>a(t,`place`,e.visit_date,e.name)));let c=new Map;t.trips.forEach(e=>{let n=_(e.date_text);c.set(e.slug,n),!e.area_prefix||!n||n>t.today||s(e.area_prefix).forEach(t=>a(t,`trip`,n,`${e.emoji||`✈️`} ${e.title}`))});let l=new Map(t.trips.map(e=>[e.slug,e]));t.ledger.filter(e=>e.kind===`expense`).forEach(e=>{let t=new Set;e.place_id!=null&&s(o.get(e.place_id)?.area).forEach(e=>t.add(e));let n=e.trip_slug?l.get(e.trip_slug):void 0,r=n?c.get(n.slug):null;n?.area_prefix&&(!r||e.spent_on>=r)&&s(n.area_prefix).forEach(e=>t.add(e)),t.forEach(t=>a(t,`ledger`,e.spent_on,e.note||`記帳`))}),t.achievements.forEach(e=>{let t=new Set;e.place_ids.forEach(e=>s(o.get(e)?.area).forEach(e=>t.add(e))),t.forEach(t=>a(t,`achievement`,e.date,`${e.emoji||`🏆`} ${e.title}`))});let u=new Map;t.stamps.forEach(t=>{let n=e(t.county);u.set(n,t),a(n,`stamp`,t.stamped_on,t.stamped_by||``)}),n.forEach(e=>{let t=i.get(e.key);t?.length&&a(e.parent,`badge`,v(t.map(e=>e.date)),`${e.stamp} ${e.key}`)});let d=new Map;return[...r,...n.map(e=>e.key)].forEach(e=>{let t=i.get(e)??[],n=u.get(e)??null,r=e=>t.filter(t=>t.via===e),a=[],o=r(`place`);o.length&&a.push({via:`place`,date:v(o.map(e=>e.date)),text:`🏁 去過 ${y(o.map(e=>e.name),`個地點`)}`}),r(`trip`).forEach(e=>a.push({via:`trip`,date:e.date,text:`${e.name}（旅行出發）`}));let s=r(`ledger`);s.length&&a.push({via:`ledger`,date:v(s.map(e=>e.date)),text:`💰 在這裡記過 ${s.length} 筆帳`}),r(`achievement`).forEach(e=>a.push({via:`achievement`,date:e.date,text:`${e.name}（成就解鎖）`})),r(`badge`).forEach(e=>a.push({via:`badge`,date:e.date,text:`${e.name} 的章`})),n&&a.push({via:`stamp`,date:n.stamped_on,text:`🏮 手動蓋章${n.stamped_by?` · ${n.stamped_by}`:``}${n.note?`：${n.note}`:``}`}),a.sort((e,t)=>(e.date||`9999`).localeCompare(t.date||`9999`)),d.set(e,{key:e,evidence:a,first:v(a.map(e=>e.date)),stamp:n})}),d}var x=e=>!!e&&e.evidence.length>0;function S(e){return r.filter(t=>x(e.get(t))).length}function C(e,t,n=3){let i=new Map(e.places.map(e=>[e.id,e])),a=e.guides.map(e=>({id:e.id,trip_key:e.trip_key,seasons:e.seasons,areas:e.stops.map(e=>e.place_id==null?null:i.get(e.place_id)?.area)})),o=new Set(r.filter(e=>x(t.get(e))));return l(a,o,e.today).slice(0,n).map(e=>({key:e.key,guides:e.units,guideIds:e.list.map(e=>e.id),km:e.km,window:e.window,score:e.score,why:e.why}))}var w=e=>t[e]?.short??e,T=e=>t[e]?.stamp??n.find(t=>t.key===e)?.stamp??`🏮`,E=e=>t[e]?.motif??n.find(t=>t.key===e)?.motif??``;function D(e){let t=u.map(e=>`<g class="adv-cmap-inset adv-light-inset" data-light-key="${e.name}">
      <rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" rx="8" />
      <text x="${e.x+6}" y="${e.y+e.h-6}">${e.name===`連江縣`?`馬祖`:`金門`}</text>
    </g>`).join(``),n=d.map(t=>{let n=x(e.get(t.name));return`<path class="adv-light-county ${n?`is-lit`:``}" d="${t.d}" data-light-key="${t.name}" role="button" tabindex="0"
      aria-label="${w(t.name)}${n?` 已點亮`:` 還沒點亮`}"><title>${w(t.name)}${n?` 🏮`:``}</title></path>`}).join(``),r=new Set,i=d.filter(t=>x(e.get(t.name))&&!r.has(t.name)&&r.add(t.name)).map(e=>`<text class="adv-light-lantern" x="${e.x}" y="${e.y}" aria-hidden="true">🏮</text>`).join(``);return`<svg class="adv-cmap-svg adv-light-svg" viewBox="${c}" role="group" aria-label="點亮台灣地圖">${t}${n}${i}</svg>`}function O(e,t,n=``){let r=x(t);return`<button type="button" class="adv-light-tile ${r?`is-lit`:``} ${n}" data-light-key="${f(e)}" aria-label="${f(w(e))}${r?` 已點亮`:` 還沒點亮`}">
    <span class="adv-light-stamp" aria-hidden="true">${r?T(e):`・`}</span>
    <span class="adv-light-tile-name">${f(w(e))}</span>
    <span class="adv-light-tile-date">${r?f(t?.first?t.first.slice(0,7).replace(`-`,`/`):`🏮`):`未點亮`}</span>
  </button>`}function k(e,t){return`<div class="adv-light-next">
    <div class="adv-light-next-head">
      <span class="adv-light-next-rank" aria-hidden="true">${t}</span>
      <span class="adv-light-next-stamp" aria-hidden="true">${T(e.key)}</span>
      <b>${f(w(e.key))}</b>
      <span class="adv-light-next-when">${f(p(e.window))}</span>
    </div>
    <ul class="adv-light-why">${e.why.map(e=>`<li>${f(e)}</li>`).join(``)}</ul>
    <div class="adv-card-actions">
      ${e.guides?`<button type="button" class="adv-card-btn adv-card-btn--primary" data-light-guides="${f(e.key)}">📚 看這裡的懶人包</button>`:``}
      <button type="button" class="adv-card-btn adv-card-btn--ghost" data-light-key="${f(e.key)}">🏮 看集章卡</button>
    </div>
  </div>`}function A(e,t,i){let a=b(t),o=S(a),s=C(t,a),c=a.get(h);e.innerHTML=`
    <div class="adv-light">
      <div class="adv-ach-rank">
        <span class="adv-ach-rank-title">🏮 已點亮 ${o}／22</span>
        <span class="adv-ach-rank-count">離島徽章 ${n.filter(e=>x(a.get(e.key))).length}／${n.length}</span>
      </div>
      <div class="adv-ach-progress adv-light-progress"><span style="width:${o/22*100}%"></span></div>
      <div class="adv-cmap adv-light-map">
        ${D(a)}
        <div class="adv-cmap-side">
          <p class="adv-cmap-hint">點縣市看集章卡。去過的地點、出發過的旅行、在當地記的帳、解鎖的成就都會自動點亮，也可以手動蓋章</p>
          ${x(c)?``:`<p class="adv-cmap-hint">🏠 ${h}是我們的主場，<button type="button" class="adv-cmap-clear" data-light-key="${h}">直接蓋章</button></p>`}
        </div>
      </div>
      <div class="adv-ach-subhead">🏝️ 離島徽章</div>
      <div class="adv-light-badges">
        ${[`澎湖縣`,`金門縣`,`連江縣`].map(e=>O(e,a.get(e),`is-island`)).join(``)}
        ${n.map(e=>O(e.key,a.get(e.key),`is-island is-extra`)).join(``)}
      </div>
      <div class="adv-ach-subhead">🧩 下一塊拼圖</div>
      ${s.length?`<div class="adv-light-nexts">${s.map((e,t)=>k(e,t+1)).join(``)}</div>
           ${s.some(e=>!e.window.official)?`<p class="adv-light-note">當天來回、兩天一夜配最近的週末；要排三天的才配國定連假（人事行政總處 116 年辦公日曆表）</p>`:``}`:`<p class="adv-empty">22 縣市全部點亮了 🎉</p>`}
      <div class="adv-ach-subhead">📮 集章冊 <span class="adv-ach-subhead-count">${o}</span></div>
      <div class="adv-light-grid">${r.map(e=>O(e,a.get(e))).join(``)}</div>
    </div>`;let l=e=>M(e,a.get(e),t.today,i);e.querySelectorAll(`[data-light-key]`).forEach(e=>{let t=e.dataset.lightKey;e.addEventListener(`click`,()=>l(t)),e.addEventListener(`keydown`,n=>{let r=n.key;e.tagName.toLowerCase()===`button`||r!==`Enter`&&r!==` `||(n.preventDefault(),l(t))})}),e.querySelectorAll(`[data-light-guides]`).forEach(e=>{e.addEventListener(`click`,()=>i.onShowGuides(e.dataset.lightGuides))})}var j={place:`去過的地點`,trip:`旅行`,ledger:`記帳`,achievement:`成就`,stamp:`手動蓋章`,badge:`離島徽章`};function M(e,r,i,a){let o=x(r),s=n.find(t=>t.key===e),c=t[e],l=r?.evidence??[],{root:u,close:d}=g(`
    <div class="adv-light-card ${o?`is-lit`:``}">
      <div class="adv-light-card-stamp" aria-hidden="true">
        <span class="adv-light-card-emoji">${T(e)}</span>
        <span class="adv-light-card-motif">${f(E(e))}</span>
      </div>
      <h3>${f(w(e))}${c?.short?`<small>（${f(e)}）</small>`:``}${s?`<small>（${f(s.parent)}）</small>`:``}</h3>
      <p class="adv-light-card-first">${o?`🏮 ${r?.first?`${f(r.first)} 第一次點亮`:`已點亮（日期不詳）`}`:`還沒點亮`}</p>
      ${l.length?`<ul class="adv-light-evidence">${l.map(e=>`<li><span class="adv-light-via">${j[e.via]}</span>${f(e.text)}${e.date?`<small> · ${f(e.date)}</small>`:``}</li>`).join(``)}</ul>`:`<p class="adv-light-card-hint">${f(c?.transport??s?.transport??``)}</p>`}
      <div class="adv-light-stamp-form" hidden>
        <label for="adv-light-date">哪天去的</label>
        <input type="date" id="adv-light-date" value="${f(r?.stamp?.stamped_on??i)}" max="${f(i)}" />
        <label for="adv-light-note">一句話記錄（可不填）</label>
        <textarea id="adv-light-note" maxlength="200" placeholder="例如：第一次一起吃到的那家">${f(r?.stamp?.note??``)}</textarea>
      </div>
      <div class="adv-modal-actions">
        <button class="adv-modal-btn adv-modal-btn--ghost" data-light-act="close">關閉</button>
        ${r?.stamp?`<button class="adv-modal-btn adv-modal-btn--ghost" data-light-act="unstamp">撤銷手動章</button>`:``}
        <button class="adv-modal-btn adv-modal-btn--primary" data-light-act="stamp">${r?.stamp?`✏️ 改章`:`🏮 蓋章`}</button>
      </div>
    </div>`),p=u.querySelector(`.adv-light-stamp-form`),h=u.querySelector(`[data-light-act="stamp"]`);u.querySelector(`[data-light-act="close"]`)?.addEventListener(`click`,d),h?.addEventListener(`click`,async()=>{if(p?.hidden){p.hidden=!1,h.textContent=`✅ 確定蓋章`;return}let t=u.querySelector(`#adv-light-date`)?.value||i,n=u.querySelector(`#adv-light-note`)?.value.trim()||``;t>i||(h.disabled=!0,await a.onStamp(e,t,n)?d():h.disabled=!1)}),u.querySelector(`[data-light-act="unstamp"]`)?.addEventListener(`click`,async()=>{let t=l.filter(e=>e.via!==`stamp`).length;await m(`撤銷「${f(w(e))}」的手動章？${t?`其他證據點亮的部分不受影響。`:`沒有其他證據，撤銷後會變回未點亮。`}`)&&await a.onUnstamp(e)&&d()})}export{t as COUNTY_INFO,r as COUNTY_KEYS,h as HOME_COUNTY,n as ISLAND_BADGES,o as badgeOf,b as computeLights,a as countyKeyOf,x as isLit,S as litCount,i as nextWindow,e as normArea,A as renderLightUp,C as suggestNext,_ as tripStartDate,p as windowText};