import{i as e,p as t}from"./ui-54Fjvp9I.js";import"./ranking-CnO88vvk.js";import"./taste-CcJ1mOl4.js";import"./pairtaste-C4viE2Tb.js";import{C as n,Gt as r,Ht as i,Jt as a,Kt as o,Qt as s,S as c,Ut as l,Vt as u,Wt as d,Xt as f,Yt as p,an as m,cn as h,dn as g,en as _,fn as v,in as y,on as b,qt as x,rn as S,sn as C,tn as w,un as T,w as E}from"./supabase-88MN5JUx.js";var D=10,O=12,k=(t,n,r,i)=>`<button type="button" class="adv-guide-season${i?` is-active`:``}" ${t}="${e(n)}" aria-pressed="${i}">${e(r)}</button>`,A=t=>`<p class="adv-modal-hint">${e(t)}</p>`,j=t=>p.map(n=>{let r=Object.keys(t.reactions).filter(e=>t.reactions[e]===n);return`<button type="button" class="adv-guide-season${r.length?` is-active`:``}" data-feast-react="${n}" data-feast-key="${e(t.keys[0])}">${e(g(n))}${r.length?`<small>${e(r.join(`、`))}</small>`:``}</button>`}).join(``);function M(t,n){let r=t.sources.map(t=>`<a href="${e(t.url)}" target="_blank" rel="noopener">${e(t.title)}</a>`).join(`・`);return`<li class="adv-ff-item adv-feast-item" data-feast-no="${n}">
    ${t.explore?`<div class="adv-feast-explore">${e(d)}</div>`:``}
    <div class="adv-feast-name">${n}. ${e(t.name)}</div>
    <div class="adv-ff-meta">${e([t.area,t.kinds.map(e=>o[e]).join(`・`)].filter(Boolean).join(`｜`))}</div>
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
    <div class="adv-feast-react" role="group" aria-label="${e(t.name)}：你們覺得呢">${j(t)}</div>
    <div class="adv-ff-meta adv-ff-sources">來源：${r}${t.checkedAt?`｜${e(t.checkedAt)} 查的，訂位時再確認`:``}</div>
  </li>`}function N(o){let d=o.saved,p=_(o.occasions,d,o.today),g=p.some(e=>e.key===o.dateKey)?o.dateKey:null,N=null,P=`all`,F=`any`,I,L,R,z=new Map,{root:B,close:V}=t(`
    <h3>${f}</h3>
    ${A(`平常日、過節都能挑，跟 LINE 打「吃大餐」同一套。`)}
    <label>哪一天吃</label>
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
  `);B.querySelector(`.adv-modal`)?.classList.add(`adv-modal--planner`);let H=e=>B.querySelector(`#adv-feast-${e}`),U=H(`custom`);H(`close`).addEventListener(`click`,V);let W=()=>N??p.find(e=>e.key===g)?.date??null,G=()=>{H(`dates`).innerHTML=k(`data-feast-date`,``,u,!N&&!g)+p.map(e=>k(`data-feast-date`,e.key,`${e.emoji} ${e.label} ${w(e.date)}・${s(e.daysLeft)}`,!N&&e.key===g)).join(``),U.value=N??``;let e=[`all`,...x];H(`kinds`).innerHTML=e.map(e=>k(`data-feast-kind`,e,C(e),e===P)).join(``),H(`budgets`).innerHTML=l.map(e=>k(`data-feast-budget`,e,i[e].label,e===F)).join(``)},K=(t=``)=>{let n=d.map(t=>`<li><span>${e(t.label)}　${e(t.md.replace(`-`,`/`))}</span>
          <button type="button" class="adv-modal-btn adv-modal-btn--ghost" data-feast-remove="${e(t.key)}" aria-label="刪除 ${e(t.label)}">刪除</button></li>`).join(``);H(`saved`).innerHTML=`
      ${A(`⚠️ 存在這裡兩個人都看得到，每年會自動算下一次。`)}
      ${n?`<ul class="adv-feast-saved">${n}</ul>`:``}
      <div class="adv-feast-add">
        <input type="text" id="adv-feast-label" maxlength="${O}" placeholder="例如：生日" aria-label="名稱">
        <input type="date" id="adv-feast-md" aria-label="日期（年份不用管）">
        <button type="button" class="adv-modal-btn adv-modal-btn--primary" data-feast-add>存起來</button>
      </div>
      <p class="adv-feast-error" role="alert">${e(t)}</p>`},q=()=>{let t=H(`results`);if(I===void 0||L===void 0||R===void 0){t.innerHTML=A(`找店中…`);return}if(!I&&!L){t.innerHTML=`${A(r)}<div class="adv-tp-go"><button type="button" class="adv-modal-btn adv-modal-btn--ghost" data-feast-retry>🔄 再試一次</button></div>`;return}let n=W(),o=T(I??[],L??[],{kind:P,budget:F,date:n},R??void 0),s=[...o.picks,...o.unknownPrice];z=new Map([...s,...o.hidden].map(e=>[e.keys[0],e]));let c=o.picks.length?`符合的有 ${o.picks.length} 家${o.unknownPrice.length?`，另外 ${o.unknownPrice.length} 家價格沒查到排後面`:``}`:`沒有符合的店${F===`any`?`，換個類型看看`:``}${s.length?`；下面 ${s.length} 家價格沒查到，先給你參考`:``}`,l=[h(!!I,!!L),R?null:a,S(n),o.closed.length?`那天公休，先拿掉：${o.closed.join(`、`)}`:null].filter(e=>!!e);t.innerHTML=`
      <p class="adv-ff-head"><b>${e([n?w(n):u,C(P),i[F].label].filter(Boolean).join(`・`))}</b><br>${e(c)}</p>
      ${l.map(A).join(``)}
      ${!o.picks.length&&F!==`any`?`<div class="adv-tp-go"><button type="button" class="adv-modal-btn adv-modal-btn--primary" data-feast-any>💰 不限預算</button></div>`:``}
      ${s.length?`<ol class="adv-ff-list">${s.map((e,t)=>M(e,t+1)).join(``)}</ol>`:``}
      ${o.hidden.length?`<details class="adv-ff-onelist" id="adv-feast-hidden"><summary class="adv-modal-hint">👎 不要的店 ${o.hidden.length} 家</summary>${A(`再按一次 👎 就會放回來。`)}<ul class="adv-ff-list">${o.hidden.map(t=>`<li class="adv-ff-item adv-feast-item"><div class="adv-feast-name">${e(t.name)}</div><div class="adv-feast-react" role="group" aria-label="${e(t.name)}">${j(t)}</div></li>`).join(``)}</ul></details>`:``}`},J=async()=>{I=void 0,L=void 0,R=void 0,q();let e=(e,t)=>t.catch(t=>(console.error(`吃大餐：${e}讀取失敗`,t),null)),[t,r,i]=await Promise.all([e(`精選店`,E()),e(`米其林名單`,n()),e(`回饋`,c())]);I=t,L=r,R=i,q()},Y=async(e,t,n)=>{let r=z.get(t),i=e.closest(`.adv-feast-react`);if(!r||!i||i.dataset.busy)return;i.dataset.busy=`1`;let a=await o.react(r,n);if(delete i.dataset.busy,!a)return;let s={...r,reactions:v(r.keys,a)};z.set(t,s),i.innerHTML=j(s),i.querySelector(`[data-feast-react="${n}"]`)?.focus({preventScroll:!0}),i.closest(`.adv-feast-item`)?.classList.toggle(`is-noped`,Object.values(s.reactions).includes(`nope`)),R&&={...R,reactions:[...R.reactions.filter(e=>!r.keys.includes(e.shop_key)),...a]},c().then(e=>R=e).catch(e=>console.warn(`吃大餐：回饋重讀失敗`,e))},X=async e=>{let t=await o.saveDates(e);if(!t){K(`沒存成功，原本的日子還在，再試一次`);return}d=t,p=_(o.occasions,d,o.today),p.some(e=>e.key===g)||(g=null),K(),G(),q()},Z=()=>{let e=H(`label`).value.trim(),t=H(`md`).value;if(!e||!/^\d{4}-\d{2}-\d{2}$/.test(t))return K(`名稱和日期都要填`);if(d.length>=D)return K(`最多存 ${D} 個日子`);X([...d,{key:`d${Date.now().toString(36)}`,label:e,md:t.slice(5)}])};U.addEventListener(`change`,()=>{N=U.value&&U.value>=o.today?U.value:null,G(),q()}),B.addEventListener(`click`,e=>{let t=e.target.closest(`button`);if(!t)return;let n=t.dataset;if(n.feastKey&&b(n.feastReact))return void Y(t,n.feastKey,n.feastReact);if(n.feastRemove)return void X(d.filter(e=>e.key!==n.feastRemove));if(n.feastAdd!==void 0)return Z();if(n.feastRetry!==void 0)return void J();if(n.feastDate!==void 0)g=n.feastDate||null,N=null;else if(n.feastKind===`all`||m(n.feastKind))P=n.feastKind;else if(y(n.feastBudget))F=n.feastBudget;else if(n.feastAny!==void 0)F=`any`;else return;G(),q()}),G(),K(),J()}export{N as openFeast};