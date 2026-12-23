import{Ft as e,H as t,It as n,Lt as r,Mt as i,Nt as a,Ot as o,Pt as s,R as c,Rt as l,a as u,h as d,jt as f,kt as p}from"./ui-Dl3WH0nU.js";import"./ranking-CnO88vvk.js";import"./taste-CcJ1mOl4.js";import{n as m,o as h,r as g,s as _}from"./pairtaste-AFKcKVu_.js";import"./supabase-BDd8m88P.js";function v(e,t){let n=new Map(e.places.map(e=>[e.id,e]));return{guides:e.guides.map(e=>h(e,n)),places:e.places.map(_),occasions:e.occasions,people:m(e.taste??null)?g(e.taste,t):null,saved:e.taste?.saved??null}}function y(e){let t=e.days.map((e,t)=>`D${t+1} ${e.info.guide.title.replace(/^.*?Day\s*\d+[^：:]*[：:]\s*/,``)}`).join(`／`);return{title:e.title.replace(/（懶人包拼的）$/,``),date_text:o(e),summary:t.length>140?`${t.slice(0,139)}…`:t,emoji:`🧳`,tags:[`🧳長假規劃器`],area_prefix:e.county}}function b(e,t,n){return new Promise(r=>{let{root:i,close:a}=d(`
      <h3>${u(e)}</h3>
      <div class="adv-tp-ask">${t}</div>
      <div class="adv-modal-actions">
        <button class="adv-modal-btn adv-modal-btn--ghost" data-tp-ask="no">取消</button>
        <button class="adv-modal-btn adv-modal-btn--primary" data-tp-ask="yes">${u(n)}</button>
      </div>
    `);i.querySelectorAll(`[data-tp-ask]`).forEach(e=>e.addEventListener(`click`,()=>{a(),r(e.dataset.tpAsk===`yes`)}))})}function x(t,i){let a=[`${t.info.guide.stops.length} 站`,t.info.span].filter(Boolean).join(`・`),o=r(t.weather),s=t.weather?.rainChance!=null&&t.weather.rainChance>=60,c=e(t.rain),l=t.rain.kind===`guide`?`改走 <button type="button" class="adv-tp-link" data-tp-guide="${t.rain.guide.id}">${u(t.rain.guide.title)}</button>`:u(c);return`<li class="adv-tp-day${s?` is-wet`:``}">
      <div class="adv-tp-day__head"><span class="adv-tp-day__n">Day ${i+1}</span><span class="adv-tp-day__date">${n(t.date)}</span>${o?`<span class="adv-tp-day__wx">${o}</span>`:``}</div>
      <button type="button" class="adv-tp-link adv-tp-day__title" data-tp-guide="${t.info.guide.id}">${u(t.info.guide.title)}</button>
      <div class="adv-tp-day__meta">${u(a)}${t.info.district?`・📍 ${u(t.info.district)}`:``}</div>
      ${t.stay?`<div class="adv-tp-day__line">🛏️ 住 ${u(t.stay.area)}${t.stay.hints.length?`<span class="adv-tp-muted">（附近存過：${t.stay.hints.map(e=>u(e.name)).join(`、`)}）</span>`:``}</div>`:``}
      ${c?`<div class="adv-tp-day__line${s?` adv-tp-day__line--wet`:``}">☔ ${l}</div>`:``}
    </li>`}function S(e){let t=(e,t)=>`<div class="adv-tp-budget__row"><span>${e}</span><span>${f(t)}</span></div>`,n=e.ok==null?``:e.ok?`<div class="adv-tp-verdict is-ok">✅ 在預算 ${f(e.budget)} 內，還剩 ${f(e.budget-e.total)}</div>`:`<div class="adv-tp-verdict is-over">⚠️ 超過預算 ${f(e.total-e.budget)}</div>`;return`<div class="adv-tp-budget">
      <div class="adv-tp-budget__title">💰 花費估算（兩人）</div>
      ${t(`交通`,e.transport)}${t(`住宿`,e.stay)}${t(`吃`,e.food)}${t(`門票（懶人包有寫的）`,e.tickets)}
      <div class="adv-tp-budget__row adv-tp-budget__total"><span>合計</span><span>${f(e.total)}</span></div>
      ${n}
    </div>`}function C(e,t){return`<article class="adv-tp-opt" data-tp-opt="${t}">
      <header class="adv-tp-opt__head">
        <span class="adv-tp-opt__rank">方案 ${t+1}</span>
        <h4>${u(e.title)}</h4>
        <span class="adv-tp-muted">${u(e.county)}・${o(e)}</span>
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
    </article>`}var w=(e,t,n,r)=>`<button type="button" class="adv-guide-season${r?` is-active`:``}" ${e}="${t}" aria-pressed="${r}">${n}</button>`;function T(e){let r=t(),o={days:3,budget:null,startDate:i(r),transport:`public`,preferNew:!1},f=[],m=0,{root:h,close:g}=d(`
    <h3>🧳 長假規劃器</h3>
    <p class="adv-modal-hint">放幾天、帶多少預算，從全台懶人包幫你們湊一趟。交通、住宿、吃的都是<b>估算</b>，門票只算懶人包有寫的。</p>
    <label>放幾天</label>
    <div class="adv-gf-toggles" data-tp-group="days">${[2,3,4,5].map(e=>w(`data-tp-days`,String(e),`${e} 天`,e===o.days)).join(``)}</div>
    <label for="adv-tp-budget">兩人總預算（元，可留空）</label>
    <input type="number" id="adv-tp-budget" inputmode="numeric" min="0" step="500" placeholder="例如 15000" />
    <label for="adv-tp-start">出發日</label>
    <input type="date" id="adv-tp-start" value="${o.startDate}" min="${r}" />
    <label>交通</label>
    <div class="adv-gf-toggles" data-tp-group="transport">${w(`data-tp-transport`,`public`,`🚆 大眾運輸`,!0)}${w(`data-tp-transport`,`drive`,`🚗 開車`,!1)}</div>
    <div class="adv-gf-toggles">${w(`data-tp-new`,`1`,`🗺️ 優先沒去過的縣市`,!1)}</div>
    <div class="adv-tp-go"><button type="button" class="adv-modal-btn adv-modal-btn--primary" id="adv-tp-run">幫我排</button></div>
    <div class="adv-tp-results" id="adv-tp-results" aria-live="polite"></div>
    <div class="adv-modal-actions">
      <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-tp-close">關閉</button>
    </div>
  `);h.querySelector(`.adv-modal`)?.classList.add(`adv-modal--planner`);let _=h.querySelector(`#adv-tp-results`),x=(e,t)=>h.querySelectorAll(`[${e}]`).forEach(n=>{let r=n.getAttribute(e)===t;n.classList.toggle(`is-active`,r),n.setAttribute(`aria-pressed`,String(r))});h.querySelectorAll(`[data-tp-days]`).forEach(e=>e.addEventListener(`click`,()=>{o.days=Number(e.dataset.tpDays),x(`data-tp-days`,String(o.days))})),h.querySelectorAll(`[data-tp-transport]`).forEach(e=>e.addEventListener(`click`,()=>{o.transport=e.dataset.tpTransport,x(`data-tp-transport`,o.transport)})),h.querySelector(`[data-tp-new]`)?.addEventListener(`click`,e=>{o.preferNew=!o.preferNew;let t=e.currentTarget;t.classList.toggle(`is-active`,o.preferNew),t.setAttribute(`aria-pressed`,String(o.preferNew))}),h.querySelector(`#adv-tp-close`)?.addEventListener(`click`,g);let S=()=>{_.innerHTML=f.length?f.map(C).join(``):`<p class="adv-empty">湊不出這麼多天的行程，少一天或換個季節試試</p>`},T=async()=>{let t=h.querySelector(`#adv-tp-budget`).value.trim(),n=h.querySelector(`#adv-tp-start`).value;o.budget=t&&Math.max(0,Number(t))||null,o.startDate=/^\d{4}-\d{2}-\d{2}$/.test(n)&&n>=r?n:i(r);let a=++m,c=v(e,o.startDate);if(f=s(c,{...o}),S(),_.scrollIntoView({behavior:`smooth`,block:`start`}),!(!p(o.startDate,r)||!f.length)){_.insertAdjacentHTML(`afterbegin`,`<p class="adv-tp-muted adv-tp-wxwait">🌦️ 查各天天氣中…</p>`);try{let e=await l(f,c,o,r);if(a!==m)return;f=e}catch(e){if(console.warn(`長假規劃器天氣查不到`,e),a!==m)return}S()}};h.querySelector(`#adv-tp-run`)?.addEventListener(`click`,()=>void T()),_.addEventListener(`click`,async t=>{let r=t.target,i=r.closest(`[data-tp-guide]`);if(i){g(),e.onOpenGuide(Number(i.dataset.tpGuide));return}let o=r.closest(`[data-tp-act]`),s=r.closest(`[data-tp-opt]`);if(!o||!s)return;let l=f[Number(s.dataset.tpOpt)];if(l){if(o.dataset.tpAct===`copy`)try{await navigator.clipboard.writeText(a(l)),c(`已複製，可以貼到 LINE 了`)}catch{c(`複製失敗`)}else if(o.dataset.tpAct===`schedule`){if(!await b(`排進行程？`,`<p>每天的懶人包各站會照順序定案到那天，已在行程中的地點跳過：</p><ul>${l.days.map(e=>`<li>${n(e.date)}：${u(e.info.guide.title)}</li>`).join(``)}</ul>`,`排進去`))return;let t=new Map(e.guides.map(e=>[e.id,e])),r=l.days.flatMap(e=>{let n=t.get(e.info.guide.id);return n?[{guide:n,date:e.date}]:[]});await e.onSchedule(r)}else if(o.dataset.tpAct===`trip`){let t=y(l);await b(`存成旅行卡片？`,`<p>會在「✈️ 旅行」新增一張卡片：</p><ul><li>${u(t.title)}（${u(t.date_text)}）</li><li>地圖範圍：${u(t.area_prefix)}</li></ul><p class="adv-tp-muted">介紹頁之後再補。</p>`,`存起來`)&&await e.onSaveTrip(t)}}})}export{T as openTripPlanner,y as tripInputFor};