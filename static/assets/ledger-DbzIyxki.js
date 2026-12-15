import{A as e,C as t,E as n,F as r,L as i,M as a,O as o,R as s,T as c,c as l,i as u,j as d,k as f,n as p,r as m,s as h,v as g,w as _}from"./adventure-map-GgtwXzFa.js";var v=`日一二三四五六`,y=e=>String(e).padStart(2,`0`);function b(e){return`${e<0?`−`:``}$${Math.abs(e).toLocaleString(`zh-TW`)}`}function x(e,t){let[n,r]=e.split(`-`).map(Number),i=new Date(n,r-1+t,1);return`${i.getFullYear()}-${y(i.getMonth()+1)}`}function S(e){let[t,n]=e.split(`-`).map(Number);return`${t} 年 ${n} 月`}function C(e,t=!1){let[n,r,i]=e.split(`-`).map(Number);return`${t&&n!==new Date().getFullYear()?`${n}/`:``}${r}/${i}（${v[new Date(n,r-1,i).getDay()]}）`}function w(e,t=0){let n=x(e,t);return`${n}-${y(Math.min(6,R(n)))}`}function T(e){let t=w(e.slice(0,7));return e<=t?t:w(e.slice(0,7),1)}function E(e){let[t,n,r]=w(e.slice(0,7),-1).split(`-`).map(Number),i=new Date(t,n-1,r+1),[,a,o]=e.split(`-`).map(Number);return`${i.getMonth()+1}/${i.getDate()}–${a}/${o}`}var D=e=>e.reduce((e,t)=>e+t.amount,0),O=(e,t)=>e.filter(e=>e.kind===`expense`&&e.spent_on.startsWith(t)),ee=e=>e.kind===`expense`?-e.amount:e.amount,k=e=>e.kind===`expense`&&e.method===`own`&&!e.checked,te=e=>k(e)?0:ee(e);function ne(e,t){return e.filter(e=>e.spent_on<=t).reduce((e,t)=>e+te(t),0)}function A(e,t){return ne(e,`${t}-31`)}function re(e,t){return g.map(n=>{let r=e.filter(e=>e.paid_by===n&&e.spent_on<=t),i=D(r.filter(e=>e.kind===`deposit`)),a=D(r.filter(k));return{who:n,deposit:i,self:a,total:i+a}})}function j(e,t,n){let r=re(e,t),[i,a]=[...r].sort((e,t)=>t.total-e.total),o=i&&a?i.total-a.total:0;return`
    ${r.map(e=>`<p class="adv-ledger-sub">${u(e.who)} 出了 <b>${b(e.total)}</b>（入金 ${b(e.deposit)}${e.self?`＋自己付 ${b(e.self)}`:``}）</p>`).join(``)}
    <p class="adv-ledger-sub">${n}${o?`${u(i.who)}多出 <b>${b(o)}</b>，${u(a.who)}想打平可以存 ${b(o)} 進公帳`:`兩人出的一樣多`}</p>`}var ie=`阿康`,M={cathay:`國泰`,fubon:`富邦`},N=e=>Math.round(Date.parse(`${e}T00:00:00Z`)/864e5);function ae(e,t){let n=new Set,r=new Map;for(let i of[...e].sort((e,t)=>e.spent_on.localeCompare(t.spent_on)||e.id-t.id)){let e=N(i.spent_on),a=t.filter(t=>!n.has(t.id)&&t.amount===i.amount&&Math.abs(N(t.spent_on)-e)<=1).sort((t,n)=>Math.abs(N(t.spent_on)-e)-Math.abs(N(n.spent_on)-e))[0];a&&(n.add(a.id),r.set(i.id,a))}return r}function oe(e,t,n){let r=t.filter(e=>e.spent_on.startsWith(n)),i=new Map;for(let e of r)i.set(e.category,(i.get(e.category)||0)+e.amount);let o=Object.keys(a),s=[...i].map(([e,t])=>({key:e,amount:t})).sort((e,t)=>t.amount-e.amount||o.indexOf(e.key)-o.indexOf(t.key)),c=e.filter(e=>e.paid_by===ie&&e.spent_on.startsWith(n)),l=D(c.filter(e=>e.kind===`deposit`)),u=c.filter(k),d=ae(u,t),f=D(u.filter(e=>!d.has(e.id))),p=r.reduce((e,t)=>e+t.amount,0);return{personal:p,byCategory:s,deposit:l,self:f,selfOnCard:D(u.filter(e=>d.has(e.id))),onCard:d,shared:l+f,total:p+l+f,sharedExpenses:D(O(e,n)),hasPersonal:r.length>0,cardRows:[...r].sort((e,t)=>t.spent_on.localeCompare(e.spent_on)||t.auth_time.localeCompare(e.auth_time)),sharedRows:c.filter(e=>e.kind===`deposit`||k(e)).sort((e,t)=>t.spent_on.localeCompare(e.spent_on)||t.id-e.id)}}function se(e){let t=e.cardRows.length+e.sharedRows.length;if(!t)return``;let n=e=>`${Number(e.slice(5,7))}/${Number(e.slice(8,10))}`,r=(e,t,n,r=!1)=>`
    <li class="adv-ledger-outflow__row${r?` is-uncounted`:``}">
      <span class="adv-ledger-outflow__when">${e}</span>
      <span class="adv-ledger-outflow__what">${t}</span>
      <span class="adv-ledger-outflow__amt">${b(n)}</span>
    </li>`,o=new Set([...e.onCard.values()].map(e=>e.id)),s=e.byCategory.map(t=>{let i=a[t.key]||a.other,s=e.cardRows.filter(e=>e.category===t.key).map(e=>r(`${n(e.spent_on)} ${u(e.auth_time)}`,`${u(e.merchant)}<small>${M[e.card]||u(e.card)}${o.has(e.id)?`・公帳自己付`:``}</small>`,e.amount)).join(``);return`<div class="adv-ledger-outflow__group">${i.emoji} ${i.label}・${b(t.amount)}</div><ul class="adv-ledger-outflow__list">${s}</ul>`});if(e.sharedRows.length){let t=e.sharedRows.map(t=>{let a=t.kind===`deposit`?`入金${t.note?`・${u(t.note)}`:``}`:`${i(t.category).emoji} ${u(t.note||i(t.category).label)}<small>${e.onCard.has(t.id)?`自己付・個人卡刷的，已算在個人卡`:`自己付`}</small>`;return r(n(t.spent_on),a,t.amount,e.onCard.has(t.id))}).join(``);s.push(`<div class="adv-ledger-outflow__group">💰 掏進公帳・${b(e.shared)}</div><ul class="adv-ledger-outflow__list">${t}</ul>`)}return`
    <details class="adv-ledger-done adv-ledger-outflow__detail">
      <summary>📋 逐筆明細（${t} 筆）</summary>
      ${s.join(``)}
    </details>`}function ce(e,t,n){let r=oe(e,t||[],n);if(!r.hasPersonal&&!r.shared)return``;let i=Math.max(1,...r.byCategory.map(e=>e.amount)),o=r.byCategory.map(e=>{let t=a[e.key]||a.other,n=r.personal>0?Math.round(e.amount/r.personal*100):0;return`
      <div class="adv-ledger-bar" style="--cat-color:${t.color}">
        <span class="adv-ledger-bar__label">${t.emoji} ${t.label}</span>
        <span class="adv-ledger-bar__track"><span class="adv-ledger-bar__fill" style="width:${Math.max(0,e.amount/i*100)}%"></span></span>
        <span class="adv-ledger-bar__amt">${b(e.amount)}<small>${e.amount<0?`刷退`:`${n}%`}</small></span>
      </div>`}).join(``),s=r.shared?`（入金 ${b(r.deposit)}${r.self?`＋自己付 ${b(r.self)}`:``}）`:``;return`
    <section class="adv-ledger-box adv-ledger-outflow">
      <h4 class="adv-ledger-box__title">💳 ${u(ie)}這個月流出多少</h4>
      <p class="adv-ledger-big">${b(r.total)}</p>
      <p class="adv-ledger-sub">個人卡 <b>${b(r.personal)}</b>＋掏進公帳 <b>${b(r.shared)}</b>${s}</p>
      ${r.selfOnCard?`<p class="adv-ledger-sub">自己付另有 ${b(r.selfOnCard)} 是用個人卡刷的，只算在個人卡</p>`:``}
      ${t===null?`<p class="adv-ledger-sub">⚠️ 個人卡消費沒讀到，上面只算了公帳的部分</p>`:``}
      ${o?`<div class="adv-ledger-bars">${o}</div>`:``}
      <p class="adv-ledger-sub">公帳這個月兩人共花 ${b(r.sharedExpenses)}</p>
      ${se(r)}
    </section>`}function P(e,t){let n=`${t}-31`,r=new Map;for(let t of e){if(t.as_of>n)continue;let e=`${t.institution}|${t.account}`,i=r.get(e);(!i||t.as_of>i.as_of)&&r.set(e,t)}if(!r.size)return null;let i={total:0,deposit:0,securities:0,loan:0,carried:[]},a=new Map;for(let e of r.values())if(i[e.kind]+=e.balance,!e.as_of.startsWith(t)){let t=_[e.institution]||e.institution;a.set(t,Math.min(a.get(t)??12,Number(e.as_of.slice(5,7))))}return i.total=i.deposit+i.securities-i.loan,i.carried=[...a].map(([e,t])=>({name:e,month:t})),i}function F(e){let t=new Map;for(let n of e)t.set(n.kind,(t.get(n.kind)||0)+Math.abs(n.amount));return[...t].map(([e,t])=>({kind:e,amount:t})).sort((e,t)=>t.amount-e.amount)}function le(e,t){let n=e.reduce((e,t)=>t.as_of.slice(0,7)<e?t.as_of.slice(0,7):e,t),r=[];for(let e=t,i=0;i<12&&e>=n;e=x(e,-1),i++)r.unshift(e);let i=r.map(t=>P(e,t)?.total??0);if(r.length<2)return``;let a=Math.min(0,...i),o=Math.max(1,...i),s=X-Z-at,c=e=>Z+(o-e)/(o-a||1)*s,l=Y/r.length,u=e=>l*e+l/2,d=r.length-1;return`
    <svg class="adv-trend" viewBox="0 0 ${Y} ${X}" role="img" aria-label="近 ${r.length} 個月月底淨值折線圖">
      ${a<0?`<line class="adv-trend__target" x1="0" x2="${Y}" y1="${c(0)}" y2="${c(0)}" />`:``}
      <polyline class="adv-trend__line" points="${i.map((e,t)=>`${u(t)},${c(e)}`).join(` `)}" />
      ${r.map((e,n)=>`
        <g class="adv-trend__col ${e===t?`is-current`:``}" data-ledger-goto="${e}">
          <title>${S(e)}月底淨值：${b(i[n])}</title>
          <rect class="adv-trend__hit" x="${l*n}" y="0" width="${l}" height="${X}" />
          <circle class="adv-trend__dot" cx="${u(n)}" cy="${c(i[n])}" r="${e===t?5:3.5}" />
          ${n===d||e===t?`<text x="${u(n)-7}" y="${c(i[n])-7}" text-anchor="end">${me(i[n])}</text>`:``}
          <text class="adv-trend__month" x="${u(n)}" y="${X-4}" text-anchor="middle">${Number(e.slice(5))}月</text>
        </g>`).join(``)}
    </svg>`}function ue(e,r){let i=`<h4 class="adv-ledger-box__title">🏦 ${u(ie)}的錢</h4>`;if(!e)return`<section class="adv-ledger-box adv-ledger-money">${i}<p class="adv-ledger-sub">⚠️ 銀行資料沒讀到，其他回顧照常</p></section>`;let a=e.tx.filter(e=>e.tx_date.startsWith(r)),o=P(e.balances,r);if(!a.length&&!o)return``;let s=a.filter(e=>e.flow===`income`),l=a.filter(e=>e.flow===`expense`),d=a.filter(e=>e.flow===`unknown`).sort((e,t)=>e.tx_date.localeCompare(t.tx_date)||e.id-t.id),f=e=>Math.abs(e.reduce((e,t)=>e+t.amount,0)),p=e=>`${Number(e.slice(5,7))}/${Number(e.slice(8,10))}`,m=e=>`<ul class="adv-ledger-top">${F(e).map(e=>`<li><span>${n[e.kind].emoji} ${n[e.kind].label}</span><b>${b(e.amount)}</b></li>`).join(``)}</ul>`,h=P(e.balances,x(r,-1)),g=o&&h?o.total-h.total:null,v=o?`
      <p class="adv-ledger-sub">月底淨值</p>
      <p class="adv-ledger-big">${b(o.total)}</p>
      <p class="adv-ledger-sub">${g===null?`上個月沒有資料可比`:`比上個月 <b>${g>=0?`+`:`−`}${b(Math.abs(g))}</b>`}</p>
      <p class="adv-ledger-sub">存款 ${b(o.deposit)}${o.securities?`＋證券 ${b(o.securities)}`:``}${o.loan?`−貸款 ${b(o.loan)}`:``}</p>
      ${o.carried.length?`<p class="adv-ledger-sub">這個月沒有對帳單，沿用舊餘額：${o.carried.map(e=>`${u(e.name)}沿用 ${e.month} 月`).join(`、`)}</p>`:``}
      ${le(e.balances,r)}`:``;return`
    <section class="adv-ledger-box adv-ledger-money">
      ${i}
      ${a.length?`
        <p class="adv-ledger-sub">💰 收入 <b>${b(f(s))}</b></p>
        ${s.length?m(s):``}
        <p class="adv-ledger-sub">🧾 刷卡以外的支出 <b>${b(f(l))}</b></p>
        ${l.length?m(l):``}`:``}
      ${d.length?`
        <p class="adv-ledger-sub">❓ 待確認 ${d.length} 筆（不算收入也不算支出，確認後告訴 Claude）</p>
        <ul class="adv-ledger-top">${d.map(e=>`<li><span>${p(e.tx_date)} ${u(_[e.institution]||e.institution)} ${u(e.summary.replace(/\s|\u3000/g,``))}${e.memo?`・${u(e.memo)}`:``}</span><b>${b(e.amount)}</b></li>`).join(``)}</ul>`:``}
      ${v}
      <p class="adv-ledger-sub">不含 ${c.join(`、`)}；自己帳戶互轉、繳卡費不算收支</p>
      <p class="adv-ledger-sub">${t.join(`、`)}沒有對帳單時是估算</p>
    </section>`}function I(t){if(t.orig_amount==null||!t.orig_currency)return``;let n=Number(t.orig_amount),r=e[t.orig_currency]?.symbol||`${t.orig_currency} `;return`${n<0?`−`:``}${r}${Math.abs(n).toLocaleString(`zh-TW`,{maximumFractionDigits:2})}`}function de(e,t){return e.bank-e.card_owed-e.own_pending-t}function fe(e,t){return t.find(t=>de(t,ne(e,t.checked_on))===0)?.checked_on||null}function pe(e){return e?e>0?`實際多 ${b(e)}（可能漏記入金或退款）`:`實際少 ${b(-e)}（可能漏記支出）`:`✅ 對得上`}var L=e=>e.kind===`expense`&&e.amount>=3e3;function R(e){let[t,n]=e.split(`-`).map(Number);return new Date(t,n,0).getDate()}function me(e){let t=Math.abs(e),n=t>=1e4?`${(t/1e4).toFixed(t>=1e5?0:1).replace(/\.0$/,``)}萬`:t.toLocaleString(`zh-TW`);return`${e<0?`−`:``}${n}`}function z(e){return e.category?i(e.category):null}function he(e){return e.kind===`deposit`?`💰`:e.kind===`adjust`?`⚖️`:z(e)?.emoji||`📦`}function B(e){return e.note?e.note:e.kind===`deposit`?`${e.paid_by||``} 入金`:e.kind===`adjust`?`對帳調整`:z(e)?.label||`支出`}function V(e){let t=ee(e);return`${t>0?`+`:``}${b(t)}`}function ge(e,t,n,r,i,a,o,s){let c=document.getElementById(`adv-section-ledger`);if(!c)return;let{month:l,view:u}=o,d=new Map(t.map(e=>[e.id,e])),f=new Map(n.map(e=>[e.slug,e])),h=e.filter(e=>e.spent_on.startsWith(l)),g=e.filter(e=>e.kind===`expense`&&e.method===`card`&&!e.checked),_=l>p(),v=(e,t,n,r)=>`<button type="button" class="adv-ledger-view ${u===e?`is-active`:``}" data-ledger-view="${e}" aria-pressed="${u===e}">
      <span class="adv-ledger-view__emoji" aria-hidden="true">${t}</span>${n}${r?`<span class="adv-ledger-view__count" aria-label="${r} 筆待核對">${r}</span>`:``}</button>`,y=()=>q.trim()?je(e,q,d,f):(l===p()?Ge(e):``)+(_?``:Fe(e,l))+we(h,d,f),C=u===`check`?et(g,h.filter(e=>e.kind===`expense`&&e.method===`card`&&e.checked),e)+Ze(e,r):u===`review`?pt(e,i,a,l,d,f):u===`calendar`?Ee(h,l,t,d,f):H&&h.length?U(h):`${ke()}<div data-ledger-results>${y()}</div>`;c.innerHTML=`
    <div class="adv-ledger-views" role="group" aria-label="切換公帳畫面">
      ${v(`list`,`📒`,`流水`)}
      ${v(`calendar`,`📅`,`月曆`)}
      ${v(`check`,`✅`,`核對`,g.length)}
      ${v(`review`,`📊`,`回顧`)}
    </div>
    <div class="adv-ledger-month">
      <button type="button" class="adv-ledger-month__nav" data-ledger-month="-1" aria-label="上個月">‹</button>
      <span class="adv-ledger-month__label">${S(l)}</span>
      <button type="button" class="adv-ledger-month__nav" data-ledger-month="1" aria-label="下個月">›</button>
      ${l===p()?``:`<button type="button" class="adv-card-btn adv-ledger-month__today" data-ledger-month="0">回本月</button>`}
    </div>
    <div class="adv-ach-stats adv-ledger-stats">
      <div class="adv-ach-stat"><b>${b(D(O(e,l)))}</b><span>本月花費</span></div>
      <div class="adv-ach-stat"><b>${b(D(h.filter(e=>e.kind===`deposit`)))}</b><span>本月入金</span></div>
      <div class="adv-ach-stat"><b>${b(A(e,l))}</b><span>公帳餘額</span></div>
    </div>
    ${C}
  `,mt(c);let w=new Map(e.map(e=>[e.id,e]));c.onclick=t=>{let n=t.target,r=n.closest(`[data-ledger-month]`);if(r){let e=Number(r.dataset.ledgerMonth);H=!1,s.onStateChange({view:u,month:e?x(l,e):p()});return}let i=n.closest(`[data-ledger-view]`);if(i){H=!1,s.onStateChange({month:l,view:i.dataset.ledgerView});return}let a=n.closest(`[data-ledger-pick]`);if(a){H=a.dataset.ledgerPick===`on`,s.onStateChange({month:l,view:u});return}let o=n.closest(`[data-ledger-fold]`);if(o){let e=o.dataset.ledgerFold||``;o.parentElement.open?W.delete(e):W.add(e);return}let g=n.closest(`[data-ledger-day]`);if(g){Te=g.dataset.ledgerDay||null,s.onStateChange({month:l,view:u});return}let _=n.closest(`[data-ledger-add-day]`);if(_){s.onAdd({spent_on:_.dataset.ledgerAddDay});return}let v=n.closest(`[data-ledger-id]`);if(v){let e=w.get(Number(v.dataset.ledgerId));e&&s.onEdit(e);return}let y=n.closest(`[data-ledger-check]`);if(y){let e=[...y.closest(`.adv-ledger-checklist`)?.querySelectorAll(`input[value]:checked`)||[]].map(e=>Number(e.value));if(!e.length)return;y.dataset.ledgerCheck===`delete`?s.onDeleteMany(e):s.onSetChecked(e,y.dataset.ledgerCheck===`on`);return}let b=n.closest(`[data-ledger-goto]`);if(b){let e=b.getAttribute(`data-ledger-goto`);e&&e!==l&&s.onStateChange({view:u,month:e});return}let S=n.closest(`[data-ledger-trend-cat]`);if(S){J=S.dataset.ledgerTrendCat||``;let t=c.querySelector(`[data-ledger-trend]`);t&&(t.outerHTML=ot(e,l,rt(e,l)));return}let C=n.closest(`[data-ledger-csv]`);if(C){let t=C.dataset.ledgerCsv===`all`;dt(t?e:h,t?`公帳-全部-${m().replace(/-/g,``)}.csv`:`公帳-${l}.csv`,d,f);return}if(n.closest(`[data-ledger-history]`)){s.onOpenHistory();return}if(n.closest(`[data-ledger-pdf]`)){ht(c,l);return}let T=Ye(c,e);if(n.closest(`[data-bank-save]`)&&T){s.onSaveBalance({checked_on:T.date,bank:T.bank,card_owed:T.card,note:null});return}if(n.closest(`[data-bank-adjust]`)&&T?.diff){s.onAdd({kind:`adjust`,amount:T.diff,spent_on:T.date,note:`對銀行餘額的差額`});return}let E=n.closest(`[data-bank-del]`);E?s.onDeleteBalance(Number(E.dataset.bankDel)):n.closest(`[data-ledger-copy]`)&&_t(e,l,d,f)},c.oninput=t=>{let n=t.target.closest(`[data-ledger-search]`);if(n){q=n.value;let e=c.querySelector(`[data-ledger-results]`);e&&(e.innerHTML=y());return}if(!t.target.closest(`[data-ledger-bank]`))return;let r=Ye(c,e),i=c.querySelector(`[data-bank-result]`);i&&(i.innerHTML=r?Xe(r):`填好銀行餘額就會算差額`),c.querySelector(`[data-bank-save]`)?.toggleAttribute(`disabled`,!r);let a=c.querySelector(`[data-bank-adjust]`);a&&(a.hidden=!r?.diff)},c.onchange=e=>{let t=e.target,n=t.closest(`.adv-ledger-checklist`);if(!n)return;t.dataset.ledgerAll!==void 0&&n.querySelectorAll(`input[value]`).forEach(e=>e.checked=t.checked);let r=[...n.querySelectorAll(`input[value]:checked`)].map(e=>w.get(Number(e.value))),i=r.reduce((e,t)=>e+(t?.amount||0),0),a=n.querySelector(`.adv-ledger-checklist__status`);a&&(a.textContent=r.length?`已選 ${r.length} 筆，合計 ${b(i)}`:a.dataset.hint||``),n.querySelector(`[data-ledger-check]`)?.toggleAttribute(`disabled`,!r.length)}}function _e(e,t,n){let r=[];e.kind===`expense`&&(e.orig_currency&&r.push(`🌏 ${I(e)}`),e.note&&r.push(u(z(e)?.label)),e.paid_by&&r.push(`${u(e.paid_by)}${e.method===`card`?`刷卡`:e.method===`own`?`自己付`:`轉帳`}`));let i=e.place_id==null?void 0:t.get(e.place_id);i&&r.push(`📍 ${u(i.name)}`);let a=e.trip_slug?n.get(e.trip_slug):void 0;return a&&r.push(`✈️ ${u(a.title)}`),e.is_drink&&r.push(`🧋 寶寶的飲料`),L(e)&&r.push(`🔺 大額`),e.kind===`expense`&&e.checked&&r.push(e.method===`own`?`✓ 已轉回`:`✓ 已核對`),r}function ve(e,t,n){let r=_e(e,t,n),i=e.kind===`expense`?e.amount<0:e.amount>0;return`
    <button type="button" class="adv-ledger-row ${L(e)?`adv-ledger-row--big`:``}" data-ledger-id="${e.id}" style="--cat-color:${z(e)?.color||`var(--adv-yellow)`}">
      <span class="adv-ledger-row__icon" aria-hidden="true">${he(e)}</span>
      <span class="adv-ledger-row__main">
        <span class="adv-ledger-row__title">${u(B(e))}</span>
        ${r.length?`<span class="adv-ledger-row__meta">${r.join(` · `)}</span>`:``}
      </span>
      <span class="adv-ledger-row__amt ${i?`adv-ledger-row__amt--in`:``}">${V(e)}</span>
    </button>
  `}var ye=`<button type="button" class="adv-ledger-link" data-ledger-history>🕘 改帳紀錄（誰改了什麼、復原刪掉的帳）</button>`,H=!1;function be(){H=!1}function U(e){return`
    <div class="adv-ledger-pickhead">
      <span>勾選要刪除的帳，刪掉的可從改帳紀錄復原</span>
      <button type="button" class="adv-card-btn" data-ledger-pick="off">取消</button>
    </div>
    ${Qe([...e].sort((e,t)=>t.spent_on.localeCompare(e.spent_on)||t.id-e.id),`delete`,`🗑️ 刪除`,`勾選要刪除的幾筆`)}
  `}var xe=7,W=new Set,G=6;function Se(e,t,n,r){let a=e=>ve(e,n,r);if(t.length<9)return t.map(a).join(``);let o=new Map;t.filter(e=>e.kind===`expense`).forEach(e=>o.set(e.category||``,(o.get(e.category||``)||0)+e.amount));let s=[...o.entries()].sort((e,t)=>t[1]-e[1]).map(([e,t])=>{let n=e?i(e):null;return`<span>${n?.emoji||`📦`} ${u(n?.label||`其他`)} ${b(t)}</span>`}).join(``),c=[...t].sort((e,t)=>Math.abs(t.amount)-Math.abs(e.amount)||t.id-e.id),l=`more:${e}`;return`
    ${s?`<p class="adv-ledger-busy__cats">${s}</p>`:``}
    ${c.slice(0,G).map(a).join(``)}
    <details class="adv-ledger-busy__more" ${W.has(l)?`open`:``}>
      <summary data-ledger-fold="${l}">其餘 ${t.length-G} 筆</summary>
      ${c.slice(G).map(a).join(``)}
    </details>
  `}function Ce(e,t,n,r={}){let{withYear:i=!1,folding:a=!1}=r,o=new Map;return[...e].sort((e,t)=>t.spent_on.localeCompare(e.spent_on)||t.id-e.id).forEach(e=>o.set(e.spent_on,[...o.get(e.spent_on)||[],e])),[...o.entries()].map(([e,r],o)=>{let s=D(r.filter(e=>e.kind===`expense`)),c=a?Se(e,r,t,n):r.map(e=>ve(e,t,n)).join(``);return a&&o>=xe?`
        <details class="adv-ledger-day adv-ledger-day--folded" ${W.has(e)?`open`:``}>
          <summary class="adv-ledger-day__head" data-ledger-fold="${e}"><span>${C(e,i)}・${r.length} 筆</span>${s?`<span>小計 ${b(s)}</span>`:``}</summary>
          ${c}
        </details>
      `:`
      <div class="adv-ledger-day">
        <div class="adv-ledger-day__head"><span>${C(e,i)}</span>${s?`<span>小計 ${b(s)}</span>`:``}</div>
        ${c}
      </div>
    `}).join(``)}function we(e,t,n){return e.length?Ce(e,t,n,{folding:!0})+`<button type="button" class="adv-ledger-link" data-ledger-pick="on">☑️ 一次選幾筆刪除</button><button type="button" class="adv-ledger-link" data-ledger-history>🕘 改帳紀錄（誰改了什麼、復原刪掉的帳）</button>`:`<p class="adv-empty">這個月還沒有記帳，按「＋ 記一筆」開始</p>${ye}`}var Te=null;function K(e,t,n,r){let i=new Map;return t.filter(t=>t.visit_date?.slice(0,10)===e).forEach(e=>i.set(e.id,e)),n.forEach(e=>{let t=e.place_id==null?void 0:r.get(e.place_id);t&&i.set(t.id,t)}),[...i.values()]}function Ee(e,t,n,r,i){let a=m(),o=Te?.startsWith(t)?Te:a.startsWith(t)?a:null,[s,c]=t.split(`-`).map(Number),l=new Date(s,c-1,1).getDay(),u=R(t),d=new Map;e.forEach(e=>d.set(e.spent_on,[...d.get(e.spent_on)||[],e]));let f=e=>D((d.get(e)||[]).filter(e=>e.kind===`expense`)),p=Array.from({length:u},(e,n)=>`${t}-${y(n+1)}`),h=p.filter(e=>f(e)>0).length,g=D(e.filter(e=>e.kind===`expense`)),_=h?g/h*2:0,x=p.map((e,t)=>{let i=d.get(e)||[],s=f(e),c=K(e,n,i,r).length,l=i.some(e=>e.trip_slug);return`
      <button type="button" class="${[`adv-ledger-cal__cell`,e===o?`is-active`:``,e===a?`is-today`:``].filter(Boolean).join(` `)}" data-ledger-day="${e}" aria-pressed="${e===o}" aria-label="${C(e)}${s?` 花 ${b(s)}`:``}${c?`，去了 ${c} 個地方`:``}">
        <span class="adv-ledger-cal__num">${t+1}</span>
        <span class="adv-ledger-cal__amt">${s?me(s):``}</span>
        <span class="adv-ledger-cal__mark" aria-hidden="true">${l?`✈️`:``}${c?`📍`:``}</span>
        ${s>0&&_>0?`<span class="adv-ledger-cal__bar" style="--heat:${Math.min(1,Math.max(.15,s/_)).toFixed(2)}" aria-hidden="true"></span>`:``}
      </button>
    `}).join(``);return`
    <div class="adv-ledger-cal">
      <div class="adv-ledger-cal__main">
      <div class="adv-ledger-cal__grid">
        ${[...v].map(e=>`<span class="adv-ledger-cal__wd">${e}</span>`).join(``)}
        ${`<span></span>`.repeat(l)}
        ${x}
      </div>
      <p class="adv-ledger-cal__legend">
        ${h?`${h} 天有花錢，平均一天 ${b(Math.round(g/h))}・色條滿格＝平均的兩倍以上・`:``}📍 去了哪・✈️ 旅行中
      </p>
      </div>
      ${o?De(o,d.get(o)||[],n,r,i):``}
    </div>
  `}function De(e,t,n,r,i){let a=K(e,n,t,r),o=D(t.filter(e=>e.kind===`expense`)),s=t.length?Se(e,[...t].sort((e,t)=>t.id-e.id),r,i):`<p class="adv-empty">這天沒有記帳</p>`;return`
    <div class="adv-ledger-day adv-ledger-cal__day">
      <div class="adv-ledger-day__head"><span>${C(e)}・${t.length} 筆</span>${o?`<span>小計 ${b(o)}</span>`:``}</div>
      ${a.length?`<p class="adv-ledger-cal__places">${a.map(e=>`<span>${e.status===`done`?`📍`:`🗓️`} ${u(e.name)}</span>`).join(``)}</p>`:``}
      ${s}
      <button type="button" class="adv-card-btn" data-ledger-add-day="${e}">＋ 記這天的帳</button>
    </div>
  `}var q=``,Oe=200;function ke(){return`
    <div class="adv-ledger-search">
      <input type="search" class="adv-search-input" data-ledger-search value="${u(q)}"
        placeholder="🔍 搜尋所有月份：備註、金額、地點、分類" aria-label="搜尋公帳" autocomplete="off" enterkeyhint="search" />
    </div>`}function Ae(e,t,n,r){let i=e.place_id==null?void 0:n.get(e.place_id),a=e.trip_slug?r.get(e.trip_slug):void 0,o=[B(e),e.note,z(e)?.label,i?.name,a?.title,e.paid_by,vt[e.kind],e.method?d[e.method]:``,e.orig_currency].filter(Boolean).join(` `).toLowerCase();return t.every(t=>{if(o.includes(t))return!0;let n=t.replace(/[$,，＄]/g,``);if(!/^\d+(\.\d+)?$/.test(n))return!1;let r=Number(n);return Math.abs(e.amount)===r||e.orig_amount!=null&&Math.abs(Number(e.orig_amount))===r})}function je(e,t,n,r){let i=t.trim().toLowerCase().split(/\s+/),a=e.filter(e=>Ae(e,i,n,r));if(!a.length)return`<p class="adv-empty">所有月份都找不到符合的帳</p>`;let o=[...a].sort((e,t)=>t.spent_on.localeCompare(e.spent_on)||t.id-e.id).slice(0,Oe),s=D(a.filter(e=>e.kind===`expense`));return`
    <p class="adv-ledger-sub">找到 ${a.length} 筆${s?`・支出合計 <b>${b(s)}</b>`:``}${a.length>Oe?`・只列最近 ${Oe} 筆，多打幾個字縮小範圍`:``}</p>
    ${Ce(o,n,r,{withYear:!0})}`}function Me(e,t){let n=O(e,t);return Object.entries(f).filter(([,e])=>e.budget).map(([e,t])=>({key:e,cfg:t,budget:t.budget,spent:D(n.filter(t=>t.category===e))}))}function Ne(e,t){let n=r();return n?{budget:n,spent:D(O(e,t))}:null}var Pe=(e,t)=>e>t?`超過預算 ${b(e-t)}`:`已用 ${Math.round(e/t*100)}%`;function Fe(e,t){let n=Ne(e,t),r=Me(e,t).filter(e=>e.spent>=e.budget*.9),i=[...n&&n.spent>=n.budget*.9?[`<span>🎯 這個月總共 ${Pe(n.spent,n.budget)}</span>`]:[],...r.map(e=>`<span>${u(e.cfg.emoji)} ${u(e.cfg.label)} ${Pe(e.spent,e.budget)}</span>`)];return i.length?`<div class="adv-ledger-remind adv-ledger-remind--budget">${i.join(``)}</div>`:``}function Ie(e){let t=new Date(`${e}T00:00:00`);return t.setDate(t.getDate()-(t.getDay()+6)%7),m(t)}function Le(e,t){let n=new Date(`${e}T00:00:00`);return n.setDate(n.getDate()+t),m(n)}var Re=e=>e.kind===`expense`&&e.is_drink&&e.amount>=0;function ze(e,t,n){let r=new Map;for(let t of e){if(!Re(t))continue;let e=Ie(t.spent_on);r.set(e,(r.get(e)||0)+1)}let i=Ie(t);return Array.from({length:n},(e,t)=>{let a=Le(i,(t-n+1)*7);return{start:a,count:r.get(a)||0}})}var Be=`<svg viewBox="0 0 24 32" aria-hidden="true"><path class="adv-drink-cup__straw" d="M14 9 16 2h4" /><path class="adv-drink-cup__body" d="M4 9h16l-2 20a2 2 0 0 1-2 1.8H8A2 2 0 0 1 6 29Z" /><path class="adv-drink-cup__lid" d="M2.5 9h19" /></svg>`;function Ve(e){let t=Math.max(2,e);return`<span class="adv-drink-cups" role="img" aria-label="本週喝了 ${e} 次，上限 2 次">${Array.from({length:t},(t,n)=>`<span class="adv-drink-cup ${n>=e?`is-empty`:n>=2?`is-over`:`is-full`}">${Be}</span>`).join(``)}</span>`}function He(e,t){return Math.round((new Date(`${t}T00:00:00`).getTime()-new Date(`${e}T00:00:00`).getTime())/864e5)}function Ue(e,t){let n=e.filter(e=>Re(e)&&e.spent_on<=t).map(e=>e.spent_on).sort().pop();if(!n)return``;let r=He(n,t);return r?`🌱 已經 <b>${r}</b> 天沒喝`:`今天喝過`}function We(e){let t=m(),n=ze(e,t,1)[0].count,r=Ue(e,t);return`
    <div class="adv-drink-row">
      ${Ve(n)}
      <span class="adv-drink-row__text">
        <span class="adv-drink-row__count">🧋 本週 <b>${n}</b>／2</span>
        ${r?`<span class="adv-drink-row__free">${r}</span>`:``}
      </span>
    </div>`}function Ge(e){return`<div class="adv-drink-strip">${We(e)}</div>`}var Ke=8;function qe(e,t){let n=ze(e,m(),Ke),r=Math.max(3,...n.map(e=>e.count)),i=X-Z-at,a=e=>Z+(1-e/r)*i,o=Z+i,s=Y/n.length,c=Math.min(28,s*.62),l=n.map((e,t)=>{let r=s*t+(s-c)/2,i=e.count>2,l=`${Number(e.start.slice(5,7))}/${Number(e.start.slice(8))}`;return`
      <g class="adv-drink-chart__col ${i?`is-over`:``} ${t===n.length-1?`is-current`:``}">
        <title>${l} 那週：${e.count} 次</title>
        ${e.count?`<rect class="adv-drink-chart__bar" x="${r}" y="${a(e.count)}" width="${c}" height="${o-a(e.count)}" rx="4" />`:``}
        <text x="${r+c/2}" y="${a(e.count)-4}" text-anchor="middle">${e.count}</text>
        <text class="adv-trend__month" x="${r+c/2}" y="${X-4}" text-anchor="middle">${l}</text>
      </g>`}).join(``),u=n.filter(e=>e.count<=2).length,d=O(e,t).filter(Re);return`
    <section class="adv-ledger-box adv-drink-box">
      <h4 class="adv-ledger-box__title">🧋 寶寶的飲料</h4>
      ${We(e)}
      <svg class="adv-trend adv-drink-chart" viewBox="0 0 ${Y} ${X}" role="img" aria-label="最近 ${n.length} 週每週喝飲料次數長條圖，上限 2 次">
        <line class="adv-trend__axis" x1="0" x2="${Y}" y1="${o}" y2="${o}" />
        <line class="adv-drink-chart__limit" x1="0" x2="${Y}" y1="${a(2)}" y2="${a(2)}" />
        ${l}
      </svg>
      <p class="adv-ledger-sub">最近 ${n.length} 週守住 <b>${u}</b> 週・虛線是一週 2 次</p>
      <p class="adv-ledger-sub">${S(t)}喝了 <b>${d.length}</b> 次・花 <b>${b(D(d))}</b></p>
    </section>`}function Je(e,t,n){let r=Ne(e,t),i=Me(e,t);if(!r&&!i.length)return`<section class="adv-ledger-box"><h4 class="adv-ledger-box__title">🎯 預算</h4><p class="adv-ledger-sub">還沒設定。到「⚙️ 分類」幫分類設每月上限，這裡就會出現進度條。</p></section>`;let a=t===p(),o=R(t),s=new Date().getDate(),c=o-s+1,l=a?s/o*100:0,d=(e,t,n,r)=>{let i=n>r,o=r-n;return`
      <div class="adv-ledger-bar ${i?`adv-ledger-bar--over`:``}" style="--cat-color:${t}">
        <span class="adv-ledger-bar__label">${e}</span>
        <span class="adv-ledger-bar__track">
          <span class="adv-ledger-bar__fill" style="width:${Math.min(100,Math.max(0,n/r*100))}%"></span>
          ${l?`<span class="adv-ledger-bar__pace" style="left:${l}%" title="照天數到今天該用到這裡"></span>`:``}
        </span>
        <span class="adv-ledger-bar__amt">${b(n)}<small>／${b(r)}</small></span>
        <span class="adv-ledger-bar__note">${i?`超過 ${b(-o)}`:a?`還能花 ${b(o)}，剩 ${c} 天每天約 ${b(Math.floor(o/c))}`:`剩 ${b(o)}`}</span>
      </div>`},f=r&&n?`<p class="adv-ledger-sub">🔮 照目前速度月底約 ${b(n.total)}，${n.total>r.budget?`會超過 ${b(n.total-r.budget)}`:`還會剩 ${b(r.budget-n.total)}`}</p>`:``,m=i.reduce((e,t)=>e+t.spent,0),h=i.reduce((e,t)=>e+t.budget,0);return`
    <section class="adv-ledger-box">
      <h4 class="adv-ledger-box__title">🎯 預算</h4>
      ${r?`<div class="adv-ledger-bars">${d(`🎯 總預算`,`var(--adv-coral)`,r.spent,r.budget)}</div>${f}`:``}
      ${i.length?`
        <div class="adv-ledger-bars">${i.map(e=>d(`${u(e.cfg.emoji)} ${u(e.cfg.label)}`,e.cfg.color,e.spent,e.budget)).join(``)}</div>
        <p class="adv-ledger-sub">有設預算的分類合計 ${b(m)}／${b(h)}</p>`:``}
      ${l?`<p class="adv-ledger-sub">直線是照天數到今天該用到的位置</p>`:``}
    </section>`}function Ye(e,t){let n=e.querySelector(`[data-ledger-bank]`);if(!n)return null;let r=e=>n.querySelector(e)?.value.trim()||``,i=r(`[data-bank-date]`),a=r(`[data-bank-bank]`);if(!i||!a)return null;let o=Math.round($(a)),s=Math.round($(r(`[data-bank-card]`))),c=ne(t,i);return{date:i,bank:o,card:s,book:c,diff:de({bank:o,card_owed:s,own_pending:0},c)}}function Xe(e){let t=e.bank-e.card;return`
    銀行 ${b(e.bank)} − 卡費未繳 ${b(e.card)} ＝ <b>${b(t)}</b>
    <br>帳上算到 ${C(e.date)} 是 <b>${b(e.book)}</b>・<b class="${e.diff?`adv-ledger-warn`:``}">${pe(e.diff)}</b>`}function Ze(e,t){let n=t.slice(0,6).map(t=>{let n=de(t,ne(e,t.checked_on)),r=de(t,t.book_balance);return`
      <li>
        <span>${C(t.checked_on)} 銀行 ${b(t.bank)}${t.created_by?` <small>${u(t.created_by)}</small>`:``}
          <br><small class="${n?`adv-ledger-warn`:``}">現在${pe(n)}${r===n?``:`（記錄時${r?`差 ${b(r)}`:`對得上`}，之後這天以前的帳有變動）`}</small></span>
        <button type="button" class="adv-lcat-btn" data-bank-del="${t.id}" aria-label="刪除這個核對點">✕</button>
      </li>`}).join(``);return`
    <div class="adv-ledger-gap"></div>
    <div class="adv-ledger-subhead">🏦 對銀行餘額</div>
    <p class="adv-modal-hint adv-ledger-hint">打開網銀看公帳帳戶餘額，再看信用卡 App 還沒繳的金額（含未出帳）。對得上就記一個核對點；之後有人改了那天以前的帳，這裡會提醒。</p>
    <div class="adv-ledger-bank" data-ledger-bank>
      <label>日期<input type="date" data-bank-date value="${m()}" max="${m()}" /></label>
      <label>銀行帳戶餘額<input type="text" inputmode="numeric" data-bank-bank placeholder="例如 23450" autocomplete="off" /></label>
      <label>信用卡還沒繳<input type="text" inputmode="numeric" data-bank-card placeholder="0" autocomplete="off" /></label>
      <p class="adv-ledger-sub adv-ledger-bank__result" data-bank-result>填好銀行餘額就會算差額</p>
      <div class="adv-ledger-actions">
        <button type="button" class="adv-card-btn adv-card-btn--primary" data-bank-save disabled>📌 記下核對點</button>
        <button type="button" class="adv-card-btn" data-bank-adjust hidden>⚖️ 差額記成調整</button>
      </div>
    </div>
    ${n?`<div class="adv-ledger-subhead">之前的核對點</div><ul class="adv-ledger-bank__past">${n}</ul>`:``}
  `}function Qe(e,t,n=t===`on`?`✓ 標記已核對`:`取消核對`,r=`勾選對得上的那幾筆`){return`
    <div class="adv-ledger-checklist">
      <label class="adv-ledger-check adv-ledger-check--all"><input type="checkbox" data-ledger-all /> 全選</label>
      ${e.map(e=>`
        <label class="adv-ledger-check">
          <input type="checkbox" value="${e.id}" />
          <span class="adv-ledger-check__date">${C(e.spent_on)}</span>
          <span class="adv-ledger-check__title">${he(e)} ${u(B(e))}${e.paid_by?` <small>${u(e.paid_by)}</small>`:``}${e.orig_currency?` <small>🌏 ${I(e)}（台幣是估的，照帳單改）</small>`:``}</span>
          <span class="adv-ledger-check__amt">${V(e)}</span>
        </label>`).join(``)}
      <div class="adv-ledger-checklist__bar">
        <span class="adv-ledger-checklist__status" data-hint="${r}">${r}</span>
        <button type="button" class="adv-card-btn ${t===`on`?`adv-card-btn--primary`:t===`delete`?`adv-card-btn--danger`:``}" data-ledger-check="${t}" disabled>${n}</button>
      </div>
    </div>
  `}function $e(e){let t=new Map;e.forEach(e=>{let n=T(e.spent_on);t.set(n,[...t.get(n)||[],e])});let n=m();return[...t.entries()].map(([e,t])=>{let[r,i,a]=e.split(`-`).map(Number),o=r===Number(n.slice(0,4))?``:`${r}/`;return`
      <div class="adv-ledger-sub adv-ledger-period"><span>${e<n?`📄 ${o}${i}/${a} 結帳的帳單（${E(e)}）`:`🕒 未出帳（${E(e)}，${i}/${a} 結帳）`}</span><span>${t.length} 筆・<b>${b(D(t))}</b></span></div>
      ${Qe(t,`on`)}`}).join(``)}function et(e,t,n){let r=(e,t)=>e.spent_on.localeCompare(t.spent_on)||e.id-t.id;return`
    <div class="adv-ledger-subhead">🤝 誰出了多少（到今天）</div>
    ${j(n,m(),``)}
    <div class="adv-ledger-gap"></div>
    <div class="adv-ledger-subhead">💳 對信用卡帳單</div>
    <p class="adv-modal-hint adv-ledger-hint">打開信用卡帳單逐筆對：對得上就勾起來。帳單上有、這裡沒有的就是漏記，按「＋ 記一筆」補上；金額不同就點流水那筆改掉。依每月 6 號結帳分期，結帳日前一兩天刷的可能入帳在下一期。</p>
    ${e.length?`<div class="adv-ledger-subhead">待核對 ${e.length} 筆・合計 ${b(D(e))}</div>${$e([...e].sort(r))}`:`<p class="adv-empty">🎉 刷卡紀錄都核對過了</p>`}
    ${t.length?`
      <details class="adv-ledger-done">
        <summary>本月已核對 ${t.length} 筆</summary>
        ${Qe([...t].sort(r),`off`)}
      </details>`:``}
  `}function tt(e,t,n,r){let i=O(e,t),a=O(e,x(t,-1)),o=[...new Set([...Object.keys(f),...i.map(e=>e.category).filter(e=>!!e)])].map(e=>{let t=i.filter(t=>t.category===e);return{key:e,amount:D(t),count:t.length,lastAmount:D(a.filter(t=>t.category===e))}}).filter(e=>e.amount!==0||e.count>0).sort((e,t)=>t.amount-e.amount),s=(e,t)=>{let n=new Map;return e.forEach(e=>{let r=t(e);r!=null&&n.set(r,[...n.get(r)||[],e])}),[...n.entries()]};return{total:D(i),lastTotal:D(a),count:i.length,days:new Set(i.map(e=>e.spent_on)).size,categories:o,top:[...i].sort((e,t)=>t.amount-e.amount).slice(0,5),places:s(i,e=>e.place_id).map(([e,t])=>({name:n.get(e)?.name||`已刪除的地點`,amount:D(t),count:t.length})).sort((e,t)=>t.amount-e.amount).slice(0,8),trips:s(i,e=>e.trip_slug).map(([e,t])=>({title:r.get(e)?.title||e,amount:D(t)})).sort((e,t)=>t.amount-e.amount),selfPaid:D(i.filter(k)),special:D(i.filter(e=>e.is_special)),deposited:D(e.filter(e=>e.kind===`deposit`&&e.spent_on.startsWith(t))),balance:A(e,t)}}function nt(e,t){if(!t)return`上個月沒有紀錄`;let n=e-t;if(!n)return`跟上個月一樣`;let r=Math.round(Math.abs(n)/t*100);return`比上個月${n>0?`多`:`少`} ${b(Math.abs(n))}（${r}%）`}function rt(e,t){if(t!==p())return null;let n=new Date().getDate(),r=R(t),i=O(e,t),a=[1,2,3].map(e=>x(t,-e)).map(t=>({m:t,list:O(e,t)})).filter(e=>e.list.length),o=n/r,s=e=>{let t=t=>D(t.filter(t=>!L(t)&&e(t))),r=t(i)/n,s=a.map(e=>t(e.list)/R(e.m));return s.length?o*r+(1-o)*(s.reduce((e,t)=>e+t,0)/s.length):r},c=s(()=>!0),l=r-n;return{total:Math.round(D(i)+c*l),big:D(i.filter(L)),daily:Math.round(c),remaining:l,balance:Math.round(A(e,t)-s(e=>!k(e))*l),basis:a.length?`本月和前 ${a.length} 個月的平均`:`本月到今天的速度`}}function it(e,t){let n=e.reduce((e,t)=>t.spent_on<e?t.spent_on:e,t).slice(0,7),r=[];for(let e=t;r.length<12&&e>=n;e=x(e,-1))r.unshift(e);return r}var J=``,Y=320,X=150,Z=16,at=18;function ot(e,t,n){let r=it(e,t),a=r.flatMap(t=>O(e,t)),o=[...new Set(a.map(e=>e.category).filter(e=>!!e))];J&&!o.includes(J)&&(J=``);let s=r.map(t=>D(O(e,t).filter(e=>!J||e.category===J))),c=!J&&n?n.total:0,l=Math.max(1,...s,c),d=e=>Z+(1-Math.max(0,e)/l)*116,f=Y/r.length,m=Math.min(28,f*.62),h=J?i(J).color:``,g=r.map((e,n)=>{let i=s[n],a=f*n+(f-m)/2,o=c>0&&n===r.length-1,l=d(Math.max(i,o?c:0));return`
      <g class="adv-trend__col ${e===t?`is-current`:``}" data-ledger-goto="${e}">
        <title>${S(e)}：${b(i)}${o?`（預估整月 ${b(c)}）`:``}</title>
        <rect class="adv-trend__hit" x="${f*n}" y="0" width="${f}" height="${X}" />
        ${o?`<rect class="adv-trend__est" x="${a}" y="${d(c)}" width="${m}" height="${132-d(c)}" rx="4" />`:``}
        <rect class="adv-trend__bar" x="${a}" y="${d(i)}" width="${m}" height="${132-d(i)}" rx="4" ${h?`style="fill:${h}"`:``} />
        ${i||o?`<text x="${a+m/2}" y="${l-4}" text-anchor="middle">${me(o?c:i)}${o?`?`:``}</text>`:``}
        <text class="adv-trend__month" x="${a+m/2}" y="146" text-anchor="middle">${Number(e.slice(5))}月</text>
      </g>`}).join(``),_=r.filter(e=>e<p()).map(e=>s[r.indexOf(e)]),v=_.length?Math.round(_.reduce((e,t)=>e+t,0)/_.length):0,y=(e,t)=>`<button type="button" class="adv-guide-season ${J===e?`is-active`:``}" data-ledger-trend-cat="${e}" aria-pressed="${J===e}">${t}</button>`;return`
    <section class="adv-ledger-box" data-ledger-trend>
      <h4 class="adv-ledger-box__title">📈 每月花費</h4>
      <div class="adv-ledger-chips adv-trend__cats">
        ${y(``,`全部`)}
        ${o.map(e=>y(e,`${i(e).emoji} ${u(i(e).label)}`)).join(``)}
      </div>
      <svg class="adv-trend" viewBox="0 0 ${Y} ${X}" role="img" aria-label="近 ${r.length} 個月${J?u(i(J).label):``}花費長條圖">
        <line class="adv-trend__axis" x1="0" x2="${Y}" y1="132" y2="132" />
        ${g}
      </svg>
      <p class="adv-ledger-sub">${v?`已過完的 ${_.length} 個月平均每月 <b>${b(v)}</b>`:`下個月起就看得到平均`}${c?`・虛線框是本月預估`:``}・點長條看那個月</p>
    </section>`}function st(e,t,n){let r=it(e,t);if(r.length<2)return``;let i=r.map(t=>A(e,t)),a=n?[...i,n.balance]:i,o=Math.min(0,...a),s=Math.max(1,...a),c=e=>Z+(s-e)/(s-o||1)*116,l=Y/r.length,u=e=>l*e+l/2,d=r.length-1,f=i.map((e,t)=>`${u(t)},${c(e)}`).join(` `);return`
    <section class="adv-ledger-box">
      <h4 class="adv-ledger-box__title">🐷 公帳餘額走勢</h4>
      <svg class="adv-trend" viewBox="0 0 ${Y} ${X}" role="img" aria-label="近 ${r.length} 個月月底公帳餘額折線圖">
        ${o<0?`<line class="adv-trend__target" x1="0" x2="${Y}" y1="${c(0)}" y2="${c(0)}" />`:``}
        <polyline class="adv-trend__line" points="${f}" />
        ${n?`<line class="adv-trend__line adv-trend__line--est" x1="${u(d)}" y1="${c(i[d])}" x2="${u(d)+l*.42}" y2="${c(n.balance)}" />`:``}
        ${r.map((e,n)=>`
          <g class="adv-trend__col ${e===t?`is-current`:``}" data-ledger-goto="${e}">
            <title>${S(e)}月底：${b(i[n])}</title>
            <rect class="adv-trend__hit" x="${l*n}" y="0" width="${l}" height="${X}" />
            <circle class="adv-trend__dot" cx="${u(n)}" cy="${c(i[n])}" r="${e===t?5:3.5}" />
            ${n===d||e===t?`<text x="${u(n)-7}" y="${c(i[n])-7}" text-anchor="end">${me(i[n])}</text>`:``}
            <text class="adv-trend__month" x="${u(n)}" y="146" text-anchor="middle">${Number(e.slice(5))}月</text>
          </g>`).join(``)}
      </svg>
      <p class="adv-ledger-sub">每個月底的餘額${n?`・虛線是本月底預估 ${b(n.balance)}`:``}</p>
    </section>`}function ct(e,t){return`
    <section class="adv-ledger-box">
      <h4 class="adv-ledger-box__title">🔮 這個月預估</h4>
      <p class="adv-ledger-big">${b(e.total)}</p>
      <p class="adv-ledger-sub">已花 ${b(t)}，剩 ${e.remaining} 天，每天約 ${b(e.daily)}（照${e.basis}）</p>
      ${e.big?`<p class="adv-ledger-sub">已記的大額 ${b(e.big)} 算進去了，但不拿來推每天的速度</p>`:``}
      <p class="adv-ledger-sub">月底公帳預計還有 <b>${b(e.balance)}</b>（還沒記的入金不算）</p>
      ${e.balance<0?`<p class="adv-ledger-sub adv-ledger-warn">照這個速度月底會不夠，要補錢或省一點</p>`:``}
    </section>`}var lt={expense:`支出`,deposit:`入金`,adjust:`調整`},ut={card:`公帳卡`,account:`公帳帳戶`,own:`自己付`};function Q(e,t=!1){let n=e==null?``:String(e);return t&&/^[=+\-@]/.test(n)&&(n=`'${n}`),/[",\r\n]/.test(n)?`"${n.replace(/"/g,`""`)}"`:n}function dt(e,t,n,r){if(!e.length){l(`沒有可以下載的帳`);return}let a=[`日期`,`類型`,`分類`,`金額`,`公帳增減`,`付款方式`,`誰付`,`備註`,`地點`,`旅行`,`已核對／已轉回`,`外幣`,`原幣金額`],o=[...e].sort((e,t)=>e.spent_on.localeCompare(t.spent_on)||e.id-t.id).map(e=>[Q(e.spent_on),Q(lt[e.kind]),Q(e.category?i(e.category).label:``,!0),Q(e.amount),Q(ee(e)),Q(ut[e.method]||e.method),Q(e.paid_by,!0),Q(e.note,!0),Q(e.place_id==null?``:n.get(e.place_id)?.name||`已刪除的地點`,!0),Q(e.trip_slug?r.get(e.trip_slug)?.title||e.trip_slug:``,!0),Q(e.kind===`expense`&&e.checked?`是`:``),Q(e.orig_currency),Q(e.orig_amount)].join(`,`)),s=new Blob([`﻿`+[a.join(`,`),...o].join(`\r
`)],{type:`text/csv;charset=utf-8`}),c=URL.createObjectURL(s),u=document.createElement(`a`);u.href=c,u.download=t,document.body.appendChild(u),u.click(),u.remove(),setTimeout(()=>URL.revokeObjectURL(c),1e3),l(`已下載 ${e.length} 筆`)}function ft(e,t){let n=e.filter(e=>e.amount>0),r=n.reduce((e,t)=>e+t.amount,0);if(!r)return``;let a=(e,t)=>`${(e*Math.sin(t)).toFixed(2)} ${(-e*Math.cos(t)).toFixed(2)}`,o=0,s=n.map(e=>{let t=i(e.key),n=e.amount/r,s=o+n*Math.PI*2,c=+(s-o>Math.PI),l=n>=.9999?`<path d="M0 -80A80 80 0 1 1 0 80A80 80 0 1 1 0 -80ZM0 -46A46 46 0 1 0 0 46A46 46 0 1 0 0 -46Z" fill-rule="evenodd"/>`:`<path d="M${a(80,o)}A80 80 0 ${c} 1 ${a(80,s)}L${a(46,s)}A46 46 0 ${c} 0 ${a(46,o)}Z"/>`,d=(o+s)/2,f=n>=.08?`<text x="${(63*Math.sin(d)).toFixed(1)}" y="${(-63*Math.cos(d)).toFixed(1)}">${t.emoji}</text>`:``;o=s;let p=`<g class="adv-ledger-donut__info"><text y="-14">${t.emoji} ${u(t.label)}</text><text class="adv-ledger-donut__total" y="4">${b(e.amount)}</text><text class="adv-ledger-donut__sub" y="21">${Math.round(n*100)}%</text></g>`;return`<g class="adv-ledger-donut__slice" tabindex="0" style="--cat-color:${t.color}"><title>${u(t.label)} ${Math.round(n*100)}%・${b(e.amount)}</title>${l}${f}${p}</g>`}).join(``);return`
    <svg class="adv-ledger-donut" viewBox="-86 -86 172 172" role="img" aria-label="各分類佔比">
      <g class="adv-ledger-donut__center">
        <text class="adv-ledger-donut__total" y="-2">${b(t)}</text>
        <text class="adv-ledger-donut__sub" y="16">本月花費</text>
      </g>
      ${s}
    </svg>`}function pt(e,t,n,r,a,s){let c=tt(e,r,a,s),l=rt(e,r),d=e.length?qe(e,r)+ot(e,r,l)+st(e,r,l):``,f=ce(e,t,r)+ue(n,r);if(!c.count&&!c.deposited){let e=f+d;return`<p class="adv-empty">這個月還沒有公帳紀錄，回顧會在記帳後出現</p>${e?`<div class="adv-ledger-review">${e}</div>${gt(!1)}`:``}`}let p=Math.max(1,...c.categories.map(e=>e.amount)),m=O(e,r).filter(L),h=[...c.categories].sort((e,t)=>t.count-e.count)[0],g=(e,t)=>`<section class="adv-ledger-box"><h4 class="adv-ledger-box__title">${e}</h4>${t}</section>`,_=[g(`🧾 這個月`,`
      <p class="adv-ledger-big">${b(c.total)}</p>
      <p class="adv-ledger-sub">${nt(c.total,c.lastTotal)}・${c.count} 筆・${c.days} 天有花錢</p>
      ${h&&h.count>1?`<p class="adv-ledger-sub">最常記的是 ${i(h.key).emoji} ${i(h.key).label} ×${h.count}</p>`:``}
    `)];l&&c.count&&_.push(ct(l,c.total)),_.push(Je(e,r,l));let v=_.length;if(c.categories.length){v++;let e=ft(c.categories,c.total);_.push(g(`🍰 花在哪裡`,`${e}<div class="adv-ledger-bars">${c.categories.map(e=>{let t=i(e.key),n=c.total?Math.round(e.amount/c.total*100):0,r=e.amount-e.lastAmount;return`
        <div class="adv-ledger-bar" style="--cat-color:${t.color}">
          <span class="adv-ledger-bar__label">${t.emoji} ${t.label}</span>
          <span class="adv-ledger-bar__track"><span class="adv-ledger-bar__fill" style="width:${Math.max(0,e.amount/p*100)}%"></span></span>
          <span class="adv-ledger-bar__amt">${b(e.amount)}<small>${n>0?`${n}%`:`退款`}${e.lastAmount&&r?`・${r>0?`+`:`−`}${b(Math.abs(r))}`:``}</small></span>
        </div>`}).join(``)}</div>`))}return c.top.length&&_.push(g(`🏅 最大的幾筆`,`${m.length?`<p class="adv-ledger-sub adv-ledger-sub--top">🔺 大額（${b(o)} 以上）${m.length} 筆・共 <b>${b(D(m))}</b>，佔本月 ${c.total>0?Math.round(D(m)/c.total*100):0}%</p>`:``}<ol class="adv-ledger-top">${c.top.map(e=>`<li><span>${C(e.spent_on)} ${he(e)} ${u(B(e))}${L(e)?` 🔺`:``}</span><b>${b(e.amount)}</b></li>`).join(``)}</ol>`)),c.places.length&&_.push(g(`📍 去了哪些地方`,`<ul class="adv-ledger-top">${c.places.map(e=>`<li><span>${u(e.name)}${e.count>1?` ×${e.count}`:``}</span><b>${b(e.amount)}</b></li>`).join(``)}</ul>`)),c.trips.length&&_.push(g(`✈️ 旅行`,`<ul class="adv-ledger-top">${c.trips.map(e=>`<li><span>${u(e.title)}</span><b>${b(e.amount)}</b></li>`).join(``)}</ul>`)),f&&_.push(f),_.push(g(`🤝 誰出了多少`,j(e,`${r}-31`,`累計到${S(r)}底：`))),_.push(g(`🐷 公帳`,`
    <p class="adv-ledger-sub">入金 ${b(c.deposited)} − 公帳付的花費 ${b(c.total-c.selfPaid)} ＝ 本月結餘 <b>${b(c.deposited-c.total+c.selfPaid)}</b>${c.selfPaid?`（另外自己付 ${b(c.selfPaid)}，不從公帳出）`:``}</p>
    <p class="adv-ledger-sub">到月底公帳還有 <b>${b(c.balance)}</b></p>
  `)),_.splice(v,0,d),`
    <div class="adv-ledger-review">${_.join(``)}</div>
    ${gt(!0)}
  `}function mt(e){let t=e.querySelector(`.adv-ledger-review`);if(!t||!window.matchMedia(`(min-width: 900px)`).matches)return;let n=[...t.children],r=[0,1].map(()=>{let e=document.createElement(`div`);return e.className=`adv-ledger-review__col`,e});t.append(...r);for(let e of n){let[t,n]=r;(t.offsetHeight<=n.offsetHeight?t:n).appendChild(e)}}function ht(e,t){let n=e.querySelector(`.adv-ledger-review`);if(!n)return;document.getElementById(`adv-ledger-print`)?.remove();let r=document.createElement(`div`);r.id=`adv-ledger-print`,r.innerHTML=`
    <h1 class="adv-ledger-print__title">💰 ${S(t)}公帳回顧</h1>
    <p class="adv-ledger-sub">${m()} 印出</p>`,r.appendChild(n.cloneNode(!0)),document.body.appendChild(r),document.documentElement.classList.add(`adv-printing`);let i=()=>{r.remove(),document.documentElement.classList.remove(`adv-printing`),window.removeEventListener(`afterprint`,i)};window.addEventListener(`afterprint`,i),window.print()}function gt(e){return`
    <div class="adv-ledger-actions">
      ${e?`<button type="button" class="adv-card-btn" data-ledger-copy>📋 複製成文字（貼到 LINE）</button>`:``}
      <button type="button" class="adv-card-btn" data-ledger-pdf title="列印視窗的印表機選「另存為 PDF」">📄 存 PDF</button>
      <button type="button" class="adv-card-btn" data-ledger-csv="month">⬇️ 下載本月 CSV</button>
      <button type="button" class="adv-card-btn" data-ledger-csv="all">⬇️ 下載全部 CSV</button>
      <button type="button" class="adv-card-btn" data-ledger-history>🕘 改帳紀錄</button>
    </div>`}function _t(e,t,n,r){let a=tt(e,t,n,r),o=[`💰 公帳回顧｜${S(t)}`,`花了 ${b(a.total)}，${nt(a.total,a.lastTotal)}`,``,...a.categories.map(e=>`${i(e.key).emoji} ${i(e.key).label} ${b(e.amount)}（${a.total?Math.round(e.amount/a.total*100):0}%）`)];a.top.length&&o.push(``,`最大的幾筆：`,...a.top.map((e,t)=>`${t+1}. ${B(e)} ${b(e.amount)}`)),a.places.length&&o.push(``,`去了：${a.places.map(e=>e.name).join(`、`)}`),o.push(``,`入金 ${b(a.deposited)} − 公帳付的花費 ${b(a.total-a.selfPaid)} ＝ 結餘 ${b(a.deposited-a.total+a.selfPaid)}${a.selfPaid?`（另外自己付 ${b(a.selfPaid)}）`:``}`,`公帳還有 ${b(a.balance)}`);let s=rt(e,t);s&&o.push(``,`🔮 照目前速度，這個月約花 ${b(s.total)}，月底公帳預計 ${b(s.balance)}`),navigator.clipboard.writeText(o.join(`
`)).then(()=>l(`已複製，可以貼到 LINE 了`),()=>l(`複製失敗`))}var vt={expense:`💸 支出`,deposit:`💰 入金`,adjust:`⚖️ 調整`};function $(e){let t=e.split(`+`).reduce((e,t)=>e+(Number(t.replace(/[^\d.]/g,``))||0),0);return e.trim().startsWith(`-`)?-t:t}var yt=`adv-fx-`;async function bt(e){let t=m(),n=null;try{n=JSON.parse(localStorage.getItem(yt+e)||`null`)}catch{n=null}if(n?.date===t)return{rate:n.rate,fresh:!0};try{let n=(await(await fetch(`https://open.er-api.com/v6/latest/${e}`)).json()).rates?.TWD;if(!n)throw Error(`沒有 TWD 匯率`);try{localStorage.setItem(yt+e,JSON.stringify({rate:n,date:t}))}catch{}return{rate:n,fresh:!0}}catch(e){return console.error(`查匯率失敗`,e),n?{rate:n.rate,fresh:!1}:null}}var xt=[[`kind`,`種類`],[`spent_on`,`日期`],[`amount`,`金額`],[`orig_amount`,`原幣金額`],[`orig_currency`,`幣別`],[`category`,`分類`],[`method`,`付款方式`],[`paid_by`,`誰付`],[`note`,`備註`],[`place_id`,`地點`],[`trip_slug`,`旅行`],[`is_special`,`特別的日子`],[`is_drink`,`寶寶的飲料`]];function St(e,t,n){if(t==null||t===``)return`（空白）`;switch(e){case`kind`:return vt[t]||String(t);case`spent_on`:return C(String(t));case`amount`:return b(Number(t));case`category`:return i(String(t)).label;case`method`:return d[t]||String(t);case`place_id`:return n.placeById.get(Number(t))?.name||`已刪除的地點`;case`trip_slug`:return n.tripBySlug.get(String(t))?.title||String(t);case`is_special`:case`is_drink`:return t?`是`:`否`;default:return String(t)}}function Ct(e,t){let{old_row:n,new_row:r}=e;if(e.op!==`update`||!n||!r)return[];let i=xt.filter(([e])=>String(n[e]??``)!==String(r[e]??``)).map(([e,i])=>`${i} ${u(St(e,n[e],t))} → ${u(St(e,r[e],t))}`);if(n.checked!==r.checked){let e=r.method===`own`;i.push(r.checked?e?`✓ 標記已轉回`:`✓ 標記已核對`:e?`取消已轉回`:`取消核對`)}return i}function wt(e){let t=new Date(e);return`${t.getMonth()+1}/${t.getDate()} ${y(t.getHours())}:${y(t.getMinutes())}`}var Tt={update:`✏️ 改了`,delete:`🗑️ 刪除`,restore:`↩️ 復原`};function Et(e,t,n){let r=e.new_row||e.old_row,i=Ct(e,t),a=r&&n.withTitle?` ${he(r)} ${u(B(r))} ${V(r)}`:``;return`
    <li class="adv-ledger-hist__item">
      <span class="adv-ledger-hist__when">${wt(e.changed_at)}${e.changed_by?`・${u(e.changed_by)}`:``}</span>
      <span class="adv-ledger-hist__what">${Tt[e.op]}${a}${r&&e.op!==`update`&&n.withTitle?`<small>（${C(r.spent_on)}）</small>`:``}
        ${i.length?`<small>${i.join(`、`)}</small>`:``}</span>
      ${n.restorable?`<button type="button" class="adv-card-btn" data-restore="${e.id}">↩️ 復原</button>`:``}
    </li>`}function Dt(t){return new Promise(n=>{let r=t.existing||t.preset||{},a=r.kind||`expense`,o=new Map(t.places.map(e=>[e.id,e])),c=r.place_id??null,l=e=>{let t=e==null?void 0:o.get(e);return t?s(t.category):null},p=r.category||(t.existing?null:l(c)),_=r.paid_by??t.identity,v=r.method||`card`,y=(r.amount??0)<0,x=r.orig_currency||``,S=r.orig_amount==null?null:Math.abs(Number(r.orig_amount)),w=r.amount?Math.abs(r.amount):null,T=new Map(t.trips.map(e=>[e.slug,e])),E=t.existing&&t.balances?fe(t.entries,t.balances):null,D=!!(E&&t.existing&&t.existing.spent_on<=E),O=864e5,ee=[[`今天`,m()],[`昨天`,m(new Date(Date.now()-O))],[`前天`,m(new Date(Date.now()-2*O))]],k=r.spent_on||m(),te=[];if(!t.existing){let e=new Set;for(let n of t.entries){if(te.length>=8)break;n.kind!==`expense`||!n.note||n.amount<=0||e.has(n.note)||(e.add(n.note),te.push(n))}}let ne=Object.entries(f).filter(([e,t])=>!t.hidden||e===p);p&&!f[p]&&ne.push([p,i(p)]);let A=(e,t,n,r)=>`<button type="button" role="radio" class="adv-guide-season ${r?`is-active`:``}" ${e}="${u(t)}" aria-checked="${r}">${n}</button>`,re=!!(r.place_id||r.trip_slug||r.is_special||y),{root:j,close:ie}=h(`
      <div class="adv-lf-head">
        <h3>${t.existing?`修改這筆`:`記一筆`}</h3>
        <div class="adv-ledger-chips" id="adv-lf-kinds" role="radiogroup" aria-label="種類">
          ${Object.keys(vt).map(e=>A(`data-kind`,e,vt[e],e===a)).join(``)}
        </div>
      </div>
      ${D?`<p class="adv-modal-hint adv-ledger-warn">⚠️ 這筆在 ${C(E)} 對過銀行餘額的範圍內，改金額或日期會讓那次對好的餘額對不上</p>`:``}
      <label for="adv-lf-amount">金額</label>
      <div class="adv-ledger-amount">
        <span class="adv-ledger-amount__cur" id="adv-lf-cursym" aria-hidden="true">$</span>
        <input type="text" id="adv-lf-amount" inputmode="decimal" enterkeyhint="done" autocomplete="off" placeholder="0" value="${x&&S!=null?S:w??``}" />
        <select id="adv-lf-cur" class="adv-lf-cur" data-only="expense" aria-label="幣別" tabindex="-1">
          <option value="">台幣</option>
          ${Object.entries(e).map(([e,t])=>`<option value="${e}" ${e===x?`selected`:``}>${t.label}</option>`).join(``)}
        </select>
        <button type="button" class="adv-guide-season" id="adv-lf-sign" aria-pressed="false" tabindex="-1"></button>
      </div>
      <p class="adv-modal-hint adv-ledger-warn" id="adv-lf-refund-note" hidden>↩️ 這筆是退款：金額會加回公帳。不是退款的話到下方「更多」取消勾選</p>
      <div class="adv-lf-fx" id="adv-lf-fx" data-only="expense">
        <label>匯率<input type="text" id="adv-lf-rate" inputmode="decimal" autocomplete="off" tabindex="-1" /></label>
        <label>≈ 台幣 $<input type="text" id="adv-lf-twd" inputmode="numeric" autocomplete="off" tabindex="-1" value="${x&&w?w:``}" /></label>
        <small id="adv-lf-fxnote"></small>
      </div>
      ${te.length?`
        <div class="adv-ledger-recent" data-only="expense" aria-label="最近記過，點一下帶入" tabindex="-1">
          
          ${te.map(e=>`<button type="button" class="adv-card-btn" data-recent="${e.id}" tabindex="-1">${he(e)} ${u(e.note)} <small>${b(e.amount)}</small></button>`).join(``)}
        </div>`:``}
      <div data-only="expense">
        <label id="adv-lf-cat-label">分類</label>
        <div class="adv-ledger-cats" role="radiogroup" aria-labelledby="adv-lf-cat-label" data-cols="4">
          ${ne.map(([e,t])=>`
            <button type="button" role="radio" class="adv-ledger-cat ${e===p?`is-active`:``}" data-cat="${u(e)}" style="--cat-color:${u(t.color)}" aria-checked="${e===p}">
              <span aria-hidden="true">${u(t.emoji)}</span>${u(t.label)}
            </button>`).join(``)}
        </div>
        <label class="adv-ledger-special adv-lf-drink"><input type="checkbox" id="adv-lf-drink" ${r.is_drink?`checked`:``} /> 🧋 寶寶的飲料</label>
      </div>
      <div class="adv-lf-pair">
        <div>
          <label id="adv-lf-who-label"></label>
          <div class="adv-ledger-chips" id="adv-lf-who" role="radiogroup" aria-labelledby="adv-lf-who-label">
            ${g.map(e=>A(`data-who`,e,e,e===_)).join(``)}
          </div>
        </div>
        <div data-only="expense">
          <label id="adv-lf-method-label">怎麼付</label>
          <div class="adv-ledger-chips" id="adv-lf-method" role="radiogroup" aria-labelledby="adv-lf-method-label">
            ${Object.keys(d).map(e=>A(`data-method`,e,d[e],e===v)).join(``)}
          </div>
        </div>
      </div>
      <label id="adv-lf-date-label" for="adv-lf-date">日期</label>
      <div class="adv-lf-dates">
        <div class="adv-ledger-chips" id="adv-lf-quickdate" role="radiogroup" aria-labelledby="adv-lf-date-label">
          ${ee.map(([e,t])=>A(`data-date`,t,e,t===k)).join(``)}
        </div>
        <input type="date" id="adv-lf-date" value="${u(k)}" />
      </div>
      <label for="adv-lf-note">備註（選填）</label>
      <input type="text" id="adv-lf-note" enterkeyhint="done" value="${u(r.note)}" placeholder="例如：鼎泰豐、高鐵台中來回" />
      <details class="adv-ledger-more" data-only="expense" ${re?`open`:``}>
        <summary>更多：地點、旅行、退款<span id="adv-lf-more-sum"></span></summary>
        <label for="adv-lf-place">地點</label>
        <div class="adv-ach-picked" id="adv-lf-picked"></div>
        <input type="text" id="adv-lf-place" placeholder="搜尋破關地圖的地點" autocomplete="off" />
        <div class="adv-ach-results" id="adv-lf-results"></div>
        <label for="adv-lf-trip">哪趟旅行</label>
        <select id="adv-lf-trip">
          <option value="">不是旅行</option>
          ${t.trips.map(e=>`<option value="${u(e.slug)}" ${e.slug===r.trip_slug?`selected`:``}>${u(e.emoji||`✈️`)} ${u(e.title)}</option>`).join(``)}
        </select>
        
        <label class="adv-ledger-special"><input type="checkbox" id="adv-lf-refund" ${y?`checked`:``} /> ↩️ 這筆是退款（錢退回來，加回公帳）</label>
      </details>
      ${t.existing?`
        <details class="adv-ledger-more adv-ledger-hist">
          <summary>🕘 改帳紀錄${t.history?.length?`（改過 ${t.history.length} 次）`:``}</summary>
          <ul>
            ${(t.history||[]).map(e=>Et(e,{placeById:o,tripBySlug:T},{withTitle:!1,restorable:!1})).join(``)}
            <li class="adv-ledger-hist__item">
              <span class="adv-ledger-hist__when">${t.existing.created_at?wt(t.existing.created_at):``}${t.existing.created_by?`・${u(t.existing.created_by)}`:``}</span>
              <span class="adv-ledger-hist__what">📝 記下這筆</span>
            </li>
          </ul>
        </details>`:``}
      <div class="adv-lf-foot">
        <div class="adv-modal-error" id="adv-lf-error" role="alert" style="display:none;"></div>
        <div class="adv-modal-actions">
          ${t.existing?`<button class="adv-modal-btn adv-modal-btn--ghost adv-lf-small" id="adv-lf-delete">🗑️ 刪除</button>`:``}
          <button class="adv-modal-btn adv-modal-btn--ghost adv-lf-small" id="adv-lf-cancel">取消</button>
          ${t.existing?``:`<button class="adv-modal-btn adv-modal-btn--ghost" id="adv-lf-again">再記一筆</button>`}
          <button class="adv-modal-btn adv-modal-btn--primary adv-lf-save" id="adv-lf-submit">${t.existing?`儲存修改`:`記下來`}</button>
        </div>
        <p class="adv-lf-keys"><kbd>Enter</kbd> 記下來　${t.existing?``:`<kbd>Shift</kbd>+<kbd>Enter</kbd> 記下來再記一筆　`}<kbd>Esc</kbd> 取消　<kbd>←</kbd><kbd>→</kbd> 選分類</p>
      </div>
    `);j.querySelector(`.adv-modal`).classList.add(`adv-lf`);let M=e=>j.querySelector(e),N=M(`#adv-lf-amount`),ae=M(`#adv-lf-sign`),oe=M(`#adv-lf-refund`),se=M(`#adv-lf-drink`),ce=!!t.existing,P=()=>{ce||(se.checked=p===`cafe`)};se.addEventListener(`change`,()=>{ce=!0}),P();let F=M(`#adv-lf-date`),le=M(`#adv-lf-note`),ue=M(`#adv-lf-trip`),I=M(`#adv-lf-place`),de=M(`#adv-lf-picked`),pe=M(`#adv-lf-results`),L=M(`#adv-lf-error`),R=M(`#adv-lf-cur`),me=M(`#adv-lf-cursym`),z=M(`#adv-lf-fx`),B=M(`#adv-lf-rate`),V=M(`#adv-lf-twd`),ge=M(`#adv-lf-fxnote`),_e=()=>{let e=Math.abs($(N.value)),t=$(B.value);e&&t&&(V.value=String(Math.round(e*t)))},ve=()=>{let t=a===`expense`&&!!x;z.hidden=!t,me.textContent=t?e[x]?.symbol||x:`$`},ye=()=>{let e=x;e&&(ge.textContent=`查匯率中…`,bt(e).then(t=>{x===e&&(t?(B.value=String(Number(t.rate.toFixed(4))),ge.textContent=t.fresh?`今天的參考匯率；核對帳單時把台幣改成實際扣款`:`查不到今天的匯率，先用上次的`,_e()):ge.textContent=`查不到匯率，自己填`)}))},H=e=>{x=e,R.value=e,e||(B.value=``,V.value=``,ge.textContent=``),ve(),ye()},be=()=>{j.querySelectorAll(`[role="radiogroup"]`).forEach(e=>{let t=[...e.querySelectorAll(`[role="radio"]`)],n=t.find(e=>e.classList.contains(`is-active`))||t[0];t.forEach(e=>e.tabIndex=e===n?0:-1)})},U=(e,t,n)=>{j.querySelectorAll(`${e} [${t}]`).forEach(e=>{let r=e.getAttribute(t)===n;e.classList.toggle(`is-active`,r),e.setAttribute(`aria-checked`,String(r))}),be()},xe=()=>{j.querySelectorAll(`[data-only="expense"]`).forEach(e=>e.hidden=a!==`expense`),M(`#adv-lf-who-label`).textContent=a===`deposit`?`誰入金`:a===`adjust`?`跟誰有關（選填）`:`誰付的`,ae.hidden=a!==`adjust`,a===`deposit`&&(y=!1),ae.textContent=y?`➖ 減少`:`➕ 增加`,ae.classList.toggle(`is-active`,y),ae.setAttribute(`aria-pressed`,String(y)),oe.checked=a===`expense`&&y,M(`#adv-lf-refund-note`).hidden=!oe.checked,ve(),W()},W=()=>{let e=[c==null?null:o.get(c)?.name,ue.value?t.trips.find(e=>e.slug===ue.value)?.title:null,oe.checked?`↩️ 退款`:null].filter(Boolean);M(`#adv-lf-more-sum`).textContent=e.length?`：${e.join(`、`)}`:``},G=()=>{let e=c==null?void 0:o.get(c);de.innerHTML=e?`<button type="button" class="adv-ach-place" data-unpick>${u(e.name)} ✕</button>`:``,I.hidden=!!e,W()},Se=()=>{let e=I.value.trim().toLowerCase();return e?t.places.filter(t=>t.name.toLowerCase().includes(e)).slice(0,8):[]},Ce=()=>{pe.innerHTML=Se().map(e=>`<button type="button" class="adv-ach-place" data-pick="${e.id}">＋ ${u(e.name)}${e.area?` <small>${u(e.area)}</small>`:``}</button>`).join(``)},we=e=>{c=e,I.value=``,pe.innerHTML=``,G(),!p&&a===`expense`&&(p=l(e),U(`.adv-ledger-cats`,`data-cat`,p),P())},Te=()=>{L.style.display=`none`},K=(e,t)=>{L.style.display=`block`,L.textContent=e,t?.focus(),t?.scrollIntoView({block:`center`,behavior:`smooth`})},Ee=e=>{e.dataset.kind?(a=e.dataset.kind,U(`#adv-lf-kinds`,`data-kind`,a),xe()):e.dataset.cat?(p=e.dataset.cat,U(`.adv-ledger-cats`,`data-cat`,p),P()):e.dataset.who?(_=e.dataset.who,U(`#adv-lf-who`,`data-who`,_)):e.dataset.method?(v=e.dataset.method,U(`#adv-lf-method`,`data-method`,v)):e.dataset.date&&(F.value=e.dataset.date,U(`#adv-lf-quickdate`,`data-date`,e.dataset.date)),Te()};j.addEventListener(`click`,e=>{let t=e.target,n=t.closest(`[role="radio"]`);if(n){if(a===`adjust`&&n.dataset.who&&n.dataset.who===_){_=null,U(`#adv-lf-who`,`data-who`,null);return}Ee(n);return}let r=t.closest(`[data-recent]`);if(r){let e=te.find(e=>e.id===Number(r.dataset.recent));if(!e)return;(e.orig_currency||``)!==x&&H(e.orig_currency||``),N.value=String(e.orig_currency&&e.orig_amount!=null?Number(e.orig_amount):e.amount),_e(),le.value=e.note||``,p=e.category,v=e.method,c=e.place_id,U(`.adv-ledger-cats`,`data-cat`,p),U(`#adv-lf-method`,`data-method`,v),P(),G(),Te(),N.focus(),N.select();return}if(t.closest(`[data-unpick]`)){c=null,G(),I.focus();return}let i=t.closest(`[data-pick]`);i&&we(Number(i.dataset.pick))}),ae.addEventListener(`click`,()=>{y=!y,xe()}),oe.addEventListener(`change`,()=>{y=oe.checked,xe()}),I.addEventListener(`input`,Ce),ue.addEventListener(`change`,W),F.addEventListener(`change`,()=>U(`#adv-lf-quickdate`,`data-date`,F.value)),N.addEventListener(`input`,()=>{Te(),x&&_e()}),R.addEventListener(`change`,()=>H(R.value)),B.addEventListener(`input`,_e),V.addEventListener(`input`,()=>{let e=Math.abs($(N.value)),t=$(V.value);e&&t&&(B.value=String(Number((t/e).toFixed(4))))});let De=!1,q=e=>{De||(De=!0,document.removeEventListener(`keydown`,Ae,!0),ie(),n(e))},Oe=e=>{let n=y?-1:1,i=a===`expense`&&!!x,o=$(N.value),s=a===`adjust`?o:Math.abs(o);if(!s)return K(i?`外幣金額要填一個不是 0 的數字`:`金額要填一個不是 0 的數字`,N);let l=Math.round(i?Math.abs($(V.value)):s)*n;if(!l)return K(i?`台幣金額要填（填了匯率會自動算）`:`金額要填一個不是 0 的數字`,i?B:N);let u=i?Math.round(Math.abs(s)*100)/100*n:null;if(a===`expense`&&!p)return K(`選一個分類`,j.querySelector(`.adv-ledger-cats [role="radio"]`));if(a!==`adjust`&&!_)return K(a===`deposit`?`選一下是誰入金`:`選一下是誰付的`,j.querySelector(`#adv-lf-who [role="radio"]`));if(!F.value)return K(`日期不能空白`,F);let d=a===`expense`;q({action:`save`,again:e&&!t.existing,input:{spent_on:F.value,kind:a,amount:l,category:d?p:null,method:d?v:`account`,paid_by:_,note:le.value.trim()||null,place_id:d?c:null,trip_slug:d&&ue.value||null,is_special:d?r.is_special??!1:!1,is_drink:d&&se.checked,orig_amount:u,orig_currency:i?x:null}})},ke=(e,t)=>{let n=e.closest(`[role="radiogroup"]`);if(!n)return!1;let r=[...n.querySelectorAll(`[role="radio"]`)],i=Number(n.dataset.cols)||r.length,a={ArrowLeft:-1,ArrowRight:1,ArrowUp:-i,ArrowDown:i,Home:-r.length,End:r.length};if(!(t in a))return!1;let o=r.indexOf(e),s=r[Math.max(0,Math.min(r.length-1,o+a[t]))];return s&&s!==e&&(Ee(s),s.focus()),!0},Ae=e=>{if(e.isComposing||e.keyCode===229)return;let t=e.target;if(e.key===`Escape`){if(e.preventDefault(),I.value){I.value=``,Ce();return}q(null)}else t.getAttribute(`role`)===`radio`&&ke(t,e.key)?e.preventDefault():e.key===`Enter`&&(t===I&&Se().length?(e.preventDefault(),we(Se()[0].id)):t.matches(`button:not([role="radio"]):not(#adv-lf-submit):not(#adv-lf-again), summary`)||(e.preventDefault(),Oe(e.shiftKey||t.id===`adv-lf-again`)))};document.addEventListener(`keydown`,Ae,!0),M(`#adv-lf-cancel`).addEventListener(`click`,()=>q(null)),j.querySelector(`#adv-lf-delete`)?.addEventListener(`click`,()=>q({action:`delete`})),j.querySelector(`#adv-lf-again`)?.addEventListener(`click`,()=>Oe(!0)),M(`#adv-lf-submit`).addEventListener(`click`,()=>Oe(!1)),j.addEventListener(`click`,e=>{e.target===j&&q(null)}),xe(),be(),G(),x&&t.existing&&S&&w?(B.value=String(Number((w/S).toFixed(4))),ge.textContent=`核對帳單後，把台幣改成實際扣款`):x&&ye(),t.existing||N.focus()})}function Ot(e,t,n,r,i){let a={placeById:new Map(n.map(e=>[e.id,e])),tripBySlug:new Map(r.map(e=>[e.slug,e]))},o=new Set(t.map(e=>e.id)),s=e=>e.op===`update`&&!!e.old_row&&!!e.new_row&&xt.every(([t])=>String(e.old_row?.[t]??``)===String(e.new_row?.[t]??``)),c=!1,{root:l,close:u}=h(`
    <h3>🕘 改帳紀錄</h3>
    <p class="adv-modal-hint">最近 ${e.length} 次修改與刪除。刪掉的帳可以復原；改錯的帳點流水那筆照舊值改回來。</p>
    <label class="adv-ledger-special"><input type="checkbox" id="adv-lh-checks" /> 也顯示勾核對／已轉回</label>
    <ul class="adv-ledger-hist" id="adv-lh-list"></ul>
    <div class="adv-modal-error" id="adv-lh-error" style="display:none;"></div>
    <div class="adv-modal-actions">
      <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-lh-close">關閉</button>
    </div>
  `),d=l.querySelector(`#adv-lh-list`),f=()=>{let t=e.filter(e=>c||!s(e));d.innerHTML=t.length?t.map(e=>Et(e,a,{withTitle:!0,restorable:e.op===`delete`&&!o.has(e.entry_id)})).join(``):`<li class="adv-empty">還沒有修改或刪除的紀錄</li>`};l.querySelector(`#adv-lh-checks`)?.addEventListener(`change`,e=>{c=e.target.checked,f()}),d.addEventListener(`click`,async e=>{let t=e.target.closest(`[data-restore]`);if(!t||t.disabled)return;if(t.disabled=!0,await i(Number(t.dataset.restore))){u();return}t.disabled=!1;let n=l.querySelector(`#adv-lh-error`);n.style.display=`block`,n.textContent=`復原失敗`}),l.querySelector(`#adv-lh-close`)?.addEventListener(`click`,u),f()}function kt(e,t){let{root:n,close:r}=h(`
    <h3>管理公帳分類</h3>
    <p class="adv-modal-hint">隱藏的分類記帳時不會出現，以前記的帳照常顯示。用過的分類只能隱藏，不能刪。</p>
    <div class="adv-lcat-list" id="adv-lcat-list"></div>
    <label id="adv-lcat-form-title">新增分類</label>
    <div class="adv-lcat-form">
      <input type="text" id="adv-lcat-emoji" class="adv-lcat-form__emoji" placeholder="🧺" aria-label="emoji" />
      <input type="text" id="adv-lcat-label" placeholder="名稱，例如：寵物" aria-label="名稱" />
      <input type="color" id="adv-lcat-color" class="adv-cat-color" value="#8C6A55" aria-label="顏色" />
    </div>
    <label for="adv-lcat-budget">每月預算（選填，空白＝不設）</label>
    <input type="text" id="adv-lcat-budget" inputmode="numeric" autocomplete="off" placeholder="例如 8000" />
    <div class="adv-modal-error" id="adv-lcat-error" style="display:none;"></div>
    <div class="adv-modal-actions">
      <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-lcat-close">關閉</button>
      <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-lcat-cancel-edit" hidden>取消修改</button>
      <button class="adv-modal-btn adv-modal-btn--primary" id="adv-lcat-submit">新增</button>
    </div>
  `),i=e=>n.querySelector(e),a=i(`#adv-lcat-list`),o=i(`#adv-lcat-emoji`),s=i(`#adv-lcat-label`),c=i(`#adv-lcat-color`),l=i(`#adv-lcat-budget`),d=i(`#adv-lcat-error`),p=null,m=!1,g=e=>{d.style.display=e?`block`:`none`,d.textContent=e||``},_=e=>{p=e;let t=e?f[e]:null;o.value=t?.emoji||``,s.value=t?.label||``,c.value=t?.color||`#8C6A55`,l.value=t?.budget?String(t.budget):``,i(`#adv-lcat-form-title`).textContent=t?`修改「${t.label}」`:`新增分類`,i(`#adv-lcat-submit`).textContent=t?`儲存修改`:`新增`,i(`#adv-lcat-cancel-edit`).hidden=!t,t&&s.focus()},v=()=>{let t=Object.keys(f);a.innerHTML=t.map((n,r)=>{let i=f[n],a=e.get(n)||0;return`
        <div class="adv-lcat-row ${i.hidden?`adv-lcat-row--hidden`:``}" style="--cat-color:${u(i.color)}">
          <span class="adv-lcat-row__emoji" aria-hidden="true">${u(i.emoji)}</span>
          <span class="adv-lcat-row__label">${u(i.label)}<small>${i.hidden?`隱藏中・`:``}${a?`用了 ${a} 筆`:`還沒用過`}${i.budget?`・預算 ${b(i.budget)}／月`:``}</small></span>
          <button type="button" class="adv-lcat-btn" data-move="-1" data-key="${u(n)}" ${r===0?`disabled`:``} aria-label="往前">↑</button>
          <button type="button" class="adv-lcat-btn" data-move="1" data-key="${u(n)}" ${r===t.length-1?`disabled`:``} aria-label="往後">↓</button>
          <button type="button" class="adv-lcat-btn" data-toggle="${u(n)}" aria-label="${i.hidden?`顯示`:`隱藏`}">${i.hidden?`顯示`:`隱藏`}</button>
          <button type="button" class="adv-lcat-btn" data-edit="${u(n)}" aria-label="修改">✏️</button>
          ${a?``:`<button type="button" class="adv-lcat-btn" data-del="${u(n)}" aria-label="刪除">🗑️</button>`}
        </div>`}).join(``)},y=async e=>{if(m)return!1;m=!0,g(null);let t=await e();return m=!1,g(t),v(),!t};a.addEventListener(`click`,async e=>{let n=e.target.closest(`button`);if(!n||n.disabled)return;let r=Object.keys(f);if(n.dataset.move){let e=r.indexOf(n.dataset.key||``),i=e+Number(n.dataset.move);[r[e],r[i]]=[r[i],r[e]],await y(()=>t.reorder(r))}else if(n.dataset.toggle){let e=n.dataset.toggle,r=f[e];await y(()=>t.save(e,{emoji:r.emoji,label:r.label,color:r.color,hidden:!r.hidden,budget:r.budget??null}))}else if(n.dataset.edit)_(n.dataset.edit);else if(n.dataset.del){let e=n.dataset.del;p===e&&_(null),await y(()=>t.remove(e))}}),i(`#adv-lcat-submit`).addEventListener(`click`,async()=>{let e=s.value.trim();if(!e)return g(`名稱不能空白`);if(Object.entries(f).some(([t,n])=>n.label===e&&t!==p))return g(`已經有同名的分類`);let n=p?!!f[p]?.hidden:!1,r=Math.round($(l.value));if(r<0)return g(`預算不能是負數`);await y(()=>t.save(p,{emoji:o.value.trim()||`🏷️`,label:e,color:c.value,hidden:n,budget:r||null}))&&_(null)}),i(`#adv-lcat-cancel-edit`).addEventListener(`click`,()=>_(null)),i(`#adv-lcat-close`).addEventListener(`click`,r),v()}export{p as currentMonth,be as endLedgerPick,m as localDate,Dt as openExpenseModal,kt as openLedgerCategoryModal,Ot as openLedgerHistoryModal,ge as renderLedger};