import{i as e,n as t,r as n,s as r}from"./feedback-core-BQSIKmPh.js";var i=e=>e.replace(/[&<>"']/g,e=>({"&":`&amp;`,"<":`&lt;`,">":`&gt;`,'"':`&quot;`,"'":`&#39;`})[e]);function a(e){let r=t.map(t=>`<button type="button" class="adv-feedback__btn" data-fb-log="${e.log_id}" data-fb-rating="${t.rating}">${i(t.label)}</button>`).join(``);return`
    <li class="adv-feedback__item">
      <div class="adv-feedback__title">${i(e.title)}</div>
      <div class="adv-feedback__meta">${n(e.target_date)}・${e.kind===`weekly`?`每週推薦`:`去哪玩`}</div>
      <div class="adv-feedback__btns" role="group" aria-label="${i(e.title)} 喜不喜歡">${r}</div>
    </li>`}function o(t){return t.length?`<ul class="adv-feedback__history">${t.map(t=>`
      <li>
        <span class="adv-feedback__emoji" aria-hidden="true">${e(t.feedback)}</span>
        <span class="adv-feedback__htext"><b>${i(t.title)}</b><small>${n(t.target_date)}${t.feedback_by?`・${i(r(t.feedback_by))}`:``}</small></span>
      </li>`).join(``)}</ul>`:`<p class="adv-feedback__empty">還沒有回饋。週末去玩之後，週一 LINE 會問，也可以在這裡答。</p>`}var s=`adv_panel_open_feedback`;function c(){try{return localStorage.getItem(s)===`1`}catch{return!1}}function l(e){try{localStorage.setItem(s,e?`1`:`0`)}catch{}}function u(e,t,n){if(!t.pending.length&&!t.history.length&&!t.needIdentity){e.hidden=!0,e.innerHTML=``;return}e.hidden=!1;let r=t.pending.length?`📝 週末去了嗎？`:`📝 出遊回饋`,i=t.pending.length?`<span class="adv-panel__badge">待答 ${t.pending.length}</span>`:`<span class="adv-feedback__sub">跟 LINE 週一問的同一份</span>`;e.innerHTML=`
    <details class="adv-feedback adv-panel" aria-label="出遊回饋"${c()?` open`:``}>
      <summary class="adv-panel__summary adv-feedback__head">
        <span class="adv-panel__title">${r}</span>
        ${i}
      </summary>
      <div class="adv-panel__body adv-feedback__body">
        ${t.needIdentity?`<p class="adv-feedback__empty">先點右上角「設定身份」，就能在這裡回答週末那條喜不喜歡。</p>`:``}
        ${t.pending.length?`<ul class="adv-feedback__list">${t.pending.map(a).join(``)}</ul>`:``}
        ${t.history.length||t.pending.length?`
        <details class="adv-feedback__more" ${t.pending.length?``:`open`}>
          <summary>最近的回饋（${t.history.length}）</summary>
          ${o(t.history)}
        </details>`:``}
      </div>
    </details>`;let s=e.querySelector(`details.adv-panel`);s?.addEventListener(`toggle`,()=>l(s.open)),e.querySelectorAll(`[data-fb-log]`).forEach(e=>{e.addEventListener(`click`,async()=>{let r=t.pending.find(t=>String(t.log_id)===e.dataset.fbLog),i=e.dataset.fbRating;if(!r)return;let a=e.closest(`.adv-feedback__btns`);a?.querySelectorAll(`button`).forEach(e=>e.disabled=!0),e.classList.add(`is-active`),await n(r,i)||(a?.querySelectorAll(`button`).forEach(e=>e.disabled=!1),e.classList.remove(`is-active`))})})}export{u as renderFeedbackCard};