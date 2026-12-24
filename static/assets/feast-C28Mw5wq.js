import"./data-DVMyCTJ_.js";import"./ranking-CjhobzK-.js";import"./taste-CT7ihcip.js";import{A as e,Cn as t,Dn as n,En as r,Sn as i,Tn as a,an as o,bn as s,cn as c,en as l,fn as u,gn as d,hn as f,in as p,j as m,k as h,ln as g,mn as _,nn as v,on as y,rn as b,sn as x,tn as S,un as C,vn as w,xn as T,yn as E}from"./supabase-D7Bz8p-J.js";import{a as D,g as O}from"./ui-C8EGs4IR.js";import"./pairtaste-B8Eub7Ks.js";var k=10,A=12,j=(e,t,n,r)=>`<button type="button" class="adv-guide-season${r?` is-active`:``}" ${e}="${D(t)}" aria-pressed="${r}">${D(n)}</button>`,M=e=>`<p class="adv-modal-hint">${D(e)}</p>`,N=e=>g.map(t=>{let n=Object.keys(e.reactions).filter(n=>e.reactions[n]===t);return`<button type="button" class="adv-guide-season${n.length?` is-active`:``}" data-feast-react="${t}" data-feast-key="${D(e.keys[0])}">${D(r(t))}${n.length?`<small>${D(n.join(`、`))}</small>`:``}</button>`}).join(``);function P(e,t,n){let r=d(e.km,n),i=e.sources.map(e=>`<a href="${D(e.url)}" target="_blank" rel="noopener">${D(e.title)}</a>`).join(`・`);return`<li class="adv-ff-item adv-feast-item" data-feast-no="${t}">
    ${e.explore?`<div class="adv-feast-explore">${D(b)}</div>`:``}
    <div class="adv-feast-name">${t}. ${D(e.name)}</div>
    <div class="adv-ff-meta">${D([e.area,e.kinds.map(e=>y[e]).join(`・`)].filter(Boolean).join(`｜`))}</div>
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
  </li>`}function F(r){let d=r.saved,g=_(r.occasions,d,r.today),y=g.some(e=>e.key===r.dateKey)?r.dateKey:null,b=null,F=`all`,I=`any`,L,R,z,B=new Map,V=o,H=!1,{root:U,close:W}=O(`
    <h3>${C}</h3>
    ${M(`平常日、過節都能挑，跟 LINE 打「吃大餐」同一套。`)}
    <label>哪一天吃</label>
    <div class="adv-gf-toggles" id="adv-feast-dates"></div>
    <label class="adv-feast-other">📅 其他日子<input type="date" id="adv-feast-custom" min="${D(r.today)}"></label>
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
  `);U.querySelector(`.adv-modal`)?.classList.add(`adv-modal--planner`);let G=e=>U.querySelector(`#adv-feast-${e}`),K=G(`custom`);G(`close`).addEventListener(`click`,W);let q=()=>b??g.find(e=>e.key===y)?.date??null,J=()=>{G(`dates`).innerHTML=j(`data-feast-date`,``,l,!b&&!y)+g.map(e=>j(`data-feast-date`,e.key,`${e.emoji} ${e.label} ${f(e.date)}・${u(e.daysLeft)}`,!b&&e.key===y)).join(``),K.value=b??``;let e=[`all`,...x];G(`kinds`).innerHTML=e.map(e=>j(`data-feast-kind`,e,i(e),e===F)).join(``),G(`budgets`).innerHTML=v.map(e=>j(`data-feast-budget`,e,S[e].label,e===I)).join(``)},Y=(e=``)=>{let t=d.map(e=>`<li><span>${D(e.label)}　${D(e.md.replace(`-`,`/`))}</span>
          <button type="button" class="adv-modal-btn adv-modal-btn--ghost" data-feast-remove="${D(e.key)}" aria-label="刪除 ${D(e.label)}">刪除</button></li>`).join(``);G(`saved`).innerHTML=`
      ${M(`⚠️ 存在這裡兩個人都看得到，每年會自動算下一次。`)}
      ${t?`<ul class="adv-feast-saved">${t}</ul>`:``}
      <div class="adv-feast-add">
        <input type="text" id="adv-feast-label" maxlength="${A}" placeholder="例如：生日" aria-label="名稱">
        <input type="date" id="adv-feast-md" aria-label="日期（年份不用管）">
        <button type="button" class="adv-modal-btn adv-modal-btn--primary" data-feast-add>存起來</button>
      </div>
      <p class="adv-feast-error" role="alert">${D(e)}</p>`},X=()=>{let e=G(`results`);if(L===void 0||R===void 0||z===void 0){e.innerHTML=M(`找店中…`);return}if(!L&&!R){e.innerHTML=`${M(p)}<div class="adv-tp-go"><button type="button" class="adv-modal-btn adv-modal-btn--ghost" data-feast-retry>🔄 再試一次</button></div>`;return}let n=q(),r=a(L??[],R??[],{kind:F,budget:I,date:n,origin:V},z??void 0),s=[...r.picks,...r.unknownPrice];B=new Map([...s,...r.hidden].map(e=>[e.keys[0],e]));let u=r.picks.length?`符合的有 ${r.picks.length} 家${r.unknownPrice.length?`，另外 ${r.unknownPrice.length} 家價格沒查到排後面`:``}`:`沒有符合的店${I===`any`?`，換個類型看看`:``}${s.length?`；下面 ${s.length} 家價格沒查到，先給你參考`:``}`,d=[t(!!L,!!R),z?null:c,w(n),r.closed.length?`那天公休，先拿掉：${r.closed.join(`、`)}`:null].filter(e=>!!e);e.innerHTML=`
      <p class="adv-ff-head"><b>${D([n?f(n):l,i(F),S[I].label].filter(Boolean).join(`・`))}</b><br>${D(u)}</p>
      ${d.map(M).join(``)}
      <p class="adv-modal-hint">📍 距離從${D(V.label)}算（直線）${V===o?` <button type="button" class="adv-modal-btn adv-modal-btn--ghost" data-feast-locate${H?` disabled`:``}>${H?`定位中…`:`📍 從我這裡算`}</button>`:``}</p>
      ${!r.picks.length&&I!==`any`?`<div class="adv-tp-go"><button type="button" class="adv-modal-btn adv-modal-btn--primary" data-feast-any>💰 不限預算</button></div>`:``}
      ${s.length?`<ol class="adv-ff-list">${s.map((e,t)=>P(e,t+1,V)).join(``)}</ol>`:``}
      ${r.hidden.length?`<details class="adv-ff-onelist" id="adv-feast-hidden"><summary class="adv-modal-hint">👎 不要的店 ${r.hidden.length} 家</summary>${M(`再按一次 👎 就會放回來。`)}<ul class="adv-ff-list">${r.hidden.map(e=>`<li class="adv-ff-item adv-feast-item"><div class="adv-feast-name">${D(e.name)}</div><div class="adv-feast-react" role="group" aria-label="${D(e.name)}">${N(e)}</div></li>`).join(``)}</ul></details>`:``}`},Z=async()=>{L=void 0,R=void 0,z=void 0,X();let t=(e,t)=>t.catch(t=>(console.error(`吃大餐：${e}讀取失敗`,t),null)),[n,r,i]=await Promise.all([t(`精選店`,m()),t(`米其林名單`,e()),t(`回饋`,h())]);L=n,R=r,z=i,X()},Q=async(e,t,i)=>{let a=B.get(t),o=e.closest(`.adv-feast-react`);if(!a||!o||o.dataset.busy)return;o.dataset.busy=`1`;let s=await r.react(a,i);if(delete o.dataset.busy,!s)return;let c={...a,reactions:n(a.keys,s)};B.set(t,c),o.innerHTML=N(c),o.querySelector(`[data-feast-react="${i}"]`)?.focus({preventScroll:!0}),o.closest(`.adv-feast-item`)?.classList.toggle(`is-noped`,Object.values(c.reactions).includes(`nope`)),z&&={...z,reactions:[...z.reactions.filter(e=>!a.keys.includes(e.shop_key)),...s]},h().then(e=>z=e).catch(e=>console.warn(`吃大餐：回饋重讀失敗`,e))},$=async e=>{let t=await r.saveDates(e);if(!t){Y(`沒存成功，原本的日子還在，再試一次`);return}d=t,g=_(r.occasions,d,r.today),g.some(e=>e.key===y)||(y=null),Y(),J(),X()},ee=()=>{let e=G(`label`).value.trim(),t=G(`md`).value;if(!e||!/^\d{4}-\d{2}-\d{2}$/.test(t))return Y(`名稱和日期都要填`);if(d.length>=k)return Y(`最多存 ${k} 個日子`);$([...d,{key:`d${Date.now().toString(36)}`,label:e,md:t.slice(5)}])},te=()=>{if(!H){if(!navigator.geolocation)return void G(`results`).insertAdjacentHTML(`afterbegin`,M(`這個瀏覽器拿不到定位，先從士林站算`));H=!0,X(),navigator.geolocation.getCurrentPosition(e=>{H=!1,V={lat:e.coords.latitude,lng:e.coords.longitude,label:`你`},X()},e=>{H=!1,console.warn(`吃大餐：定位失敗`,e.message),X(),G(`results`).insertAdjacentHTML(`afterbegin`,M(`沒拿到定位，先從士林站算`))},{enableHighAccuracy:!1,timeout:1e4,maximumAge:3e5})}};K.addEventListener(`change`,()=>{b=K.value&&K.value>=r.today?K.value:null,J(),X()}),U.addEventListener(`click`,e=>{let t=e.target.closest(`button`);if(!t)return;let n=t.dataset;if(n.feastKey&&T(n.feastReact))return void Q(t,n.feastKey,n.feastReact);if(n.feastRemove)return void $(d.filter(e=>e.key!==n.feastRemove));if(n.feastAdd!==void 0)return ee();if(n.feastRetry!==void 0)return void Z();if(n.feastLocate!==void 0)return te();if(n.feastDate!==void 0)y=n.feastDate||null,b=null;else if(n.feastKind===`all`||s(n.feastKind))F=n.feastKind;else if(E(n.feastBudget))I=n.feastBudget;else if(n.feastAny!==void 0)I=`any`;else return;J(),X()}),J(),Y(),Z()}export{F as openFeast};