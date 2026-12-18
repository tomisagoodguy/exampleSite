import{At as e,Dt as t,F as n,Mt as r,Nt as i,Ot as a,Pt as o,Tt as s,i as c,jt as l,kt as u,p as d,wt as f,z as p}from"./ui-DeaAZq0u.js";import"./ranking-CnO88vvk.js";import"./taste-CcJ1mOl4.js";import{n as m,o as h,r as g,s as _}from"./pairtaste-C4viE2Tb.js";import"./supabase-DwP5vXBm.js";function v(e,t){let n=new Map(e.places.map(e=>[e.id,e]));return{guides:e.guides.map(e=>h(e,n)),places:e.places.map(_),occasions:e.occasions,people:m(e.taste??null)?g(e.taste,t):null,saved:e.taste?.saved??null}}function y(e){let t=e.days.map((e,t)=>`D${t+1} ${e.info.guide.title.replace(/^.*?Day\s*\d+[^：:]*[：:]\s*/,``)}`).join(`／`);return{title:e.title.replace(/（懶人包拼的）$/,``),date_text:f(e),summary:t.length>140?`${t.slice(0,139)}…`:t,emoji:`🧳`,tags:[`🧳長假規劃器`],area_prefix:e.county}}function b(e,t,n){return new Promise(r=>{let{root:i,close:a}=d(`
      <h3>${c(e)}</h3>
      <div class="adv-tp-ask">${t}</div>
      <div class="adv-modal-actions">
        <button class="adv-modal-btn adv-modal-btn--ghost" data-tp-ask="no">取消</button>
        <button class="adv-modal-btn adv-modal-btn--primary" data-tp-ask="yes">${c(n)}</button>
      </div>
    `);i.querySelectorAll(`[data-tp-ask]`).forEach(e=>e.addEventListener(`click`,()=>{a(),r(e.dataset.tpAsk===`yes`)}))})}function x(e,t){let n=[`${e.info.guide.stops.length} 站`,e.info.span].filter(Boolean).join(`・`),a=i(e.weather),o=e.weather?.rainChance!=null&&e.weather.rainChance>=60,s=l(e.rain),u=e.rain.kind===`guide`?`改走 <button type="button" class="adv-tp-link" data-tp-guide="${e.rain.guide.id}">${c(e.rain.guide.title)}</button>`:c(s);return`<li class="adv-tp-day${o?` is-wet`:``}">
      <div class="adv-tp-day__head"><span class="adv-tp-day__n">Day ${t+1}</span><span class="adv-tp-day__date">${r(e.date)}</span>${a?`<span class="adv-tp-day__wx">${a}</span>`:``}</div>
      <button type="button" class="adv-tp-link adv-tp-day__title" data-tp-guide="${e.info.guide.id}">${c(e.info.guide.title)}</button>
      <div class="adv-tp-day__meta">${c(n)}${e.info.district?`・📍 ${c(e.info.district)}`:``}</div>
      ${e.stay?`<div class="adv-tp-day__line">🛏️ 住 ${c(e.stay.area)}${e.stay.hints.length?`<span class="adv-tp-muted">（附近存過：${e.stay.hints.map(e=>c(e.name)).join(`、`)}）</span>`:``}</div>`:``}
      ${s?`<div class="adv-tp-day__line${o?` adv-tp-day__line--wet`:``}">☔ ${u}</div>`:``}
    </li>`}function S(e){let n=(e,n)=>`<div class="adv-tp-budget__row"><span>${e}</span><span>${t(n)}</span></div>`,r=e.ok==null?``:e.ok?`<div class="adv-tp-verdict is-ok">✅ 在預算 ${t(e.budget)} 內，還剩 ${t(e.budget-e.total)}</div>`:`<div class="adv-tp-verdict is-over">⚠️ 超過預算 ${t(e.total-e.budget)}</div>`;return`<div class="adv-tp-budget">
      <div class="adv-tp-budget__title">💰 花費估算（兩人）</div>
      ${n(`交通`,e.transport)}${n(`住宿`,e.stay)}${n(`吃`,e.food)}${n(`門票（懶人包有寫的）`,e.tickets)}
      <div class="adv-tp-budget__row adv-tp-budget__total"><span>合計</span><span>${t(e.total)}</span></div>
      ${r}
    </div>`}function C(e,t){return`<article class="adv-tp-opt" data-tp-opt="${t}">
      <header class="adv-tp-opt__head">
        <span class="adv-tp-opt__rank">方案 ${t+1}</span>
        <h4>${c(e.title)}</h4>
        <span class="adv-tp-muted">${c(e.county)}・${f(e)}</span>
      </header>
      ${e.reasons.length?`<div class="adv-tp-reasons">${e.reasons.map(e=>`<span class="adv-tp-reason">${c(e)}</span>`).join(``)}</div>`:``}
      <ol class="adv-tp-days">${e.days.map(x).join(``)}</ol>
      <div class="adv-tp-transport">${c(e.transportText)}</div>
      ${S(e.budget)}
      ${e.notes.length?`<ul class="adv-tp-notes">${e.notes.map(e=>`<li>${c(e)}</li>`).join(``)}</ul>`:``}
      <div class="adv-tp-actions">
        <button type="button" class="adv-card-btn adv-card-btn--primary" data-tp-act="schedule">📅 排進行程</button>
        <button type="button" class="adv-card-btn" data-tp-act="trip">✈️ 存成旅行卡片</button>
        <button type="button" class="adv-card-btn" data-tp-act="copy">📋 複製文字</button>
      </div>
    </article>`}var w=(e,t,n,r)=>`<button type="button" class="adv-guide-season${r?` is-active`:``}" ${e}="${t}" aria-pressed="${r}">${n}</button>`;function T(t){let i=p(),l={days:3,budget:null,startDate:a(i),transport:`public`,preferNew:!1},f=[],m=0,{root:h,close:g}=d(`
    <h3>🧳 長假規劃器</h3>
    <p class="adv-modal-hint">放幾天、帶多少預算，從全台懶人包幫你們湊一趟。交通、住宿、吃的都是<b>估算</b>，門票只算懶人包有寫的。</p>
    <label>放幾天</label>
    <div class="adv-gf-toggles" data-tp-group="days">${[2,3,4,5].map(e=>w(`data-tp-days`,String(e),`${e} 天`,e===l.days)).join(``)}</div>
    <label for="adv-tp-budget">兩人總預算（元，可留空）</label>
    <input type="number" id="adv-tp-budget" inputmode="numeric" min="0" step="500" placeholder="例如 15000" />
    <label for="adv-tp-start">出發日</label>
    <input type="date" id="adv-tp-start" value="${l.startDate}" min="${i}" />
    <label>交通</label>
    <div class="adv-gf-toggles" data-tp-group="transport">${w(`data-tp-transport`,`public`,`🚆 大眾運輸`,!0)}${w(`data-tp-transport`,`drive`,`🚗 開車`,!1)}</div>
    <div class="adv-gf-toggles">${w(`data-tp-new`,`1`,`🗺️ 優先沒去過的縣市`,!1)}</div>
    <div class="adv-tp-go"><button type="button" class="adv-modal-btn adv-modal-btn--primary" id="adv-tp-run">幫我排</button></div>
    <div class="adv-tp-results" id="adv-tp-results" aria-live="polite"></div>
    <div class="adv-modal-actions">
      <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-tp-close">關閉</button>
    </div>
  `);h.querySelector(`.adv-modal`)?.classList.add(`adv-modal--planner`);let _=h.querySelector(`#adv-tp-results`),x=(e,t)=>h.querySelectorAll(`[${e}]`).forEach(n=>{let r=n.getAttribute(e)===t;n.classList.toggle(`is-active`,r),n.setAttribute(`aria-pressed`,String(r))});h.querySelectorAll(`[data-tp-days]`).forEach(e=>e.addEventListener(`click`,()=>{l.days=Number(e.dataset.tpDays),x(`data-tp-days`,String(l.days))})),h.querySelectorAll(`[data-tp-transport]`).forEach(e=>e.addEventListener(`click`,()=>{l.transport=e.dataset.tpTransport,x(`data-tp-transport`,l.transport)})),h.querySelector(`[data-tp-new]`)?.addEventListener(`click`,e=>{l.preferNew=!l.preferNew;let t=e.currentTarget;t.classList.toggle(`is-active`,l.preferNew),t.setAttribute(`aria-pressed`,String(l.preferNew))}),h.querySelector(`#adv-tp-close`)?.addEventListener(`click`,g);let S=()=>{_.innerHTML=f.length?f.map(C).join(``):`<p class="adv-empty">湊不出這麼多天的行程，少一天或換個季節試試</p>`},T=async()=>{let n=h.querySelector(`#adv-tp-budget`).value.trim(),r=h.querySelector(`#adv-tp-start`).value;l.budget=n&&Math.max(0,Number(n))||null,l.startDate=/^\d{4}-\d{2}-\d{2}$/.test(r)&&r>=i?r:a(i);let c=++m,u=v(t,l.startDate);if(f=e(u,{...l}),S(),_.scrollIntoView({behavior:`smooth`,block:`start`}),!(!s(l.startDate,i)||!f.length)){_.insertAdjacentHTML(`afterbegin`,`<p class="adv-tp-muted adv-tp-wxwait">🌦️ 查各天天氣中…</p>`);try{let e=await o(f,u,l,i);if(c!==m)return;f=e}catch(e){if(console.warn(`長假規劃器天氣查不到`,e),c!==m)return}S()}};h.querySelector(`#adv-tp-run`)?.addEventListener(`click`,()=>void T()),_.addEventListener(`click`,async e=>{let i=e.target,a=i.closest(`[data-tp-guide]`);if(a){g(),t.onOpenGuide(Number(a.dataset.tpGuide));return}let o=i.closest(`[data-tp-act]`),s=i.closest(`[data-tp-opt]`);if(!o||!s)return;let l=f[Number(s.dataset.tpOpt)];if(l){if(o.dataset.tpAct===`copy`)try{await navigator.clipboard.writeText(u(l)),n(`已複製，可以貼到 LINE 了`)}catch{n(`複製失敗`)}else if(o.dataset.tpAct===`schedule`){if(!await b(`排進行程？`,`<p>每天的懶人包各站會照順序定案到那天，已在行程中的地點跳過：</p><ul>${l.days.map(e=>`<li>${r(e.date)}：${c(e.info.guide.title)}</li>`).join(``)}</ul>`,`排進去`))return;let e=new Map(t.guides.map(e=>[e.id,e])),n=l.days.flatMap(t=>{let n=e.get(t.info.guide.id);return n?[{guide:n,date:t.date}]:[]});await t.onSchedule(n)}else if(o.dataset.tpAct===`trip`){let e=y(l);await b(`存成旅行卡片？`,`<p>會在「✈️ 旅行」新增一張卡片：</p><ul><li>${c(e.title)}（${c(e.date_text)}）</li><li>地圖範圍：${c(e.area_prefix)}</li></ul><p class="adv-tp-muted">介紹頁之後再補。</p>`,`存起來`)&&await t.onSaveTrip(e)}}})}export{T as openTripPlanner,y as tripInputFor};