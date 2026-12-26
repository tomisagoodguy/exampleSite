import{A as e,B as t,F as n,H as r,I as i,L as a,N as o,P as s,R as c,V as l,j as u,z as d}from"./data-BqiiluwK.js";import"./ranking-CjhobzK-.js";import"./taste-CT7ihcip.js";import"./supabase-CPAp9c_z.js";import{B as f,X as p,a as m,g as h}from"./ui-D6w4zwns.js";import{n as g,o as _,r as v,s as y}from"./pairtaste-ChkVxXLr.js";function b(e,t){let n=new Map(e.places.map(e=>[e.id,e]));return{guides:e.guides.map(e=>_(e,n)),places:e.places.map(y),occasions:e.occasions,people:g(e.taste??null)?v(e.taste,t):null,saved:e.taste?.saved??null}}function x(t){let n=t.days.map((e,t)=>`D${t+1} ${e.info.guide.title.replace(/^.*?Day\s*\d+[^：:]*[：:]\s*/,``)}`).join(`／`);return{title:t.title.replace(/（懶人包拼的）$/,``),date_text:e(t),summary:n.length>140?`${n.slice(0,139)}…`:n,emoji:`🧳`,tags:[`🧳長假規劃器`],area_prefix:t.county}}function S(e,t,n){return new Promise(r=>{let{root:i,close:a}=h(`
      <h3>${m(e)}</h3>
      <div class="adv-tp-ask">${t}</div>
      <div class="adv-modal-actions">
        <button class="adv-modal-btn adv-modal-btn--ghost" data-tp-ask="no">取消</button>
        <button class="adv-modal-btn adv-modal-btn--primary" data-tp-ask="yes">${m(n)}</button>
      </div>
    `);i.querySelectorAll(`[data-tp-ask]`).forEach(e=>e.addEventListener(`click`,()=>{a(),r(e.dataset.tpAsk===`yes`)})),i.addEventListener(`click`,e=>e.target===i&&r(!1))})}function C(e,n){let r=[`${e.info.guide.stops.length} 站`,e.info.span].filter(Boolean).join(`・`),i=l(e.weather),a=e.weather?.rainChance!=null&&e.weather.rainChance>=60,o=d(e.rain),s=e.rain.kind===`guide`?`改走 <button type="button" class="adv-tp-link" data-tp-guide="${e.rain.guide.id}">${m(e.rain.guide.title)}</button>`:m(o);return`<li class="adv-tp-day${a?` is-wet`:``}">
      <div class="adv-tp-day__head"><span class="adv-tp-day__n">Day ${n+1}</span><span class="adv-tp-day__date">${t(e.date)}</span>${i?`<span class="adv-tp-day__wx">${i}</span>`:``}</div>
      <button type="button" class="adv-tp-link adv-tp-day__title" data-tp-guide="${e.info.guide.id}">${m(e.info.guide.title)}</button>
      <div class="adv-tp-day__meta">${m(r)}${e.info.district?`・📍 ${m(e.info.district)}`:``}</div>
      ${e.stay?`<div class="adv-tp-day__line">🛏️ 住 ${m(e.stay.area)}${e.stay.hints.length?`<span class="adv-tp-muted">（附近存過：${e.stay.hints.map(e=>m(e.name)).join(`、`)}）</span>`:``}</div>`:``}
      ${e.missed.length?`<div class="adv-tp-day__line adv-tp-day__line--missed">⏰ 來不及：${e.missed.map(e=>m(e.label)).join(`、`)}</div>`:``}
      ${o?`<div class="adv-tp-day__line${a?` adv-tp-day__line--wet`:``}">☔ ${s}</div>`:``}
    </li>`}function w(e){let t=(e,t)=>`<div class="adv-tp-budget__row"><span>${e}</span><span>${n(t)}</span></div>`,r=e.ok==null?``:e.ok?`<div class="adv-tp-verdict is-ok">✅ 在預算 ${n(e.budget)} 內，還剩 ${n(e.budget-e.total)}</div>`:`<div class="adv-tp-verdict is-over">⚠️ 超過預算 ${n(e.total-e.budget)}</div>`;return`<div class="adv-tp-budget">
      <div class="adv-tp-budget__title">💰 花費估算（兩人）</div>
      ${t(`交通`,e.transport)}${t(`住宿`,e.stay)}${t(`吃`,e.food)}${t(`門票（懶人包有寫的）`,e.tickets)}
      <div class="adv-tp-budget__row adv-tp-budget__total"><span>合計</span><span>${n(e.total)}</span></div>
      ${r}
    </div>`}function T(t,n){let r=o(t);return`<article class="adv-tp-opt" data-tp-opt="${n}">
      <header class="adv-tp-opt__head">
        <span class="adv-tp-opt__rank">方案 ${n+1}</span>
        <h4>${m(t.title)}</h4>
        <span class="adv-tp-muted">${m(t.county)}・${e(t)}</span>
      </header>
      ${t.reasons.length?`<div class="adv-tp-reasons">${t.reasons.map(e=>`<span class="adv-tp-reason">${m(e)}</span>`).join(``)}</div>`:``}
      ${r?`<p class="adv-tp-muted adv-tp-hours">${m(r)}</p>`:``}
      <ol class="adv-tp-days">${t.days.map(C).join(``)}</ol>
      <div class="adv-tp-transport">${m(t.transportText)}</div>
      ${w(t.budget)}
      ${t.notes.length?`<ul class="adv-tp-notes">${t.notes.map(e=>`<li>${m(e)}</li>`).join(``)}</ul>`:``}
      <div class="adv-tp-actions">
        <button type="button" class="adv-card-btn adv-card-btn--primary" data-tp-act="schedule">📅 排進行程</button>
        <button type="button" class="adv-card-btn" data-tp-act="trip">✈️ 存成旅行卡片</button>
        <button type="button" class="adv-card-btn" data-tp-act="copy">📋 複製文字</button>
      </div>
    </article>`}var E=(e,t,n,r)=>`<button type="button" class="adv-guide-season${r?` is-active`:``}" ${e}="${t}" aria-pressed="${r}">${n}</button>`;function D(e){let n=p(),o={days:3,budget:null,startDate:i(n),transport:`public`,preferNew:!1,slow:!1,avoidQueue:!1},l=[],d=0,{root:g,close:_}=h(`
    <h3>🧳 長假規劃器</h3>
    <p class="adv-modal-hint">放幾天、帶多少預算，從全台懶人包幫你們湊一趟。交通、住宿、吃的都是<b>估算</b>，門票只算懶人包有寫的。</p>
    <label>放幾天</label>
    <div class="adv-gf-toggles" data-tp-group="days">${[2,3,4,5].map(e=>E(`data-tp-days`,String(e),`${e} 天`,e===o.days)).join(``)}</div>
    <label for="adv-tp-budget">兩人總預算（元，可留空）</label>
    <input type="number" id="adv-tp-budget" inputmode="numeric" min="0" step="500" placeholder="例如 15000" />
    <label for="adv-tp-start">出發日</label>
    <input type="date" id="adv-tp-start" value="${o.startDate}" min="${n}" />
    <label>交通</label>
    <div class="adv-gf-toggles" data-tp-group="transport">${E(`data-tp-transport`,`public`,`🚆 大眾運輸`,!0)}${E(`data-tp-transport`,`drive`,`🚗 開車`,!1)}</div>
    <div class="adv-gf-toggles">${E(`data-tp-flag`,`preferNew`,`🗺️ 優先沒去過的縣市`,!1)}${E(`data-tp-flag`,`slow`,`🐢 慢步調（一天 4 站內）`,!1)}${E(`data-tp-flag`,`avoidQueue`,`🚫 避開排隊`,!1)}</div>
    <div class="adv-tp-times">
      <div><label for="adv-tp-depart">第一天幾點出門（可留空）</label><input type="time" id="adv-tp-depart" /></div>
      <div><label for="adv-tp-home">最後一天幾點前到家（可留空）</label><input type="time" id="adv-tp-home" /></div>
    </div>
    <div class="adv-tp-go"><button type="button" class="adv-modal-btn adv-modal-btn--primary" id="adv-tp-run">幫我排</button></div>
    <div class="adv-tp-results" id="adv-tp-results" aria-live="polite"></div>
    <div class="adv-modal-actions">
      <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-tp-close">關閉</button>
    </div>
  `);g.querySelector(`.adv-modal`)?.classList.add(`adv-modal--planner`);let v=g.querySelector(`#adv-tp-results`),y=(e,t)=>g.querySelectorAll(`[${e}]`).forEach(n=>{let r=n.getAttribute(e)===t;n.classList.toggle(`is-active`,r),n.setAttribute(`aria-pressed`,String(r))});g.querySelectorAll(`[data-tp-days]`).forEach(e=>e.addEventListener(`click`,()=>{o.days=Number(e.dataset.tpDays),y(`data-tp-days`,String(o.days))})),g.querySelectorAll(`[data-tp-transport]`).forEach(e=>e.addEventListener(`click`,()=>{o.transport=e.dataset.tpTransport,y(`data-tp-transport`,o.transport)})),g.querySelectorAll(`[data-tp-flag]`).forEach(e=>e.addEventListener(`click`,()=>{let t=e.dataset.tpFlag,n=!o[t];o[t]=n,e.classList.toggle(`is-active`,n),e.setAttribute(`aria-pressed`,String(n))})),g.querySelector(`#adv-tp-close`)?.addEventListener(`click`,_);let C=()=>{v.innerHTML=l.length?l.map(T).join(``):`<p class="adv-empty">湊不出這麼多天的行程，少一天或換個季節試試</p>`},w=async()=>{let t=g.querySelector(`#adv-tp-budget`).value.trim(),a=g.querySelector(`#adv-tp-start`).value;o.budget=t&&Math.max(0,Number(t))||null,o.startDate=/^\d{4}-\d{2}-\d{2}$/.test(a)&&a>=n?a:i(n),o.departAt=g.querySelector(`#adv-tp-depart`).value||null,o.homeBy=g.querySelector(`#adv-tp-home`).value||null;let s={...o},f=++d,p=b(e,o.startDate);if(l=c(p,s),C(),v.scrollIntoView({behavior:`smooth`,block:`start`}),!(!u(o.startDate,n)||!l.length)){v.insertAdjacentHTML(`afterbegin`,`<p class="adv-tp-muted adv-tp-wxwait">🌦️ 查各天天氣中…</p>`);try{let e=await r(l,p,s,n);if(f!==d)return;l=e}catch(e){if(console.warn(`長假規劃器天氣查不到`,e),f!==d)return}C()}};g.querySelector(`#adv-tp-run`)?.addEventListener(`click`,()=>void w()),v.addEventListener(`click`,async n=>{let r=n.target,i=r.closest(`[data-tp-guide]`);if(i){_(),e.onOpenGuide(Number(i.dataset.tpGuide));return}let o=r.closest(`[data-tp-act]`),c=r.closest(`[data-tp-opt]`);if(!o||!c)return;let u=l[Number(c.dataset.tpOpt)];if(u){if(o.dataset.tpAct===`copy`)try{await navigator.clipboard.writeText(a(u)),f(`已複製，可以貼到 LINE 了`)}catch{f(`複製失敗`)}else if(o.dataset.tpAct===`schedule`){let n=u.days.map(e=>`<li>${t(e.date)}：${m(e.info.guide.title)}</li>`).join(``),r=u.days.flatMap((e,t)=>{let n=new Set(s(e));return e.missed.filter(e=>e.placeId!=null&&n.has(e.placeId)).map(e=>`Day ${t+1} ${m(e.label)}`)});if(!await S(`排進行程？`,`<p>每天的懶人包各站會照順序定案到那天，已在行程中的地點跳過：</p><ul>${n}</ul>${r.length?`<p>⏰ 來不及、那天不會排：${r.join(`、`)}</p>`:``}`,`排進去`))return;let i=new Map(e.guides.map(e=>[e.id,e])),a=u.days.flatMap(e=>{let t=i.get(e.info.guide.id);return t?[{guide:t,date:e.date,skipPlaceIds:s(e)}]:[]});await e.onSchedule(a)}else if(o.dataset.tpAct===`trip`){let t=x(u);await S(`存成旅行卡片？`,`<p>會在「✈️ 旅行」新增一張卡片：</p><ul><li>${m(t.title)}（${m(t.date_text)}）</li><li>地圖範圍：${m(t.area_prefix)}</li></ul><p class="adv-tp-muted">介紹頁之後再補。</p>`,`存起來`)&&await e.onSaveTrip(t)}}})}export{D as openTripPlanner,x as tripInputFor};