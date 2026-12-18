import{i as e,p as t}from"./ui-BOoaLP4w.js";import"./ranking-SmobaUb6.js";import"./taste-CcJ1mOl4.js";import"./pairtaste-BLloRMYy.js";import{Sn as n,_n as r,bn as i,gn as a,hn as o,mn as s,pn as c,vn as l,xn as u}from"./supabase-BI78ha87.js";var d={lat:25.0936,lng:121.5262,label:`士林站`},f=e=>e<1?`${Math.round(e*1e3)} 公尺`:`${e.toFixed(1)} 公里`;function p(t){return t.length?`<p class="adv-ff-head"><b>🏅 附近 1 公里也有專家說好吃的</b></p><ul class="adv-ff-list adv-ff-near">${t.map(t=>`<li class="adv-ff-item">
        <a class="adv-ff-name" href="${e(t.url)}" target="_blank" rel="noopener">${e(t.name)}</a>
        <div class="adv-ff-badges">${e(t.badge)}</div>
        <div class="adv-ff-meta">${e([f(t.km),t.hours??``].filter(Boolean).join(`・`))}</div>
      </li>`).join(``)}</ul>${t.some(e=>!e.hours)?`<p class="adv-modal-hint">沒寫營業時間的是還沒查過，出發前看一下。</p>`:``}`:``}var m=(t,n,r,i)=>`<button type="button" class="adv-guide-season${i?` is-active`:``}" ${t}="${n}" aria-pressed="${i}">${e(r)}</button>`;function h(h){let g=u(n(new Date).minute),_=null,v=d,y=null,b=0,x=0,{root:S,close:C}=t(`
    <h3>🍴 去哪吃</h3>
    <p class="adv-modal-hint">只列那個時間有開的店，快打烊的排後面。跟 LINE 打「找吃的」是同一套。</p>
    <label>在哪附近</label>
    <div class="adv-gf-toggles" id="adv-ff-where">
      ${m(`data-ff-where`,`home`,`🏠 士林站`,!0)}${m(`data-ff-where`,`here`,`📍 我現在的位置`,!1)}
    </div>
    <label>哪一餐</label>
    <div class="adv-gf-toggles" id="adv-ff-meals"></div>
    <label>想吃什麼</label>
    <div class="adv-gf-toggles" id="adv-ff-kinds"></div>
    <label>專家名單</label>
    <div class="adv-gf-toggles" id="adv-ff-lists">${m(`data-ff-list`,`expert`,c.label,!1)}</div>
    <details class="adv-ff-onelist">
      <summary class="adv-modal-hint">只看一份名單</summary>
      <div class="adv-gf-toggles">${a.map(e=>m(`data-ff-list`,e,o[e].label,!1)).join(``)}</div>
      <p class="adv-modal-hint adv-ff-sources">名單整理頁：${a.map(t=>`<a href="${e(o[t].url)}" target="_blank" rel="noopener">${e(o[t].short)}</a>`).join(`・`)}</p>
    </details>
    <div class="adv-tp-results" id="adv-ff-results" aria-live="polite"></div>
    <div class="adv-modal-actions">
      <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-ff-close">關閉</button>
    </div>
  `);S.querySelector(`.adv-modal`)?.classList.add(`adv-modal--planner`);let w=S.querySelector(`#adv-ff-results`),T=S.querySelector(`#adv-ff-meals`),E=S.querySelector(`#adv-ff-kinds`);S.querySelector(`#adv-ff-close`)?.addEventListener(`click`,C);let D=()=>_??g,O=()=>{T.innerHTML=l.map(e=>m(`data-ff-meal`,e,e===g?`${r[e].label}（現在）`:r[e].label,e===D())).join(``)},k=()=>{let e=y&&`kind`in y?y.kind:null;E.innerHTML=i(D()).map(t=>m(`data-ff-kind`,t,s[t].label,t===e)).join(``)},A=()=>{let e=y&&`list`in y?y.list:null;S.querySelectorAll(`[data-ff-list]`).forEach(t=>{let n=t.dataset.ffList===e;t.classList.toggle(`is-active`,n),t.setAttribute(`aria-pressed`,String(n))})},j=e=>S.querySelectorAll(`[data-ff-where]`).forEach(t=>{let n=t.dataset.ffWhere===e;t.classList.toggle(`is-active`,n),t.setAttribute(`aria-pressed`,String(n))}),M=t=>{let n=`<p class="adv-ff-head"><b>${e(t.label)}</b>・${e(v.label)}附近・${e(t.when)}</p>`,r=t.notice?`<p class="adv-modal-hint">${e(t.notice)}</p>`:``,i=t.list?.url?`<p class="adv-ff-listlink"><a href="${e(t.list.url)}" target="_blank" rel="noopener">📖 看整份${e(t.list.label)}名單</a></p>`:``,a=p(t.nearListed??[]);if(!t.items.length){w.innerHTML=`${n}${r}<p class="adv-modal-hint">附近那個時間沒找到有開的店，換一餐或換一種看看。</p>${a}${i}`;return}w.innerHTML=`${n}${r}<ol class="adv-ff-list">${t.items.map((t,n)=>{let r=[t.rating==null?``:`⭐ ${t.rating.toFixed(1)}（${t.reviews}）`,t.price??``,f(t.km),t.type??``].filter(Boolean).join(`・`);return`<li class="adv-ff-item">
          <a class="adv-ff-name" href="${e(t.url)}" target="_blank" rel="noopener">${b+n+1}. ${e(t.name)}${t.saved?` 💛`:``}</a>
          ${t.badges.length?`<div class="adv-ff-badges">${e(t.badges.join(`・`))}</div>`:``}
          <div class="adv-ff-hours${t.fit===`open`?``:` is-warn`}">${e(t.hours)}</div>
          <div class="adv-ff-meta">${e(r)}</div>
        </li>`}).join(``)}</ol>${t.next>0?`<div class="adv-tp-go"><button type="button" class="adv-modal-btn adv-modal-btn--ghost" data-ff-next="${t.next}">再看 ${Math.min(5,t.total-t.next)} 家</button></div>`:``}${a}${i}`},N=async()=>{if(!y){w.innerHTML=`<p class="adv-modal-hint">選一種想吃的，或點「專家說好吃的」。</p>`;return}let t=++x;w.innerHTML=`<p class="adv-modal-hint">找店中…</p>`;let n={lat:v.lat,lng:v.lng,label:v.label,...y,..._?{meal:_}:{},...b?{offset:b}:{}},r=await h.find(n).catch(()=>({failure:`暫時找不到，晚點再試`}));if(t===x){if(!r){w.innerHTML=``;return}if(`failure`in r){w.innerHTML=`<p class="adv-modal-hint">${e(r.failure)}</p>`;return}M(r)}},P=()=>{if(!navigator.geolocation){w.innerHTML=`<p class="adv-modal-hint">這個瀏覽器拿不到位置，先用士林站。</p>`;return}w.innerHTML=`<p class="adv-modal-hint">取得位置中…</p>`,navigator.geolocation.getCurrentPosition(e=>{v={lat:e.coords.latitude,lng:e.coords.longitude,label:`目前位置`},j(`here`),b=0,N()},()=>{v=d,j(`home`),w.innerHTML=`<p class="adv-modal-hint">拿不到你的位置（可能沒允許定位），先用士林站。</p>`},{enableHighAccuracy:!1,timeout:1e4,maximumAge:5*6e4})};S.addEventListener(`click`,e=>{let t=e.target.closest(`[data-ff-where],[data-ff-meal],[data-ff-kind],[data-ff-list],[data-ff-next]`);if(t){if(t.dataset.ffWhere===`here`)return P();if(t.dataset.ffWhere===`home`)v=d,j(`home`);else if(t.dataset.ffMeal)_=t.dataset.ffMeal===g?null:t.dataset.ffMeal,O(),k();else if(t.dataset.ffKind)y={kind:t.dataset.ffKind},k(),A();else if(t.dataset.ffList)y={list:t.dataset.ffList},k(),A();else if(t.dataset.ffNext){b=Number(t.dataset.ffNext)||0,N();return}b=0,N()}}),O(),k(),w.innerHTML=`<p class="adv-modal-hint">選一種想吃的，或點「專家說好吃的」。</p>`}export{h as openFoodFinder};