import{i as e,p as t}from"./ui-TZm-Pn5v.js";import"./ranking-Bjp7sA3F.js";import"./taste-CpQZn4UL.js";import"./pairtaste-Cvou0Y3Y.js";import{$t as n,Bt as r,C as i,Gt as a,Ht as o,Qt as s,S as c,Ut as l,Vt as u,Wt as d,Xt as f,Yt as p,Zt as m,en as h,qt as g,rn as _,tn as v,zt as y}from"./supabase-DSciKi0S.js";var b=10,x=12,S=(t,n,r,i)=>`<button type="button" class="adv-guide-season${i?` is-active`:``}" ${t}="${e(n)}" aria-pressed="${i}">${e(r)}</button>`,C=t=>`<p class="adv-modal-hint">${e(t)}</p>`;function w(t,n){let r=t.sources.map(t=>`<a href="${e(t.url)}" target="_blank" rel="noopener">${e(t.title)}</a>`).join(`・`);return`<li class="adv-ff-item adv-feast-item">
    <div class="adv-feast-name">${n}. ${e(t.name)}</div>
    <div class="adv-ff-meta">${e([t.area,t.kinds.map(e=>l[e]).join(`・`)].filter(Boolean).join(`｜`))}</div>
    ${t.badges.length?`<div class="adv-ff-badges">${e(t.badges.join(`・`))}</div>`:``}
    <div class="adv-feast-price">💰 ${e(t.price)}</div>
    ${t.reason?`<p class="adv-feast-reason">${e(t.reason)}</p>`:``}
    ${t.buzz?`<div class="adv-ff-meta">💬 ${e(t.buzz)}（討論量，不是評分）</div>`:``}
    ${t.closedText?`<div class="adv-ff-meta">🗓️ ${e(t.closedText)}</div>`:``}
    ${t.closedUnknown?`<div class="adv-ff-hours is-warn">公休日沒確認，訂位時問一下</div>`:``}
    <div class="adv-feast-actions">
      ${t.phone?`<a class="adv-modal-btn adv-modal-btn--primary" href="tel:${e(t.phone.replace(/\D/g,``))}">📞 訂位 ${e(t.phone)}</a>`:``}
      <a class="adv-modal-btn adv-modal-btn--ghost" href="${e(t.url)}" target="_blank" rel="noopener">📍 地圖</a>
    </div>
    <div class="adv-ff-meta adv-ff-sources">來源：${r}${t.checkedAt?`｜${e(t.checkedAt)} 查的，訂位時再確認`:``}</div>
  </li>`}function T(l){let T=l.saved,E=p(l.occasions,T,l.today),D=E.some(e=>e.key===l.dateKey)?l.dateKey:null,O=null,k=`all`,A=`any`,j,M,{root:N,close:P}=t(`
    <h3>${a}</h3>
    ${C(`平常日、過節都能挑，跟 LINE 打「吃大餐」同一套。`)}
    <label>哪一天吃</label>
    <div class="adv-gf-toggles" id="adv-feast-dates"></div>
    <label class="adv-feast-other">📅 其他日子<input type="date" id="adv-feast-custom" min="${e(l.today)}"></label>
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
  `);N.querySelector(`.adv-modal`)?.classList.add(`adv-modal--planner`);let F=e=>N.querySelector(`#adv-feast-${e}`),I=F(`custom`);F(`close`).addEventListener(`click`,P);let L=()=>O??E.find(e=>e.key===D)?.date??null,R=()=>{F(`dates`).innerHTML=S(`data-feast-date`,``,y,!O&&!D)+E.map(e=>S(`data-feast-date`,e.key,`${e.emoji} ${e.label} ${f(e.date)}・${g(e.daysLeft)}`,!O&&e.key===D)).join(``),I.value=O??``;let e=[`all`,...d];F(`kinds`).innerHTML=e.map(e=>S(`data-feast-kind`,e,h(e),e===k)).join(``),F(`budgets`).innerHTML=u.map(e=>S(`data-feast-budget`,e,r[e].label,e===A)).join(``)},z=(t=``)=>{let n=T.map(t=>`<li><span>${e(t.label)}　${e(t.md.replace(`-`,`/`))}</span>
          <button type="button" class="adv-modal-btn adv-modal-btn--ghost" data-feast-remove="${e(t.key)}" aria-label="刪除 ${e(t.label)}">刪除</button></li>`).join(``);F(`saved`).innerHTML=`
      ${C(`⚠️ 存在這裡兩個人都看得到，每年會自動算下一次。`)}
      ${n?`<ul class="adv-feast-saved">${n}</ul>`:``}
      <div class="adv-feast-add">
        <input type="text" id="adv-feast-label" maxlength="${x}" placeholder="例如：生日" aria-label="名稱">
        <input type="date" id="adv-feast-md" aria-label="日期（年份不用管）">
        <button type="button" class="adv-modal-btn adv-modal-btn--primary" data-feast-add>存起來</button>
      </div>
      <p class="adv-feast-error" role="alert">${e(t)}</p>`},B=()=>{let t=F(`results`);if(j===void 0||M===void 0){t.innerHTML=C(`找店中…`);return}if(!j&&!M){t.innerHTML=`${C(o)}<div class="adv-tp-go"><button type="button" class="adv-modal-btn adv-modal-btn--ghost" data-feast-retry>🔄 再試一次</button></div>`;return}let n=L(),i=_(j??[],M??[],{kind:k,budget:A,date:n}),a=[...i.picks,...i.unknownPrice],s=i.picks.length?`符合的有 ${i.picks.length} 家${i.unknownPrice.length?`，另外 ${i.unknownPrice.length} 家價格沒查到排後面`:``}`:`沒有符合的店${A===`any`?`，換個類型看看`:``}${a.length?`；下面 ${a.length} 家價格沒查到，先給你參考`:``}`,c=[v(!!j,!!M),m(n),i.closed.length?`那天公休，先拿掉：${i.closed.join(`、`)}`:null].filter(e=>!!e);t.innerHTML=`
      <p class="adv-ff-head"><b>${e([n?f(n):y,h(k),r[A].label].filter(Boolean).join(`・`))}</b><br>${e(s)}</p>
      ${c.map(C).join(``)}
      ${!i.picks.length&&A!==`any`?`<div class="adv-tp-go"><button type="button" class="adv-modal-btn adv-modal-btn--primary" data-feast-any>💰 不限預算</button></div>`:``}
      ${a.length?`<ol class="adv-ff-list">${a.map((e,t)=>w(e,t+1)).join(``)}</ol>`:``}`},V=async()=>{j=void 0,M=void 0,B();let e=(e,t)=>t.catch(t=>(console.error(`吃大餐：${e}讀取失敗`,t),null)),[t,n]=await Promise.all([e(`精選店`,i()),e(`米其林名單`,c())]);j=t,M=n,B()},H=async e=>{let t=await l.saveDates(e);if(!t){z(`沒存成功，原本的日子還在，再試一次`);return}T=t,E=p(l.occasions,T,l.today),E.some(e=>e.key===D)||(D=null),z(),R(),B()},U=()=>{let e=F(`label`).value.trim(),t=F(`md`).value;if(!e||!/^\d{4}-\d{2}-\d{2}$/.test(t))return z(`名稱和日期都要填`);if(T.length>=b)return z(`最多存 ${b} 個日子`);H([...T,{key:`d${Date.now().toString(36)}`,label:e,md:t.slice(5)}])};I.addEventListener(`change`,()=>{O=I.value&&I.value>=l.today?I.value:null,R(),B()}),N.addEventListener(`click`,e=>{let t=e.target.closest(`button`);if(!t)return;let r=t.dataset;if(r.feastRemove)return void H(T.filter(e=>e.key!==r.feastRemove));if(r.feastAdd!==void 0)return U();if(r.feastRetry!==void 0)return void V();if(r.feastDate!==void 0)D=r.feastDate||null,O=null;else if(r.feastKind===`all`||n(r.feastKind))k=r.feastKind;else if(s(r.feastBudget))A=r.feastBudget;else if(r.feastAny!==void 0)A=`any`;else return;R(),B()}),R(),z(),V()}export{T as openFeast};