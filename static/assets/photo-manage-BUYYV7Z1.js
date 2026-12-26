import"./data-DVMyCTJ_.js";import"./ranking-CjhobzK-.js";import"./taste-CT7ihcip.js";import"./supabase-CnoBUvzJ.js";import{a as e,g as t}from"./ui-nI0fsQBa.js";import"./pairtaste-ChkVxXLr.js";var n=30;function r(n){return new Promise(r=>{let{root:i,close:a}=t(`
      <form>
        <h3>✏️ 編輯說明</h3>
        <textarea rows="3" maxlength="200" aria-label="照片說明" placeholder="寫一句說明（可不寫）">${e(n)}</textarea>
        <div class="adv-modal-actions">
          <button type="button" class="adv-modal-btn adv-modal-btn--ghost" data-act="cancel">取消</button>
          <button type="submit" class="adv-modal-btn adv-modal-btn--primary">存起來</button>
        </div>
      </form>
    `),o=i.querySelector(`textarea`),s=e=>{a(),r(e)};i.querySelector(`[data-act="cancel"]`)?.addEventListener(`click`,()=>s(null)),i.addEventListener(`click`,e=>e.target===i&&r(null)),i.querySelector(`form`)?.addEventListener(`submit`,e=>{e.preventDefault(),s(o.value.trim())}),o.focus()})}function i(r){return new Promise(i=>{let{root:a,close:o}=t(`
      <h3>📍 照片要掛到哪裡？</h3>
      <input type="search" placeholder="打地點或成就名稱" aria-label="搜尋地點或成就">
      <div class="adv-photo-targets"></div>
      <div class="adv-modal-actions">
        <button type="button" class="adv-modal-btn adv-modal-btn--ghost" data-act="cancel">取消</button>
      </div>
    `),s=a.querySelector(`input`),c=a.querySelector(`.adv-photo-targets`),l=()=>{let t=s.value.trim().toLowerCase(),i=r.filter(e=>`${e.name} ${e.detail}`.toLowerCase().includes(t));c.innerHTML=i.length?i.slice(0,n).map(t=>`
            <button type="button" class="adv-photo-target" data-target="${r.indexOf(t)}">
              <span>${t.kind===`achievement`?`🏆`:`📍`} ${e(t.name)}</span>
              ${t.detail?`<small>${e(t.detail)}</small>`:``}
            </button>`).join(``)+(i.length>n?`<p>還有 ${i.length-n} 個，打字縮小範圍</p>`:``):`<p>找不到。只能掛在行程裡的地點，或已解鎖的成就</p>`},u=e=>{o(),i(e)};s.addEventListener(`input`,l),c.addEventListener(`click`,e=>{let t=e.target.closest(`[data-target]`);t&&u(r[Number(t.dataset.target)])}),a.querySelector(`[data-act="cancel"]`)?.addEventListener(`click`,()=>u(null)),a.addEventListener(`click`,e=>e.target===a&&i(null)),l()})}export{r as askCaption,i as askTarget};