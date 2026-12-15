import{B as e,G as t,H as n,J as r,K as i,U as a,V as o,W as s,X as c,Y as l,Z as u,_ as d,g as f,h as p,i as m,o as h,q as g,s as _}from"./adventure-map-GgtwXzFa.js";var v=e=>e.filter(e=>!!e).sort()[0]??null,y=(e,t)=>{let n=[...new Set(e)];return n.length>3?`${n.slice(0,3).join(`、`)} 等 ${n.length} ${t}`:n.join(`、`)};function b(e){let t=new Map,n=(e,n,r,i)=>{t.has(e)||t.set(e,[]),t.get(e)?.push({via:n,date:r||null,name:i})},s=new Map(e.places.map(e=>[e.id,e]));e.places.filter(e=>e.status===`done`).forEach(e=>i(e.area).forEach(t=>n(t,`place`,e.visit_date,e.name)));let l=new Map;e.trips.forEach(t=>{let r=c(t.date_text);l.set(t.slug,r),!t.area_prefix||!r||r>e.today||i(t.area_prefix).forEach(e=>n(e,`trip`,r,`${t.emoji||`✈️`} ${t.title}`))});let u=new Map(e.trips.map(e=>[e.slug,e]));e.ledger.filter(e=>e.kind===`expense`).forEach(e=>{let t=new Set;e.place_id!=null&&i(s.get(e.place_id)?.area).forEach(e=>t.add(e));let r=e.trip_slug?u.get(e.trip_slug):void 0,a=r?l.get(r.slug):null;r?.area_prefix&&(!a||e.spent_on>=a)&&i(r.area_prefix).forEach(e=>t.add(e)),t.forEach(t=>n(t,`ledger`,e.spent_on,e.note||`記帳`))}),e.achievements.forEach(e=>{let t=new Set;e.place_ids.forEach(e=>i(s.get(e)?.area).forEach(e=>t.add(e))),t.forEach(t=>n(t,`achievement`,e.date,`${e.emoji||`🏆`} ${e.title}`))});let d=new Map;e.stamps.forEach(e=>{let t=r(e.county);d.set(t,e),n(t,`stamp`,e.stamped_on,e.stamped_by||``)}),a.forEach(e=>{let r=t.get(e.key);r?.length&&n(e.parent,`badge`,v(r.map(e=>e.date)),`${e.stamp} ${e.key}`)});let f=new Map;return[...o,...a.map(e=>e.key)].forEach(e=>{let n=t.get(e)??[],r=d.get(e)??null,i=e=>n.filter(t=>t.via===e),a=[],o=i(`place`);o.length&&a.push({via:`place`,date:v(o.map(e=>e.date)),text:`🏁 去過 ${y(o.map(e=>e.name),`個地點`)}`}),i(`trip`).forEach(e=>a.push({via:`trip`,date:e.date,text:`${e.name}（旅行出發）`}));let s=i(`ledger`);s.length&&a.push({via:`ledger`,date:v(s.map(e=>e.date)),text:`💰 在這裡記過 ${s.length} 筆帳`}),i(`achievement`).forEach(e=>a.push({via:`achievement`,date:e.date,text:`${e.name}（成就解鎖）`})),i(`badge`).forEach(e=>a.push({via:`badge`,date:e.date,text:`${e.name} 的章`})),r&&a.push({via:`stamp`,date:r.stamped_on,text:`🏮 手動蓋章${r.stamped_by?` · ${r.stamped_by}`:``}${r.note?`：${r.note}`:``}`}),a.sort((e,t)=>(e.date||`9999`).localeCompare(t.date||`9999`)),f.set(e,{key:e,evidence:a,first:v(a.map(e=>e.date)),stamp:r})}),f}var x=e=>!!e&&e.evidence.length>0;function S(e){return o.filter(t=>x(e.get(t))).length}function C(e,t,n=3){let r=new Map(e.places.map(e=>[e.id,e])),i=e.guides.map(e=>({id:e.id,trip_key:e.trip_key,seasons:e.seasons,areas:e.stops.map(e=>e.place_id==null?null:r.get(e.place_id)?.area)})),a=new Set(o.filter(e=>x(t.get(e))));return l(i,a,e.today).slice(0,n).map(e=>({key:e.key,guides:e.units,guideIds:e.list.map(e=>e.id),km:e.km,window:e.window,score:e.score,why:e.why}))}var w=t=>e[t]?.short??t,T=t=>e[t]?.stamp??a.find(e=>e.key===t)?.stamp??`🏮`,E=t=>e[t]?.motif??a.find(e=>e.key===t)?.motif??``;function D(e){let t=f.map(e=>`<g class="adv-cmap-inset adv-light-inset" data-light-key="${e.name}">
      <rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" rx="8" />
      <text x="${e.x+6}" y="${e.y+e.h-6}">${e.name===`連江縣`?`馬祖`:`金門`}</text>
    </g>`).join(``),n=p.map(t=>{let n=x(e.get(t.name));return`<path class="adv-light-county ${n?`is-lit`:``}" d="${t.d}" data-light-key="${t.name}" role="button" tabindex="0"
      aria-label="${w(t.name)}${n?` 已點亮`:` 還沒點亮`}"><title>${w(t.name)}${n?` 🏮`:``}</title></path>`}).join(``),r=new Set,i=p.filter(t=>x(e.get(t.name))&&!r.has(t.name)&&r.add(t.name)).map(e=>`<text class="adv-light-lantern" x="${e.x}" y="${e.y}" aria-hidden="true">🏮</text>`).join(``);return`<svg class="adv-cmap-svg adv-light-svg" viewBox="${d}" role="group" aria-label="點亮台灣地圖">${t}${n}${i}</svg>`}function O(e,t,n=``){let r=x(t);return`<button type="button" class="adv-light-tile ${r?`is-lit`:``} ${n}" data-light-key="${m(e)}" aria-label="${m(w(e))}${r?` 已點亮`:` 還沒點亮`}">
    <span class="adv-light-stamp" aria-hidden="true">${r?T(e):`・`}</span>
    <span class="adv-light-tile-name">${m(w(e))}</span>
    <span class="adv-light-tile-date">${r?m(t?.first?t.first.slice(0,7).replace(`-`,`/`):`🏮`):`未點亮`}</span>
  </button>`}function k(e,t){return`<div class="adv-light-next">
    <div class="adv-light-next-head">
      <span class="adv-light-next-rank" aria-hidden="true">${t}</span>
      <span class="adv-light-next-stamp" aria-hidden="true">${T(e.key)}</span>
      <b>${m(w(e.key))}</b>
      <span class="adv-light-next-when">${m(u(e.window))}</span>
    </div>
    <ul class="adv-light-why">${e.why.map(e=>`<li>${m(e)}</li>`).join(``)}</ul>
    <div class="adv-card-actions">
      ${e.guides?`<button type="button" class="adv-card-btn adv-card-btn--primary" data-light-guides="${m(e.key)}">📚 看這裡的懶人包</button>`:``}
      <button type="button" class="adv-card-btn adv-card-btn--ghost" data-light-key="${m(e.key)}">🏮 看集章卡</button>
    </div>
  </div>`}function A(e,t,r){let i=b(t),s=S(i),c=C(t,i),l=i.get(n);e.innerHTML=`
    <div class="adv-light">
      <div class="adv-ach-rank">
        <span class="adv-ach-rank-title">🏮 已點亮 ${s}／22</span>
        <span class="adv-ach-rank-count">離島徽章 ${a.filter(e=>x(i.get(e.key))).length}／${a.length}</span>
      </div>
      <div class="adv-ach-progress adv-light-progress"><span style="width:${s/22*100}%"></span></div>
      <div class="adv-cmap adv-light-map">
        ${D(i)}
        <div class="adv-cmap-side">
          <p class="adv-cmap-hint">點縣市看集章卡。去過的地點、出發過的旅行、在當地記的帳、解鎖的成就都會自動點亮，也可以手動蓋章</p>
          ${x(l)?``:`<p class="adv-cmap-hint">🏠 ${n}是我們的主場，<button type="button" class="adv-cmap-clear" data-light-key="${n}">直接蓋章</button></p>`}
        </div>
      </div>
      <div class="adv-ach-subhead">🏝️ 離島徽章</div>
      <div class="adv-light-badges">
        ${[`澎湖縣`,`金門縣`,`連江縣`].map(e=>O(e,i.get(e),`is-island`)).join(``)}
        ${a.map(e=>O(e.key,i.get(e.key),`is-island is-extra`)).join(``)}
      </div>
      <div class="adv-ach-subhead">🧩 下一塊拼圖</div>
      ${c.length?`<div class="adv-light-nexts">${c.map((e,t)=>k(e,t+1)).join(``)}</div>
           ${c.some(e=>!e.window.official)?`<p class="adv-light-note">當天來回、兩天一夜配最近的週末；要排三天的才配國定連假（人事行政總處 116 年辦公日曆表）</p>`:``}`:`<p class="adv-empty">22 縣市全部點亮了 🎉</p>`}
      <div class="adv-ach-subhead">📮 集章冊 <span class="adv-ach-subhead-count">${s}</span></div>
      <div class="adv-light-grid">${o.map(e=>O(e,i.get(e))).join(``)}</div>
    </div>`;let u=e=>M(e,i.get(e),t.today,r);e.querySelectorAll(`[data-light-key]`).forEach(e=>{let t=e.dataset.lightKey;e.addEventListener(`click`,()=>u(t)),e.addEventListener(`keydown`,n=>{let r=n.key;e.tagName.toLowerCase()===`button`||r!==`Enter`&&r!==` `||(n.preventDefault(),u(t))})}),e.querySelectorAll(`[data-light-guides]`).forEach(e=>{e.addEventListener(`click`,()=>r.onShowGuides(e.dataset.lightGuides))})}var j={place:`去過的地點`,trip:`旅行`,ledger:`記帳`,achievement:`成就`,stamp:`手動蓋章`,badge:`離島徽章`};function M(t,n,r,i){let o=x(n),s=a.find(e=>e.key===t),c=e[t],l=n?.evidence??[],{root:u,close:d}=_(`
    <div class="adv-light-card ${o?`is-lit`:``}">
      <div class="adv-light-card-stamp" aria-hidden="true">
        <span class="adv-light-card-emoji">${T(t)}</span>
        <span class="adv-light-card-motif">${m(E(t))}</span>
      </div>
      <h3>${m(w(t))}${c?.short?`<small>（${m(t)}）</small>`:``}${s?`<small>（${m(s.parent)}）</small>`:``}</h3>
      <p class="adv-light-card-first">${o?`🏮 ${n?.first?`${m(n.first)} 第一次點亮`:`已點亮（日期不詳）`}`:`還沒點亮`}</p>
      ${l.length?`<ul class="adv-light-evidence">${l.map(e=>`<li><span class="adv-light-via">${j[e.via]}</span>${m(e.text)}${e.date?`<small> · ${m(e.date)}</small>`:``}</li>`).join(``)}</ul>`:`<p class="adv-light-card-hint">${m(c?.transport??s?.transport??``)}</p>`}
      <div class="adv-light-stamp-form" hidden>
        <label for="adv-light-date">哪天去的</label>
        <input type="date" id="adv-light-date" value="${m(n?.stamp?.stamped_on??r)}" max="${m(r)}" />
        <label for="adv-light-note">一句話記錄（可不填）</label>
        <textarea id="adv-light-note" maxlength="200" placeholder="例如：第一次一起吃到的那家">${m(n?.stamp?.note??``)}</textarea>
      </div>
      <div class="adv-modal-actions">
        <button class="adv-modal-btn adv-modal-btn--ghost" data-light-act="close">關閉</button>
        ${n?.stamp?`<button class="adv-modal-btn adv-modal-btn--ghost" data-light-act="unstamp">撤銷手動章</button>`:``}
        <button class="adv-modal-btn adv-modal-btn--primary" data-light-act="stamp">${n?.stamp?`✏️ 改章`:`🏮 蓋章`}</button>
      </div>
    </div>`),f=u.querySelector(`.adv-light-stamp-form`),p=u.querySelector(`[data-light-act="stamp"]`);u.querySelector(`[data-light-act="close"]`)?.addEventListener(`click`,d),p?.addEventListener(`click`,async()=>{if(f?.hidden){f.hidden=!1,p.textContent=`✅ 確定蓋章`;return}let e=u.querySelector(`#adv-light-date`)?.value||r,n=u.querySelector(`#adv-light-note`)?.value.trim()||``;e>r||(p.disabled=!0,await i.onStamp(t,e,n)?d():p.disabled=!1)}),u.querySelector(`[data-light-act="unstamp"]`)?.addEventListener(`click`,async()=>{let e=l.filter(e=>e.via!==`stamp`).length;await h(`撤銷「${m(w(t))}」的手動章？${e?`其他證據點亮的部分不受影響。`:`沒有其他證據，撤銷後會變回未點亮。`}`)&&await i.onUnstamp(t)&&d()})}export{e as COUNTY_INFO,o as COUNTY_KEYS,n as HOME_COUNTY,a as ISLAND_BADGES,s as badgeOf,b as computeLights,t as countyKeyOf,x as isLit,S as litCount,g as nextWindow,r as normArea,A as renderLightUp,C as suggestNext,c as tripStartDate,u as windowText};