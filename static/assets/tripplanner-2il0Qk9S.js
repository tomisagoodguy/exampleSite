import{Bt as e,Ft as t,Ht as n,It as r,Lt as i,Mt as a,Nt as o,P as s,Rt as c,Vt as l,i as u,p as d,q as f,zt as p}from"./ui-Dzvdiyb2.js";import"./ranking-DkNNJhuQ.js";import"./taste-rXYMp7mN.js";import{n as m,o as h,r as g,s as _}from"./pairtaste-D8yfomQD.js";import"./supabase-BPwTMEj3.js";function v(e,t){let n=new Map(e.places.map(e=>[e.id,e]));return{guides:e.guides.map(e=>h(e,n)),places:e.places.map(_),occasions:e.occasions,people:m(e.taste??null)?g(e.taste,t):null}}function y(e){let t=e.days.map((e,t)=>`D${t+1} ${e.info.guide.title.replace(/^.*?Day\s*\d+[^：:]*[：:]\s*/,``)}`).join(`／`);return{title:e.title.replace(/（懶人包拼的）$/,``),date_text:a(e),summary:t.length>140?`${t.slice(0,139)}…`:t,emoji:`🧳`,tags:[`🧳長假規劃器`],area_prefix:e.county}}function b(e,t,n){return new Promise(r=>{let{root:i,close:a}=d(`
      <h3>${u(e)}</h3>
      <div class="adv-tp-ask">${t}</div>
      <div class="adv-modal-actions">
        <button class="adv-modal-btn adv-modal-btn--ghost" data-tp-ask="no">取消</button>
        <button class="adv-modal-btn adv-modal-btn--primary" data-tp-ask="yes">${u(n)}</button>
      </div>
    `);i.querySelectorAll(`[data-tp-ask]`).forEach(e=>e.addEventListener(`click`,()=>{a(),r(e.dataset.tpAsk===`yes`)}))})}function x(t,n){let r=[`${t.info.guide.stops.length} 站`,t.info.span].filter(Boolean).join(`・`),i=l(t.weather),a=t.weather?.rainChance!=null&&t.weather.rainChance>=60,o=p(t.rain),s=t.rain.kind===`guide`?`改走 <button type="button" class="adv-tp-link" data-tp-guide="${t.rain.guide.id}">${u(t.rain.guide.title)}</button>`:u(o);return`<li class="adv-tp-day${a?` is-wet`:``}">
      <div class="adv-tp-day__head"><span class="adv-tp-day__n">Day ${n+1}</span><span class="adv-tp-day__date">${e(t.date)}</span>${i?`<span class="adv-tp-day__wx">${i}</span>`:``}</div>
      <button type="button" class="adv-tp-link adv-tp-day__title" data-tp-guide="${t.info.guide.id}">${u(t.info.guide.title)}</button>
      <div class="adv-tp-day__meta">${u(r)}${t.info.district?`・📍 ${u(t.info.district)}`:``}</div>
      ${t.stay?`<div class="adv-tp-day__line">🛏️ 住 ${u(t.stay.area)}${t.stay.hints.length?`<span class="adv-tp-muted">（附近存過：${t.stay.hints.map(e=>u(e.name)).join(`、`)}）</span>`:``}</div>`:``}
      ${o?`<div class="adv-tp-day__line${a?` adv-tp-day__line--wet`:``}">☔ ${s}</div>`:``}
    </li>`}function S(e){let n=(e,n)=>`<div class="adv-tp-budget__row"><span>${e}</span><span>${t(n)}</span></div>`,r=e.ok==null?``:e.ok?`<div class="adv-tp-verdict is-ok">✅ 在預算 ${t(e.budget)} 內，還剩 ${t(e.budget-e.total)}</div>`:`<div class="adv-tp-verdict is-over">⚠️ 超過預算 ${t(e.total-e.budget)}</div>`;return`<div class="adv-tp-budget">
      <div class="adv-tp-budget__title">💰 花費估算（兩人）</div>
      ${n(`交通`,e.transport)}${n(`住宿`,e.stay)}${n(`吃`,e.food)}${n(`門票（懶人包有寫的）`,e.tickets)}
      <div class="adv-tp-budget__row adv-tp-budget__total"><span>合計</span><span>${t(e.total)}</span></div>
      ${r}
    </div>`}function C(e,t){return`<article class="adv-tp-opt" data-tp-opt="${t}">
      <header class="adv-tp-opt__head">
        <span class="adv-tp-opt__rank">方案 ${t+1}</span>
        <h4>${u(e.title)}</h4>
        <span class="adv-tp-muted">${u(e.county)}・${a(e)}</span>
      </header>
      ${e.reasons.length?`<div class="adv-tp-reasons">${e.reasons.map(e=>`<span class="adv-tp-reason">${u(e)}</span>`).join(``)}</div>`:``}
      <ol class="adv-tp-days">${e.days.map(x).join(``)}</ol>
      <div class="adv-tp-transport">${u(e.transportText)}</div>
      ${S(e.budget)}
      ${e.notes.length?`<ul class="adv-tp-notes">${e.notes.map(e=>`<li>${u(e)}</li>`).join(``)}</ul>`:``}
      <div class="adv-tp-actions">
        <button type="button" class="adv-card-btn adv-card-btn--primary" data-tp-act="schedule">📅 排進行程</button>
        <button type="button" class="adv-card-btn" data-tp-act="trip">✈️ 存成旅行卡片</button>
        <button type="button" class="adv-card-btn" data-tp-act="copy">📋 複製文字</button>
      </div>
    </article>`}var w=(e,t,n,r)=>`<button type="button" class="adv-guide-season${r?` is-active`:``}" ${e}="${t}" aria-pressed="${r}">${n}</button>`;function T(t){let a=f(),l={days:3,budget:null,startDate:r(a),transport:`public`,preferNew:!1},p=[],m=0,{root:h,close:g}=d(`
    <h3>🧳 長假規劃器</h3>
    <p class="adv-modal-hint">放幾天、帶多少預算，從全台懶人包幫你們湊一趟。交通、住宿、吃的都是<b>估算</b>，門票只算懶人包有寫的。</p>
    <label>放幾天</label>
    <div class="adv-gf-toggles" data-tp-group="days">${[2,3,4,5].map(e=>w(`data-tp-days`,String(e),`${e} 天`,e===l.days)).join(``)}</div>
    <label for="adv-tp-budget">兩人總預算（元，可留空）</label>
    <input type="number" id="adv-tp-budget" inputmode="numeric" min="0" step="500" placeholder="例如 15000" />
    <label for="adv-tp-start">出發日</label>
    <input type="date" id="adv-tp-start" value="${l.startDate}" min="${a}" />
    <label>交通</label>
    <div class="adv-gf-toggles" data-tp-group="transport">${w(`data-tp-transport`,`public`,`🚆 大眾運輸`,!0)}${w(`data-tp-transport`,`drive`,`🚗 開車`,!1)}</div>
    <div class="adv-gf-toggles">${w(`data-tp-new`,`1`,`🗺️ 優先沒去過的縣市`,!1)}</div>
    <div class="adv-tp-go"><button type="button" class="adv-modal-btn adv-modal-btn--primary" id="adv-tp-run">幫我排</button></div>
    <div class="adv-tp-results" id="adv-tp-results" aria-live="polite"></div>
    <div class="adv-modal-actions">
      <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-tp-close">關閉</button>
    </div>
  `);h.querySelector(`.adv-modal`)?.classList.add(`adv-modal--planner`);let _=h.querySelector(`#adv-tp-results`),x=(e,t)=>h.querySelectorAll(`[${e}]`).forEach(n=>{let r=n.getAttribute(e)===t;n.classList.toggle(`is-active`,r),n.setAttribute(`aria-pressed`,String(r))});h.querySelectorAll(`[data-tp-days]`).forEach(e=>e.addEventListener(`click`,()=>{l.days=Number(e.dataset.tpDays),x(`data-tp-days`,String(l.days))})),h.querySelectorAll(`[data-tp-transport]`).forEach(e=>e.addEventListener(`click`,()=>{l.transport=e.dataset.tpTransport,x(`data-tp-transport`,l.transport)})),h.querySelector(`[data-tp-new]`)?.addEventListener(`click`,e=>{l.preferNew=!l.preferNew;let t=e.currentTarget;t.classList.toggle(`is-active`,l.preferNew),t.setAttribute(`aria-pressed`,String(l.preferNew))}),h.querySelector(`#adv-tp-close`)?.addEventListener(`click`,g);let S=()=>{_.innerHTML=p.length?p.map(C).join(``):`<p class="adv-empty">湊不出這麼多天的行程，少一天或換個季節試試</p>`},T=async()=>{let e=h.querySelector(`#adv-tp-budget`).value.trim(),i=h.querySelector(`#adv-tp-start`).value;l.budget=e&&Math.max(0,Number(e))||null,l.startDate=/^\d{4}-\d{2}-\d{2}$/.test(i)&&i>=a?i:r(a);let s=++m,u=v(t,l.startDate);if(p=c(u,{...l}),S(),_.scrollIntoView({behavior:`smooth`,block:`start`}),!(!o(l.startDate,a)||!p.length)){_.insertAdjacentHTML(`afterbegin`,`<p class="adv-tp-muted adv-tp-wxwait">🌦️ 查各天天氣中…</p>`);try{let e=await n(p,u,l,a);if(s!==m)return;p=e}catch(e){if(console.warn(`長假規劃器天氣查不到`,e),s!==m)return}S()}};h.querySelector(`#adv-tp-run`)?.addEventListener(`click`,()=>void T()),_.addEventListener(`click`,async n=>{let r=n.target,a=r.closest(`[data-tp-guide]`);if(a){g(),t.onOpenGuide(Number(a.dataset.tpGuide));return}let o=r.closest(`[data-tp-act]`),c=r.closest(`[data-tp-opt]`);if(!o||!c)return;let l=p[Number(c.dataset.tpOpt)];if(l){if(o.dataset.tpAct===`copy`)try{await navigator.clipboard.writeText(i(l)),s(`已複製，可以貼到 LINE 了`)}catch{s(`複製失敗`)}else if(o.dataset.tpAct===`schedule`){if(!await b(`排進行程？`,`<p>每天的懶人包各站會照順序定案到那天，已在行程中的地點跳過：</p><ul>${l.days.map(t=>`<li>${e(t.date)}：${u(t.info.guide.title)}</li>`).join(``)}</ul>`,`排進去`))return;let n=new Map(t.guides.map(e=>[e.id,e])),r=l.days.flatMap(e=>{let t=n.get(e.info.guide.id);return t?[{guide:t,date:e.date}]:[]});await t.onSchedule(r)}else if(o.dataset.tpAct===`trip`){let e=y(l);await b(`存成旅行卡片？`,`<p>會在「✈️ 旅行」新增一張卡片：</p><ul><li>${u(e.title)}（${u(e.date_text)}）</li><li>地圖範圍：${u(e.area_prefix)}</li></ul><p class="adv-tp-muted">介紹頁之後再補。</p>`,`存起來`)&&await t.onSaveTrip(e)}}})}export{T as openTripPlanner,y as tripInputFor};