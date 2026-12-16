import{P as e,at as t,ct as n,et as r,gt as i,i as a,lt as o,nt as s,ot as c,p as l,rt as u,st as d,tt as f,vt as p,yt as m}from"./ui-DEoWkquZ.js";import{t as h}from"./supabase-D6zpmkpZ.js";import"./taste-BPyenE5f.js";import{n as g,t as _}from"./dates-CHnK7Tw3.js";var v=e=>e.kind===`expense`?-e.amount:e.amount,y=e=>e.kind===`expense`&&e.method===`own`&&!e.checked,b=e=>y(e)?0:v(e);function x(e,t){return e.filter(e=>e.spent_on<=t).reduce((e,t)=>e+b(t),0)}function S(e,t){return e.filter(e=>e.kind===`expense`&&e.spent_on.startsWith(t))}var ee=e=>e.reduce((e,t)=>e+t.amount,0),C=`日一二三四五六`,w=e=>String(e).padStart(2,`0`);function T(e){return`${e<0?`−`:``}$${Math.abs(e).toLocaleString(`zh-TW`)}`}function E(e,t){let[n,r]=e.split(`-`).map(Number),i=new Date(n,r-1+t,1);return`${i.getFullYear()}-${w(i.getMonth()+1)}`}function D(e){let[t,n]=e.split(`-`).map(Number);return`${t} 年 ${n} 月`}function O(e,t=!1){let[n,r,i]=e.split(`-`).map(Number);return`${t&&n!==new Date().getFullYear()?`${n}/`:``}${r}/${i}（${C[new Date(n,r-1,i).getDay()]}）`}function te(e,t=0){let n=E(e,t);return`${n}-${w(Math.min(6,B(n)))}`}function ne(e){let t=te(e.slice(0,7));return e<=t?t:te(e.slice(0,7),1)}function re(e){let[t,n,r]=te(e.slice(0,7),-1).split(`-`).map(Number),i=new Date(t,n-1,r+1),[,a,o]=e.split(`-`).map(Number);return`${i.getMonth()+1}/${i.getDate()}–${a}/${o}`}var k=e=>ee(e),A=(e,t)=>S(e,t),j=e=>v(e),ie=e=>y(e),M=(e,t)=>x(e,t);function N(e,t){return M(e,`${t}-31`)}function ae(e,t){return h.map(n=>{let r=e.filter(e=>e.paid_by===n&&e.spent_on<=t),i=k(r.filter(e=>e.kind===`deposit`)),a=k(r.filter(ie));return{who:n,deposit:i,self:a,total:i+a}})}function P(e,t,n){let r=ae(e,t),[i,o]=[...r].sort((e,t)=>t.total-e.total),s=i&&o?i.total-o.total:0;return`
    ${r.map(e=>`<p class="adv-ledger-sub">${a(e.who)} 出了 <b>${T(e.total)}</b>（入金 ${T(e.deposit)}${e.self?`＋自己付 ${T(e.self)}`:``}）</p>`).join(``)}
    <p class="adv-ledger-sub">${n}${s?`${a(i.who)}多出 <b>${T(s)}</b>，${a(o.who)}想打平可以存 ${T(s)} 進公帳`:`兩人出的一樣多`}</p>`}var oe=`阿康`,se={cathay:`國泰`,fubon:`富邦`},F=e=>Math.round(Date.parse(`${e}T00:00:00Z`)/864e5);function I(e,t){let n=new Set,r=new Map;for(let i of[...e].sort((e,t)=>e.spent_on.localeCompare(t.spent_on)||e.id-t.id)){let e=F(i.spent_on),a=t.filter(t=>!n.has(t.id)&&t.amount===i.amount&&Math.abs(F(t.spent_on)-e)<=1).sort((t,n)=>Math.abs(F(t.spent_on)-e)-Math.abs(F(n.spent_on)-e))[0];a&&(n.add(a.id),r.set(i.id,a))}return r}function ce(e,t,n){let r=t.filter(e=>e.spent_on.startsWith(n)),i=new Map;for(let e of r)i.set(e.category,(i.get(e.category)||0)+e.amount);let a=Object.keys(o),s=[...i].map(([e,t])=>({key:e,amount:t})).sort((e,t)=>t.amount-e.amount||a.indexOf(e.key)-a.indexOf(t.key)),c=e.filter(e=>e.paid_by===oe&&e.spent_on.startsWith(n)),l=k(c.filter(e=>e.kind===`deposit`)),u=c.filter(ie),d=I(u,t),f=k(u.filter(e=>!d.has(e.id))),p=r.reduce((e,t)=>e+t.amount,0);return{personal:p,byCategory:s,deposit:l,self:f,selfOnCard:k(u.filter(e=>d.has(e.id))),onCard:d,shared:l+f,total:p+l+f,sharedExpenses:k(A(e,n)),hasPersonal:r.length>0,cardRows:[...r].sort((e,t)=>t.spent_on.localeCompare(e.spent_on)||t.auth_time.localeCompare(e.auth_time)),sharedRows:c.filter(e=>e.kind===`deposit`||ie(e)).sort((e,t)=>t.spent_on.localeCompare(e.spent_on)||t.id-e.id)}}function le(e){let t=e.cardRows.length+e.sharedRows.length;if(!t)return``;let n=e=>`${Number(e.slice(5,7))}/${Number(e.slice(8,10))}`,r=(e,t,n,r=!1)=>`
    <li class="adv-ledger-outflow__row${r?` is-uncounted`:``}">
      <span class="adv-ledger-outflow__when">${e}</span>
      <span class="adv-ledger-outflow__what">${t}</span>
      <span class="adv-ledger-outflow__amt">${T(n)}</span>
    </li>`,i=new Set([...e.onCard.values()].map(e=>e.id)),s=e.byCategory.map(t=>{let s=o[t.key]||o.other,c=e.cardRows.filter(e=>e.category===t.key).map(e=>r(`${n(e.spent_on)} ${a(e.auth_time)}`,`${a(e.merchant)}<small>${se[e.card]||a(e.card)}${i.has(e.id)?`・公帳自己付`:``}</small>`,e.amount)).join(``);return`<div class="adv-ledger-outflow__group">${s.emoji} ${s.label}・${T(t.amount)}</div><ul class="adv-ledger-outflow__list">${c}</ul>`});if(e.sharedRows.length){let t=e.sharedRows.map(t=>{let i=t.kind===`deposit`?`入金${t.note?`・${a(t.note)}`:``}`:`${p(t.category).emoji} ${a(t.note||p(t.category).label)}<small>${e.onCard.has(t.id)?`自己付・個人卡刷的，已算在個人卡`:`自己付`}</small>`;return r(n(t.spent_on),i,t.amount,e.onCard.has(t.id))}).join(``);s.push(`<div class="adv-ledger-outflow__group">💰 掏進公帳・${T(e.shared)}</div><ul class="adv-ledger-outflow__list">${t}</ul>`)}return`
    <details class="adv-ledger-done adv-ledger-outflow__detail">
      <summary>📋 逐筆明細（${t} 筆）</summary>
      ${s.join(``)}
    </details>`}function L(e,t,n){let r=ce(e,t||[],n);if(!r.hasPersonal&&!r.shared)return``;let i=Math.max(1,...r.byCategory.map(e=>e.amount)),s=r.byCategory.map(e=>{let t=o[e.key]||o.other,n=r.personal>0?Math.round(e.amount/r.personal*100):0;return`
      <div class="adv-ledger-bar" style="--cat-color:${t.color}">
        <span class="adv-ledger-bar__label">${t.emoji} ${t.label}</span>
        <span class="adv-ledger-bar__track"><span class="adv-ledger-bar__fill" style="width:${Math.max(0,e.amount/i*100)}%"></span></span>
        <span class="adv-ledger-bar__amt">${T(e.amount)}<small>${e.amount<0?`刷退`:`${n}%`}</small></span>
      </div>`}).join(``),c=r.shared?`（入金 ${T(r.deposit)}${r.self?`＋自己付 ${T(r.self)}`:``}）`:``;return`
    <section class="adv-ledger-box adv-ledger-outflow">
      <h4 class="adv-ledger-box__title">💳 ${a(oe)}這個月流出多少</h4>
      <p class="adv-ledger-big">${T(r.total)}</p>
      <p class="adv-ledger-sub">個人卡 <b>${T(r.personal)}</b>＋掏進公帳 <b>${T(r.shared)}</b>${c}</p>
      ${r.selfOnCard?`<p class="adv-ledger-sub">自己付另有 ${T(r.selfOnCard)} 是用個人卡刷的，只算在個人卡</p>`:``}
      ${t===null?`<p class="adv-ledger-sub">⚠️ 個人卡消費沒讀到，上面只算了公帳的部分</p>`:``}
      ${s?`<div class="adv-ledger-bars">${s}</div>`:``}
      <p class="adv-ledger-sub">公帳這個月兩人共花 ${T(r.sharedExpenses)}</p>
      ${le(r)}
    </section>`}function ue(e,t){let n=`${t}-31`,r=new Map;for(let t of e){if(t.as_of>n)continue;let e=`${t.institution}|${t.account}`,i=r.get(e);(!i||t.as_of>i.as_of)&&r.set(e,t)}if(!r.size)return null;let i={total:0,deposit:0,securities:0,loan:0,carried:[]},a=new Map;for(let e of r.values())if(i[e.kind]+=e.balance,!e.as_of.startsWith(t)){let t=f[e.institution]||e.institution;a.set(t,Math.min(a.get(t)??12,Number(e.as_of.slice(5,7))))}return i.total=i.deposit+i.securities-i.loan,i.carried=[...a].map(([e,t])=>({name:e,month:t})),i}function de(e){let t=new Map;for(let n of e)t.set(n.kind,(t.get(n.kind)||0)+Math.abs(n.amount));return[...t].map(([e,t])=>({kind:e,amount:t})).sort((e,t)=>t.amount-e.amount)}function fe(e,t){let n=e.reduce((e,t)=>t.as_of.slice(0,7)<e?t.as_of.slice(0,7):e,t),r=[];for(let e=t,i=0;i<12&&e>=n;e=E(e,-1),i++)r.unshift(e);let i=r.map(t=>ue(e,t)?.total??0);if(r.length<2)return``;let a=Math.min(0,...i),o=Math.max(1,...i),s=X-Z-ut,c=e=>Z+(o-e)/(o-a||1)*s,l=Y/r.length,u=e=>l*e+l/2,d=r.length-1;return`
    <svg class="adv-trend" viewBox="0 0 ${Y} ${X}" role="img" aria-label="近 ${r.length} 個月月底淨值折線圖">
      ${a<0?`<line class="adv-trend__target" x1="0" x2="${Y}" y1="${c(0)}" y2="${c(0)}" />`:``}
      <polyline class="adv-trend__line" points="${i.map((e,t)=>`${u(t)},${c(e)}`).join(` `)}" />
      ${r.map((e,n)=>`
        <g class="adv-trend__col ${e===t?`is-current`:``}" data-ledger-goto="${e}">
          <title>${D(e)}月底淨值：${T(i[n])}</title>
          <rect class="adv-trend__hit" x="${l*n}" y="0" width="${l}" height="${X}" />
          <circle class="adv-trend__dot" cx="${u(n)}" cy="${c(i[n])}" r="${e===t?5:3.5}" />
          ${n===d||e===t?`<text x="${u(n)-7}" y="${c(i[n])-7}" text-anchor="end">${V(i[n])}</text>`:``}
          <text class="adv-trend__month" x="${u(n)}" y="${X-4}" text-anchor="middle">${Number(e.slice(5))}月</text>
        </g>`).join(``)}
    </svg>`}function pe(e,t){let n=`<h4 class="adv-ledger-box__title">🏦 ${a(oe)}的錢</h4>`;if(!e)return`<section class="adv-ledger-box adv-ledger-money">${n}<p class="adv-ledger-sub">⚠️ 銀行資料沒讀到，其他回顧照常</p></section>`;let i=e.tx.filter(e=>e.tx_date.startsWith(t)),o=ue(e.balances,t);if(!i.length&&!o)return``;let c=i.filter(e=>e.flow===`income`),l=i.filter(e=>e.flow===`expense`),d=i.filter(e=>e.flow===`unknown`).sort((e,t)=>e.tx_date.localeCompare(t.tx_date)||e.id-t.id),p=e=>Math.abs(e.reduce((e,t)=>e+t.amount,0)),m=e=>`${Number(e.slice(5,7))}/${Number(e.slice(8,10))}`,h=e=>`<ul class="adv-ledger-top">${de(e).map(e=>`<li><span>${u[e.kind].emoji} ${u[e.kind].label}</span><b>${T(e.amount)}</b></li>`).join(``)}</ul>`,g=ue(e.balances,E(t,-1)),_=o&&g?o.total-g.total:null,v=o?`
      <p class="adv-ledger-sub">月底淨值</p>
      <p class="adv-ledger-big">${T(o.total)}</p>
      <p class="adv-ledger-sub">${_===null?`上個月沒有資料可比`:`比上個月 <b>${_>=0?`+`:`−`}${T(Math.abs(_))}</b>`}</p>
      <p class="adv-ledger-sub">存款 ${T(o.deposit)}${o.securities?`＋證券 ${T(o.securities)}`:``}${o.loan?`−貸款 ${T(o.loan)}`:``}</p>
      ${o.carried.length?`<p class="adv-ledger-sub">這個月沒有對帳單，沿用舊餘額：${o.carried.map(e=>`${a(e.name)}沿用 ${e.month} 月`).join(`、`)}</p>`:``}
      ${fe(e.balances,t)}`:``;return`
    <section class="adv-ledger-box adv-ledger-money">
      ${n}
      ${i.length?`
        <p class="adv-ledger-sub">💰 收入 <b>${T(p(c))}</b></p>
        ${c.length?h(c):``}
        <p class="adv-ledger-sub">🧾 刷卡以外的支出 <b>${T(p(l))}</b></p>
        ${l.length?h(l):``}`:``}
      ${d.length?`
        <p class="adv-ledger-sub">❓ 待確認 ${d.length} 筆（不算收入也不算支出，確認後告訴 Claude）</p>
        <ul class="adv-ledger-top">${d.map(e=>`<li><span>${m(e.tx_date)} ${a(f[e.institution]||e.institution)} ${a(e.summary.replace(/\s|\u3000/g,``))}${e.memo?`・${a(e.memo)}`:``}</span><b>${T(e.amount)}</b></li>`).join(``)}</ul>`:``}
      ${v}
      <p class="adv-ledger-sub">不含 ${s.join(`、`)}；自己帳戶互轉、繳卡費不算收支</p>
      <p class="adv-ledger-sub">${r.join(`、`)}沒有對帳單時是估算</p>
    </section>`}function me(e){if(e.orig_amount==null||!e.orig_currency)return``;let t=Number(e.orig_amount),n=d[e.orig_currency]?.symbol||`${e.orig_currency} `;return`${t<0?`−`:``}${n}${Math.abs(t).toLocaleString(`zh-TW`,{maximumFractionDigits:2})}`}function he(e,t){return e.bank-e.card_owed-e.own_pending-t}function ge(e,t){return t.find(t=>he(t,M(e,t.checked_on))===0)?.checked_on||null}function R(e){return e?e>0?`實際多 ${T(e)}（可能漏記入金或退款）`:`實際少 ${T(-e)}（可能漏記支出）`:`✅ 對得上`}var z=e=>e.kind===`expense`&&e.amount>=3e3;function B(e){let[t,n]=e.split(`-`).map(Number);return new Date(t,n,0).getDate()}function V(e){let t=Math.abs(e),n=t>=1e4?`${(t/1e4).toFixed(t>=1e5?0:1).replace(/\.0$/,``)}萬`:t.toLocaleString(`zh-TW`);return`${e<0?`−`:``}${n}`}function H(e){return e.category?p(e.category):null}function _e(e){return e.kind===`deposit`?`💰`:e.kind===`adjust`?`⚖️`:H(e)?.emoji||`📦`}function U(e){return e.note?e.note:e.kind===`deposit`?`${e.paid_by||``} 入金`:e.kind===`adjust`?`對帳調整`:H(e)?.label||`支出`}function ve(e){let t=j(e);return`${t>0?`+`:``}${T(t)}`}function ye(e,t,n,r,i,a,o,s){let c=document.getElementById(`adv-section-ledger`);if(!c)return;let{month:l,view:u}=o,d=new Map(t.map(e=>[e.id,e])),f=new Map(n.map(e=>[e.slug,e])),p=e.filter(e=>e.spent_on.startsWith(l)),m=e.filter(e=>e.kind===`expense`&&e.method===`card`&&!e.checked),h=l>_(),v=(e,t,n,r)=>`<button type="button" class="adv-ledger-view ${u===e?`is-active`:``}" data-ledger-view="${e}" aria-pressed="${u===e}">
      <span class="adv-ledger-view__emoji" aria-hidden="true">${t}</span>${n}${r?`<span class="adv-ledger-view__count" aria-label="${r} 筆待核對">${r}</span>`:``}</button>`,y=()=>Me.trim()?Ie(e,Me,d,f):(l===_()?Xe(e):``)+(h?``:Be(e,l))+De(p,d,f),b=u===`check`?at(m,p.filter(e=>e.kind===`expense`&&e.method===`card`&&e.checked),e)+nt(e,r):u===`review`?vt(e,i,a,l,d,f):u===`calendar`?Ae(p,l,t,d,f):G&&p.length?Ce(p):`${Pe()}<div data-ledger-results>${y()}</div>`;c.innerHTML=`
    <div class="adv-ledger-views" role="group" aria-label="切換公帳畫面">
      ${v(`list`,`📒`,`流水`)}
      ${v(`calendar`,`📅`,`月曆`)}
      ${v(`check`,`✅`,`核對`,m.length)}
      ${v(`review`,`📊`,`回顧`)}
    </div>
    <div class="adv-ledger-month">
      <button type="button" class="adv-ledger-month__nav" data-ledger-month="-1" aria-label="上個月">‹</button>
      <span class="adv-ledger-month__label">${D(l)}</span>
      <button type="button" class="adv-ledger-month__nav" data-ledger-month="1" aria-label="下個月">›</button>
      ${l===_()?``:`<button type="button" class="adv-card-btn adv-ledger-month__today" data-ledger-month="0">回本月</button>`}
    </div>
    <div class="adv-ach-stats adv-ledger-stats">
      <div class="adv-ach-stat"><b>${T(k(A(e,l)))}</b><span>本月花費</span></div>
      <div class="adv-ach-stat"><b>${T(k(p.filter(e=>e.kind===`deposit`)))}</b><span>本月入金</span></div>
      <div class="adv-ach-stat"><b>${T(N(e,l))}</b><span>公帳餘額</span></div>
    </div>
    ${b}
  `,yt(c);let x=new Map(e.map(e=>[e.id,e]));c.onclick=t=>{let n=t.target,r=n.closest(`[data-ledger-month]`);if(r){let e=Number(r.dataset.ledgerMonth);G=!1,s.onStateChange({view:u,month:e?E(l,e):_()});return}let i=n.closest(`[data-ledger-view]`);if(i){G=!1,s.onStateChange({month:l,view:i.dataset.ledgerView});return}let a=n.closest(`[data-ledger-pick]`);if(a){G=a.dataset.ledgerPick===`on`,s.onStateChange({month:l,view:u});return}let o=n.closest(`[data-ledger-fold]`);if(o){let e=o.dataset.ledgerFold||``;o.parentElement.open?K.delete(e):K.add(e);return}let m=n.closest(`[data-ledger-day]`);if(m){Oe=m.dataset.ledgerDay||null,s.onStateChange({month:l,view:u});return}let h=n.closest(`[data-ledger-add-day]`);if(h){s.onAdd({spent_on:h.dataset.ledgerAddDay});return}let v=n.closest(`[data-ledger-id]`);if(v){let e=x.get(Number(v.dataset.ledgerId));e&&s.onEdit(e);return}let y=n.closest(`[data-ledger-check]`);if(y){let e=[...y.closest(`.adv-ledger-checklist`)?.querySelectorAll(`input[value]:checked`)||[]].map(e=>Number(e.value));if(!e.length)return;y.dataset.ledgerCheck===`delete`?s.onDeleteMany(e):s.onSetChecked(e,y.dataset.ledgerCheck===`on`);return}let b=n.closest(`[data-ledger-goto]`);if(b){let e=b.getAttribute(`data-ledger-goto`);e&&e!==l&&s.onStateChange({view:u,month:e});return}let S=n.closest(`[data-ledger-trend-cat]`);if(S){J=S.dataset.ledgerTrendCat||``;let t=c.querySelector(`[data-ledger-trend]`);t&&(t.outerHTML=dt(e,l,ct(e,l)));return}let ee=n.closest(`[data-ledger-csv]`);if(ee){let t=ee.dataset.ledgerCsv===`all`;gt(t?e:p,t?`公帳-全部-${g().replace(/-/g,``)}.csv`:`公帳-${l}.csv`,d,f);return}if(n.closest(`[data-ledger-history]`)){s.onOpenHistory();return}if(n.closest(`[data-ledger-pdf]`)){bt(c,l);return}let C=et(c,e);if(n.closest(`[data-bank-save]`)&&C){s.onSaveBalance({checked_on:C.date,bank:C.bank,card_owed:C.card,note:null});return}if(n.closest(`[data-bank-adjust]`)&&C?.diff){s.onAdd({kind:`adjust`,amount:C.diff,spent_on:C.date,note:`對銀行餘額的差額`});return}let w=n.closest(`[data-bank-del]`);if(w){s.onDeleteBalance(Number(w.dataset.bankDel));return}n.closest(`[data-ledger-copy]`)&&St(e,l,d,f)},c.oninput=t=>{let n=t.target.closest(`[data-ledger-search]`);if(n){Me=n.value;let e=c.querySelector(`[data-ledger-results]`);e&&(e.innerHTML=y());return}if(!t.target.closest(`[data-ledger-bank]`))return;let r=et(c,e),i=c.querySelector(`[data-bank-result]`);i&&(i.innerHTML=r?tt(r):`填好銀行餘額就會算差額`),c.querySelector(`[data-bank-save]`)?.toggleAttribute(`disabled`,!r);let a=c.querySelector(`[data-bank-adjust]`);a&&(a.hidden=!r?.diff)},c.onchange=e=>{let t=e.target,n=t.closest(`.adv-ledger-checklist`);if(!n)return;t.dataset.ledgerAll!==void 0&&n.querySelectorAll(`input[value]`).forEach(e=>e.checked=t.checked);let r=[...n.querySelectorAll(`input[value]:checked`)].map(e=>x.get(Number(e.value))),i=r.reduce((e,t)=>e+(t?.amount||0),0),a=n.querySelector(`.adv-ledger-checklist__status`);a&&(a.textContent=r.length?`已選 ${r.length} 筆，合計 ${T(i)}`:a.dataset.hint||``),n.querySelector(`[data-ledger-check]`)?.toggleAttribute(`disabled`,!r.length)}}function W(e,t,n){let r=[];e.kind===`expense`&&(e.orig_currency&&r.push(`🌏 ${me(e)}`),e.note&&r.push(a(H(e)?.label)),e.paid_by&&r.push(`${a(e.paid_by)}${e.method===`card`?`刷卡`:e.method===`own`?`自己付`:`轉帳`}`));let i=e.place_id==null?void 0:t.get(e.place_id);i&&r.push(`📍 ${a(i.name)}`);let o=e.trip_slug?n.get(e.trip_slug):void 0;return o&&r.push(`✈️ ${a(o.title)}`),e.is_drink&&r.push(`🧋 寶寶的飲料`),z(e)&&r.push(`🔺 大額`),e.kind===`expense`&&e.checked&&r.push(e.method===`own`?`✓ 已轉回`:`✓ 已核對`),r}function be(e,t,n){let r=W(e,t,n),i=e.kind===`expense`?e.amount<0:e.amount>0;return`
    <button type="button" class="adv-ledger-row ${z(e)?`adv-ledger-row--big`:``}" data-ledger-id="${e.id}" style="--cat-color:${H(e)?.color||`var(--adv-yellow)`}">
      <span class="adv-ledger-row__icon" aria-hidden="true">${_e(e)}</span>
      <span class="adv-ledger-row__main">
        <span class="adv-ledger-row__title">${a(U(e))}</span>
        ${r.length?`<span class="adv-ledger-row__meta">${r.join(` · `)}</span>`:``}
      </span>
      <span class="adv-ledger-row__amt ${i?`adv-ledger-row__amt--in`:``}">${ve(e)}</span>
    </button>
  `}var xe=`<button type="button" class="adv-ledger-link" data-ledger-history>🕘 改帳紀錄（誰改了什麼、復原刪掉的帳）</button>`,G=!1;function Se(){G=!1}function Ce(e){return`
    <div class="adv-ledger-pickhead">
      <span>勾選要刪除的帳，刪掉的可從改帳紀錄復原</span>
      <button type="button" class="adv-card-btn" data-ledger-pick="off">取消</button>
    </div>
    ${rt([...e].sort((e,t)=>t.spent_on.localeCompare(e.spent_on)||t.id-e.id),`delete`,`🗑️ 刪除`,`勾選要刪除的幾筆`)}
  `}var we=7,K=new Set,q=6;function Te(e,t,n,r){let i=e=>be(e,n,r);if(t.length<q+3)return t.map(i).join(``);let o=new Map;t.filter(e=>e.kind===`expense`).forEach(e=>o.set(e.category||``,(o.get(e.category||``)||0)+e.amount));let s=[...o.entries()].sort((e,t)=>t[1]-e[1]).map(([e,t])=>{let n=e?p(e):null;return`<span>${n?.emoji||`📦`} ${a(n?.label||`其他`)} ${T(t)}</span>`}).join(``),c=[...t].sort((e,t)=>Math.abs(t.amount)-Math.abs(e.amount)||t.id-e.id),l=`more:${e}`;return`
    ${s?`<p class="adv-ledger-busy__cats">${s}</p>`:``}
    ${c.slice(0,q).map(i).join(``)}
    <details class="adv-ledger-busy__more" ${K.has(l)?`open`:``}>
      <summary data-ledger-fold="${l}">其餘 ${t.length-q} 筆</summary>
      ${c.slice(q).map(i).join(``)}
    </details>
  `}function Ee(e,t,n,r={}){let{withYear:i=!1,folding:a=!1}=r,o=new Map;return[...e].sort((e,t)=>t.spent_on.localeCompare(e.spent_on)||t.id-e.id).forEach(e=>o.set(e.spent_on,[...o.get(e.spent_on)||[],e])),[...o.entries()].map(([e,r],o)=>{let s=k(r.filter(e=>e.kind===`expense`)),c=a?Te(e,r,t,n):r.map(e=>be(e,t,n)).join(``);return a&&o>=we?`
        <details class="adv-ledger-day adv-ledger-day--folded" ${K.has(e)?`open`:``}>
          <summary class="adv-ledger-day__head" data-ledger-fold="${e}"><span>${O(e,i)}・${r.length} 筆</span>${s?`<span>小計 ${T(s)}</span>`:``}</summary>
          ${c}
        </details>
      `:`
      <div class="adv-ledger-day">
        <div class="adv-ledger-day__head"><span>${O(e,i)}</span>${s?`<span>小計 ${T(s)}</span>`:``}</div>
        ${c}
      </div>
    `}).join(``)}function De(e,t,n){return e.length?Ee(e,t,n,{folding:!0})+`<button type="button" class="adv-ledger-link" data-ledger-pick="on">☑️ 一次選幾筆刪除</button><button type="button" class="adv-ledger-link" data-ledger-history>🕘 改帳紀錄（誰改了什麼、復原刪掉的帳）</button>`:`<p class="adv-empty">這個月還沒有記帳，按「＋ 記一筆」開始</p>${xe}`}var Oe=null;function ke(e,t,n,r){let i=new Map;return t.filter(t=>t.visit_date?.slice(0,10)===e).forEach(e=>i.set(e.id,e)),n.forEach(e=>{let t=e.place_id==null?void 0:r.get(e.place_id);t&&i.set(t.id,t)}),[...i.values()]}function Ae(e,t,n,r,i){let a=g(),o=Oe?.startsWith(t)?Oe:a.startsWith(t)?a:null,[s,c]=t.split(`-`).map(Number),l=new Date(s,c-1,1).getDay(),u=B(t),d=new Map;e.forEach(e=>d.set(e.spent_on,[...d.get(e.spent_on)||[],e]));let f=e=>k((d.get(e)||[]).filter(e=>e.kind===`expense`)),p=Array.from({length:u},(e,n)=>`${t}-${w(n+1)}`),m=p.filter(e=>f(e)>0).length,h=k(e.filter(e=>e.kind===`expense`)),_=m?h/m*2:0,v=p.map((e,t)=>{let i=d.get(e)||[],s=f(e),c=ke(e,n,i,r).length,l=i.some(e=>e.trip_slug);return`
      <button type="button" class="${[`adv-ledger-cal__cell`,e===o?`is-active`:``,e===a?`is-today`:``].filter(Boolean).join(` `)}" data-ledger-day="${e}" aria-pressed="${e===o}" aria-label="${O(e)}${s?` 花 ${T(s)}`:``}${c?`，去了 ${c} 個地方`:``}">
        <span class="adv-ledger-cal__num">${t+1}</span>
        <span class="adv-ledger-cal__amt">${s?V(s):``}</span>
        <span class="adv-ledger-cal__mark" aria-hidden="true">${l?`✈️`:``}${c?`📍`:``}</span>
        ${s>0&&_>0?`<span class="adv-ledger-cal__bar" style="--heat:${Math.min(1,Math.max(.15,s/_)).toFixed(2)}" aria-hidden="true"></span>`:``}
      </button>
    `}).join(``);return`
    <div class="adv-ledger-cal">
      <div class="adv-ledger-cal__main">
      <div class="adv-ledger-cal__grid">
        ${[...C].map(e=>`<span class="adv-ledger-cal__wd">${e}</span>`).join(``)}
        ${`<span></span>`.repeat(l)}
        ${v}
      </div>
      <p class="adv-ledger-cal__legend">
        ${m?`${m} 天有花錢，平均一天 ${T(Math.round(h/m))}・色條滿格＝平均的兩倍以上・`:``}📍 去了哪・✈️ 旅行中
      </p>
      </div>
      ${o?je(o,d.get(o)||[],n,r,i):``}
    </div>
  `}function je(e,t,n,r,i){let o=ke(e,n,t,r),s=k(t.filter(e=>e.kind===`expense`)),c=t.length?Te(e,[...t].sort((e,t)=>t.id-e.id),r,i):`<p class="adv-empty">這天沒有記帳</p>`;return`
    <div class="adv-ledger-day adv-ledger-cal__day">
      <div class="adv-ledger-day__head"><span>${O(e)}・${t.length} 筆</span>${s?`<span>小計 ${T(s)}</span>`:``}</div>
      ${o.length?`<p class="adv-ledger-cal__places">${o.map(e=>`<span>${e.status===`done`?`📍`:`🗓️`} ${a(e.name)}</span>`).join(``)}</p>`:``}
      ${c}
      <button type="button" class="adv-card-btn" data-ledger-add-day="${e}">＋ 記這天的帳</button>
    </div>
  `}var Me=``,Ne=200;function Pe(){return`
    <div class="adv-ledger-search">
      <input type="search" class="adv-search-input" data-ledger-search value="${a(Me)}"
        placeholder="🔍 搜尋所有月份：備註、金額、地點、分類" aria-label="搜尋公帳" autocomplete="off" enterkeyhint="search" />
    </div>`}function Fe(e,t,r,i){let a=e.place_id==null?void 0:r.get(e.place_id),o=e.trip_slug?i.get(e.trip_slug):void 0,s=[U(e),e.note,H(e)?.label,a?.name,o?.title,e.paid_by,Ct[e.kind],e.method?n[e.method]:``,e.orig_currency].filter(Boolean).join(` `).toLowerCase();return t.every(t=>{if(s.includes(t))return!0;let n=t.replace(/[$,，＄]/g,``);if(!/^\d+(\.\d+)?$/.test(n))return!1;let r=Number(n);return Math.abs(e.amount)===r||e.orig_amount!=null&&Math.abs(Number(e.orig_amount))===r})}function Ie(e,t,n,r){let i=t.trim().toLowerCase().split(/\s+/),a=e.filter(e=>Fe(e,i,n,r));if(!a.length)return`<p class="adv-empty">所有月份都找不到符合的帳</p>`;let o=[...a].sort((e,t)=>t.spent_on.localeCompare(e.spent_on)||t.id-e.id).slice(0,Ne),s=k(a.filter(e=>e.kind===`expense`));return`
    <p class="adv-ledger-sub">找到 ${a.length} 筆${s?`・支出合計 <b>${T(s)}</b>`:``}${a.length>Ne?`・只列最近 ${Ne} 筆，多打幾個字縮小範圍`:``}</p>
    ${Ee(o,n,r,{withYear:!0})}`}function Le(e,t){let n=A(e,t);return Object.entries(c).filter(([,e])=>e.budget).map(([e,t])=>({key:e,cfg:t,budget:t.budget,spent:k(n.filter(t=>t.category===e))}))}function Re(e,t){let n=i();return n?{budget:n,spent:k(A(e,t))}:null}var ze=(e,t)=>e>t?`超過預算 ${T(e-t)}`:`已用 ${Math.round(e/t*100)}%`;function Be(e,t){let n=Re(e,t),r=Le(e,t).filter(e=>e.spent>=e.budget*.9),i=[...n&&n.spent>=n.budget*.9?[`<span>🎯 這個月總共 ${ze(n.spent,n.budget)}</span>`]:[],...r.map(e=>`<span>${a(e.cfg.emoji)} ${a(e.cfg.label)} ${ze(e.spent,e.budget)}</span>`)];return i.length?`<div class="adv-ledger-remind adv-ledger-remind--budget">${i.join(``)}</div>`:``}function Ve(e){let t=new Date(`${e}T00:00:00`);return t.setDate(t.getDate()-(t.getDay()+6)%7),g(t)}function He(e,t){let n=new Date(`${e}T00:00:00`);return n.setDate(n.getDate()+t),g(n)}var Ue=e=>e.kind===`expense`&&e.is_drink&&e.amount>=0;function We(e,t,n){let r=new Map;for(let t of e){if(!Ue(t))continue;let e=Ve(t.spent_on);r.set(e,(r.get(e)||0)+1)}let i=Ve(t);return Array.from({length:n},(e,t)=>{let a=He(i,(t-n+1)*7);return{start:a,count:r.get(a)||0}})}var Ge=`<svg viewBox="0 0 24 32" aria-hidden="true"><path class="adv-drink-cup__straw" d="M14 9 16 2h4" /><path class="adv-drink-cup__body" d="M4 9h16l-2 20a2 2 0 0 1-2 1.8H8A2 2 0 0 1 6 29Z" /><path class="adv-drink-cup__lid" d="M2.5 9h19" /></svg>`;function Ke(e){let t=Math.max(2,e);return`<span class="adv-drink-cups" role="img" aria-label="本週喝了 ${e} 次，上限 2 次">${Array.from({length:t},(t,n)=>`<span class="adv-drink-cup ${n>=e?`is-empty`:n>=2?`is-over`:`is-full`}">${Ge}</span>`).join(``)}</span>`}function qe(e,t){return Math.round((new Date(`${t}T00:00:00`).getTime()-new Date(`${e}T00:00:00`).getTime())/864e5)}function Je(e,t){let n=e.filter(e=>Ue(e)&&e.spent_on<=t).map(e=>e.spent_on).sort().pop();if(!n)return``;let r=qe(n,t);return r?`🌱 已經 <b>${r}</b> 天沒喝`:`今天喝過`}function Ye(e){let t=g(),n=We(e,t,1)[0].count,r=Je(e,t);return`
    <div class="adv-drink-row">
      ${Ke(n)}
      <span class="adv-drink-row__text">
        <span class="adv-drink-row__count">🧋 本週 <b>${n}</b>／2</span>
        ${r?`<span class="adv-drink-row__free">${r}</span>`:``}
      </span>
    </div>`}function Xe(e){return`<div class="adv-drink-strip">${Ye(e)}</div>`}var Ze=8;function Qe(e,t){let n=We(e,g(),Ze),r=Math.max(3,...n.map(e=>e.count)),i=X-Z-ut,a=e=>Z+(1-e/r)*i,o=Z+i,s=Y/n.length,c=Math.min(28,s*.62),l=n.map((e,t)=>{let r=s*t+(s-c)/2,i=e.count>2,l=`${Number(e.start.slice(5,7))}/${Number(e.start.slice(8))}`;return`
      <g class="adv-drink-chart__col ${i?`is-over`:``} ${t===n.length-1?`is-current`:``}">
        <title>${l} 那週：${e.count} 次</title>
        ${e.count?`<rect class="adv-drink-chart__bar" x="${r}" y="${a(e.count)}" width="${c}" height="${o-a(e.count)}" rx="4" />`:``}
        <text x="${r+c/2}" y="${a(e.count)-4}" text-anchor="middle">${e.count}</text>
        <text class="adv-trend__month" x="${r+c/2}" y="${X-4}" text-anchor="middle">${l}</text>
      </g>`}).join(``),u=n.filter(e=>e.count<=2).length,d=A(e,t).filter(Ue);return`
    <section class="adv-ledger-box adv-drink-box">
      <h4 class="adv-ledger-box__title">🧋 寶寶的飲料</h4>
      ${Ye(e)}
      <svg class="adv-trend adv-drink-chart" viewBox="0 0 ${Y} ${X}" role="img" aria-label="最近 ${n.length} 週每週喝飲料次數長條圖，上限 2 次">
        <line class="adv-trend__axis" x1="0" x2="${Y}" y1="${o}" y2="${o}" />
        <line class="adv-drink-chart__limit" x1="0" x2="${Y}" y1="${a(2)}" y2="${a(2)}" />
        ${l}
      </svg>
      <p class="adv-ledger-sub">最近 ${n.length} 週守住 <b>${u}</b> 週・虛線是一週 2 次</p>
      <p class="adv-ledger-sub">${D(t)}喝了 <b>${d.length}</b> 次・花 <b>${T(k(d))}</b></p>
    </section>`}function $e(e,t,n){let r=Re(e,t),i=Le(e,t);if(!r&&!i.length)return`<section class="adv-ledger-box"><h4 class="adv-ledger-box__title">🎯 預算</h4><p class="adv-ledger-sub">還沒設定。到「⚙️ 分類」幫分類設每月上限，這裡就會出現進度條。</p></section>`;let o=t===_(),s=B(t),c=new Date().getDate(),l=s-c+1,u=o?c/s*100:0,d=(e,t,n,r)=>{let i=n>r,a=r-n;return`
      <div class="adv-ledger-bar ${i?`adv-ledger-bar--over`:``}" style="--cat-color:${t}">
        <span class="adv-ledger-bar__label">${e}</span>
        <span class="adv-ledger-bar__track">
          <span class="adv-ledger-bar__fill" style="width:${Math.min(100,Math.max(0,n/r*100))}%"></span>
          ${u?`<span class="adv-ledger-bar__pace" style="left:${u}%" title="照天數到今天該用到這裡"></span>`:``}
        </span>
        <span class="adv-ledger-bar__amt">${T(n)}<small>／${T(r)}</small></span>
        <span class="adv-ledger-bar__note">${i?`超過 ${T(-a)}`:o?`還能花 ${T(a)}，剩 ${l} 天每天約 ${T(Math.floor(a/l))}`:`剩 ${T(a)}`}</span>
      </div>`},f=r&&n?`<p class="adv-ledger-sub">🔮 照目前速度月底約 ${T(n.total)}，${n.total>r.budget?`會超過 ${T(n.total-r.budget)}`:`還會剩 ${T(r.budget-n.total)}`}</p>`:``,p=i.reduce((e,t)=>e+t.spent,0),m=i.reduce((e,t)=>e+t.budget,0);return`
    <section class="adv-ledger-box">
      <h4 class="adv-ledger-box__title">🎯 預算</h4>
      ${r?`<div class="adv-ledger-bars">${d(`🎯 總預算`,`var(--adv-coral)`,r.spent,r.budget)}</div>${f}`:``}
      ${i.length?`
        <div class="adv-ledger-bars">${i.map(e=>d(`${a(e.cfg.emoji)} ${a(e.cfg.label)}`,e.cfg.color,e.spent,e.budget)).join(``)}</div>
        <p class="adv-ledger-sub">有設預算的分類合計 ${T(p)}／${T(m)}</p>`:``}
      ${u?`<p class="adv-ledger-sub">直線是照天數到今天該用到的位置</p>`:``}
    </section>`}function et(e,t){let n=e.querySelector(`[data-ledger-bank]`);if(!n)return null;let r=e=>n.querySelector(e)?.value.trim()||``,i=r(`[data-bank-date]`),a=r(`[data-bank-bank]`);if(!i||!a)return null;let o=Math.round($(a)),s=Math.round($(r(`[data-bank-card]`))),c=M(t,i);return{date:i,bank:o,card:s,book:c,diff:he({bank:o,card_owed:s,own_pending:0},c)}}function tt(e){let t=e.bank-e.card;return`
    銀行 ${T(e.bank)} − 卡費未繳 ${T(e.card)} ＝ <b>${T(t)}</b>
    <br>帳上算到 ${O(e.date)} 是 <b>${T(e.book)}</b>・<b class="${e.diff?`adv-ledger-warn`:``}">${R(e.diff)}</b>`}function nt(e,t){let n=t.slice(0,6).map(t=>{let n=he(t,M(e,t.checked_on)),r=he(t,t.book_balance);return`
      <li>
        <span>${O(t.checked_on)} 銀行 ${T(t.bank)}${t.created_by?` <small>${a(t.created_by)}</small>`:``}
          <br><small class="${n?`adv-ledger-warn`:``}">現在${R(n)}${r===n?``:`（記錄時${r?`差 ${T(r)}`:`對得上`}，之後這天以前的帳有變動）`}</small></span>
        <button type="button" class="adv-lcat-btn" data-bank-del="${t.id}" aria-label="刪除這個核對點">✕</button>
      </li>`}).join(``);return`
    <div class="adv-ledger-gap"></div>
    <div class="adv-ledger-subhead">🏦 對銀行餘額</div>
    <p class="adv-modal-hint adv-ledger-hint">打開網銀看公帳帳戶餘額，再看信用卡 App 還沒繳的金額（含未出帳）。對得上就記一個核對點；之後有人改了那天以前的帳，這裡會提醒。</p>
    <div class="adv-ledger-bank" data-ledger-bank>
      <label>日期<input type="date" data-bank-date value="${g()}" max="${g()}" /></label>
      <label>銀行帳戶餘額<input type="text" inputmode="numeric" data-bank-bank placeholder="例如 23450" autocomplete="off" /></label>
      <label>信用卡還沒繳<input type="text" inputmode="numeric" data-bank-card placeholder="0" autocomplete="off" /></label>
      <p class="adv-ledger-sub adv-ledger-bank__result" data-bank-result>填好銀行餘額就會算差額</p>
      <div class="adv-ledger-actions">
        <button type="button" class="adv-card-btn adv-card-btn--primary" data-bank-save disabled>📌 記下核對點</button>
        <button type="button" class="adv-card-btn" data-bank-adjust hidden>⚖️ 差額記成調整</button>
      </div>
    </div>
    ${n?`<div class="adv-ledger-subhead">之前的核對點</div><ul class="adv-ledger-bank__past">${n}</ul>`:``}
  `}function rt(e,t,n=t===`on`?`✓ 標記已核對`:`取消核對`,r=`勾選對得上的那幾筆`){return`
    <div class="adv-ledger-checklist">
      <label class="adv-ledger-check adv-ledger-check--all"><input type="checkbox" data-ledger-all /> 全選</label>
      ${e.map(e=>`
        <label class="adv-ledger-check">
          <input type="checkbox" value="${e.id}" />
          <span class="adv-ledger-check__date">${O(e.spent_on)}</span>
          <span class="adv-ledger-check__title">${_e(e)} ${a(U(e))}${e.paid_by?` <small>${a(e.paid_by)}</small>`:``}${e.orig_currency?` <small>🌏 ${me(e)}（台幣是估的，照帳單改）</small>`:``}</span>
          <span class="adv-ledger-check__amt">${ve(e)}</span>
        </label>`).join(``)}
      <div class="adv-ledger-checklist__bar">
        <span class="adv-ledger-checklist__status" data-hint="${r}">${r}</span>
        <button type="button" class="adv-card-btn ${t===`on`?`adv-card-btn--primary`:t===`delete`?`adv-card-btn--danger`:``}" data-ledger-check="${t}" disabled>${n}</button>
      </div>
    </div>
  `}function it(e){let t=new Map;e.forEach(e=>{let n=ne(e.spent_on);t.set(n,[...t.get(n)||[],e])});let n=g();return[...t.entries()].map(([e,t])=>{let[r,i,a]=e.split(`-`).map(Number),o=r===Number(n.slice(0,4))?``:`${r}/`;return`
      <div class="adv-ledger-sub adv-ledger-period"><span>${e<n?`📄 ${o}${i}/${a} 結帳的帳單（${re(e)}）`:`🕒 未出帳（${re(e)}，${i}/${a} 結帳）`}</span><span>${t.length} 筆・<b>${T(k(t))}</b></span></div>
      ${rt(t,`on`)}`}).join(``)}function at(e,t,n){let r=(e,t)=>e.spent_on.localeCompare(t.spent_on)||e.id-t.id;return`
    <div class="adv-ledger-subhead">🤝 誰出了多少（到今天）</div>
    ${P(n,g(),``)}
    <div class="adv-ledger-gap"></div>
    <div class="adv-ledger-subhead">💳 對信用卡帳單</div>
    <p class="adv-modal-hint adv-ledger-hint">打開信用卡帳單逐筆對：對得上就勾起來。帳單上有、這裡沒有的就是漏記，按「＋ 記一筆」補上；金額不同就點流水那筆改掉。依每月 6 號結帳分期，結帳日前一兩天刷的可能入帳在下一期。</p>
    ${e.length?`<div class="adv-ledger-subhead">待核對 ${e.length} 筆・合計 ${T(k(e))}</div>${it([...e].sort(r))}`:`<p class="adv-empty">🎉 刷卡紀錄都核對過了</p>`}
    ${t.length?`
      <details class="adv-ledger-done">
        <summary>本月已核對 ${t.length} 筆</summary>
        ${rt([...t].sort(r),`off`)}
      </details>`:``}
  `}function ot(e,t,n,r){let i=A(e,t),a=A(e,E(t,-1)),o=[...new Set([...Object.keys(c),...i.map(e=>e.category).filter(e=>!!e)])].map(e=>{let t=i.filter(t=>t.category===e);return{key:e,amount:k(t),count:t.length,lastAmount:k(a.filter(t=>t.category===e))}}).filter(e=>e.amount!==0||e.count>0).sort((e,t)=>t.amount-e.amount),s=(e,t)=>{let n=new Map;return e.forEach(e=>{let r=t(e);r!=null&&n.set(r,[...n.get(r)||[],e])}),[...n.entries()]};return{total:k(i),lastTotal:k(a),count:i.length,days:new Set(i.map(e=>e.spent_on)).size,categories:o,top:[...i].sort((e,t)=>t.amount-e.amount).slice(0,5),places:s(i,e=>e.place_id).map(([e,t])=>({name:n.get(e)?.name||`已刪除的地點`,amount:k(t),count:t.length})).sort((e,t)=>t.amount-e.amount).slice(0,8),trips:s(i,e=>e.trip_slug).map(([e,t])=>({title:r.get(e)?.title||e,amount:k(t)})).sort((e,t)=>t.amount-e.amount),selfPaid:k(i.filter(ie)),special:k(i.filter(e=>e.is_special)),deposited:k(e.filter(e=>e.kind===`deposit`&&e.spent_on.startsWith(t))),balance:N(e,t)}}function st(e,t){if(!t)return`上個月沒有紀錄`;let n=e-t;if(!n)return`跟上個月一樣`;let r=Math.round(Math.abs(n)/t*100);return`比上個月${n>0?`多`:`少`} ${T(Math.abs(n))}（${r}%）`}function ct(e,t){if(t!==_())return null;let n=new Date().getDate(),r=B(t),i=A(e,t),a=[1,2,3].map(e=>E(t,-e)).map(t=>({m:t,list:A(e,t)})).filter(e=>e.list.length),o=n/r,s=e=>{let t=t=>k(t.filter(t=>!z(t)&&e(t))),r=t(i)/n,s=a.map(e=>t(e.list)/B(e.m));return s.length?o*r+(1-o)*(s.reduce((e,t)=>e+t,0)/s.length):r},c=s(()=>!0),l=r-n;return{total:Math.round(k(i)+c*l),big:k(i.filter(z)),daily:Math.round(c),remaining:l,balance:Math.round(N(e,t)-s(e=>!ie(e))*l),basis:a.length?`本月和前 ${a.length} 個月的平均`:`本月到今天的速度`}}function lt(e,t){let n=e.reduce((e,t)=>t.spent_on<e?t.spent_on:e,t).slice(0,7),r=[];for(let e=t;r.length<12&&e>=n;e=E(e,-1))r.unshift(e);return r}var J=``,Y=320,X=150,Z=16,ut=18;function dt(e,t,n){let r=lt(e,t),i=r.flatMap(t=>A(e,t)),o=[...new Set(i.map(e=>e.category).filter(e=>!!e))];J&&!o.includes(J)&&(J=``);let s=r.map(t=>k(A(e,t).filter(e=>!J||e.category===J))),c=!J&&n?n.total:0,l=Math.max(1,...s,c),u=X-Z-ut,d=e=>Z+(1-Math.max(0,e)/l)*u,f=Z+u,m=Y/r.length,h=Math.min(28,m*.62),g=J?p(J).color:``,v=r.map((e,n)=>{let i=s[n],a=m*n+(m-h)/2,o=c>0&&n===r.length-1,l=d(Math.max(i,o?c:0));return`
      <g class="adv-trend__col ${e===t?`is-current`:``}" data-ledger-goto="${e}">
        <title>${D(e)}：${T(i)}${o?`（預估整月 ${T(c)}）`:``}</title>
        <rect class="adv-trend__hit" x="${m*n}" y="0" width="${m}" height="${X}" />
        ${o?`<rect class="adv-trend__est" x="${a}" y="${d(c)}" width="${h}" height="${f-d(c)}" rx="4" />`:``}
        <rect class="adv-trend__bar" x="${a}" y="${d(i)}" width="${h}" height="${f-d(i)}" rx="4" ${g?`style="fill:${g}"`:``} />
        ${i||o?`<text x="${a+h/2}" y="${l-4}" text-anchor="middle">${V(o?c:i)}${o?`?`:``}</text>`:``}
        <text class="adv-trend__month" x="${a+h/2}" y="${X-4}" text-anchor="middle">${Number(e.slice(5))}月</text>
      </g>`}).join(``),y=r.filter(e=>e<_()).map(e=>s[r.indexOf(e)]),b=y.length?Math.round(y.reduce((e,t)=>e+t,0)/y.length):0,x=(e,t)=>`<button type="button" class="adv-guide-season ${J===e?`is-active`:``}" data-ledger-trend-cat="${e}" aria-pressed="${J===e}">${t}</button>`;return`
    <section class="adv-ledger-box" data-ledger-trend>
      <h4 class="adv-ledger-box__title">📈 每月花費</h4>
      <div class="adv-ledger-chips adv-trend__cats">
        ${x(``,`全部`)}
        ${o.map(e=>x(e,`${p(e).emoji} ${a(p(e).label)}`)).join(``)}
      </div>
      <svg class="adv-trend" viewBox="0 0 ${Y} ${X}" role="img" aria-label="近 ${r.length} 個月${J?a(p(J).label):``}花費長條圖">
        <line class="adv-trend__axis" x1="0" x2="${Y}" y1="${f}" y2="${f}" />
        ${v}
      </svg>
      <p class="adv-ledger-sub">${b?`已過完的 ${y.length} 個月平均每月 <b>${T(b)}</b>`:`下個月起就看得到平均`}${c?`・虛線框是本月預估`:``}・點長條看那個月</p>
    </section>`}function ft(e,t,n){let r=lt(e,t);if(r.length<2)return``;let i=r.map(t=>N(e,t)),a=n?[...i,n.balance]:i,o=Math.min(0,...a),s=Math.max(1,...a),c=X-Z-ut,l=e=>Z+(s-e)/(s-o||1)*c,u=Y/r.length,d=e=>u*e+u/2,f=r.length-1,p=i.map((e,t)=>`${d(t)},${l(e)}`).join(` `);return`
    <section class="adv-ledger-box">
      <h4 class="adv-ledger-box__title">🐷 公帳餘額走勢</h4>
      <svg class="adv-trend" viewBox="0 0 ${Y} ${X}" role="img" aria-label="近 ${r.length} 個月月底公帳餘額折線圖">
        ${o<0?`<line class="adv-trend__target" x1="0" x2="${Y}" y1="${l(0)}" y2="${l(0)}" />`:``}
        <polyline class="adv-trend__line" points="${p}" />
        ${n?`<line class="adv-trend__line adv-trend__line--est" x1="${d(f)}" y1="${l(i[f])}" x2="${d(f)+u*.42}" y2="${l(n.balance)}" />`:``}
        ${r.map((e,n)=>`
          <g class="adv-trend__col ${e===t?`is-current`:``}" data-ledger-goto="${e}">
            <title>${D(e)}月底：${T(i[n])}</title>
            <rect class="adv-trend__hit" x="${u*n}" y="0" width="${u}" height="${X}" />
            <circle class="adv-trend__dot" cx="${d(n)}" cy="${l(i[n])}" r="${e===t?5:3.5}" />
            ${n===f||e===t?`<text x="${d(n)-7}" y="${l(i[n])-7}" text-anchor="end">${V(i[n])}</text>`:``}
            <text class="adv-trend__month" x="${d(n)}" y="${X-4}" text-anchor="middle">${Number(e.slice(5))}月</text>
          </g>`).join(``)}
      </svg>
      <p class="adv-ledger-sub">每個月底的餘額${n?`・虛線是本月底預估 ${T(n.balance)}`:``}</p>
    </section>`}function pt(e,t){return`
    <section class="adv-ledger-box">
      <h4 class="adv-ledger-box__title">🔮 這個月預估</h4>
      <p class="adv-ledger-big">${T(e.total)}</p>
      <p class="adv-ledger-sub">已花 ${T(t)}，剩 ${e.remaining} 天，每天約 ${T(e.daily)}（照${e.basis}）</p>
      ${e.big?`<p class="adv-ledger-sub">已記的大額 ${T(e.big)} 算進去了，但不拿來推每天的速度</p>`:``}
      <p class="adv-ledger-sub">月底公帳預計還有 <b>${T(e.balance)}</b>（還沒記的入金不算）</p>
      ${e.balance<0?`<p class="adv-ledger-sub adv-ledger-warn">照這個速度月底會不夠，要補錢或省一點</p>`:``}
    </section>`}var mt={expense:`支出`,deposit:`入金`,adjust:`調整`},ht={card:`公帳卡`,account:`公帳帳戶`,own:`自己付`};function Q(e,t=!1){let n=e==null?``:String(e);return t&&/^[=+\-@]/.test(n)&&(n=`'${n}`),/[",\r\n]/.test(n)?`"${n.replace(/"/g,`""`)}"`:n}function gt(t,n,r,i){if(!t.length){e(`沒有可以下載的帳`);return}let a=[`日期`,`類型`,`分類`,`金額`,`公帳增減`,`付款方式`,`誰付`,`備註`,`地點`,`旅行`,`已核對／已轉回`,`外幣`,`原幣金額`],o=[...t].sort((e,t)=>e.spent_on.localeCompare(t.spent_on)||e.id-t.id).map(e=>[Q(e.spent_on),Q(mt[e.kind]),Q(e.category?p(e.category).label:``,!0),Q(e.amount),Q(j(e)),Q(ht[e.method]||e.method),Q(e.paid_by,!0),Q(e.note,!0),Q(e.place_id==null?``:r.get(e.place_id)?.name||`已刪除的地點`,!0),Q(e.trip_slug?i.get(e.trip_slug)?.title||e.trip_slug:``,!0),Q(e.kind===`expense`&&e.checked?`是`:``),Q(e.orig_currency),Q(e.orig_amount)].join(`,`)),s=new Blob([`﻿`+[a.join(`,`),...o].join(`\r
`)],{type:`text/csv;charset=utf-8`}),c=URL.createObjectURL(s),l=document.createElement(`a`);l.href=c,l.download=n,document.body.appendChild(l),l.click(),l.remove(),setTimeout(()=>URL.revokeObjectURL(c),1e3),e(`已下載 ${t.length} 筆`)}function _t(e,t){let n=e.filter(e=>e.amount>0),r=n.reduce((e,t)=>e+t.amount,0);if(!r)return``;let i=(e,t)=>`${(e*Math.sin(t)).toFixed(2)} ${(-e*Math.cos(t)).toFixed(2)}`,o=0,s=n.map(e=>{let t=p(e.key),n=e.amount/r,s=o+n*Math.PI*2,c=s-o>Math.PI?1:0,l=n>=.9999?`<path d="M0 -80A80 80 0 1 1 0 80A80 80 0 1 1 0 -80ZM0 -46A46 46 0 1 0 0 46A46 46 0 1 0 0 -46Z" fill-rule="evenodd"/>`:`<path d="M${i(80,o)}A80 80 0 ${c} 1 ${i(80,s)}L${i(46,s)}A46 46 0 ${c} 0 ${i(46,o)}Z"/>`,u=(o+s)/2,d=n>=.08?`<text x="${(126/2*Math.sin(u)).toFixed(1)}" y="${(-63*Math.cos(u)).toFixed(1)}">${t.emoji}</text>`:``;o=s;let f=`<g class="adv-ledger-donut__info"><text y="-14">${t.emoji} ${a(t.label)}</text><text class="adv-ledger-donut__total" y="4">${T(e.amount)}</text><text class="adv-ledger-donut__sub" y="21">${Math.round(n*100)}%</text></g>`;return`<g class="adv-ledger-donut__slice" tabindex="0" style="--cat-color:${t.color}"><title>${a(t.label)} ${Math.round(n*100)}%・${T(e.amount)}</title>${l}${d}${f}</g>`}).join(``);return`
    <svg class="adv-ledger-donut" viewBox="-86 -86 172 172" role="img" aria-label="各分類佔比">
      <g class="adv-ledger-donut__center">
        <text class="adv-ledger-donut__total" y="-2">${T(t)}</text>
        <text class="adv-ledger-donut__sub" y="16">本月花費</text>
      </g>
      ${s}
    </svg>`}function vt(e,n,r,i,o,s){let c=ot(e,i,o,s),l=ct(e,i),u=e.length?Qe(e,i)+dt(e,i,l)+ft(e,i,l):``,d=L(e,n,i)+pe(r,i);if(!c.count&&!c.deposited){let e=d+u;return`<p class="adv-empty">這個月還沒有公帳紀錄，回顧會在記帳後出現</p>${e?`<div class="adv-ledger-review">${e}</div>${xt(!1)}`:``}`}let f=Math.max(1,...c.categories.map(e=>e.amount)),m=A(e,i).filter(z),h=[...c.categories].sort((e,t)=>t.count-e.count)[0],g=(e,t)=>`<section class="adv-ledger-box"><h4 class="adv-ledger-box__title">${e}</h4>${t}</section>`,_=[g(`🧾 這個月`,`
      <p class="adv-ledger-big">${T(c.total)}</p>
      <p class="adv-ledger-sub">${st(c.total,c.lastTotal)}・${c.count} 筆・${c.days} 天有花錢</p>
      ${h&&h.count>1?`<p class="adv-ledger-sub">最常記的是 ${p(h.key).emoji} ${p(h.key).label} ×${h.count}</p>`:``}
    `)];l&&c.count&&_.push(pt(l,c.total)),_.push($e(e,i,l));let v=_.length;if(c.categories.length){v++;let e=_t(c.categories,c.total);_.push(g(`🍰 花在哪裡`,`${e}<div class="adv-ledger-bars">${c.categories.map(e=>{let t=p(e.key),n=c.total?Math.round(e.amount/c.total*100):0,r=e.amount-e.lastAmount;return`
        <div class="adv-ledger-bar" style="--cat-color:${t.color}">
          <span class="adv-ledger-bar__label">${t.emoji} ${t.label}</span>
          <span class="adv-ledger-bar__track"><span class="adv-ledger-bar__fill" style="width:${Math.max(0,e.amount/f*100)}%"></span></span>
          <span class="adv-ledger-bar__amt">${T(e.amount)}<small>${n>0?`${n}%`:`退款`}${e.lastAmount&&r?`・${r>0?`+`:`−`}${T(Math.abs(r))}`:``}</small></span>
        </div>`}).join(``)}</div>`))}return c.top.length&&_.push(g(`🏅 最大的幾筆`,`${m.length?`<p class="adv-ledger-sub adv-ledger-sub--top">🔺 大額（${T(t)} 以上）${m.length} 筆・共 <b>${T(k(m))}</b>，佔本月 ${c.total>0?Math.round(k(m)/c.total*100):0}%</p>`:``}<ol class="adv-ledger-top">${c.top.map(e=>`<li><span>${O(e.spent_on)} ${_e(e)} ${a(U(e))}${z(e)?` 🔺`:``}</span><b>${T(e.amount)}</b></li>`).join(``)}</ol>`)),c.places.length&&_.push(g(`📍 去了哪些地方`,`<ul class="adv-ledger-top">${c.places.map(e=>`<li><span>${a(e.name)}${e.count>1?` ×${e.count}`:``}</span><b>${T(e.amount)}</b></li>`).join(``)}</ul>`)),c.trips.length&&_.push(g(`✈️ 旅行`,`<ul class="adv-ledger-top">${c.trips.map(e=>`<li><span>${a(e.title)}</span><b>${T(e.amount)}</b></li>`).join(``)}</ul>`)),d&&_.push(d),_.push(g(`🤝 誰出了多少`,P(e,`${i}-31`,`累計到${D(i)}底：`))),_.push(g(`🐷 公帳`,`
    <p class="adv-ledger-sub">入金 ${T(c.deposited)} − 公帳付的花費 ${T(c.total-c.selfPaid)} ＝ 本月結餘 <b>${T(c.deposited-c.total+c.selfPaid)}</b>${c.selfPaid?`（另外自己付 ${T(c.selfPaid)}，不從公帳出）`:``}</p>
    <p class="adv-ledger-sub">到月底公帳還有 <b>${T(c.balance)}</b></p>
  `)),_.splice(v,0,u),`
    <div class="adv-ledger-review">${_.join(``)}</div>
    ${xt(!0)}
  `}function yt(e){let t=e.querySelector(`.adv-ledger-review`);if(!t||!window.matchMedia(`(min-width: 900px)`).matches)return;let n=[...t.children],r=[0,1].map(()=>{let e=document.createElement(`div`);return e.className=`adv-ledger-review__col`,e});t.append(...r);for(let e of n){let[t,n]=r;(t.offsetHeight<=n.offsetHeight?t:n).appendChild(e)}}function bt(e,t){let n=e.querySelector(`.adv-ledger-review`);if(!n)return;document.getElementById(`adv-ledger-print`)?.remove();let r=document.createElement(`div`);r.id=`adv-ledger-print`,r.innerHTML=`
    <h1 class="adv-ledger-print__title">💰 ${D(t)}公帳回顧</h1>
    <p class="adv-ledger-sub">${g()} 印出</p>`,r.appendChild(n.cloneNode(!0)),document.body.appendChild(r),document.documentElement.classList.add(`adv-printing`);let i=()=>{r.remove(),document.documentElement.classList.remove(`adv-printing`),window.removeEventListener(`afterprint`,i)};window.addEventListener(`afterprint`,i),window.print()}function xt(e){return`
    <div class="adv-ledger-actions">
      ${e?`<button type="button" class="adv-card-btn" data-ledger-copy>📋 複製成文字（貼到 LINE）</button>`:``}
      <button type="button" class="adv-card-btn" data-ledger-pdf title="列印視窗的印表機選「另存為 PDF」">📄 存 PDF</button>
      <button type="button" class="adv-card-btn" data-ledger-csv="month">⬇️ 下載本月 CSV</button>
      <button type="button" class="adv-card-btn" data-ledger-csv="all">⬇️ 下載全部 CSV</button>
      <button type="button" class="adv-card-btn" data-ledger-history>🕘 改帳紀錄</button>
    </div>`}function St(t,n,r,i){let a=ot(t,n,r,i),o=[`💰 公帳回顧｜${D(n)}`,`花了 ${T(a.total)}，${st(a.total,a.lastTotal)}`,``,...a.categories.map(e=>`${p(e.key).emoji} ${p(e.key).label} ${T(e.amount)}（${a.total?Math.round(e.amount/a.total*100):0}%）`)];a.top.length&&o.push(``,`最大的幾筆：`,...a.top.map((e,t)=>`${t+1}. ${U(e)} ${T(e.amount)}`)),a.places.length&&o.push(``,`去了：${a.places.map(e=>e.name).join(`、`)}`),o.push(``,`入金 ${T(a.deposited)} − 公帳付的花費 ${T(a.total-a.selfPaid)} ＝ 結餘 ${T(a.deposited-a.total+a.selfPaid)}${a.selfPaid?`（另外自己付 ${T(a.selfPaid)}）`:``}`,`公帳還有 ${T(a.balance)}`);let s=ct(t,n);s&&o.push(``,`🔮 照目前速度，這個月約花 ${T(s.total)}，月底公帳預計 ${T(s.balance)}`),navigator.clipboard.writeText(o.join(`
`)).then(()=>e(`已複製，可以貼到 LINE 了`),()=>e(`複製失敗`))}var Ct={expense:`💸 支出`,deposit:`💰 入金`,adjust:`⚖️ 調整`};function $(e){let t=e.split(`+`).reduce((e,t)=>e+(Number(t.replace(/[^\d.]/g,``))||0),0);return e.trim().startsWith(`-`)?-t:t}var wt=`adv-fx-`;async function Tt(e){let t=g(),n=null;try{n=JSON.parse(localStorage.getItem(wt+e)||`null`)}catch{n=null}if(n?.date===t)return{rate:n.rate,fresh:!0};try{let n=(await(await fetch(`https://open.er-api.com/v6/latest/${e}`)).json()).rates?.TWD;if(!n)throw Error(`沒有 TWD 匯率`);try{localStorage.setItem(wt+e,JSON.stringify({rate:n,date:t}))}catch{}return{rate:n,fresh:!0}}catch(e){return console.error(`查匯率失敗`,e),n?{rate:n.rate,fresh:!1}:null}}var Et=[[`kind`,`種類`],[`spent_on`,`日期`],[`amount`,`金額`],[`orig_amount`,`原幣金額`],[`orig_currency`,`幣別`],[`category`,`分類`],[`method`,`付款方式`],[`paid_by`,`誰付`],[`note`,`備註`],[`place_id`,`地點`],[`trip_slug`,`旅行`],[`is_special`,`特別的日子`],[`is_drink`,`寶寶的飲料`]];function Dt(e,t,r){if(t==null||t===``)return`（空白）`;switch(e){case`kind`:return Ct[t]||String(t);case`spent_on`:return O(String(t));case`amount`:return T(Number(t));case`category`:return p(String(t)).label;case`method`:return n[t]||String(t);case`place_id`:return r.placeById.get(Number(t))?.name||`已刪除的地點`;case`trip_slug`:return r.tripBySlug.get(String(t))?.title||String(t);case`is_special`:case`is_drink`:return t?`是`:`否`;default:return String(t)}}function Ot(e,t){let{old_row:n,new_row:r}=e;if(e.op!==`update`||!n||!r)return[];let i=Et.filter(([e])=>String(n[e]??``)!==String(r[e]??``)).map(([e,i])=>`${i} ${a(Dt(e,n[e],t))} → ${a(Dt(e,r[e],t))}`);if(n.checked!==r.checked){let e=r.method===`own`;i.push(r.checked?e?`✓ 標記已轉回`:`✓ 標記已核對`:e?`取消已轉回`:`取消核對`)}return i}function kt(e){let t=new Date(e);return`${t.getMonth()+1}/${t.getDate()} ${w(t.getHours())}:${w(t.getMinutes())}`}var At={update:`✏️ 改了`,delete:`🗑️ 刪除`,restore:`↩️ 復原`};function jt(e,t,n){let r=e.new_row||e.old_row,i=Ot(e,t),o=r&&n.withTitle?` ${_e(r)} ${a(U(r))} ${ve(r)}`:``;return`
    <li class="adv-ledger-hist__item">
      <span class="adv-ledger-hist__when">${kt(e.changed_at)}${e.changed_by?`・${a(e.changed_by)}`:``}</span>
      <span class="adv-ledger-hist__what">${At[e.op]}${o}${r&&e.op!==`update`&&n.withTitle?`<small>（${O(r.spent_on)}）</small>`:``}
        ${i.length?`<small>${i.join(`、`)}</small>`:``}</span>
      ${n.restorable?`<button type="button" class="adv-card-btn" data-restore="${e.id}">↩️ 復原</button>`:``}
    </li>`}function Mt(e){return new Promise(t=>{let r=e.existing||e.preset||{},i=r.kind||`expense`,o=new Map(e.places.map(e=>[e.id,e])),s=r.place_id??null,u=e=>{let t=e==null?void 0:o.get(e);return t?m(t.category):null},f=r.category||(e.existing?null:u(s)),_=r.paid_by??e.identity,v=r.method||`card`,y=(r.amount??0)<0,b=r.orig_currency||``,x=r.orig_amount==null?null:Math.abs(Number(r.orig_amount)),S=r.amount?Math.abs(r.amount):null,ee=new Map(e.trips.map(e=>[e.slug,e])),C=e.existing&&e.balances?ge(e.entries,e.balances):null,w=!!(C&&e.existing&&e.existing.spent_on<=C),E=864e5,D=[[`今天`,g()],[`昨天`,g(new Date(Date.now()-E))],[`前天`,g(new Date(Date.now()-2*E))]],te=r.spent_on||g(),ne=[];if(!e.existing){let t=new Set;for(let n of e.entries){if(ne.length>=8)break;n.kind!==`expense`||!n.note||n.amount<=0||t.has(n.note)||(t.add(n.note),ne.push(n))}}let re=Object.entries(c).filter(([e,t])=>!t.hidden||e===f);f&&!c[f]&&re.push([f,p(f)]);let k=(e,t,n,r)=>`<button type="button" role="radio" class="adv-guide-season ${r?`is-active`:``}" ${e}="${a(t)}" aria-checked="${r}">${n}</button>`,A=!!(r.place_id||r.trip_slug||r.is_special||y),{root:j,close:ie}=l(`
      <div class="adv-lf-head">
        <h3>${e.existing?`修改這筆`:`記一筆`}</h3>
        <div class="adv-ledger-chips" id="adv-lf-kinds" role="radiogroup" aria-label="種類">
          ${Object.keys(Ct).map(e=>k(`data-kind`,e,Ct[e],e===i)).join(``)}
        </div>
      </div>
      ${w?`<p class="adv-modal-hint adv-ledger-warn">⚠️ 這筆在 ${O(C)} 對過銀行餘額的範圍內，改金額或日期會讓那次對好的餘額對不上</p>`:``}
      <label for="adv-lf-amount">金額</label>
      <div class="adv-ledger-amount">
        <span class="adv-ledger-amount__cur" id="adv-lf-cursym" aria-hidden="true">$</span>
        <input type="text" id="adv-lf-amount" inputmode="decimal" enterkeyhint="done" autocomplete="off" placeholder="0" value="${b&&x!=null?x:S??``}" />
        <select id="adv-lf-cur" class="adv-lf-cur" data-only="expense" aria-label="幣別" tabindex="-1">
          <option value="">台幣</option>
          ${Object.entries(d).map(([e,t])=>`<option value="${e}" ${e===b?`selected`:``}>${t.label}</option>`).join(``)}
        </select>
        <button type="button" class="adv-guide-season" id="adv-lf-sign" aria-pressed="false" tabindex="-1"></button>
      </div>
      <p class="adv-modal-hint adv-ledger-warn" id="adv-lf-refund-note" hidden>↩️ 這筆是退款：金額會加回公帳。不是退款的話到下方「更多」取消勾選</p>
      <div class="adv-lf-fx" id="adv-lf-fx" data-only="expense">
        <label>匯率<input type="text" id="adv-lf-rate" inputmode="decimal" autocomplete="off" tabindex="-1" /></label>
        <label>≈ 台幣 $<input type="text" id="adv-lf-twd" inputmode="numeric" autocomplete="off" tabindex="-1" value="${b&&S?S:``}" /></label>
        <small id="adv-lf-fxnote"></small>
      </div>
      ${ne.length?`
        <div class="adv-ledger-recent" data-only="expense" aria-label="最近記過，點一下帶入" tabindex="-1">
          
          ${ne.map(e=>`<button type="button" class="adv-card-btn" data-recent="${e.id}" tabindex="-1">${_e(e)} ${a(e.note)} <small>${T(e.amount)}</small></button>`).join(``)}
        </div>`:``}
      <div data-only="expense">
        <label id="adv-lf-cat-label">分類</label>
        <div class="adv-ledger-cats" role="radiogroup" aria-labelledby="adv-lf-cat-label" data-cols="4">
          ${re.map(([e,t])=>`
            <button type="button" role="radio" class="adv-ledger-cat ${e===f?`is-active`:``}" data-cat="${a(e)}" style="--cat-color:${a(t.color)}" aria-checked="${e===f}">
              <span aria-hidden="true">${a(t.emoji)}</span>${a(t.label)}
            </button>`).join(``)}
        </div>
        <label class="adv-ledger-special adv-lf-drink"><input type="checkbox" id="adv-lf-drink" ${r.is_drink?`checked`:``} /> 🧋 寶寶的飲料</label>
      </div>
      <div class="adv-lf-pair">
        <div>
          <label id="adv-lf-who-label"></label>
          <div class="adv-ledger-chips" id="adv-lf-who" role="radiogroup" aria-labelledby="adv-lf-who-label">
            ${h.map(e=>k(`data-who`,e,e,e===_)).join(``)}
          </div>
        </div>
        <div data-only="expense">
          <label id="adv-lf-method-label">怎麼付</label>
          <div class="adv-ledger-chips" id="adv-lf-method" role="radiogroup" aria-labelledby="adv-lf-method-label">
            ${Object.keys(n).map(e=>k(`data-method`,e,n[e],e===v)).join(``)}
          </div>
        </div>
      </div>
      <label id="adv-lf-date-label" for="adv-lf-date">日期</label>
      <div class="adv-lf-dates">
        <div class="adv-ledger-chips" id="adv-lf-quickdate" role="radiogroup" aria-labelledby="adv-lf-date-label">
          ${D.map(([e,t])=>k(`data-date`,t,e,t===te)).join(``)}
        </div>
        <input type="date" id="adv-lf-date" value="${a(te)}" />
      </div>
      <label for="adv-lf-note">備註（選填）</label>
      <input type="text" id="adv-lf-note" enterkeyhint="done" value="${a(r.note)}" placeholder="例如：鼎泰豐、高鐵台中來回" />
      <details class="adv-ledger-more" data-only="expense" ${A?`open`:``}>
        <summary>更多：地點、旅行、退款<span id="adv-lf-more-sum"></span></summary>
        <label for="adv-lf-place">地點</label>
        <div class="adv-ach-picked" id="adv-lf-picked"></div>
        <input type="text" id="adv-lf-place" placeholder="搜尋破關地圖的地點" autocomplete="off" />
        <div class="adv-ach-results" id="adv-lf-results"></div>
        <label for="adv-lf-trip">哪趟旅行</label>
        <select id="adv-lf-trip">
          <option value="">不是旅行</option>
          ${e.trips.map(e=>`<option value="${a(e.slug)}" ${e.slug===r.trip_slug?`selected`:``}>${a(e.emoji||`✈️`)} ${a(e.title)}</option>`).join(``)}
        </select>
        
        <label class="adv-ledger-special"><input type="checkbox" id="adv-lf-refund" ${y?`checked`:``} /> ↩️ 這筆是退款（錢退回來，加回公帳）</label>
      </details>
      ${e.existing?`
        <details class="adv-ledger-more adv-ledger-hist">
          <summary>🕘 改帳紀錄${e.history?.length?`（改過 ${e.history.length} 次）`:``}</summary>
          <ul>
            ${(e.history||[]).map(e=>jt(e,{placeById:o,tripBySlug:ee},{withTitle:!1,restorable:!1})).join(``)}
            <li class="adv-ledger-hist__item">
              <span class="adv-ledger-hist__when">${e.existing.created_at?kt(e.existing.created_at):``}${e.existing.created_by?`・${a(e.existing.created_by)}`:``}</span>
              <span class="adv-ledger-hist__what">📝 記下這筆</span>
            </li>
          </ul>
        </details>`:``}
      <div class="adv-lf-foot">
        <div class="adv-modal-error" id="adv-lf-error" role="alert" style="display:none;"></div>
        <div class="adv-modal-actions">
          ${e.existing?`<button class="adv-modal-btn adv-modal-btn--ghost adv-lf-small" id="adv-lf-delete">🗑️ 刪除</button>`:``}
          <button class="adv-modal-btn adv-modal-btn--ghost adv-lf-small" id="adv-lf-cancel">取消</button>
          ${e.existing?``:`<button class="adv-modal-btn adv-modal-btn--ghost" id="adv-lf-again">再記一筆</button>`}
          <button class="adv-modal-btn adv-modal-btn--primary adv-lf-save" id="adv-lf-submit">${e.existing?`儲存修改`:`記下來`}</button>
        </div>
        <p class="adv-lf-keys"><kbd>Enter</kbd> 記下來　${e.existing?``:`<kbd>Shift</kbd>+<kbd>Enter</kbd> 記下來再記一筆　`}<kbd>Esc</kbd> 取消　<kbd>←</kbd><kbd>→</kbd> 選分類</p>
      </div>
    `);j.querySelector(`.adv-modal`).classList.add(`adv-lf`);let M=e=>j.querySelector(e),N=M(`#adv-lf-amount`),ae=M(`#adv-lf-sign`),P=M(`#adv-lf-refund`),oe=M(`#adv-lf-drink`),se=!!e.existing,F=()=>{se||(oe.checked=f===`cafe`)};oe.addEventListener(`change`,()=>{se=!0}),F();let I=M(`#adv-lf-date`),ce=M(`#adv-lf-note`),le=M(`#adv-lf-trip`),L=M(`#adv-lf-place`),ue=M(`#adv-lf-picked`),de=M(`#adv-lf-results`),fe=M(`#adv-lf-error`),pe=M(`#adv-lf-cur`),me=M(`#adv-lf-cursym`),he=M(`#adv-lf-fx`),R=M(`#adv-lf-rate`),z=M(`#adv-lf-twd`),B=M(`#adv-lf-fxnote`),V=()=>{let e=Math.abs($(N.value)),t=$(R.value);e&&t&&(z.value=String(Math.round(e*t)))},H=()=>{let e=i===`expense`&&!!b;he.hidden=!e,me.textContent=e?d[b]?.symbol||b:`$`},U=()=>{let e=b;e&&(B.textContent=`查匯率中…`,Tt(e).then(t=>{if(b===e){if(!t){B.textContent=`查不到匯率，自己填`;return}R.value=String(Number(t.rate.toFixed(4))),B.textContent=t.fresh?`今天的參考匯率；核對帳單時把台幣改成實際扣款`:`查不到今天的匯率，先用上次的`,V()}}))},ve=e=>{b=e,pe.value=e,e||(R.value=``,z.value=``,B.textContent=``),H(),U()},ye=()=>{j.querySelectorAll(`[role="radiogroup"]`).forEach(e=>{let t=[...e.querySelectorAll(`[role="radio"]`)],n=t.find(e=>e.classList.contains(`is-active`))||t[0];t.forEach(e=>e.tabIndex=e===n?0:-1)})},W=(e,t,n)=>{j.querySelectorAll(`${e} [${t}]`).forEach(e=>{let r=e.getAttribute(t)===n;e.classList.toggle(`is-active`,r),e.setAttribute(`aria-checked`,String(r))}),ye()},be=()=>{j.querySelectorAll(`[data-only="expense"]`).forEach(e=>e.hidden=i!==`expense`),M(`#adv-lf-who-label`).textContent=i===`deposit`?`誰入金`:i===`adjust`?`跟誰有關（選填）`:`誰付的`,ae.hidden=i!==`adjust`,i===`deposit`&&(y=!1),ae.textContent=y?`➖ 減少`:`➕ 增加`,ae.classList.toggle(`is-active`,y),ae.setAttribute(`aria-pressed`,String(y)),P.checked=i===`expense`&&y,M(`#adv-lf-refund-note`).hidden=!P.checked,H(),xe()},xe=()=>{let t=[s==null?null:o.get(s)?.name,le.value?e.trips.find(e=>e.slug===le.value)?.title:null,P.checked?`↩️ 退款`:null].filter(Boolean);M(`#adv-lf-more-sum`).textContent=t.length?`：${t.join(`、`)}`:``},G=()=>{let e=s==null?void 0:o.get(s);ue.innerHTML=e?`<button type="button" class="adv-ach-place" data-unpick>${a(e.name)} ✕</button>`:``,L.hidden=!!e,xe()},Se=()=>{let t=L.value.trim().toLowerCase();return t?e.places.filter(e=>e.name.toLowerCase().includes(t)).slice(0,8):[]},Ce=()=>{de.innerHTML=Se().map(e=>`<button type="button" class="adv-ach-place" data-pick="${e.id}">＋ ${a(e.name)}${e.area?` <small>${a(e.area)}</small>`:``}</button>`).join(``)},we=e=>{s=e,L.value=``,de.innerHTML=``,G(),!f&&i===`expense`&&(f=u(e),W(`.adv-ledger-cats`,`data-cat`,f),F())},K=()=>{fe.style.display=`none`},q=(e,t)=>{fe.style.display=`block`,fe.textContent=e,t?.focus(),t?.scrollIntoView({block:`center`,behavior:`smooth`})},Te=e=>{e.dataset.kind?(i=e.dataset.kind,W(`#adv-lf-kinds`,`data-kind`,i),be()):e.dataset.cat?(f=e.dataset.cat,W(`.adv-ledger-cats`,`data-cat`,f),F()):e.dataset.who?(_=e.dataset.who,W(`#adv-lf-who`,`data-who`,_)):e.dataset.method?(v=e.dataset.method,W(`#adv-lf-method`,`data-method`,v)):e.dataset.date&&(I.value=e.dataset.date,W(`#adv-lf-quickdate`,`data-date`,e.dataset.date)),K()};j.addEventListener(`click`,e=>{let t=e.target,n=t.closest(`[role="radio"]`);if(n){if(i===`adjust`&&n.dataset.who&&n.dataset.who===_){_=null,W(`#adv-lf-who`,`data-who`,null);return}Te(n);return}let r=t.closest(`[data-recent]`);if(r){let e=ne.find(e=>e.id===Number(r.dataset.recent));if(!e)return;(e.orig_currency||``)!==b&&ve(e.orig_currency||``),N.value=String(e.orig_currency&&e.orig_amount!=null?Number(e.orig_amount):e.amount),V(),ce.value=e.note||``,f=e.category,v=e.method,s=e.place_id,W(`.adv-ledger-cats`,`data-cat`,f),W(`#adv-lf-method`,`data-method`,v),F(),G(),K(),N.focus(),N.select();return}if(t.closest(`[data-unpick]`)){s=null,G(),L.focus();return}let a=t.closest(`[data-pick]`);a&&we(Number(a.dataset.pick))}),ae.addEventListener(`click`,()=>{y=!y,be()}),P.addEventListener(`change`,()=>{y=P.checked,be()}),L.addEventListener(`input`,Ce),le.addEventListener(`change`,xe),I.addEventListener(`change`,()=>W(`#adv-lf-quickdate`,`data-date`,I.value)),N.addEventListener(`input`,()=>{K(),b&&V()}),pe.addEventListener(`change`,()=>ve(pe.value)),R.addEventListener(`input`,V),z.addEventListener(`input`,()=>{let e=Math.abs($(N.value)),t=$(z.value);e&&t&&(R.value=String(Number((t/e).toFixed(4))))});let Ee=!1,De=e=>{Ee||(Ee=!0,document.removeEventListener(`keydown`,Ae,!0),ie(),t(e))},Oe=t=>{let n=y?-1:1,a=i===`expense`&&!!b,o=$(N.value),c=i===`adjust`?o:Math.abs(o);if(!c)return q(a?`外幣金額要填一個不是 0 的數字`:`金額要填一個不是 0 的數字`,N);let l=(a?Math.round(Math.abs($(z.value))):Math.round(c))*n;if(!l)return q(a?`台幣金額要填（填了匯率會自動算）`:`金額要填一個不是 0 的數字`,a?R:N);let u=a?Math.round(Math.abs(c)*100)/100*n:null;if(i===`expense`&&!f)return q(`選一個分類`,j.querySelector(`.adv-ledger-cats [role="radio"]`));if(i!==`adjust`&&!_)return q(i===`deposit`?`選一下是誰入金`:`選一下是誰付的`,j.querySelector(`#adv-lf-who [role="radio"]`));if(!I.value)return q(`日期不能空白`,I);let d=i===`expense`;De({action:`save`,again:t&&!e.existing,input:{spent_on:I.value,kind:i,amount:l,category:d?f:null,method:d?v:`account`,paid_by:_,note:ce.value.trim()||null,place_id:d?s:null,trip_slug:d&&le.value||null,is_special:d?r.is_special??!1:!1,is_drink:d&&oe.checked,orig_amount:u,orig_currency:a?b:null}})},ke=(e,t)=>{let n=e.closest(`[role="radiogroup"]`);if(!n)return!1;let r=[...n.querySelectorAll(`[role="radio"]`)],i=Number(n.dataset.cols)||r.length,a={ArrowLeft:-1,ArrowRight:1,ArrowUp:-i,ArrowDown:i,Home:-r.length,End:r.length};if(!(t in a))return!1;let o=r.indexOf(e),s=r[Math.max(0,Math.min(r.length-1,o+a[t]))];return s&&s!==e&&(Te(s),s.focus()),!0},Ae=e=>{if(e.isComposing||e.keyCode===229)return;let t=e.target;if(e.key===`Escape`){if(e.preventDefault(),L.value){L.value=``,Ce();return}De(null);return}if(t.getAttribute(`role`)===`radio`&&ke(t,e.key)){e.preventDefault();return}if(e.key===`Enter`){if(t===L&&Se().length){e.preventDefault(),we(Se()[0].id);return}t.matches(`button:not([role="radio"]):not(#adv-lf-submit):not(#adv-lf-again), summary`)||(e.preventDefault(),Oe(e.shiftKey||t.id===`adv-lf-again`))}};document.addEventListener(`keydown`,Ae,!0),M(`#adv-lf-cancel`).addEventListener(`click`,()=>De(null)),j.querySelector(`#adv-lf-delete`)?.addEventListener(`click`,()=>De({action:`delete`})),j.querySelector(`#adv-lf-again`)?.addEventListener(`click`,()=>Oe(!0)),M(`#adv-lf-submit`).addEventListener(`click`,()=>Oe(!1)),j.addEventListener(`click`,e=>{e.target===j&&De(null)}),be(),ye(),G(),b&&e.existing&&x&&S?(R.value=String(Number((S/x).toFixed(4))),B.textContent=`核對帳單後，把台幣改成實際扣款`):b&&U(),e.existing||N.focus()})}function Nt(e,t,n,r,i){let a={placeById:new Map(n.map(e=>[e.id,e])),tripBySlug:new Map(r.map(e=>[e.slug,e]))},o=new Set(t.map(e=>e.id)),s=e=>e.op===`update`&&!!e.old_row&&!!e.new_row&&Et.every(([t])=>String(e.old_row?.[t]??``)===String(e.new_row?.[t]??``)),c=!1,{root:u,close:d}=l(`
    <h3>🕘 改帳紀錄</h3>
    <p class="adv-modal-hint">最近 ${e.length} 次修改與刪除。刪掉的帳可以復原；改錯的帳點流水那筆照舊值改回來。</p>
    <label class="adv-ledger-special"><input type="checkbox" id="adv-lh-checks" /> 也顯示勾核對／已轉回</label>
    <ul class="adv-ledger-hist" id="adv-lh-list"></ul>
    <div class="adv-modal-error" id="adv-lh-error" style="display:none;"></div>
    <div class="adv-modal-actions">
      <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-lh-close">關閉</button>
    </div>
  `),f=u.querySelector(`#adv-lh-list`),p=()=>{let t=e.filter(e=>c||!s(e));f.innerHTML=t.length?t.map(e=>jt(e,a,{withTitle:!0,restorable:e.op===`delete`&&!o.has(e.entry_id)})).join(``):`<li class="adv-empty">還沒有修改或刪除的紀錄</li>`};u.querySelector(`#adv-lh-checks`)?.addEventListener(`change`,e=>{c=e.target.checked,p()}),f.addEventListener(`click`,async e=>{let t=e.target.closest(`[data-restore]`);if(!t||t.disabled)return;if(t.disabled=!0,await i(Number(t.dataset.restore))){d();return}t.disabled=!1;let n=u.querySelector(`#adv-lh-error`);n.style.display=`block`,n.textContent=`復原失敗`}),u.querySelector(`#adv-lh-close`)?.addEventListener(`click`,d),p()}function Pt(e,t){let{root:n,close:r}=l(`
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
  `),i=e=>n.querySelector(e),o=i(`#adv-lcat-list`),s=i(`#adv-lcat-emoji`),u=i(`#adv-lcat-label`),d=i(`#adv-lcat-color`),f=i(`#adv-lcat-budget`),p=i(`#adv-lcat-error`),m=null,h=!1,g=e=>{p.style.display=e?`block`:`none`,p.textContent=e||``},_=e=>{m=e;let t=e?c[e]:null;s.value=t?.emoji||``,u.value=t?.label||``,d.value=t?.color||`#8C6A55`,f.value=t?.budget?String(t.budget):``,i(`#adv-lcat-form-title`).textContent=t?`修改「${t.label}」`:`新增分類`,i(`#adv-lcat-submit`).textContent=t?`儲存修改`:`新增`,i(`#adv-lcat-cancel-edit`).hidden=!t,t&&u.focus()},v=()=>{let t=Object.keys(c);o.innerHTML=t.map((n,r)=>{let i=c[n],o=e.get(n)||0;return`
        <div class="adv-lcat-row ${i.hidden?`adv-lcat-row--hidden`:``}" style="--cat-color:${a(i.color)}">
          <span class="adv-lcat-row__emoji" aria-hidden="true">${a(i.emoji)}</span>
          <span class="adv-lcat-row__label">${a(i.label)}<small>${i.hidden?`隱藏中・`:``}${o?`用了 ${o} 筆`:`還沒用過`}${i.budget?`・預算 ${T(i.budget)}／月`:``}</small></span>
          <button type="button" class="adv-lcat-btn" data-move="-1" data-key="${a(n)}" ${r===0?`disabled`:``} aria-label="往前">↑</button>
          <button type="button" class="adv-lcat-btn" data-move="1" data-key="${a(n)}" ${r===t.length-1?`disabled`:``} aria-label="往後">↓</button>
          <button type="button" class="adv-lcat-btn" data-toggle="${a(n)}" aria-label="${i.hidden?`顯示`:`隱藏`}">${i.hidden?`顯示`:`隱藏`}</button>
          <button type="button" class="adv-lcat-btn" data-edit="${a(n)}" aria-label="修改">✏️</button>
          ${o?``:`<button type="button" class="adv-lcat-btn" data-del="${a(n)}" aria-label="刪除">🗑️</button>`}
        </div>`}).join(``)},y=async e=>{if(h)return!1;h=!0,g(null);let t=await e();return h=!1,g(t),v(),!t};o.addEventListener(`click`,async e=>{let n=e.target.closest(`button`);if(!n||n.disabled)return;let r=Object.keys(c);if(n.dataset.move){let e=r.indexOf(n.dataset.key||``),i=e+Number(n.dataset.move);[r[e],r[i]]=[r[i],r[e]],await y(()=>t.reorder(r))}else if(n.dataset.toggle){let e=n.dataset.toggle,r=c[e];await y(()=>t.save(e,{emoji:r.emoji,label:r.label,color:r.color,hidden:!r.hidden,budget:r.budget??null}))}else if(n.dataset.edit)_(n.dataset.edit);else if(n.dataset.del){let e=n.dataset.del;m===e&&_(null),await y(()=>t.remove(e))}}),i(`#adv-lcat-submit`).addEventListener(`click`,async()=>{let e=u.value.trim();if(!e)return g(`名稱不能空白`);if(Object.entries(c).some(([t,n])=>n.label===e&&t!==m))return g(`已經有同名的分類`);let n=m?!!c[m]?.hidden:!1,r=Math.round($(f.value));if(r<0)return g(`預算不能是負數`);await y(()=>t.save(m,{emoji:s.value.trim()||`🏷️`,label:e,color:d.value,hidden:n,budget:r||null}))&&_(null)}),i(`#adv-lcat-cancel-edit`).addEventListener(`click`,()=>_(null)),i(`#adv-lcat-close`).addEventListener(`click`,r),v()}export{_ as currentMonth,Se as endLedgerPick,g as localDate,Mt as openExpenseModal,Pt as openLedgerCategoryModal,Nt as openLedgerHistoryModal,ye as renderLedger};