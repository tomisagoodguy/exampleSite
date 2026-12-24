import{At as e,Bt as t,Ft as n,It as r,Lt as i,Nt as a,Pt as o,Rt as s,U as c,a as l,g as u,jt as d,z as f,zt as p}from"./ui-CZZzLJ2M.js";import"./ranking-CnO88vvk.js";import"./taste-CcJ1mOl4.js";import{n as m,o as h,r as g,s as _}from"./pairtaste-AFKcKVu_.js";import"./supabase-BP2N7xkQ.js";function v(e,t){let n=new Map(e.places.map(e=>[e.id,e]));return{guides:e.guides.map(e=>h(e,n)),places:e.places.map(_),occasions:e.occasions,people:m(e.taste??null)?g(e.taste,t):null,saved:e.taste?.saved??null}}function y(t){let n=t.days.map((e,t)=>`D${t+1} ${e.info.guide.title.replace(/^.*?Day\s*\d+[^：:]*[：:]\s*/,``)}`).join(`／`);return{title:t.title.replace(/（懶人包拼的）$/,``),date_text:e(t),summary:n.length>140?`${n.slice(0,139)}…`:n,emoji:`🧳`,tags:[`🧳長假規劃器`],area_prefix:t.county}}function b(e,t,n){return new Promise(r=>{let{root:i,close:a}=u(`
      <h3>${l(e)}</h3>
      <div class="adv-tp-ask">${t}</div>
      <div class="adv-modal-actions">
        <button class="adv-modal-btn adv-modal-btn--ghost" data-tp-ask="no">取消</button>
        <button class="adv-modal-btn adv-modal-btn--primary" data-tp-ask="yes">${l(n)}</button>
      </div>
    `);i.querySelectorAll(`[data-tp-ask]`).forEach(e=>e.addEventListener(`click`,()=>{a(),r(e.dataset.tpAsk===`yes`)}))})}function x(e,t){let n=[`${e.info.guide.stops.length} 站`,e.info.span].filter(Boolean).join(`・`),r=p(e.weather),a=e.weather?.rainChance!=null&&e.weather.rainChance>=60,o=i(e.rain),c=e.rain.kind===`guide`?`改走 <button type="button" class="adv-tp-link" data-tp-guide="${e.rain.guide.id}">${l(e.rain.guide.title)}</button>`:l(o);return`<li class="adv-tp-day${a?` is-wet`:``}">
      <div class="adv-tp-day__head"><span class="adv-tp-day__n">Day ${t+1}</span><span class="adv-tp-day__date">${s(e.date)}</span>${r?`<span class="adv-tp-day__wx">${r}</span>`:``}</div>
      <button type="button" class="adv-tp-link adv-tp-day__title" data-tp-guide="${e.info.guide.id}">${l(e.info.guide.title)}</button>
      <div class="adv-tp-day__meta">${l(n)}${e.info.district?`・📍 ${l(e.info.district)}`:``}</div>
      ${e.stay?`<div class="adv-tp-day__line">🛏️ 住 ${l(e.stay.area)}${e.stay.hints.length?`<span class="adv-tp-muted">（附近存過：${e.stay.hints.map(e=>l(e.name)).join(`、`)}）</span>`:``}</div>`:``}
      ${o?`<div class="adv-tp-day__line${a?` adv-tp-day__line--wet`:``}">☔ ${c}</div>`:``}
    </li>`}function S(e){let t=(e,t)=>`<div class="adv-tp-budget__row"><span>${e}</span><span>${a(t)}</span></div>`,n=e.ok==null?``:e.ok?`<div class="adv-tp-verdict is-ok">✅ 在預算 ${a(e.budget)} 內，還剩 ${a(e.budget-e.total)}</div>`:`<div class="adv-tp-verdict is-over">⚠️ 超過預算 ${a(e.total-e.budget)}</div>`;return`<div class="adv-tp-budget">
      <div class="adv-tp-budget__title">💰 花費估算（兩人）</div>
      ${t(`交通`,e.transport)}${t(`住宿`,e.stay)}${t(`吃`,e.food)}${t(`門票（懶人包有寫的）`,e.tickets)}
      <div class="adv-tp-budget__row adv-tp-budget__total"><span>合計</span><span>${a(e.total)}</span></div>
      ${n}
    </div>`}function C(t,n){return`<article class="adv-tp-opt" data-tp-opt="${n}">
      <header class="adv-tp-opt__head">
        <span class="adv-tp-opt__rank">方案 ${n+1}</span>
        <h4>${l(t.title)}</h4>
        <span class="adv-tp-muted">${l(t.county)}・${e(t)}</span>
      </header>
      ${t.reasons.length?`<div class="adv-tp-reasons">${t.reasons.map(e=>`<span class="adv-tp-reason">${l(e)}</span>`).join(``)}</div>`:``}
      <ol class="adv-tp-days">${t.days.map(x).join(``)}</ol>
      <div class="adv-tp-transport">${l(t.transportText)}</div>
      ${S(t.budget)}
      ${t.notes.length?`<ul class="adv-tp-notes">${t.notes.map(e=>`<li>${l(e)}</li>`).join(``)}</ul>`:``}
      <div class="adv-tp-actions">
        <button type="button" class="adv-card-btn adv-card-btn--primary" data-tp-act="schedule">📅 排進行程</button>
        <button type="button" class="adv-card-btn" data-tp-act="trip">✈️ 存成旅行卡片</button>
        <button type="button" class="adv-card-btn" data-tp-act="copy">📋 複製文字</button>
      </div>
    </article>`}var w=(e,t,n,r)=>`<button type="button" class="adv-guide-season${r?` is-active`:``}" ${e}="${t}" aria-pressed="${r}">${n}</button>`;function T(e){let i=c(),a={days:3,budget:null,startDate:o(i),transport:`public`,preferNew:!1},p=[],m=0,{root:h,close:g}=u(`
    <h3>🧳 長假規劃器</h3>
    <p class="adv-modal-hint">放幾天、帶多少預算，從全台懶人包幫你們湊一趟。交通、住宿、吃的都是<b>估算</b>，門票只算懶人包有寫的。</p>
    <label>放幾天</label>
    <div class="adv-gf-toggles" data-tp-group="days">${[2,3,4,5].map(e=>w(`data-tp-days`,String(e),`${e} 天`,e===a.days)).join(``)}</div>
    <label for="adv-tp-budget">兩人總預算（元，可留空）</label>
    <input type="number" id="adv-tp-budget" inputmode="numeric" min="0" step="500" placeholder="例如 15000" />
    <label for="adv-tp-start">出發日</label>
    <input type="date" id="adv-tp-start" value="${a.startDate}" min="${i}" />
    <label>交通</label>
    <div class="adv-gf-toggles" data-tp-group="transport">${w(`data-tp-transport`,`public`,`🚆 大眾運輸`,!0)}${w(`data-tp-transport`,`drive`,`🚗 開車`,!1)}</div>
    <div class="adv-gf-toggles">${w(`data-tp-new`,`1`,`🗺️ 優先沒去過的縣市`,!1)}</div>
    <div class="adv-tp-go"><button type="button" class="adv-modal-btn adv-modal-btn--primary" id="adv-tp-run">幫我排</button></div>
    <div class="adv-tp-results" id="adv-tp-results" aria-live="polite"></div>
    <div class="adv-modal-actions">
      <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-tp-close">關閉</button>
    </div>
  `);h.querySelector(`.adv-modal`)?.classList.add(`adv-modal--planner`);let _=h.querySelector(`#adv-tp-results`),x=(e,t)=>h.querySelectorAll(`[${e}]`).forEach(n=>{let r=n.getAttribute(e)===t;n.classList.toggle(`is-active`,r),n.setAttribute(`aria-pressed`,String(r))});h.querySelectorAll(`[data-tp-days]`).forEach(e=>e.addEventListener(`click`,()=>{a.days=Number(e.dataset.tpDays),x(`data-tp-days`,String(a.days))})),h.querySelectorAll(`[data-tp-transport]`).forEach(e=>e.addEventListener(`click`,()=>{a.transport=e.dataset.tpTransport,x(`data-tp-transport`,a.transport)})),h.querySelector(`[data-tp-new]`)?.addEventListener(`click`,e=>{a.preferNew=!a.preferNew;let t=e.currentTarget;t.classList.toggle(`is-active`,a.preferNew),t.setAttribute(`aria-pressed`,String(a.preferNew))}),h.querySelector(`#adv-tp-close`)?.addEventListener(`click`,g);let S=()=>{_.innerHTML=p.length?p.map(C).join(``):`<p class="adv-empty">湊不出這麼多天的行程，少一天或換個季節試試</p>`},T=async()=>{let n=h.querySelector(`#adv-tp-budget`).value.trim(),s=h.querySelector(`#adv-tp-start`).value;a.budget=n&&Math.max(0,Number(n))||null,a.startDate=/^\d{4}-\d{2}-\d{2}$/.test(s)&&s>=i?s:o(i);let c=++m,l=v(e,a.startDate);if(p=r(l,{...a}),S(),_.scrollIntoView({behavior:`smooth`,block:`start`}),!(!d(a.startDate,i)||!p.length)){_.insertAdjacentHTML(`afterbegin`,`<p class="adv-tp-muted adv-tp-wxwait">🌦️ 查各天天氣中…</p>`);try{let e=await t(p,l,a,i);if(c!==m)return;p=e}catch(e){if(console.warn(`長假規劃器天氣查不到`,e),c!==m)return}S()}};h.querySelector(`#adv-tp-run`)?.addEventListener(`click`,()=>void T()),_.addEventListener(`click`,async t=>{let r=t.target,i=r.closest(`[data-tp-guide]`);if(i){g(),e.onOpenGuide(Number(i.dataset.tpGuide));return}let a=r.closest(`[data-tp-act]`),o=r.closest(`[data-tp-opt]`);if(!a||!o)return;let c=p[Number(o.dataset.tpOpt)];if(c){if(a.dataset.tpAct===`copy`)try{await navigator.clipboard.writeText(n(c)),f(`已複製，可以貼到 LINE 了`)}catch{f(`複製失敗`)}else if(a.dataset.tpAct===`schedule`){if(!await b(`排進行程？`,`<p>每天的懶人包各站會照順序定案到那天，已在行程中的地點跳過：</p><ul>${c.days.map(e=>`<li>${s(e.date)}：${l(e.info.guide.title)}</li>`).join(``)}</ul>`,`排進去`))return;let t=new Map(e.guides.map(e=>[e.id,e])),n=c.days.flatMap(e=>{let n=t.get(e.info.guide.id);return n?[{guide:n,date:e.date}]:[]});await e.onSchedule(n)}else if(a.dataset.tpAct===`trip`){let t=y(c);await b(`存成旅行卡片？`,`<p>會在「✈️ 旅行」新增一張卡片：</p><ul><li>${l(t.title)}（${l(t.date_text)}）</li><li>地圖範圍：${l(t.area_prefix)}</li></ul><p class="adv-tp-muted">介紹頁之後再補。</p>`,`存起來`)&&await e.onSaveTrip(t)}}})}export{T as openTripPlanner,y as tripInputFor};