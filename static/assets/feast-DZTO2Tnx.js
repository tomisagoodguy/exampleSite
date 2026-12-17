import{i as e,p as t}from"./ui-B8N01sZM.js";import"./ranking-Bjp7sA3F.js";import"./taste-CpQZn4UL.js";import"./pairtaste-Cvou0Y3Y.js";import{$t as n,Bt as r,C as i,Gt as a,Ht as o,Jt as s,Qt as c,S as l,Ut as u,Vt as d,Xt as f,Yt as p,Zt as m,qt as h,tn as g,zt as _}from"./supabase-B2U4xGQp.js";var v=10,y=12,b=(t,n,r,i)=>`<button type="button" class="adv-guide-season${i?` is-active`:``}" ${t}="${e(n)}" aria-pressed="${i}">${e(r)}</button>`,x=t=>`<p class="adv-modal-hint">${e(t)}</p>`;function S(t,n){let r=t.sources.map(t=>`<a href="${e(t.url)}" target="_blank" rel="noopener">${e(t.title)}</a>`).join(`・`);return`<li class="adv-ff-item adv-feast-item">
    <div class="adv-feast-name">${n}. ${e(t.name)}</div>
    <div class="adv-ff-meta">${e([t.area,t.kinds.map(e=>o[e]).join(`・`)].filter(Boolean).join(`｜`))}</div>
    ${t.badges.length?`<div class="adv-ff-badges">${e(t.badges.join(`・`))}</div>`:``}
    <div class="adv-feast-price">💰 ${e(t.price)}</div>
    ${t.reason?`<p class="adv-feast-reason">${e(t.reason)}</p>`:``}
    ${t.buzz?`<div class="adv-ff-meta">💬 ${e(t.buzz)}（討論量，不是評分）</div>`:``}
    ${t.closedUnknown?`<div class="adv-ff-hours is-warn">公休日沒確認，訂位時問一下</div>`:``}
    <div class="adv-feast-actions">
      ${t.phone?`<a class="adv-modal-btn adv-modal-btn--primary" href="tel:${e(t.phone.replace(/\D/g,``))}">📞 訂位 ${e(t.phone)}</a>`:``}
      <a class="adv-modal-btn adv-modal-btn--ghost" href="${e(t.url)}" target="_blank" rel="noopener">📍 地圖</a>
    </div>
    <div class="adv-ff-meta adv-ff-sources">來源：${r}${t.checkedAt?`｜${e(t.checkedAt)} 查的，訂位時再確認`:``}</div>
  </li>`}function C(o){let C=o.saved,w=h(o.occasions,C,o.today),T=w.some(e=>e.key===o.dateKey)?o.dateKey:w[0]?.key??null,E=null,D=null,O=`any`,k=5,A,j,{root:M,close:N}=t(`
    <h3>🥂 過節大餐</h3>
    ${x(`跟 LINE 打「過節大餐」是同一套。`)}
    <label>要過哪個日子</label>
    <div class="adv-gf-toggles" id="adv-feast-dates"></div>
    <label class="adv-feast-other">📅 其他日子<input type="date" id="adv-feast-custom" min="${e(o.today)}"></label>
    <details class="adv-ff-onelist" id="adv-feast-manage">
      <summary class="adv-modal-hint">🎂 存生日、紀念日</summary>
      <div id="adv-feast-saved"></div>
    </details>
    <label>想吃哪一種</label>
    <div class="adv-gf-toggles" id="adv-feast-kinds"></div>
    <label>一個人的預算（未含服務費）</label>
    <div class="adv-gf-toggles" id="adv-feast-budgets"></div>
    <div class="adv-tp-results" id="adv-feast-results" aria-live="polite"></div>
    <div class="adv-modal-actions">
      <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-feast-close">關閉</button>
    </div>
  `);M.querySelector(`.adv-modal`)?.classList.add(`adv-modal--planner`);let P=e=>M.querySelector(`#adv-feast-${e}`),F=P(`custom`);P(`close`).addEventListener(`click`,N);let I=()=>E??w.find(e=>e.key===T)?.date??null,L=()=>{P(`dates`).innerHTML=w.map(e=>b(`data-feast-date`,e.key,`${e.emoji} ${e.label} ${s(e.date)}・${a(e.daysLeft)}`,!E&&e.key===T)).join(``)||x(`節日這次沒讀到，直接在下面選日期。`),F.value=E??``;let e=[`all`,...u];P(`kinds`).innerHTML=e.map(e=>b(`data-feast-kind`,e,c(e),e===D)).join(``),P(`budgets`).innerHTML=r.map(e=>b(`data-feast-budget`,e,_[e].label,e===O)).join(``)},R=(t=``)=>{let n=C.map(t=>`<li><span>${e(t.label)}　${e(t.md.replace(`-`,`/`))}</span>
          <button type="button" class="adv-modal-btn adv-modal-btn--ghost" data-feast-remove="${e(t.key)}" aria-label="刪除 ${e(t.label)}">刪除</button></li>`).join(``);P(`saved`).innerHTML=`
      ${x(`⚠️ 存在這裡兩個人都看得到，每年會自動算下一次。`)}
      ${n?`<ul class="adv-feast-saved">${n}</ul>`:``}
      <div class="adv-feast-add">
        <input type="text" id="adv-feast-label" maxlength="${y}" placeholder="例如：生日" aria-label="名稱">
        <input type="date" id="adv-feast-md" aria-label="日期（年份不用管）">
        <button type="button" class="adv-modal-btn adv-modal-btn--primary" data-feast-add>存起來</button>
      </div>
      <p class="adv-feast-error" role="alert">${e(t)}</p>`},z=()=>{let t=P(`results`);if(!D){t.innerHTML=x(`選一種想吃的，或點「都可以」。`);return}if(A===void 0||j===void 0){t.innerHTML=x(`找店中…`);return}if(!A&&!j){t.innerHTML=`${x(d)}<div class="adv-tp-go"><button type="button" class="adv-modal-btn adv-modal-btn--ghost" data-feast-retry>🔄 再試一次</button></div>`;return}let r=I(),i=g(A??[],j??[],{kind:D,budget:O,date:r}),a=[...i.picks,...i.unknownPrice],o=i.picks.length?`符合的有 ${i.picks.length} 家${i.unknownPrice.length?`，另外 ${i.unknownPrice.length} 家價格沒查到排後面`:``}`:`沒有符合的店${O===`any`?`，換個類型看看`:``}${a.length?`；下面 ${a.length} 家價格沒查到，先給你參考`:``}`,l=[n(!!A,!!j),p(r),i.closed.length?`那天公休，先拿掉：${i.closed.join(`、`)}`:null].filter(e=>!!e);t.innerHTML=`
      <p class="adv-ff-head"><b>${e([r?s(r):``,c(D),_[O].label].filter(Boolean).join(`・`))}</b><br>${e(o)}</p>
      ${l.map(x).join(``)}
      ${!i.picks.length&&O!==`any`?`<div class="adv-tp-go"><button type="button" class="adv-modal-btn adv-modal-btn--primary" data-feast-any>💰 不限預算</button></div>`:``}
      ${a.length?`<ol class="adv-ff-list">${a.slice(0,k).map((e,t)=>S(e,t+1)).join(``)}</ol>`:``}
      ${k<a.length?`<div class="adv-tp-go"><button type="button" class="adv-modal-btn adv-modal-btn--ghost" data-feast-more>再看 ${Math.min(5,a.length-k)} 家</button></div>`:``}`},B=async()=>{A=void 0,j=void 0,z();let e=(e,t)=>t.catch(t=>(console.error(`過節大餐：${e}讀取失敗`,t),null)),[t,n]=await Promise.all([e(`精選店`,i()),e(`米其林名單`,l())]);A=t,j=n,z()},V=async e=>{let t=await o.saveDates(e);if(!t){R(`沒存成功，原本的日子還在，再試一次`);return}C=t,w=h(o.occasions,C,o.today),w.some(e=>e.key===T)||(T=w[0]?.key??null),R(),L(),z()},H=()=>{let e=P(`label`).value.trim(),t=P(`md`).value;if(!e||!/^\d{4}-\d{2}-\d{2}$/.test(t))return R(`名稱和日期都要填`);if(C.length>=v)return R(`最多存 ${v} 個日子`);V([...C,{key:`d${Date.now().toString(36)}`,label:e,md:t.slice(5)}])};F.addEventListener(`change`,()=>{E=F.value&&F.value>=o.today?F.value:null,k=5,L(),z()}),M.addEventListener(`click`,e=>{let t=e.target.closest(`button`);if(!t)return;let n=t.dataset;if(n.feastRemove)return void V(C.filter(e=>e.key!==n.feastRemove));if(n.feastAdd!==void 0)return H();if(n.feastRetry!==void 0)return void B();if(n.feastMore!==void 0)return k+=5,z();if(n.feastDate)T=n.feastDate,E=null;else if(n.feastKind===`all`||m(n.feastKind))D=n.feastKind;else if(f(n.feastBudget))O=n.feastBudget;else if(n.feastAny!==void 0)O=`any`;else return;k=5,L(),z()}),L(),R(),B()}export{C as openFeast};