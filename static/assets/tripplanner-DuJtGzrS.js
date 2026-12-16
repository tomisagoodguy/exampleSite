import{At as e,Ct as t,Dt as n,Et as r,Mt as i,Nt as a,Ot as o,P as s,R as c,i as l,jt as u,kt as d,p as f,wt as p}from"./ui-BZLarTXF.js";import"./ranking-DkNNJhuQ.js";import"./taste-rXYMp7mN.js";import{n as m,o as h,r as g,s as _}from"./pairtaste-D8yfomQD.js";import"./supabase-PxUaLSFK.js";function v(e,t){let n=new Map(e.places.map(e=>[e.id,e]));return{guides:e.guides.map(e=>h(e,n)),places:e.places.map(_),occasions:e.occasions,people:m(e.taste??null)?g(e.taste,t):null}}function y(e){let n=e.days.map((e,t)=>`D${t+1} ${e.info.guide.title.replace(/^.*?Day\s*\d+[^：:]*[：:]\s*/,``)}`).join(`／`);return{title:e.title.replace(/（懶人包拼的）$/,``),date_text:t(e),summary:n.length>140?`${n.slice(0,139)}…`:n,emoji:`🧳`,tags:[`🧳長假規劃器`],area_prefix:e.county}}function b(e,t,n){return new Promise(r=>{let{root:i,close:a}=f(`
      <h3>${l(e)}</h3>
      <div class="adv-tp-ask">${t}</div>
      <div class="adv-modal-actions">
        <button class="adv-modal-btn adv-modal-btn--ghost" data-tp-ask="no">取消</button>
        <button class="adv-modal-btn adv-modal-btn--primary" data-tp-ask="yes">${l(n)}</button>
      </div>
    `);i.querySelectorAll(`[data-tp-ask]`).forEach(e=>e.addEventListener(`click`,()=>{a(),r(e.dataset.tpAsk===`yes`)}))})}function x(t,n){let r=[`${t.info.guide.stops.length} 站`,t.info.span].filter(Boolean).join(`・`),a=i(t.weather),o=t.weather?.rainChance!=null&&t.weather.rainChance>=60,s=e(t.rain),c=t.rain.kind===`guide`?`改走 <button type="button" class="adv-tp-link" data-tp-guide="${t.rain.guide.id}">${l(t.rain.guide.title)}</button>`:l(s);return`<li class="adv-tp-day${o?` is-wet`:``}">
      <div class="adv-tp-day__head"><span class="adv-tp-day__n">Day ${n+1}</span><span class="adv-tp-day__date">${u(t.date)}</span>${a?`<span class="adv-tp-day__wx">${a}</span>`:``}</div>
      <button type="button" class="adv-tp-link adv-tp-day__title" data-tp-guide="${t.info.guide.id}">${l(t.info.guide.title)}</button>
      <div class="adv-tp-day__meta">${l(r)}${t.info.district?`・📍 ${l(t.info.district)}`:``}</div>
      ${t.stay?`<div class="adv-tp-day__line">🛏️ 住 ${l(t.stay.area)}${t.stay.hints.length?`<span class="adv-tp-muted">（附近存過：${t.stay.hints.map(e=>l(e.name)).join(`、`)}）</span>`:``}</div>`:``}
      ${s?`<div class="adv-tp-day__line${o?` adv-tp-day__line--wet`:``}">☔ ${c}</div>`:``}
    </li>`}function S(e){let t=(e,t)=>`<div class="adv-tp-budget__row"><span>${e}</span><span>${r(t)}</span></div>`,n=e.ok==null?``:e.ok?`<div class="adv-tp-verdict is-ok">✅ 在預算 ${r(e.budget)} 內，還剩 ${r(e.budget-e.total)}</div>`:`<div class="adv-tp-verdict is-over">⚠️ 超過預算 ${r(e.total-e.budget)}</div>`;return`<div class="adv-tp-budget">
      <div class="adv-tp-budget__title">💰 花費估算（兩人）</div>
      ${t(`交通`,e.transport)}${t(`住宿`,e.stay)}${t(`吃`,e.food)}${t(`門票（懶人包有寫的）`,e.tickets)}
      <div class="adv-tp-budget__row adv-tp-budget__total"><span>合計</span><span>${r(e.total)}</span></div>
      ${n}
    </div>`}function C(e,n){return`<article class="adv-tp-opt" data-tp-opt="${n}">
      <header class="adv-tp-opt__head">
        <span class="adv-tp-opt__rank">方案 ${n+1}</span>
        <h4>${l(e.title)}</h4>
        <span class="adv-tp-muted">${l(e.county)}・${t(e)}</span>
      </header>
      ${e.reasons.length?`<div class="adv-tp-reasons">${e.reasons.map(e=>`<span class="adv-tp-reason">${l(e)}</span>`).join(``)}</div>`:``}
      <ol class="adv-tp-days">${e.days.map(x).join(``)}</ol>
      <div class="adv-tp-transport">${l(e.transportText)}</div>
      ${S(e.budget)}
      ${e.notes.length?`<ul class="adv-tp-notes">${e.notes.map(e=>`<li>${l(e)}</li>`).join(``)}</ul>`:``}
      <div class="adv-tp-actions">
        <button type="button" class="adv-card-btn adv-card-btn--primary" data-tp-act="schedule">📅 排進行程</button>
        <button type="button" class="adv-card-btn" data-tp-act="trip">✈️ 存成旅行卡片</button>
        <button type="button" class="adv-card-btn" data-tp-act="copy">📋 複製文字</button>
      </div>
    </article>`}var w=(e,t,n,r)=>`<button type="button" class="adv-guide-season${r?` is-active`:``}" ${e}="${t}" aria-pressed="${r}">${n}</button>`;function T(e){let t=c(),r={days:3,budget:null,startDate:n(t),transport:`public`,preferNew:!1},i=[],m=0,{root:h,close:g}=f(`
    <h3>🧳 長假規劃器</h3>
    <p class="adv-modal-hint">放幾天、帶多少預算，從全台懶人包幫你們湊一趟。交通、住宿、吃的都是<b>估算</b>，門票只算懶人包有寫的。</p>
    <label>放幾天</label>
    <div class="adv-gf-toggles" data-tp-group="days">${[2,3,4,5].map(e=>w(`data-tp-days`,String(e),`${e} 天`,e===r.days)).join(``)}</div>
    <label for="adv-tp-budget">兩人總預算（元，可留空）</label>
    <input type="number" id="adv-tp-budget" inputmode="numeric" min="0" step="500" placeholder="例如 15000" />
    <label for="adv-tp-start">出發日</label>
    <input type="date" id="adv-tp-start" value="${r.startDate}" min="${t}" />
    <label>交通</label>
    <div class="adv-gf-toggles" data-tp-group="transport">${w(`data-tp-transport`,`public`,`🚆 大眾運輸`,!0)}${w(`data-tp-transport`,`drive`,`🚗 開車`,!1)}</div>
    <div class="adv-gf-toggles">${w(`data-tp-new`,`1`,`🗺️ 優先沒去過的縣市`,!1)}</div>
    <div class="adv-tp-go"><button type="button" class="adv-modal-btn adv-modal-btn--primary" id="adv-tp-run">幫我排</button></div>
    <div class="adv-tp-results" id="adv-tp-results" aria-live="polite"></div>
    <div class="adv-modal-actions">
      <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-tp-close">關閉</button>
    </div>
  `);h.querySelector(`.adv-modal`)?.classList.add(`adv-modal--planner`);let _=h.querySelector(`#adv-tp-results`),x=(e,t)=>h.querySelectorAll(`[${e}]`).forEach(n=>{let r=n.getAttribute(e)===t;n.classList.toggle(`is-active`,r),n.setAttribute(`aria-pressed`,String(r))});h.querySelectorAll(`[data-tp-days]`).forEach(e=>e.addEventListener(`click`,()=>{r.days=Number(e.dataset.tpDays),x(`data-tp-days`,String(r.days))})),h.querySelectorAll(`[data-tp-transport]`).forEach(e=>e.addEventListener(`click`,()=>{r.transport=e.dataset.tpTransport,x(`data-tp-transport`,r.transport)})),h.querySelector(`[data-tp-new]`)?.addEventListener(`click`,e=>{r.preferNew=!r.preferNew;let t=e.currentTarget;t.classList.toggle(`is-active`,r.preferNew),t.setAttribute(`aria-pressed`,String(r.preferNew))}),h.querySelector(`#adv-tp-close`)?.addEventListener(`click`,g);let S=()=>{_.innerHTML=i.length?i.map(C).join(``):`<p class="adv-empty">湊不出這麼多天的行程，少一天或換個季節試試</p>`},T=async()=>{let o=h.querySelector(`#adv-tp-budget`).value.trim(),s=h.querySelector(`#adv-tp-start`).value;r.budget=o&&Math.max(0,Number(o))||null,r.startDate=/^\d{4}-\d{2}-\d{2}$/.test(s)&&s>=t?s:n(t);let c=++m,l=v(e,r.startDate);if(i=d(l,{...r}),S(),_.scrollIntoView({behavior:`smooth`,block:`start`}),!(!p(r.startDate,t)||!i.length)){_.insertAdjacentHTML(`afterbegin`,`<p class="adv-tp-muted adv-tp-wxwait">🌦️ 查各天天氣中…</p>`);try{let e=await a(i,l,r,t);if(c!==m)return;i=e}catch(e){if(console.warn(`長假規劃器天氣查不到`,e),c!==m)return}S()}};h.querySelector(`#adv-tp-run`)?.addEventListener(`click`,()=>void T()),_.addEventListener(`click`,async t=>{let n=t.target,r=n.closest(`[data-tp-guide]`);if(r){g(),e.onOpenGuide(Number(r.dataset.tpGuide));return}let a=n.closest(`[data-tp-act]`),c=n.closest(`[data-tp-opt]`);if(!a||!c)return;let d=i[Number(c.dataset.tpOpt)];if(d){if(a.dataset.tpAct===`copy`)try{await navigator.clipboard.writeText(o(d)),s(`已複製，可以貼到 LINE 了`)}catch{s(`複製失敗`)}else if(a.dataset.tpAct===`schedule`){if(!await b(`排進行程？`,`<p>每天的懶人包各站會照順序定案到那天，已在行程中的地點跳過：</p><ul>${d.days.map(e=>`<li>${u(e.date)}：${l(e.info.guide.title)}</li>`).join(``)}</ul>`,`排進去`))return;let t=new Map(e.guides.map(e=>[e.id,e])),n=d.days.flatMap(e=>{let n=t.get(e.info.guide.id);return n?[{guide:n,date:e.date}]:[]});await e.onSchedule(n)}else if(a.dataset.tpAct===`trip`){let t=y(d);await b(`存成旅行卡片？`,`<p>會在「✈️ 旅行」新增一張卡片：</p><ul><li>${l(t.title)}（${l(t.date_text)}）</li><li>地圖範圍：${l(t.area_prefix)}</li></ul><p class="adv-tp-muted">介紹頁之後再補。</p>`,`存起來`)&&await e.onSaveTrip(t)}}})}export{T as openTripPlanner,y as tripInputFor};