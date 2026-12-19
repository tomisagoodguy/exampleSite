import{i as e,p as t}from"./ui-CBaEmutZ.js";import"./ranking-CnO88vvk.js";import"./taste-CcJ1mOl4.js";import"./pairtaste-C4viE2Tb.js";import{C as n,Gt as r,Ht as i,Jt as a,Kt as o,Qt as s,S as c,Ut as l,Wt as u,Xt as d,Yt as f,Zt as p,cn as m,dn as h,en as g,hn as _,in as v,ln as y,mn as b,nn as x,on as S,pn as C,qt as w,rn as T,sn as E,un as D,w as O}from"./supabase-Nb22o3n6.js";var k=10,A=12,j=(t,n,r,i)=>`<button type="button" class="adv-guide-season${i?` is-active`:``}" ${t}="${e(n)}" aria-pressed="${i}">${e(r)}</button>`,M=t=>`<p class="adv-modal-hint">${e(t)}</p>`,N=t=>p.map(n=>{let r=Object.keys(t.reactions).filter(e=>t.reactions[e]===n);return`<button type="button" class="adv-guide-season${r.length?` is-active`:``}" data-feast-react="${n}" data-feast-key="${e(t.keys[0])}">${e(b(n))}${r.length?`<small>${e(r.join(`、`))}</small>`:``}</button>`}).join(``);function P(t,n,i){let o=v(t.km,i),s=t.sources.map(t=>`<a href="${e(t.url)}" target="_blank" rel="noopener">${e(t.title)}</a>`).join(`・`);return`<li class="adv-ff-item adv-feast-item" data-feast-no="${n}">
    ${t.explore?`<div class="adv-feast-explore">${e(r)}</div>`:``}
    <div class="adv-feast-name">${n}. ${e(t.name)}</div>
    <div class="adv-ff-meta">${e([t.area,t.kinds.map(e=>a[e]).join(`・`)].filter(Boolean).join(`｜`))}</div>
    ${o?`<div class="adv-ff-meta">${e(o)}</div>`:``}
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
    <div class="adv-feast-react" role="group" aria-label="${e(t.name)}：你們覺得呢">${N(t)}</div>
    <div class="adv-ff-meta adv-ff-sources">來源：${s}${t.checkedAt?`｜${e(t.checkedAt)} 查的，訂位時再確認`:``}</div>
  </li>`}function F(r){let a=r.saved,p=x(r.occasions,a,r.today),v=p.some(e=>e.key===r.dateKey)?r.dateKey:null,b=null,F=`all`,I=`any`,L,R,z,B=new Map,V=w,H=!1,{root:U,close:W}=t(`
    <h3>${s}</h3>
    ${M(`平常日、過節都能挑，跟 LINE 打「吃大餐」同一套。`)}
    <label>哪一天吃</label>
    <div class="adv-gf-toggles" id="adv-feast-dates"></div>
    <label class="adv-feast-other">📅 其他日子<input type="date" id="adv-feast-custom" min="${e(r.today)}"></label>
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
  `);U.querySelector(`.adv-modal`)?.classList.add(`adv-modal--planner`);let G=e=>U.querySelector(`#adv-feast-${e}`),K=G(`custom`);G(`close`).addEventListener(`click`,W);let q=()=>b??p.find(e=>e.key===v)?.date??null,J=()=>{G(`dates`).innerHTML=j(`data-feast-date`,``,i,!b&&!v)+p.map(e=>j(`data-feast-date`,e.key,`${e.emoji} ${e.label} ${T(e.date)}・${g(e.daysLeft)}`,!b&&e.key===v)).join(``),K.value=b??``;let e=[`all`,...f];G(`kinds`).innerHTML=e.map(e=>j(`data-feast-kind`,e,D(e),e===F)).join(``),G(`budgets`).innerHTML=u.map(e=>j(`data-feast-budget`,e,l[e].label,e===I)).join(``)},Y=(t=``)=>{let n=a.map(t=>`<li><span>${e(t.label)}　${e(t.md.replace(`-`,`/`))}</span>
          <button type="button" class="adv-modal-btn adv-modal-btn--ghost" data-feast-remove="${e(t.key)}" aria-label="刪除 ${e(t.label)}">刪除</button></li>`).join(``);G(`saved`).innerHTML=`
      ${M(`⚠️ 存在這裡兩個人都看得到，每年會自動算下一次。`)}
      ${n?`<ul class="adv-feast-saved">${n}</ul>`:``}
      <div class="adv-feast-add">
        <input type="text" id="adv-feast-label" maxlength="${A}" placeholder="例如：生日" aria-label="名稱">
        <input type="date" id="adv-feast-md" aria-label="日期（年份不用管）">
        <button type="button" class="adv-modal-btn adv-modal-btn--primary" data-feast-add>存起來</button>
      </div>
      <p class="adv-feast-error" role="alert">${e(t)}</p>`},X=()=>{let t=G(`results`);if(L===void 0||R===void 0||z===void 0){t.innerHTML=M(`找店中…`);return}if(!L&&!R){t.innerHTML=`${M(o)}<div class="adv-tp-go"><button type="button" class="adv-modal-btn adv-modal-btn--ghost" data-feast-retry>🔄 再試一次</button></div>`;return}let n=q(),r=C(L??[],R??[],{kind:F,budget:I,date:n,origin:V},z??void 0),a=[...r.picks,...r.unknownPrice];B=new Map([...a,...r.hidden].map(e=>[e.keys[0],e]));let s=r.picks.length?`符合的有 ${r.picks.length} 家${r.unknownPrice.length?`，另外 ${r.unknownPrice.length} 家價格沒查到排後面`:``}`:`沒有符合的店${I===`any`?`，換個類型看看`:``}${a.length?`；下面 ${a.length} 家價格沒查到，先給你參考`:``}`,c=[h(!!L,!!R),z?null:d,S(n),r.closed.length?`那天公休，先拿掉：${r.closed.join(`、`)}`:null].filter(e=>!!e);t.innerHTML=`
      <p class="adv-ff-head"><b>${e([n?T(n):i,D(F),l[I].label].filter(Boolean).join(`・`))}</b><br>${e(s)}</p>
      ${c.map(M).join(``)}
      <p class="adv-modal-hint">📍 距離從${e(V.label)}算（直線）${V===w?` <button type="button" class="adv-modal-btn adv-modal-btn--ghost" data-feast-locate${H?` disabled`:``}>${H?`定位中…`:`📍 從我這裡算`}</button>`:``}</p>
      ${!r.picks.length&&I!==`any`?`<div class="adv-tp-go"><button type="button" class="adv-modal-btn adv-modal-btn--primary" data-feast-any>💰 不限預算</button></div>`:``}
      ${a.length?`<ol class="adv-ff-list">${a.map((e,t)=>P(e,t+1,V)).join(``)}</ol>`:``}
      ${r.hidden.length?`<details class="adv-ff-onelist" id="adv-feast-hidden"><summary class="adv-modal-hint">👎 不要的店 ${r.hidden.length} 家</summary>${M(`再按一次 👎 就會放回來。`)}<ul class="adv-ff-list">${r.hidden.map(t=>`<li class="adv-ff-item adv-feast-item"><div class="adv-feast-name">${e(t.name)}</div><div class="adv-feast-react" role="group" aria-label="${e(t.name)}">${N(t)}</div></li>`).join(``)}</ul></details>`:``}`},Z=async()=>{L=void 0,R=void 0,z=void 0,X();let e=(e,t)=>t.catch(t=>(console.error(`吃大餐：${e}讀取失敗`,t),null)),[t,r,i]=await Promise.all([e(`精選店`,O()),e(`米其林名單`,n()),e(`回饋`,c())]);L=t,R=r,z=i,X()},Q=async(e,t,n)=>{let i=B.get(t),a=e.closest(`.adv-feast-react`);if(!i||!a||a.dataset.busy)return;a.dataset.busy=`1`;let o=await r.react(i,n);if(delete a.dataset.busy,!o)return;let s={...i,reactions:_(i.keys,o)};B.set(t,s),a.innerHTML=N(s),a.querySelector(`[data-feast-react="${n}"]`)?.focus({preventScroll:!0}),a.closest(`.adv-feast-item`)?.classList.toggle(`is-noped`,Object.values(s.reactions).includes(`nope`)),z&&={...z,reactions:[...z.reactions.filter(e=>!i.keys.includes(e.shop_key)),...o]},c().then(e=>z=e).catch(e=>console.warn(`吃大餐：回饋重讀失敗`,e))},$=async e=>{let t=await r.saveDates(e);if(!t){Y(`沒存成功，原本的日子還在，再試一次`);return}a=t,p=x(r.occasions,a,r.today),p.some(e=>e.key===v)||(v=null),Y(),J(),X()},ee=()=>{let e=G(`label`).value.trim(),t=G(`md`).value;if(!e||!/^\d{4}-\d{2}-\d{2}$/.test(t))return Y(`名稱和日期都要填`);if(a.length>=k)return Y(`最多存 ${k} 個日子`);$([...a,{key:`d${Date.now().toString(36)}`,label:e,md:t.slice(5)}])},te=()=>{if(!H){if(!navigator.geolocation)return void G(`results`).insertAdjacentHTML(`afterbegin`,M(`這個瀏覽器拿不到定位，先從士林站算`));H=!0,X(),navigator.geolocation.getCurrentPosition(e=>{H=!1,V={lat:e.coords.latitude,lng:e.coords.longitude,label:`你`},X()},e=>{H=!1,console.warn(`吃大餐：定位失敗`,e.message),X(),G(`results`).insertAdjacentHTML(`afterbegin`,M(`沒拿到定位，先從士林站算`))},{enableHighAccuracy:!1,timeout:1e4,maximumAge:3e5})}};K.addEventListener(`change`,()=>{b=K.value&&K.value>=r.today?K.value:null,J(),X()}),U.addEventListener(`click`,e=>{let t=e.target.closest(`button`);if(!t)return;let n=t.dataset;if(n.feastKey&&y(n.feastReact))return void Q(t,n.feastKey,n.feastReact);if(n.feastRemove)return void $(a.filter(e=>e.key!==n.feastRemove));if(n.feastAdd!==void 0)return ee();if(n.feastRetry!==void 0)return void Z();if(n.feastLocate!==void 0)return te();if(n.feastDate!==void 0)v=n.feastDate||null,b=null;else if(n.feastKind===`all`||m(n.feastKind))F=n.feastKind;else if(E(n.feastBudget))I=n.feastBudget;else if(n.feastAny!==void 0)I=`any`;else return;J(),X()}),J(),Y(),Z()}export{F as openFeast};