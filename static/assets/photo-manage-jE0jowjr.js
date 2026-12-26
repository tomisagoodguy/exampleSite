import"./data-DVMyCTJ_.js";import"./ranking-CjhobzK-.js";import"./taste-CT7ihcip.js";import"./supabase-CPAp9c_z.js";import{a as e,g as t,it as n}from"./ui-41z_y1LC.js";import"./pairtaste-ChkVxXLr.js";var r=30;function i(n){return new Promise(r=>{let{root:i,close:a}=t(`
      <form>
        <h3>✏️ 編輯說明</h3>
        <textarea rows="3" maxlength="200" aria-label="照片說明" placeholder="寫一句說明（可不寫）">${e(n)}</textarea>
        <div class="adv-modal-actions">
          <button type="button" class="adv-modal-btn adv-modal-btn--ghost" data-act="cancel">取消</button>
          <button type="submit" class="adv-modal-btn adv-modal-btn--primary">存起來</button>
        </div>
      </form>
    `),o=i.querySelector(`textarea`),s=e=>{a(),r(e)};i.querySelector(`[data-act="cancel"]`)?.addEventListener(`click`,()=>s(null)),i.addEventListener(`click`,e=>e.target===i&&r(null)),i.querySelector(`form`)?.addEventListener(`submit`,e=>{e.preventDefault(),s(o.value.trim())}),o.focus()})}function a(n){return new Promise(i=>{let{root:a,close:o}=t(`
      <h3>📍 照片要掛到哪裡？</h3>
      <input type="search" placeholder="打地點或成就名稱" aria-label="搜尋地點或成就">
      <div class="adv-photo-targets"></div>
      <div class="adv-modal-actions">
        <button type="button" class="adv-modal-btn adv-modal-btn--ghost" data-act="cancel">取消</button>
      </div>
    `),s=a.querySelector(`input`),c=a.querySelector(`.adv-photo-targets`),l=()=>{let t=s.value.trim().toLowerCase(),i=n.filter(e=>`${e.name} ${e.detail}`.toLowerCase().includes(t));c.innerHTML=i.length?i.slice(0,r).map(t=>`
            <button type="button" class="adv-photo-target" data-target="${n.indexOf(t)}">
              <span>${t.kind===`achievement`?`🏆`:`📍`} ${e(t.name)}</span>
              ${t.detail?`<small>${e(t.detail)}</small>`:``}
            </button>`).join(``)+(i.length>r?`<p>還有 ${i.length-r} 個，打字縮小範圍</p>`:``):`<p>找不到。只能掛在行程裡的地點，或已解鎖的成就</p>`},u=e=>{o(),i(e)};s.addEventListener(`input`,l),c.addEventListener(`click`,e=>{let t=e.target.closest(`[data-target]`);t&&u(n[Number(t.dataset.target)])}),a.querySelector(`[data-act="cancel"]`)?.addEventListener(`click`,()=>u(null)),a.addEventListener(`click`,e=>e.target===a&&i(null)),l()})}function o(r,i,a){return new Promise(o=>{let s=[],c=new Set,l=r.flatMap(e=>e.record?[{photo:e,record:e.record}]:[]),u=!1,{root:d,close:f}=t(`
      <h3>☑️ 選取照片</h3>
      <div class="adv-photo-pick-head">
        <span role="status"></span>
        ${i.all?`<button type="button" class="adv-card-btn adv-card-btn--ghost" data-act="all"></button>`:``}
      </div>
      <div class="adv-photo-pick-grid">
        ${l.map(({photo:t,record:r})=>`
          <button type="button" class="adv-photo-pick" data-pick="${r.id}" aria-pressed="false">
            ${n(t,t.caption||r.target_name)}
            ${i.names?`<small>${e(r.target_name)}</small>`:``}
          </button>`).join(``)}
      </div>
      <div class="adv-modal-actions adv-photo-pick-actions">
        <button type="button" class="adv-modal-btn adv-modal-btn--ghost" data-act="cancel">關閉</button>
        ${a.map((e,t)=>`
          <button type="button" class="adv-modal-btn adv-modal-btn--${t===a.length-1?`primary`:`ghost`}" data-batch="${t}">${e.label}</button>`).join(``)}
      </div>
    `),p=d.querySelector(`[role="status"]`),m=d.querySelector(`[data-act="all"]`),h=()=>c.size===l.length,g=()=>{p.textContent=c.size?`已選 ${c.size} 張`:`點照片來選取`,d.querySelectorAll(`[data-pick]`).forEach(e=>{e.setAttribute(`aria-pressed`,String(c.has(Number(e.dataset.pick)))),e.disabled=u}),d.querySelectorAll(`[data-batch]`).forEach(e=>e.disabled=u||!c.size),m&&(m.textContent=h()?`全部取消`:`全選`,m.disabled=u)},_=()=>{f(),u||o(s)},v=async e=>{let t=l.map(e=>e.record).filter(e=>c.has(e.id));u=!0,g();let n=await e.run(t,e=>p.textContent=`處理中 ${e}／${t.length}`);u=!1,s.push(...n);let r=new Set(n.map(e=>e.id));l=l.filter(e=>!r.has(e.record.id)),r.forEach(e=>{c.delete(e),d.querySelector(`[data-pick="${e}"]`)?.remove()}),d.isConnected?r.size&&!c.size?_():g():o(s)};d.addEventListener(`click`,e=>{let t=e.target,n=t.closest(`[data-pick]`),r=t.closest(`[data-act]`)?.dataset.act,i=t.closest(`[data-batch]`)?.dataset.batch;if(t===d||r===`cancel`)_();else if(i)v(a[Number(i)]);else if(n||r===`all`){let e=Number(n?.dataset.pick);n?c.has(e)?c.delete(e):c.add(e):h()?c.clear():l.forEach(e=>c.add(e.record.id)),g()}}),g()})}export{i as askCaption,a as askTarget,o as openPhotoPicker};