import{n as e}from"./rolldown-runtime-DNdEV4Dn.js";import{s as t}from"./data-BqiiluwK.js";import{D as n,b as r,x as i}from"./ranking-CjhobzK-.js";import"./taste-CT7ihcip.js";import{t as a}from"./supabase-CPAp9c_z.js";import{c as o}from"./ui-CiaLxIfs.js";import"./pairtaste-ChkVxXLr.js";import{t as s}from"./leaflet-DonKltoT.js";var c=e(s()),l={food:`#d9480f`,cafe:`#8d5a2b`,shop:`#d6336c`,walk:`#0c8599`,museum:`#7048e8`,diy:`#1971c2`,scenery:`#2b8a3e`,stay:`#495057`,quest:`#f08c00`},u=`#868e96`,d=[`#11717c`,`#a8620f`,`#3a7536`,`#7048e8`,`#c2255c`],f=e=>d[(e-1)%d.length],p={stops:`⭐ 行程站`,eat:`🍴 吃的`,see:`👀 可以逛的`},m=[`food`,`cafe`],h=[`museum`,`walk`,`shop`,`diy`,`scenery`],g=e=>m.includes(e.category)?`eat`:h.includes(e.category)?`see`:`stops`,ee=[500,1e3,2e3],_=500,te=900,ne=1600,re=150,ie=26,v=28,ae={idea:``,proposed:`🗳️ 提案中`,confirmed:`🧭 已排進行程`,done:`✅ 去過了`};function y(e){return(e||``).replace(/[&<>"']/g,e=>({"&":`&amp;`,"<":`&lt;`,">":`&gt;`,'"':`&quot;`,"'":`&#39;`})[e]||e)}var b=e=>(e.area||``).slice(3)||`其他`;function x(e,t,n,r){let i=Math.PI/180,a=Math.sin((n-e)*i/2)**2+Math.cos(e*i)*Math.cos(n*i)*Math.sin((r-t)*i/2)**2;return 6371e3*2*Math.asin(Math.sqrt(a))}var S=e=>e<1e3?`${Math.max(10,Math.round(e/10)*10)} 公尺`:`${(e/1e3).toFixed(1).replace(/\.0$/,``)} 公里`,oe=e=>new Promise(t=>setTimeout(t,e));function C(e){let s=e.places.map(e=>({...e,liked_by:e.liked_by||[]})),d=new Map(s.map(e=>[e.id,e])),m=e.stops,h=[...new Set(m.map(e=>e.day))].sort((e,t)=>e-t),C=e=>m.find(t=>t.day===e)?.dayLabel??`Day ${e}`,se=new Set(m.map(e=>e.placeId)),w=s.filter(e=>!se.has(e.id)),T=m.length>0,E=e=>m.filter(t=>t.day===e.day).indexOf(e)+1,ce=[...new Set(w.map(b))].sort((e,t)=>w.filter(e=>b(e)===t).length-w.filter(t=>b(t)===e).length),D=0,O={stops:!0,eat:!0,see:!0},k=`all`,A=`all`,j=T?_:0,M=`map`,N=0,P=null,F=null,I=()=>D?m.filter(e=>e.day===D):m,L=document.createElement(`div`);L.className=`adv-tripmap`,L.setAttribute(`role`,`dialog`),L.setAttribute(`aria-modal`,`true`),L.setAttribute(`aria-label`,`${e.trip.title} 行程地圖`),L.innerHTML=`
    <header class="adv-tripmap__head">
      <div class="adv-tripmap__title">
        <strong>🗺️ ${y(e.trip.title)}</strong>
        <span class="adv-tripmap__count" aria-live="polite"></span>
      </div>
      <div class="adv-tripmap__head-actions">
        <button type="button" class="adv-tripmap__chip" data-locate aria-pressed="false" title="顯示我現在的位置">📍 我在哪</button>
        <button type="button" class="adv-tripmap__chip" data-view-toggle aria-pressed="false">📋 清單</button>
        <button type="button" class="adv-tripmap__close" aria-label="關閉地圖">✕</button>
      </div>
    </header>
    <div class="adv-tripmap__filters">
      ${T?`
      <div class="adv-tripmap__row" role="group" aria-label="看哪一天">
        <button type="button" class="adv-tripmap__chip" data-day="0">全部天數</button>
        ${h.map(e=>`<button type="button" class="adv-tripmap__chip" data-day="${e}" style="--chip:${f(e)}"><i></i>${y(C(e))}</button>`).join(``)}
        <button type="button" class="adv-tripmap__chip adv-tripmap__play" data-play>▶ 播放路線</button>
      </div>`:``}
      <div class="adv-tripmap__row" role="group" aria-label="地圖上顯示什麼">
        ${Object.keys(p).filter(e=>e!==`stops`||T).map(e=>`<button type="button" class="adv-tripmap__chip" data-layer="${e}">${p[e]}</button>`).join(``)}
        ${T?`
        <span class="adv-tripmap__label" title="只顯示離行程站多近的地點">離行程站</span>
        ${ee.map(e=>`<button type="button" class="adv-tripmap__chip" data-radius="${e}">${S(e)}內</button>`).join(``)}
        <button type="button" class="adv-tripmap__chip" data-radius="0">不限</button>`:``}
      </div>
      <div class="adv-tripmap__row" role="group" aria-label="依誰想去篩選">
        <button type="button" class="adv-tripmap__chip" data-like="all">不限</button>
        ${a.map(e=>`<button type="button" class="adv-tripmap__chip" data-like="${e}">❤️ ${e}想去</button>`).join(``)}
        <button type="button" class="adv-tripmap__chip" data-like="both">💞 兩個都想去</button>
        <button type="button" class="adv-tripmap__chip" data-like="none">還沒人按</button>
        <select class="adv-tripmap__select" id="adv-tripmap-area" aria-label="依行政區篩選">
          <option value="all">全部行政區</option>
          ${ce.map(e=>`<option value="${y(e)}">${y(e)}</option>`).join(``)}
        </select>
      </div>
    </div>
    <div class="adv-tripmap__stage">
      <div class="adv-tripmap__map"></div>
      <section class="adv-tripmap__card" aria-live="polite" hidden></section>
    </div>
    <div class="adv-tripmap__list" hidden></div>
  `,document.body.appendChild(L),document.body.classList.add(`adv-tripmap-open`);let le=L.querySelector(`.adv-tripmap__stage`),ue=L.querySelector(`.adv-tripmap__map`),R=L.querySelector(`.adv-tripmap__card`),z=L.querySelector(`.adv-tripmap__list`),B=L.querySelector(`.adv-tripmap__count`),V=L.querySelector(`[data-play]`),H=L.querySelector(`[data-locate]`),U=c.default.map(ue,{zoomControl:!0,maxZoom:17}).setView([22.995,120.2],13);c.default.tileLayer(`https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}`,{maxZoom:17,maxNativeZoom:16,attribution:`Tiles &copy; Esri &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap contributors`}).addTo(U);let W=c.default.layerGroup().addTo(U),de=c.default.layerGroup().addTo(U),fe=c.default.layerGroup().addTo(U),G=c.default.layerGroup().addTo(U),K=new Map,q=new Map,pe=e=>{let t=null;for(let n of I()){let r=x(e.lat,e.lng,n.lat,n.lng);(!t||r<t.meters)&&(t={stop:n,meters:r})}return t},me=(e,t)=>{let n=e.liked_by||[];return!O[g(e)]||A!==`all`&&b(e)!==A||j&&(t?.meters??1/0)>j?!1:k===`both`?a.every(e=>n.includes(e)):k===`none`?n.length===0:k===`all`?!0:n.includes(k)},J=e=>`${e.dayLabel} 第 ${E(e)} 站${e.period?`・${e.period}`:``}`,he=e=>{let t=m.find(t=>t.placeId===e.id);if(t)return`⭐ ${J(t)}`;let n=pe(e);return n?`離 ${n.stop.dayLabel}「${n.stop.label}」${S(n.meters)}`:``},ge=e=>{let t=e.liked_by||[];return t.length?`❤️ ${t.map(y).join(`、`)}想去`:`還沒有人按想去`},_e=a=>{let s=ae[a.status],c=he(a);return`
      <div class="adv-tripmap__pop">
        <strong>${y(a.name)}</strong>
        <div class="adv-tripmap__pop-meta">${y(t[a.category]?.label||a.category)} · ${y(b(a))}${s?` · ${s}`:``}</div>
        ${c?`<div class="adv-tripmap__pop-near">${y(c)}</div>`:``}
        ${a.note?`<p>${y(a.note)}</p>`:``}
        <div class="adv-tripmap__pop-likes">${ge(a)}${n(a)?`<br>${y(n(a))}`:``}</div>
        ${e.onReaction?`<div class="adv-tripmap__pop-react">${i.map(e=>`<button type="button" data-react-id="${a.id}" data-reaction="${e}">${r[e].emoji} ${r[e].label}</button>`).join(``)}</div>`:``}
        <div class="adv-tripmap__pop-actions">
          <button type="button" data-like-id="${a.id}">❤️ 想去／取消</button>
          <button type="button" data-spend-id="${a.id}">💰 記一筆</button>
          <a href="https://www.google.com/maps?q=${o(a)}" target="_blank" rel="noopener">📍 Google 地圖</a>
        </div>
      </div>
    `},ve=async(t,n)=>{n.disabled=!0;let r=await e.onToggleLike(t);if(!r){n.disabled=!1;return}t.liked_by=r.liked_by||[],U.closePopup(),Z(!1)};U.on(`popupopen`,t=>{let n=t.popup.getElement()?.querySelector(`[data-like-id]`),r=n?d.get(Number(n.dataset.likeId)):void 0;n&&r&&n.addEventListener(`click`,()=>ve(r,n));let i=t.popup.getElement()?.querySelector(`[data-spend-id]`),a=i?d.get(Number(i.dataset.spendId)):void 0;i&&a&&i.addEventListener(`click`,()=>e.onAddExpense(a)),t.popup.getElement()?.querySelectorAll(`[data-react-id]`).forEach(t=>{let n=d.get(Number(t.dataset.reactId));!n||!e.onReaction||t.addEventListener(`click`,async()=>{t.disabled=!0;let r=await e.onReaction(n,t.dataset.reaction);if(!r){t.disabled=!1;return}n.reactions=r.reactions??{},U.closePopup(),Z(!1)})})});let ye=e=>{Me(`map`),U.setView([e.lat,e.lng],Math.max(U.getZoom(),16));let t=K.get(e.id);t?t.openPopup():c.default.popup({maxWidth:260}).setLatLng([e.lat,e.lng]).setContent(_e(e)).openOn(U)},be=e=>{let t=a.every(t=>(e.liked_by||[]).includes(t)),n=c.default.circleMarker([e.lat,e.lng],{radius:t?10:7,color:t?`#f59f00`:`#fff`,weight:t?3:2,fillColor:l[e.category]||u,fillOpacity:.9}).bindPopup(()=>_e(e),{maxWidth:260}).bindTooltip(`${g(e)===`eat`?`🍴`:g(e)===`see`?`👀`:``} ${y(e.name)}`,{direction:`top`,offset:[0,-6]}).addTo(de);K.set(e.id,n)},xe=e=>{let t=c.default.marker([e.lat,e.lng],{icon:c.default.divIcon({className:`adv-tripmap__num`,html:`<span style="--day:${f(e.day)}">${E(e)}</span>`,iconSize:[v,v],iconAnchor:[v/2,v/2]}),zIndexOffset:1e3,keyboard:!0,title:`${J(e)}：${e.label}`}).on(`click`,()=>Y(e)).addTo(fe);q.set(e,t)},Se=(e,t)=>{if(x(e.lat,e.lng,t.lat,t.lng)<re)return;let n=U.project([e.lat,e.lng],15),r=U.project([t.lat,t.lng],15),i=Math.atan2(r.y-n.y,r.x-n.x)*180/Math.PI;c.default.marker([(e.lat+t.lat)/2,(e.lng+t.lng)/2],{icon:c.default.divIcon({className:`adv-tripmap__arrow`,html:`<span style="--day:${f(e.day)};transform:rotate(${i}deg)">➤</span>`,iconSize:[18,18],iconAnchor:[9,9]}),interactive:!1,keyboard:!1}).addTo(W)},Ce=e=>c.default.polyline([],{color:f(e),weight:4,opacity:.85,lineJoin:`round`,interactive:!1}).addTo(W),we=()=>{W.clearLayers(),O.stops&&(D?[D]:h).forEach(e=>{let t=m.filter(t=>t.day===e);Ce(e).setLatLngs(t.map(e=>[e.lat,e.lng])),t.slice(1).forEach((e,n)=>Se(t[n],e))})},Te=()=>{let e=[...q.values()].map(e=>({m:e,pt:U.latLngToContainerPoint(e.getLatLng())})),t=new Set;e.forEach(n=>{if(t.has(n.m))return;let r=e.filter(e=>!t.has(e.m)&&n.pt.distanceTo(e.pt)<ie);r.forEach((e,n)=>{t.add(e.m);let i=e.m.getElement();i&&(i.style.marginLeft=`${-v/2+(r.length>1?(n-(r.length-1)/2)*ie:0)}px`)})})};U.on(`zoomend`,Te);let Ee=e=>{q.forEach((t,n)=>t.getElement()?.classList.toggle(`is-current`,n===e))},De=(e,t)=>{let n=j||_;return w.filter(e=>g(e)===t).map(t=>({p:t,m:x(e.lat,e.lng,t.lat,t.lng)})).filter(e=>e.m<=n).sort((e,t)=>e.m-t.m)},Y=t=>{Ee(t);let n=j||_,r=(e,r)=>{let i=De(t,e);return`
        <div class="adv-tripmap__card-sect">
          <strong>${p[e]}<small>${i.length?`${S(n)}內 ${i.length} ${r}`:`${S(n)}內沒有存過的`}</small></strong>
          ${i.length?`<div class="adv-tripmap__near-list">${i.map(({p:e,m:t})=>`
            <button type="button" class="adv-tripmap__near-chip" data-focus="${e.id}" style="--chip:${l[e.category]||u}"${e.note?` title="${y(e.note)}"`:``}>
              <i></i>${y(e.name)} <small>${S(t)}${(e.liked_by||[]).length?` ❤️`:``}</small>
            </button>`).join(``)}</div>`:``}
        </div>`},i=d.get(t.placeId);R.innerHTML=`
      <div class="adv-tripmap__card-head">
        <span class="adv-tripmap__card-num" style="--day:${f(t.day)}">${E(t)}</span>
        <div class="adv-tripmap__card-title">
          <strong>${y(t.label)}</strong>
          <small>${y(J(t))}</small>
        </div>
        ${i?`<button type="button" class="adv-tripmap__chip" data-card-spend>💰 記一筆</button>`:``}
        <button type="button" class="adv-tripmap__card-close" aria-label="關閉資訊卡">✕</button>
      </div>
      ${i?.note?`<p class="adv-tripmap__card-note">${y(i.note)}</p>`:``}
      ${r(`eat`,`家`)}
      ${r(`see`,`個`)}
    `,R.hidden=!1,R.querySelector(`.adv-tripmap__card-close`)?.addEventListener(`click`,X),i&&R.querySelector(`[data-card-spend]`)?.addEventListener(`click`,()=>e.onAddExpense(i)),R.querySelectorAll(`[data-focus]`).forEach(e=>e.addEventListener(`click`,()=>{let t=d.get(Number(e.dataset.focus));t&&ye(t)}))},X=()=>{R.hidden=!0,Ee(null)},Oe=e=>e.length?e.map(e=>`
        <div class="adv-tripmap__item" style="--chip:${l[e.category]||u}">
          <div class="adv-tripmap__item-main">
            <strong><i></i>${y(e.name)}</strong>
            <span class="adv-tripmap__pop-near">${y(he(e))}</span>
            <span class="adv-tripmap__pop-meta">${y(t[e.category]?.label||e.category)} · ${y(b(e))} · ${ge(e)}</span>
            ${e.note?`<span class="adv-tripmap__item-note">${y(e.note)}</span>`:``}
          </div>
          <div class="adv-tripmap__pop-actions">
            <button type="button" data-list-like="${e.id}">❤️ 想去／取消</button>
            <button type="button" data-list-show="${e.id}">🗺️ 地圖上看</button>
          </div>
        </div>
      `).join(``):`<p class="adv-empty">沒有符合的地點，放寬距離或打開其他圖層試試</p>`,ke=(e,t)=>{let n=[D?C(D):``,O.stops&&T?`⭐ ${I().length} 站`:``,O.eat?`🍴 ${e}`:``,O.see?`👀 ${t}`:``].filter(Boolean),r=``;if(F&&T){let e=F,t=I().map(t=>({s:t,m:x(e.lat,e.lng,t.lat,t.lng)})).sort((e,t)=>e.m-t.m)[0];t&&(r=`・📍 離「${t.s.label}」${S(t.m)}`)}B.textContent=n.join(`・`)+r},Z=(e=!0)=>{de.clearLayers(),fe.clearLayers(),K.clear(),q.clear();let t=new Map(w.map(e=>[e.id,pe(e)])),n=w.filter(e=>me(e,t.get(e.id)??null)).sort((e,n)=>(t.get(e.id)?.meters??0)-(t.get(n.id)?.meters??0));n.forEach(be),O.stops&&I().forEach(xe),V?.classList.contains(`is-playing`)||we(),ke(n.filter(e=>g(e)===`eat`).length,n.filter(e=>g(e)===`see`).length),z.innerHTML=Oe(n),z.querySelectorAll(`[data-list-like]`).forEach(e=>{let t=d.get(Number(e.dataset.listLike));t&&e.addEventListener(`click`,()=>ve(t,e))}),z.querySelectorAll(`[data-list-show]`).forEach(e=>{e.addEventListener(`click`,()=>{let t=d.get(Number(e.dataset.listShow));t&&ye(t)})});let r=[...O.stops?I().map(e=>[e.lat,e.lng]):[],...n.map(e=>[e.lat,e.lng])];e&&r.length&&U.fitBounds(c.default.latLngBounds(r),{padding:[30,30],maxZoom:16}),Te()},Ae=async()=>{let e=++N;V?.classList.add(`is-playing`),V&&(V.textContent=`⏹ 停止`),O.stops||(O.stops=!0,$(),Z());let t=window.matchMedia(`(prefers-reduced-motion: reduce)`).matches,n=D?[D]:h;W.clearLayers(),U.fitBounds(c.default.latLngBounds(I().map(e=>[e.lat,e.lng])),{padding:[40,40],maxZoom:16});for(let r of n){let n=m.filter(e=>e.day===r);if(!n.length)continue;let i=Ce(r),a=[[n[0].lat,n[0].lng]];i.setLatLngs(a),Y(n[0]),await oe(ne);for(let r=1;r<n.length;r++){if(e!==N)return;let o=n[r-1],s=n[r];if(U.getBounds().contains([s.lat,s.lng])||U.panTo([s.lat,s.lng]),!t){let t=performance.now();if(await new Promise(n=>{let r=c=>{if(e!==N)return n();let l=Math.min(1,(c-t)/te),u=l<.5?2*l*l:1-(-2*l+2)**2/2;i.setLatLngs([...a,[o.lat+(s.lat-o.lat)*u,o.lng+(s.lng-o.lng)*u]]),l<1?requestAnimationFrame(r):n()};requestAnimationFrame(r)}),e!==N)return}a.push([s.lat,s.lng]),i.setLatLngs(a),Se(o,s),Y(s),await oe(ne)}}e===N&&Q()},Q=()=>{N++,V?.classList.remove(`is-playing`),V&&(V.textContent=`▶ 播放路線`),we()},je=()=>{if(P!==null){navigator.geolocation.clearWatch(P),P=null,F=null,G.clearLayers(),H.setAttribute(`aria-pressed`,`false`),Z(!1);return}if(!(`geolocation`in navigator)){B.textContent=`這個瀏覽器不能定位`;return}H.setAttribute(`aria-pressed`,`true`);let e=!0;P=navigator.geolocation.watchPosition(t=>{F=c.default.latLng(t.coords.latitude,t.coords.longitude),G.clearLayers(),c.default.circle(F,{radius:t.coords.accuracy,color:`#1c7ed6`,weight:1,fillOpacity:.08,interactive:!1}).addTo(G),c.default.circleMarker(F,{radius:7,color:`#fff`,weight:3,fillColor:`#1c7ed6`,fillOpacity:1}).bindTooltip(`📍 你在這裡`,{direction:`top`,offset:[0,-6]}).addTo(G),e&&U.setView(F,16),e=!1,Z(!1)},e=>{B.textContent=e.code===e.PERMISSION_DENIED?`定位被拒絕：到瀏覽器設定允許位置存取`:`暫時抓不到位置，等一下再按一次`,P!==null&&navigator.geolocation.clearWatch(P),P=null,H.setAttribute(`aria-pressed`,`false`)},{enableHighAccuracy:!0,maximumAge:1e4})},Me=e=>{M=e,le.hidden=M===`list`,z.hidden=M===`map`;let t=L.querySelector(`[data-view-toggle]`);t&&(t.textContent=M===`map`?`📋 清單`:`🗺️ 地圖`,t.setAttribute(`aria-pressed`,String(M===`list`))),M===`map`&&U.invalidateSize()},$=()=>{L.querySelectorAll(`[data-day]`).forEach(e=>e.setAttribute(`aria-pressed`,String(Number(e.dataset.day)===D))),L.querySelectorAll(`[data-layer]`).forEach(e=>e.setAttribute(`aria-pressed`,String(O[e.dataset.layer]))),L.querySelectorAll(`[data-like]`).forEach(e=>e.setAttribute(`aria-pressed`,String(e.dataset.like===k))),L.querySelectorAll(`[data-radius]`).forEach(e=>e.setAttribute(`aria-pressed`,String(Number(e.dataset.radius)===j)))};L.querySelectorAll(`[data-day]`).forEach(e=>e.addEventListener(`click`,()=>{Q(),X(),D=Number(e.dataset.day)||0,$(),Z()})),L.querySelectorAll(`[data-layer]`).forEach(e=>e.addEventListener(`click`,()=>{let t=e.dataset.layer;O[t]=!O[t],t===`stops`&&!O.stops&&(Q(),X()),$(),Z()})),L.querySelectorAll(`[data-like]`).forEach(e=>e.addEventListener(`click`,()=>{k=e.dataset.like===k?`all`:e.dataset.like||`all`,$(),Z()})),L.querySelectorAll(`[data-radius]`).forEach(e=>e.addEventListener(`click`,()=>{j=Number(e.dataset.radius)||0,$(),Z()})),L.querySelector(`#adv-tripmap-area`)?.addEventListener(`change`,e=>{A=e.target.value,Z()}),V?.addEventListener(`click`,()=>V.classList.contains(`is-playing`)?Q():Ae()),H.addEventListener(`click`,je),L.querySelector(`[data-view-toggle]`)?.addEventListener(`click`,()=>Me(M===`map`?`list`:`map`));let Ne=()=>{N++,P!==null&&navigator.geolocation.clearWatch(P),U.remove(),L.remove(),document.body.classList.remove(`adv-tripmap-open`),document.removeEventListener(`keydown`,Pe)},Pe=e=>{e.key===`Escape`&&(R.hidden?Ne():X())};L.querySelector(`.adv-tripmap__close`)?.addEventListener(`click`,Ne),document.addEventListener(`keydown`,Pe),$(),requestAnimationFrame(()=>{U.invalidateSize(),Z()})}export{C as openTripMap};