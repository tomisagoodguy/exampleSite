import"./data-BqiiluwK.js";import"./ranking-CjhobzK-.js";import"./taste-CT7ihcip.js";import{A as e,An as t,Cn as n,Dn as r,En as i,Fn as a,Nn as o,On as s,Pn as c,Sn as l,_n as u,bn as d,cn as f,dn as p,fn as m,gn as h,hn as g,j as _,jn as v,k as y,kn as b,ln as x,mn as S,pn as C,un as w,vn as T,wn as E}from"./supabase-CPAp9c_z.js";import{a as D,g as O}from"./ui-D6w4zwns.js";import"./pairtaste-ChkVxXLr.js";var k=10,A=12,j=(e,t,n,r)=>`<button type="button" class="adv-guide-season${r?` is-active`:``}" ${e}="${D(t)}" aria-pressed="${r}">${D(n)}</button>`,M=e=>`<p class="adv-modal-hint">${D(e)}</p>`,N=e=>u.map(t=>{let n=Object.keys(e.reactions).filter(n=>e.reactions[n]===t);return`<button type="button" class="adv-guide-season${n.length?` is-active`:``}" data-feast-react="${t}" data-feast-key="${D(e.keys[0])}">${D(c(t))}${n.length?`<small>${D(n.join(`、`))}</small>`:``}</button>`}).join(``);function P(e,t,n){let r=E(e.km,n),i=e.sources.map(e=>`<a href="${D(e.url)}" target="_blank" rel="noopener">${D(e.title)}</a>`).join(`・`);return`<li class="adv-ff-item adv-feast-item" data-feast-no="${t}">
    ${e.explore?`<div class="adv-feast-explore">${D(p)}</div>`:``}
    <div class="adv-feast-name">${t}. ${D(e.name)}</div>
    <div class="adv-ff-meta">${D([e.area,e.kinds.map(e=>S[e]).join(`・`)].filter(Boolean).join(`｜`))}</div>
    ${r?`<div class="adv-ff-meta">${D(r)}</div>`:``}
    ${e.badges.length?`<div class="adv-ff-badges">${D(e.badges.join(`・`))}</div>`:``}
    <div class="adv-feast-price">💰 ${D(e.price)}</div>
    ${e.reason?`<p class="adv-feast-reason">${D(e.reason)}</p>`:``}
    ${e.buzz?`<div class="adv-ff-meta">💬 ${D(e.buzz)}（討論量，不是評分）</div>`:``}
    ${e.closedText?`<div class="adv-ff-meta">🗓️ ${D(e.closedText)}</div>`:``}
    ${e.closedUnknown?`<div class="adv-ff-hours is-warn">公休日沒確認，訂位時問一下</div>`:``}
    <div class="adv-feast-actions">
      ${e.phone?`<a class="adv-modal-btn adv-modal-btn--primary" href="tel:${D(e.phone.replace(/\D/g,``))}">📞 訂位 ${D(e.phone)}</a>`:``}
      <a class="adv-modal-btn adv-modal-btn--ghost" href="${D(e.url)}" target="_blank" rel="noopener">📍 地圖</a>
    </div>
    <div class="adv-feast-react" role="group" aria-label="${D(e.name)}：你們覺得呢">${N(e)}</div>
    <div class="adv-ff-meta adv-ff-sources">來源：${i}${e.checkedAt?`｜${D(e.checkedAt)} 查的，訂位時再確認`:``}</div>
  </li>`}function F(c){let u=c.saved,p=l(c.occasions,u,c.today),S=p.some(e=>e.key===c.dateKey)?c.dateKey:null,E=null,F=`all`,I=`any`,L,R,z,B=new Map,V=C,H=!1,{root:U,close:W}=O(`
    <h3>${T}</h3>
    ${M(`平常日、過節都能挑，跟 LINE 打「吃大餐」同一套。`)}
    <label>哪一天吃</label>
    <div class="adv-gf-toggles" id="adv-feast-dates"></div>
    <label class="adv-feast-other">📅 其他日子<input type="date" id="adv-feast-custom" min="${D(c.today)}"></label>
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
  `);U.querySelector(`.adv-modal`)?.classList.add(`adv-modal--planner`);let G=e=>U.querySelector(`#adv-feast-${e}`),K=G(`custom`);G(`close`).addEventListener(`click`,W);let q=()=>E??p.find(e=>e.key===S)?.date??null,J=()=>{G(`dates`).innerHTML=j(`data-feast-date`,``,f,!E&&!S)+p.map(e=>j(`data-feast-date`,e.key,`${e.emoji} ${e.label} ${n(e.date)}・${d(e.daysLeft)}`,!E&&e.key===S)).join(``),K.value=E??``;let e=[`all`,...g];G(`kinds`).innerHTML=e.map(e=>j(`data-feast-kind`,e,t(e),e===F)).join(``),G(`budgets`).innerHTML=w.map(e=>j(`data-feast-budget`,e,x[e].label,e===I)).join(``)},Y=(e=``)=>{let t=u.map(e=>`<li><span>${D(e.label)}　${D(e.md.replace(`-`,`/`))}</span>
          <button type="button" class="adv-modal-btn adv-modal-btn--ghost" data-feast-remove="${D(e.key)}" aria-label="刪除 ${D(e.label)}">刪除</button></li>`).join(``);G(`saved`).innerHTML=`
      ${M(`⚠️ 存在這裡兩個人都看得到，每年會自動算下一次。`)}
      ${t?`<ul class="adv-feast-saved">${t}</ul>`:``}
      <div class="adv-feast-add">
        <input type="text" id="adv-feast-label" maxlength="${A}" placeholder="例如：生日" aria-label="名稱">
        <input type="date" id="adv-feast-md" aria-label="日期（年份不用管）">
        <button type="button" class="adv-modal-btn adv-modal-btn--primary" data-feast-add>存起來</button>
      </div>
      <p class="adv-feast-error" role="alert">${D(e)}</p>`},X=()=>{let e=G(`results`);if(L===void 0||R===void 0||z===void 0){e.innerHTML=M(`找店中…`);return}if(!L&&!R){e.innerHTML=`${M(m)}<div class="adv-tp-go"><button type="button" class="adv-modal-btn adv-modal-btn--ghost" data-feast-retry>🔄 再試一次</button></div>`;return}let r=q(),a=o(L??[],R??[],{kind:F,budget:I,date:r,origin:V},z??void 0),s=[...a.picks,...a.unknownPrice];B=new Map([...s,...a.hidden].map(e=>[e.keys[0],e]));let c=a.picks.length?`符合的有 ${a.picks.length} 家${a.unknownPrice.length?`，另外 ${a.unknownPrice.length} 家價格沒查到排後面`:``}`:`沒有符合的店${I===`any`?`，換個類型看看`:``}${s.length?`；下面 ${s.length} 家價格沒查到，先給你參考`:``}`,l=[v(!!L,!!R),z?null:h,i(r),a.closed.length?`那天公休，先拿掉：${a.closed.join(`、`)}`:null].filter(e=>!!e);e.innerHTML=`
      <p class="adv-ff-head"><b>${D([r?n(r):f,t(F),x[I].label].filter(Boolean).join(`・`))}</b><br>${D(c)}</p>
      ${l.map(M).join(``)}
      <p class="adv-modal-hint">📍 距離從${D(V.label)}算（直線）${V===C?` <button type="button" class="adv-modal-btn adv-modal-btn--ghost" data-feast-locate${H?` disabled`:``}>${H?`定位中…`:`📍 從我這裡算`}</button>`:``}</p>
      ${!a.picks.length&&I!==`any`?`<div class="adv-tp-go"><button type="button" class="adv-modal-btn adv-modal-btn--primary" data-feast-any>💰 不限預算</button></div>`:``}
      ${s.length?`<ol class="adv-ff-list">${s.map((e,t)=>P(e,t+1,V)).join(``)}</ol>`:``}
      ${a.hidden.length?`<details class="adv-ff-onelist" id="adv-feast-hidden"><summary class="adv-modal-hint">👎 不要的店 ${a.hidden.length} 家</summary>${M(`再按一次 👎 就會放回來。`)}<ul class="adv-ff-list">${a.hidden.map(e=>`<li class="adv-ff-item adv-feast-item"><div class="adv-feast-name">${D(e.name)}</div><div class="adv-feast-react" role="group" aria-label="${D(e.name)}">${N(e)}</div></li>`).join(``)}</ul></details>`:``}`},Z=async()=>{L=void 0,R=void 0,z=void 0,X();let t=(e,t)=>t.catch(t=>(console.error(`吃大餐：${e}讀取失敗`,t),null)),[n,r,i]=await Promise.all([t(`精選店`,_()),t(`米其林名單`,e()),t(`回饋`,y())]);L=n,R=r,z=i,X()},Q=async(e,t,n)=>{let r=B.get(t),i=e.closest(`.adv-feast-react`);if(!r||!i||i.dataset.busy)return;i.dataset.busy=`1`;let o=await c.react(r,n);if(delete i.dataset.busy,!o)return;let s={...r,reactions:a(r.keys,o)};B.set(t,s),i.innerHTML=N(s),i.querySelector(`[data-feast-react="${n}"]`)?.focus({preventScroll:!0}),i.closest(`.adv-feast-item`)?.classList.toggle(`is-noped`,Object.values(s.reactions).includes(`nope`)),z&&={...z,reactions:[...z.reactions.filter(e=>!r.keys.includes(e.shop_key)),...o]},y().then(e=>z=e).catch(e=>console.warn(`吃大餐：回饋重讀失敗`,e))},$=async e=>{let t=await c.saveDates(e);if(!t){Y(`沒存成功，原本的日子還在，再試一次`);return}u=t,p=l(c.occasions,u,c.today),p.some(e=>e.key===S)||(S=null),Y(),J(),X()},ee=()=>{let e=G(`label`).value.trim(),t=G(`md`).value;if(!e||!/^\d{4}-\d{2}-\d{2}$/.test(t))return Y(`名稱和日期都要填`);if(u.length>=k)return Y(`最多存 ${k} 個日子`);$([...u,{key:`d${Date.now().toString(36)}`,label:e,md:t.slice(5)}])},te=()=>{if(!H){if(!navigator.geolocation)return void G(`results`).insertAdjacentHTML(`afterbegin`,M(`這個瀏覽器拿不到定位，先從士林站算`));H=!0,X(),navigator.geolocation.getCurrentPosition(e=>{H=!1,V={lat:e.coords.latitude,lng:e.coords.longitude,label:`你`},X()},e=>{H=!1,console.warn(`吃大餐：定位失敗`,e.message),X(),G(`results`).insertAdjacentHTML(`afterbegin`,M(`沒拿到定位，先從士林站算`))},{enableHighAccuracy:!1,timeout:1e4,maximumAge:3e5})}};K.addEventListener(`change`,()=>{E=K.value&&K.value>=c.today?K.value:null,J(),X()}),U.addEventListener(`click`,e=>{let t=e.target.closest(`button`);if(!t)return;let n=t.dataset;if(n.feastKey&&b(n.feastReact))return void Q(t,n.feastKey,n.feastReact);if(n.feastRemove)return void $(u.filter(e=>e.key!==n.feastRemove));if(n.feastAdd!==void 0)return ee();if(n.feastRetry!==void 0)return void Z();if(n.feastLocate!==void 0)return te();if(n.feastDate!==void 0)S=n.feastDate||null,E=null;else if(n.feastKind===`all`||s(n.feastKind))F=n.feastKind;else if(r(n.feastBudget))I=n.feastBudget;else if(n.feastAny!==void 0)I=`any`;else return;J(),X()}),J(),Y(),Z()}export{F as openFeast};