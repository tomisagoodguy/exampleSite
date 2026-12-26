import{G as e,H as t,J as n,K as r,Q as i,U as a,X as o,Y as s,Z as c,q as l}from"./data-DVMyCTJ_.js";import"./ranking-CjhobzK-.js";import"./taste-CT7ihcip.js";import"./supabase-CPAp9c_z.js";import{B as u,X as d,a as f,g as p}from"./ui-41z_y1LC.js";import{n as m,o as h,r as g,s as _}from"./pairtaste-ChkVxXLr.js";function v(e,t){let n=new Map(e.places.map(e=>[e.id,e]));return{guides:e.guides.map(e=>h(e,n)),places:e.places.map(_),occasions:e.occasions,people:m(e.taste??null)?g(e.taste,t):null,saved:e.taste?.saved??null}}function y(e){let n=e.days.map((e,t)=>`D${t+1} ${e.info.guide.title.replace(/^.*?Day\s*\d+[^：:]*[：:]\s*/,``)}`).join(`／`);return{title:e.title.replace(/（懶人包拼的）$/,``),date_text:t(e),summary:n.length>140?`${n.slice(0,139)}…`:n,emoji:`🧳`,tags:[`🧳長假規劃器`],area_prefix:e.county}}function b(e,t,n){return new Promise(r=>{let{root:i,close:a}=p(`
      <h3>${f(e)}</h3>
      <div class="adv-tp-ask">${t}</div>
      <div class="adv-modal-actions">
        <button class="adv-modal-btn adv-modal-btn--ghost" data-tp-ask="no">取消</button>
        <button class="adv-modal-btn adv-modal-btn--primary" data-tp-ask="yes">${f(n)}</button>
      </div>
    `);i.querySelectorAll(`[data-tp-ask]`).forEach(e=>e.addEventListener(`click`,()=>{a(),r(e.dataset.tpAsk===`yes`)})),i.addEventListener(`click`,e=>e.target===i&&r(!1))})}function x(e,t){let n=[`${e.info.guide.stops.length} 站`,e.info.span].filter(Boolean).join(`・`),r=c(e.weather),i=e.weather?.rainChance!=null&&e.weather.rainChance>=60,a=s(e.rain),l=e.rain.kind===`guide`?`改走 <button type="button" class="adv-tp-link" data-tp-guide="${e.rain.guide.id}">${f(e.rain.guide.title)}</button>`:f(a);return`<li class="adv-tp-day${i?` is-wet`:``}">
      <div class="adv-tp-day__head"><span class="adv-tp-day__n">Day ${t+1}</span><span class="adv-tp-day__date">${o(e.date)}</span>${r?`<span class="adv-tp-day__wx">${r}</span>`:``}</div>
      <button type="button" class="adv-tp-link adv-tp-day__title" data-tp-guide="${e.info.guide.id}">${f(e.info.guide.title)}</button>
      <div class="adv-tp-day__meta">${f(n)}${e.info.district?`・📍 ${f(e.info.district)}`:``}</div>
      ${e.stay?`<div class="adv-tp-day__line">🛏️ 住 ${f(e.stay.area)}${e.stay.hints.length?`<span class="adv-tp-muted">（附近存過：${e.stay.hints.map(e=>f(e.name)).join(`、`)}）</span>`:``}</div>`:``}
      ${a?`<div class="adv-tp-day__line${i?` adv-tp-day__line--wet`:``}">☔ ${l}</div>`:``}
    </li>`}function S(t){let n=(t,n)=>`<div class="adv-tp-budget__row"><span>${t}</span><span>${e(n)}</span></div>`,r=t.ok==null?``:t.ok?`<div class="adv-tp-verdict is-ok">✅ 在預算 ${e(t.budget)} 內，還剩 ${e(t.budget-t.total)}</div>`:`<div class="adv-tp-verdict is-over">⚠️ 超過預算 ${e(t.total-t.budget)}</div>`;return`<div class="adv-tp-budget">
      <div class="adv-tp-budget__title">💰 花費估算（兩人）</div>
      ${n(`交通`,t.transport)}${n(`住宿`,t.stay)}${n(`吃`,t.food)}${n(`門票（懶人包有寫的）`,t.tickets)}
      <div class="adv-tp-budget__row adv-tp-budget__total"><span>合計</span><span>${e(t.total)}</span></div>
      ${r}
    </div>`}function C(e,n){return`<article class="adv-tp-opt" data-tp-opt="${n}">
      <header class="adv-tp-opt__head">
        <span class="adv-tp-opt__rank">方案 ${n+1}</span>
        <h4>${f(e.title)}</h4>
        <span class="adv-tp-muted">${f(e.county)}・${t(e)}</span>
      </header>
      ${e.reasons.length?`<div class="adv-tp-reasons">${e.reasons.map(e=>`<span class="adv-tp-reason">${f(e)}</span>`).join(``)}</div>`:``}
      <ol class="adv-tp-days">${e.days.map(x).join(``)}</ol>
      <div class="adv-tp-transport">${f(e.transportText)}</div>
      ${S(e.budget)}
      ${e.notes.length?`<ul class="adv-tp-notes">${e.notes.map(e=>`<li>${f(e)}</li>`).join(``)}</ul>`:``}
      <div class="adv-tp-actions">
        <button type="button" class="adv-card-btn adv-card-btn--primary" data-tp-act="schedule">📅 排進行程</button>
        <button type="button" class="adv-card-btn" data-tp-act="trip">✈️ 存成旅行卡片</button>
        <button type="button" class="adv-card-btn" data-tp-act="copy">📋 複製文字</button>
      </div>
    </article>`}var w=(e,t,n,r)=>`<button type="button" class="adv-guide-season${r?` is-active`:``}" ${e}="${t}" aria-pressed="${r}">${n}</button>`;function T(e){let t=d(),s={days:3,budget:null,startDate:r(t),transport:`public`,preferNew:!1},c=[],m=0,{root:h,close:g}=p(`
    <h3>🧳 長假規劃器</h3>
    <p class="adv-modal-hint">放幾天、帶多少預算，從全台懶人包幫你們湊一趟。交通、住宿、吃的都是<b>估算</b>，門票只算懶人包有寫的。</p>
    <label>放幾天</label>
    <div class="adv-gf-toggles" data-tp-group="days">${[2,3,4,5].map(e=>w(`data-tp-days`,String(e),`${e} 天`,e===s.days)).join(``)}</div>
    <label for="adv-tp-budget">兩人總預算（元，可留空）</label>
    <input type="number" id="adv-tp-budget" inputmode="numeric" min="0" step="500" placeholder="例如 15000" />
    <label for="adv-tp-start">出發日</label>
    <input type="date" id="adv-tp-start" value="${s.startDate}" min="${t}" />
    <label>交通</label>
    <div class="adv-gf-toggles" data-tp-group="transport">${w(`data-tp-transport`,`public`,`🚆 大眾運輸`,!0)}${w(`data-tp-transport`,`drive`,`🚗 開車`,!1)}</div>
    <div class="adv-gf-toggles">${w(`data-tp-new`,`1`,`🗺️ 優先沒去過的縣市`,!1)}</div>
    <div class="adv-tp-go"><button type="button" class="adv-modal-btn adv-modal-btn--primary" id="adv-tp-run">幫我排</button></div>
    <div class="adv-tp-results" id="adv-tp-results" aria-live="polite"></div>
    <div class="adv-modal-actions">
      <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-tp-close">關閉</button>
    </div>
  `);h.querySelector(`.adv-modal`)?.classList.add(`adv-modal--planner`);let _=h.querySelector(`#adv-tp-results`),x=(e,t)=>h.querySelectorAll(`[${e}]`).forEach(n=>{let r=n.getAttribute(e)===t;n.classList.toggle(`is-active`,r),n.setAttribute(`aria-pressed`,String(r))});h.querySelectorAll(`[data-tp-days]`).forEach(e=>e.addEventListener(`click`,()=>{s.days=Number(e.dataset.tpDays),x(`data-tp-days`,String(s.days))})),h.querySelectorAll(`[data-tp-transport]`).forEach(e=>e.addEventListener(`click`,()=>{s.transport=e.dataset.tpTransport,x(`data-tp-transport`,s.transport)})),h.querySelector(`[data-tp-new]`)?.addEventListener(`click`,e=>{s.preferNew=!s.preferNew;let t=e.currentTarget;t.classList.toggle(`is-active`,s.preferNew),t.setAttribute(`aria-pressed`,String(s.preferNew))}),h.querySelector(`#adv-tp-close`)?.addEventListener(`click`,g);let S=()=>{_.innerHTML=c.length?c.map(C).join(``):`<p class="adv-empty">湊不出這麼多天的行程，少一天或換個季節試試</p>`},T=async()=>{let o=h.querySelector(`#adv-tp-budget`).value.trim(),l=h.querySelector(`#adv-tp-start`).value;s.budget=o&&Math.max(0,Number(o))||null,s.startDate=/^\d{4}-\d{2}-\d{2}$/.test(l)&&l>=t?l:r(t);let u=++m,d=v(e,s.startDate);if(c=n(d,{...s}),S(),_.scrollIntoView({behavior:`smooth`,block:`start`}),!(!a(s.startDate,t)||!c.length)){_.insertAdjacentHTML(`afterbegin`,`<p class="adv-tp-muted adv-tp-wxwait">🌦️ 查各天天氣中…</p>`);try{let e=await i(c,d,s,t);if(u!==m)return;c=e}catch(e){if(console.warn(`長假規劃器天氣查不到`,e),u!==m)return}S()}};h.querySelector(`#adv-tp-run`)?.addEventListener(`click`,()=>void T()),_.addEventListener(`click`,async t=>{let n=t.target,r=n.closest(`[data-tp-guide]`);if(r){g(),e.onOpenGuide(Number(r.dataset.tpGuide));return}let i=n.closest(`[data-tp-act]`),a=n.closest(`[data-tp-opt]`);if(!i||!a)return;let s=c[Number(a.dataset.tpOpt)];if(s){if(i.dataset.tpAct===`copy`)try{await navigator.clipboard.writeText(l(s)),u(`已複製，可以貼到 LINE 了`)}catch{u(`複製失敗`)}else if(i.dataset.tpAct===`schedule`){if(!await b(`排進行程？`,`<p>每天的懶人包各站會照順序定案到那天，已在行程中的地點跳過：</p><ul>${s.days.map(e=>`<li>${o(e.date)}：${f(e.info.guide.title)}</li>`).join(``)}</ul>`,`排進去`))return;let t=new Map(e.guides.map(e=>[e.id,e])),n=s.days.flatMap(e=>{let n=t.get(e.info.guide.id);return n?[{guide:n,date:e.date}]:[]});await e.onSchedule(n)}else if(i.dataset.tpAct===`trip`){let t=y(s);await b(`存成旅行卡片？`,`<p>會在「✈️ 旅行」新增一張卡片：</p><ul><li>${f(t.title)}（${f(t.date_text)}）</li><li>地圖範圍：${f(t.area_prefix)}</li></ul><p class="adv-tp-muted">介紹頁之後再補。</p>`,`存起來`)&&await e.onSaveTrip(t)}}})}export{T as openTripPlanner,y as tripInputFor};