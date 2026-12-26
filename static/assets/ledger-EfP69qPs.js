import{D as e,O as t,S as n,a as r,at as i,ct as a,d as o,dt as s,f as c,ft as l,i as u,it as d,lt as f,m as p,nt as m,o as h,ot as g,p as _,pt as v,r as ee,rt as te,st as ne,u as y,ut as re}from"./data-BqiiluwK.js";import"./ranking-CjhobzK-.js";import"./taste-CT7ihcip.js";import{t as ie}from"./supabase-CPAp9c_z.js";import{B as ae,a as b,g as oe}from"./ui-D6w4zwns.js";import"./pairtaste-ChkVxXLr.js";import{n as x,t as S}from"./dates-oQRkha9o.js";var se=`日一二三四五六`,C=e=>String(e).padStart(2,`0`);function w(e){return`${e<0?`−`:``}$${Math.abs(e).toLocaleString(`zh-TW`)}`}function T(e,t){let[n,r]=e.split(`-`).map(Number),i=new Date(n,r-1+t,1);return`${i.getFullYear()}-${C(i.getMonth()+1)}`}function E(e){let[t,n]=e.split(`-`).map(Number);return`${t} 年 ${n} 月`}function D(e,t=!1){let[n,r,i]=e.split(`-`).map(Number);return`${t&&n!==new Date().getFullYear()?`${n}/`:``}${r}/${i}（${se[new Date(n,r-1,i).getDay()]}）`}function ce(e,t=0){let n=T(e,t);return`${n}-${C(Math.min(6,H(n)))}`}function O(e){let t=ce(e.slice(0,7));return e<=t?t:ce(e.slice(0,7),1)}function k(e){let[t,n,r]=ce(e.slice(0,7),-1).split(`-`).map(Number),i=new Date(t,n-1,r+1),[,a,o]=e.split(`-`).map(Number);return`${i.getMonth()+1}/${i.getDate()}–${a}/${o}`}var A=e=>v(e),j=(e,t)=>f(e,t),le=e=>l(e),M=e=>s(e),N=(e,t)=>te(e,t);function P(e,t){return N(e,`${t}-31`)}function ue(e,t){return ie.map(n=>{let r=e.filter(e=>e.paid_by===n&&e.spent_on<=t),i=A(r.filter(e=>e.kind===`deposit`)),a=A(r.filter(M));return{who:n,deposit:i,self:a,total:i+a}})}function F(e,t,n){let r=ue(e,t),[i,a]=[...r].sort((e,t)=>t.total-e.total),o=i&&a?i.total-a.total:0;return`
    ${r.map(e=>`<p class="adv-ledger-sub">${b(e.who)} 出了 <b>${w(e.total)}</b>（入金 ${w(e.deposit)}${e.self?`＋自己付 ${w(e.self)}`:``}）</p>`).join(``)}
    <p class="adv-ledger-sub">${n}${o?`${b(i.who)}多出 <b>${w(o)}</b>，${b(a.who)}想打平可以存 ${w(o)} 進公帳`:`兩人出的一樣多`}</p>`}var I=`阿康`,de={cathay:`國泰`,fubon:`富邦`},fe=e=>Math.round(Date.parse(`${e}T00:00:00Z`)/864e5);function pe(e,t){let n=new Set,r=new Map;for(let i of[...e].sort((e,t)=>e.spent_on.localeCompare(t.spent_on)||e.id-t.id)){let e=fe(i.spent_on),a=t.filter(t=>!n.has(t.id)&&t.amount===i.amount&&Math.abs(fe(t.spent_on)-e)<=1).sort((t,n)=>Math.abs(fe(t.spent_on)-e)-Math.abs(fe(n.spent_on)-e))[0];a&&(n.add(a.id),r.set(i.id,a))}return r}function me(e,t,n){let r=t.filter(e=>e.spent_on.startsWith(n)),i=new Map;for(let e of r)i.set(e.category,(i.get(e.category)||0)+e.amount);let a=Object.keys(p),o=[...i].map(([e,t])=>({key:e,amount:t})).sort((e,t)=>t.amount-e.amount||a.indexOf(e.key)-a.indexOf(t.key)),s=e.filter(e=>e.paid_by===I&&e.spent_on.startsWith(n)),c=A(s.filter(e=>e.kind===`deposit`)),l=s.filter(M),u=pe(l,t),d=A(l.filter(e=>!u.has(e.id))),f=r.reduce((e,t)=>e+t.amount,0);return{personal:f,byCategory:o,deposit:c,self:d,selfOnCard:A(l.filter(e=>u.has(e.id))),onCard:u,shared:c+d,total:f+c+d,sharedExpenses:A(j(e,n)),hasPersonal:r.length>0,cardRows:[...r].sort((e,t)=>t.spent_on.localeCompare(e.spent_on)||t.auth_time.localeCompare(e.auth_time)),sharedRows:s.filter(e=>e.kind===`deposit`||M(e)).sort((e,t)=>t.spent_on.localeCompare(e.spent_on)||t.id-e.id)}}function he(t){let n=t.cardRows.length+t.sharedRows.length;if(!n)return``;let r=e=>`${Number(e.slice(5,7))}/${Number(e.slice(8,10))}`,i=(e,t,n,r=!1)=>`
    <li class="adv-ledger-outflow__row${r?` is-uncounted`:``}">
      <span class="adv-ledger-outflow__when">${e}</span>
      <span class="adv-ledger-outflow__what">${t}</span>
      <span class="adv-ledger-outflow__amt">${w(n)}</span>
    </li>`,a=new Set([...t.onCard.values()].map(e=>e.id)),o=t.byCategory.map(e=>{let n=p[e.key]||p.other,o=t.cardRows.filter(t=>t.category===e.key).map(e=>i(`${r(e.spent_on)} ${b(e.auth_time)}`,`${b(e.merchant)}<small>${de[e.card]||b(e.card)}${a.has(e.id)?`・公帳自己付`:``}</small>`,e.amount)).join(``);return`<div class="adv-ledger-outflow__group">${b(n.emoji)} ${b(n.label)}・${w(e.amount)}</div><ul class="adv-ledger-outflow__list">${o}</ul>`});if(t.sharedRows.length){let n=t.sharedRows.map(n=>{let a=n.kind===`deposit`?`入金${n.note?`・${b(n.note)}`:``}`:`${e(n.category).emoji} ${b(n.note||e(n.category).label)}<small>${t.onCard.has(n.id)?`自己付・個人卡刷的，已算在個人卡`:`自己付`}</small>`;return i(r(n.spent_on),a,n.amount,t.onCard.has(n.id))}).join(``);o.push(`<div class="adv-ledger-outflow__group">💰 掏進公帳・${w(t.shared)}</div><ul class="adv-ledger-outflow__list">${n}</ul>`)}return`
    <details class="adv-ledger-done adv-ledger-outflow__detail">
      <summary>📋 逐筆明細（${n} 筆）</summary>
      ${o.join(``)}
    </details>`}function ge(e,t,n){let r=me(e,t||[],n);if(!r.hasPersonal&&!r.shared)return``;let i=Math.max(1,...r.byCategory.map(e=>e.amount)),a=r.byCategory.map(e=>{let t=p[e.key]||p.other,n=r.personal>0?Math.round(e.amount/r.personal*100):0;return`
      <div class="adv-ledger-bar" style="--cat-color:${t.color}">
        <span class="adv-ledger-bar__label">${b(t.emoji)} ${b(t.label)}</span>
        <span class="adv-ledger-bar__track"><span class="adv-ledger-bar__fill" style="width:${Math.max(0,e.amount/i*100)}%"></span></span>
        <span class="adv-ledger-bar__amt">${w(e.amount)}<small>${e.amount<0?`刷退`:`${n}%`}</small></span>
      </div>`}).join(``),o=r.shared?`（入金 ${w(r.deposit)}${r.self?`＋自己付 ${w(r.self)}`:``}）`:``;return`
    <section class="adv-ledger-box adv-ledger-outflow">
      <h4 class="adv-ledger-box__title">💳 ${b(I)}這個月流出多少</h4>
      <p class="adv-ledger-big">${w(r.total)}</p>
      <p class="adv-ledger-sub">個人卡 <b>${w(r.personal)}</b>＋掏進公帳 <b>${w(r.shared)}</b>${o}</p>
      ${r.selfOnCard?`<p class="adv-ledger-sub">自己付另有 ${w(r.selfOnCard)} 是用個人卡刷的，只算在個人卡</p>`:``}
      ${t===null?`<p class="adv-ledger-sub">⚠️ 個人卡消費沒讀到，上面只算了公帳的部分</p>`:``}
      ${a?`<div class="adv-ledger-bars">${a}</div>`:``}
      <p class="adv-ledger-sub">公帳這個月兩人共花 ${w(r.sharedExpenses)}</p>
      ${he(r)}
    </section>`}function L(e,t){let n=`${t}-31`,r=new Map;for(let t of e){if(t.as_of>n)continue;let e=`${t.institution}|${t.account}`,i=r.get(e);(!i||t.as_of>i.as_of)&&r.set(e,t)}if(!r.size)return null;let i={total:0,deposit:0,securities:0,loan:0,carried:[]},a=new Map;for(let e of r.values())if(i[e.kind]+=e.balance,!e.as_of.startsWith(t)){let t=u[e.institution]||e.institution;a.set(t,Math.min(a.get(t)??12,Number(e.as_of.slice(5,7))))}return i.total=i.deposit+i.securities-i.loan,i.carried=[...a].map(([e,t])=>({name:e,month:t})),i}function R(e){let t=new Map;for(let n of e)t.set(n.kind,(t.get(n.kind)||0)+Math.abs(n.amount));return[...t].map(([e,t])=>({kind:e,amount:t})).sort((e,t)=>t.amount-e.amount)}function z(e,t){let n=e.reduce((e,t)=>t.as_of.slice(0,7)<e?t.as_of.slice(0,7):e,t),r=[];for(let e=t,i=0;i<12&&e>=n;e=T(e,-1),i++)r.unshift(e);let i=r.map(t=>L(e,t)?.total??0);if(r.length<2)return``;let a=Math.min(0,...i),o=Math.max(1,...i),s=X-Z-dt,c=e=>Z+(o-e)/(o-a||1)*s,l=Y/r.length,u=e=>l*e+l/2,d=r.length-1;return`
    <svg class="adv-trend" viewBox="0 0 ${Y} ${X}" role="img" aria-label="近 ${r.length} 個月月底淨值折線圖">
      ${a<0?`<line class="adv-trend__target" x1="0" x2="${Y}" y1="${c(0)}" y2="${c(0)}" />`:``}
      <polyline class="adv-trend__line" points="${i.map((e,t)=>`${u(t)},${c(e)}`).join(` `)}" />
      ${r.map((e,n)=>`
        <g class="adv-trend__col ${e===t?`is-current`:``}" data-ledger-goto="${e}">
          <title>${E(e)}月底淨值：${w(i[n])}</title>
          <rect class="adv-trend__hit" x="${l*n}" y="0" width="${l}" height="${X}" />
          <circle class="adv-trend__dot" cx="${u(n)}" cy="${c(i[n])}" r="${e===t?5:3.5}" />
          ${n===d||e===t?`<text x="${u(n)-7}" y="${c(i[n])-7}" text-anchor="end">${U(i[n])}</text>`:``}
          <text class="adv-trend__month" x="${u(n)}" y="${X-4}" text-anchor="middle">${Number(e.slice(5))}月</text>
        </g>`).join(``)}
    </svg>`}function _e(e,t){let n=`<h4 class="adv-ledger-box__title">🏦 ${b(I)}的錢</h4>`;if(!e)return`<section class="adv-ledger-box adv-ledger-money">${n}<p class="adv-ledger-sub">⚠️ 銀行資料沒讀到，其他回顧照常</p></section>`;let i=e.tx.filter(e=>e.tx_date.startsWith(t)),a=L(e.balances,t);if(!i.length&&!a)return``;let o=i.filter(e=>e.flow===`income`),s=i.filter(e=>e.flow===`expense`),c=i.filter(e=>e.flow===`unknown`).sort((e,t)=>e.tx_date.localeCompare(t.tx_date)||e.id-t.id),l=e=>Math.abs(e.reduce((e,t)=>e+t.amount,0)),d=e=>`${Number(e.slice(5,7))}/${Number(e.slice(8,10))}`,f=e=>`<ul class="adv-ledger-top">${R(e).map(e=>`<li><span>${h[e.kind].emoji} ${h[e.kind].label}</span><b>${w(e.amount)}</b></li>`).join(``)}</ul>`,p=L(e.balances,T(t,-1)),m=a&&p?a.total-p.total:null,g=a?`
      <p class="adv-ledger-sub">月底淨值</p>
      <p class="adv-ledger-big">${w(a.total)}</p>
      <p class="adv-ledger-sub">${m===null?`上個月沒有資料可比`:`比上個月 <b>${m>=0?`+`:`−`}${w(Math.abs(m))}</b>`}</p>
      <p class="adv-ledger-sub">存款 ${w(a.deposit)}${a.securities?`＋證券 ${w(a.securities)}`:``}${a.loan?`−貸款 ${w(a.loan)}`:``}</p>
      ${a.carried.length?`<p class="adv-ledger-sub">這個月沒有對帳單，沿用舊餘額：${a.carried.map(e=>`${b(e.name)}沿用 ${e.month} 月`).join(`、`)}</p>`:``}
      ${z(e.balances,t)}`:``;return`
    <section class="adv-ledger-box adv-ledger-money">
      ${n}
      ${i.length?`
        <p class="adv-ledger-sub">💰 收入 <b>${w(l(o))}</b></p>
        ${o.length?f(o):``}
        <p class="adv-ledger-sub">🧾 刷卡以外的支出 <b>${w(l(s))}</b></p>
        ${s.length?f(s):``}`:``}
      ${c.length?`
        <p class="adv-ledger-sub">❓ 待確認 ${c.length} 筆（不算收入也不算支出，確認後告訴 Claude）</p>
        <ul class="adv-ledger-top">${c.map(e=>`<li><span>${d(e.tx_date)} ${b(u[e.institution]||e.institution)} ${b(e.summary.replace(/\s|\u3000/g,``))}${e.memo?`・${b(e.memo)}`:``}</span><b>${w(e.amount)}</b></li>`).join(``)}</ul>`:``}
      ${g}
      <p class="adv-ledger-sub">不含 ${r.join(`、`)}；自己帳戶互轉、繳卡費不算收支</p>
      <p class="adv-ledger-sub">${ee.join(`、`)}沒有對帳單時是估算</p>
    </section>`}function ve(e){if(e.orig_amount==null||!e.orig_currency)return``;let t=Number(e.orig_amount),n=c[e.orig_currency]?.symbol||`${e.orig_currency} `;return`${t<0?`−`:``}${n}${Math.abs(t).toLocaleString(`zh-TW`,{maximumFractionDigits:2})}`}function B(e,t){return e.bank-e.card_owed-e.own_pending-t}function ye(e,t){return t.find(t=>B(t,N(e,t.checked_on))===0)?.checked_on||null}function be(e){return e?e>0?`實際多 ${w(e)}（可能漏記入金或退款）`:`實際少 ${w(-e)}（可能漏記支出）`:`✅ 對得上`}var V=e=>e.kind===`expense`&&e.amount>=3e3;function H(e){let[t,n]=e.split(`-`).map(Number);return new Date(t,n,0).getDate()}function U(e){let t=Math.abs(e),n=t>=1e4?`${(t/1e4).toFixed(t>=1e5?0:1).replace(/\.0$/,``)}萬`:t.toLocaleString(`zh-TW`);return`${e<0?`−`:``}${n}`}function W(t){return t.category?e(t.category):null}function xe(e){return e.kind===`deposit`?`💰`:e.kind===`adjust`?`⚖️`:W(e)?.emoji||`📦`}function G(e){return e.note?e.note:e.kind===`deposit`?`${e.paid_by||``} 入金`:e.kind===`adjust`?`對帳調整`:W(e)?.label||`支出`}function K(e){let t=le(e);return`${t>0?`+`:``}${w(t)}`}function Se(e,t,n,r,i,a,o,s){let c=document.getElementById(`adv-section-ledger`);if(!c)return;let{month:l,view:u}=o,d=new Map(t.map(e=>[e.id,e])),f=new Map(n.map(e=>[e.slug,e])),p=e.filter(e=>e.spent_on.startsWith(l)),m=e.filter(e=>e.kind===`expense`&&e.method===`card`&&!e.checked),h=l>S(),g=(e,t,n,r)=>`<button type="button" class="adv-ledger-view ${u===e?`is-active`:``}" data-ledger-view="${e}" aria-pressed="${u===e}">
      <span class="adv-ledger-view__emoji" aria-hidden="true">${t}</span>${n}${r?`<span class="adv-ledger-view__count" aria-label="${r} 筆待核對">${r}</span>`:``}</button>`,_=()=>Re.trim()?He(e,Re,d,f):(l===S()?Ze(e):``)+(h?``:Ke(e,l))+Ne(p,d,f),v=u===`check`?ot(m,p.filter(e=>e.kind===`expense`&&e.method===`card`&&e.checked),e)+rt(e,r):u===`review`?yt(e,i,a,l,d,f):u===`calendar`?Ie(p,l,t,d,f):q&&p.length?De(p):`${Be()}<div data-ledger-results>${_()}</div>`;c.innerHTML=`
    <div class="adv-ledger-views" role="group" aria-label="切換公帳畫面">
      ${g(`list`,`📒`,`流水`)}
      ${g(`calendar`,`📅`,`月曆`)}
      ${g(`check`,`✅`,`核對`,m.length)}
      ${g(`review`,`📊`,`回顧`)}
    </div>
    <div class="adv-ledger-month">
      <button type="button" class="adv-ledger-month__nav" data-ledger-month="-1" aria-label="上個月">‹</button>
      <span class="adv-ledger-month__label">${E(l)}</span>
      <button type="button" class="adv-ledger-month__nav" data-ledger-month="1" aria-label="下個月">›</button>
      ${l===S()?``:`<button type="button" class="adv-card-btn adv-ledger-month__today" data-ledger-month="0">回本月</button>`}
    </div>
    <div class="adv-ach-stats adv-ledger-stats">
      <div class="adv-ach-stat"><b>${w(A(j(e,l)))}</b><span>本月花費</span></div>
      <div class="adv-ach-stat"><b>${w(A(p.filter(e=>e.kind===`deposit`)))}</b><span>本月入金</span></div>
      <div class="adv-ach-stat"><b>${w(P(e,l))}</b><span>公帳餘額</span></div>
    </div>
    ${v}
  `,bt(c);let ee=new Map(e.map(e=>[e.id,e]));c.onclick=t=>{let n=t.target,r=n.closest(`[data-ledger-month]`);if(r){let e=Number(r.dataset.ledgerMonth);q=!1,s.onStateChange({view:u,month:e?T(l,e):S()});return}let i=n.closest(`[data-ledger-view]`);if(i){q=!1,s.onStateChange({month:l,view:i.dataset.ledgerView});return}let a=n.closest(`[data-ledger-pick]`);if(a){q=a.dataset.ledgerPick===`on`,s.onStateChange({month:l,view:u});return}let o=n.closest(`[data-ledger-fold]`);if(o){let e=o.dataset.ledgerFold||``;o.parentElement.open?ke.delete(e):ke.add(e);return}let m=n.closest(`[data-ledger-day]`);if(m){Pe=m.dataset.ledgerDay||null,s.onStateChange({month:l,view:u});return}let h=n.closest(`[data-ledger-add-day]`);if(h){s.onAdd({spent_on:h.dataset.ledgerAddDay});return}let g=n.closest(`[data-ledger-id]`);if(g){let e=ee.get(Number(g.dataset.ledgerId));e&&s.onEdit(e);return}let _=n.closest(`[data-ledger-check]`);if(_){let e=[..._.closest(`.adv-ledger-checklist`)?.querySelectorAll(`input[value]:checked`)||[]].map(e=>Number(e.value));if(!e.length)return;_.dataset.ledgerCheck===`delete`?s.onDeleteMany(e):s.onSetChecked(e,_.dataset.ledgerCheck===`on`);return}let v=n.closest(`[data-ledger-goto]`);if(v){let e=v.getAttribute(`data-ledger-goto`);e&&e!==l&&s.onStateChange({view:u,month:e});return}let te=n.closest(`[data-ledger-trend-cat]`);if(te){J=te.dataset.ledgerTrendCat||``;let t=c.querySelector(`[data-ledger-trend]`);t&&(t.outerHTML=ft(e,l,lt(e,l)));return}let ne=n.closest(`[data-ledger-csv]`);if(ne){let t=ne.dataset.ledgerCsv===`all`;_t(t?e:p,t?`公帳-全部-${x().replace(/-/g,``)}.csv`:`公帳-${l}.csv`,d,f);return}if(n.closest(`[data-ledger-history]`)){s.onOpenHistory();return}if(n.closest(`[data-ledger-pdf]`)){xt(c,l);return}let y=tt(c,e);if(n.closest(`[data-bank-save]`)&&y){s.onSaveBalance({checked_on:y.date,bank:y.bank,card_owed:y.card,note:null});return}if(n.closest(`[data-bank-adjust]`)&&y?.diff){s.onAdd({kind:`adjust`,amount:y.diff,spent_on:y.date,note:`對銀行餘額的差額`});return}let re=n.closest(`[data-bank-del]`);if(re){s.onDeleteBalance(Number(re.dataset.bankDel));return}n.closest(`[data-ledger-copy]`)&&Ct(e,l,d,f)},c.oninput=t=>{let n=t.target.closest(`[data-ledger-search]`);if(n){Re=n.value;let e=c.querySelector(`[data-ledger-results]`);e&&(e.innerHTML=_());return}if(!t.target.closest(`[data-ledger-bank]`))return;let r=tt(c,e),i=c.querySelector(`[data-bank-result]`);i&&(i.innerHTML=r?nt(r):`填好銀行餘額就會算差額`),c.querySelector(`[data-bank-save]`)?.toggleAttribute(`disabled`,!r);let a=c.querySelector(`[data-bank-adjust]`);a&&(a.hidden=!r?.diff)},c.onchange=e=>{let t=e.target,n=t.closest(`.adv-ledger-checklist`);if(!n)return;t.dataset.ledgerAll!==void 0&&n.querySelectorAll(`input[value]`).forEach(e=>e.checked=t.checked);let r=[...n.querySelectorAll(`input[value]:checked`)].map(e=>ee.get(Number(e.value))),i=r.reduce((e,t)=>e+(t?.amount||0),0),a=n.querySelector(`.adv-ledger-checklist__status`);a&&(a.textContent=r.length?`已選 ${r.length} 筆，合計 ${w(i)}`:a.dataset.hint||``),n.querySelector(`[data-ledger-check]`)?.toggleAttribute(`disabled`,!r.length)}}function Ce(e,t,n){let r=[];e.kind===`expense`&&(e.orig_currency&&r.push(`🌏 ${ve(e)}`),e.note&&r.push(b(W(e)?.label)),e.paid_by&&r.push(`${b(e.paid_by)}${e.method===`card`?`刷卡`:e.method===`own`?`自己付`:`轉帳`}`));let i=e.place_id==null?void 0:t.get(e.place_id);i&&r.push(`📍 ${b(i.name)}`);let a=e.trip_slug?n.get(e.trip_slug):void 0;return a&&r.push(`✈️ ${b(a.title)}`),e.is_drink&&r.push(`🧋 寶寶的飲料`),V(e)&&r.push(`🔺 大額`),e.kind===`expense`&&e.checked&&r.push(e.method===`own`?`✓ 已轉回`:`✓ 已核對`),r}function we(e,t,n){let r=Ce(e,t,n),i=e.kind===`expense`?e.amount<0:e.amount>0;return`
    <button type="button" class="adv-ledger-row ${V(e)?`adv-ledger-row--big`:``}" data-ledger-id="${e.id}" style="--cat-color:${W(e)?.color||`var(--adv-yellow)`}">
      <span class="adv-ledger-row__icon" aria-hidden="true">${xe(e)}</span>
      <span class="adv-ledger-row__main">
        <span class="adv-ledger-row__title">${b(G(e))}</span>
        ${r.length?`<span class="adv-ledger-row__meta">${r.join(` · `)}</span>`:``}
      </span>
      <span class="adv-ledger-row__amt ${i?`adv-ledger-row__amt--in`:``}">${K(e)}</span>
    </button>
  `}var Te=`<button type="button" class="adv-ledger-link" data-ledger-history>🕘 改帳紀錄（誰改了什麼、復原刪掉的帳）</button>`,q=!1;function Ee(){q=!1}function De(e){return`
    <div class="adv-ledger-pickhead">
      <span>勾選要刪除的帳，刪掉的可從改帳紀錄復原</span>
      <button type="button" class="adv-card-btn" data-ledger-pick="off">取消</button>
    </div>
    ${it([...e].sort((e,t)=>t.spent_on.localeCompare(e.spent_on)||t.id-e.id),`delete`,`🗑️ 刪除`,`勾選要刪除的幾筆`)}
  `}var Oe=7,ke=new Set,Ae=6;function je(t,n,r,i){let a=e=>we(e,r,i);if(n.length<Ae+3)return n.map(a).join(``);let o=new Map;n.filter(e=>e.kind===`expense`).forEach(e=>o.set(e.category||``,(o.get(e.category||``)||0)+e.amount));let s=[...o.entries()].sort((e,t)=>t[1]-e[1]).map(([t,n])=>{let r=t?e(t):null;return`<span>${r?.emoji||`📦`} ${b(r?.label||`其他`)} ${w(n)}</span>`}).join(``),c=[...n].sort((e,t)=>Math.abs(t.amount)-Math.abs(e.amount)||t.id-e.id),l=`more:${t}`;return`
    ${s?`<p class="adv-ledger-busy__cats">${s}</p>`:``}
    ${c.slice(0,Ae).map(a).join(``)}
    <details class="adv-ledger-busy__more" ${ke.has(l)?`open`:``}>
      <summary data-ledger-fold="${l}">其餘 ${n.length-Ae} 筆</summary>
      ${c.slice(Ae).map(a).join(``)}
    </details>
  `}function Me(e,t,n,r={}){let{withYear:i=!1,folding:a=!1}=r,o=new Map;return[...e].sort((e,t)=>t.spent_on.localeCompare(e.spent_on)||t.id-e.id).forEach(e=>o.set(e.spent_on,[...o.get(e.spent_on)||[],e])),[...o.entries()].map(([e,r],o)=>{let s=A(r.filter(e=>e.kind===`expense`)),c=a?je(e,r,t,n):r.map(e=>we(e,t,n)).join(``);return a&&o>=Oe?`
        <details class="adv-ledger-day adv-ledger-day--folded" ${ke.has(e)?`open`:``}>
          <summary class="adv-ledger-day__head" data-ledger-fold="${e}"><span>${D(e,i)}・${r.length} 筆</span>${s?`<span>小計 ${w(s)}</span>`:``}</summary>
          ${c}
        </details>
      `:`
      <div class="adv-ledger-day">
        <div class="adv-ledger-day__head"><span>${D(e,i)}</span>${s?`<span>小計 ${w(s)}</span>`:``}</div>
        ${c}
      </div>
    `}).join(``)}function Ne(e,t,n){return e.length?Me(e,t,n,{folding:!0})+`<button type="button" class="adv-ledger-link" data-ledger-pick="on">☑️ 一次選幾筆刪除</button><button type="button" class="adv-ledger-link" data-ledger-history>🕘 改帳紀錄（誰改了什麼、復原刪掉的帳）</button>`:`<p class="adv-empty">這個月還沒有記帳，按「＋ 記一筆」開始</p>${Te}`}var Pe=null;function Fe(e,t,n,r){let i=new Map;return t.filter(t=>t.visit_date?.slice(0,10)===e).forEach(e=>i.set(e.id,e)),n.forEach(e=>{let t=e.place_id==null?void 0:r.get(e.place_id);t&&i.set(t.id,t)}),[...i.values()]}function Ie(e,t,n,r,i){let a=x(),o=Pe?.startsWith(t)?Pe:a.startsWith(t)?a:null,[s,c]=t.split(`-`).map(Number),l=new Date(s,c-1,1).getDay(),u=H(t),d=new Map;e.forEach(e=>d.set(e.spent_on,[...d.get(e.spent_on)||[],e]));let f=e=>A((d.get(e)||[]).filter(e=>e.kind===`expense`)),p=Array.from({length:u},(e,n)=>`${t}-${C(n+1)}`),m=p.filter(e=>f(e)>0).length,h=A(e.filter(e=>e.kind===`expense`)),g=m?h/m*2:0,_=p.map((e,t)=>{let i=d.get(e)||[],s=f(e),c=Fe(e,n,i,r).length,l=i.some(e=>e.trip_slug);return`
      <button type="button" class="${[`adv-ledger-cal__cell`,e===o?`is-active`:``,e===a?`is-today`:``].filter(Boolean).join(` `)}" data-ledger-day="${e}" aria-pressed="${e===o}" aria-label="${D(e)}${s?` 花 ${w(s)}`:``}${c?`，去了 ${c} 個地方`:``}">
        <span class="adv-ledger-cal__num">${t+1}</span>
        <span class="adv-ledger-cal__amt">${s?U(s):``}</span>
        <span class="adv-ledger-cal__mark" aria-hidden="true">${l?`✈️`:``}${c?`📍`:``}</span>
        ${s>0&&g>0?`<span class="adv-ledger-cal__bar" style="--heat:${Math.min(1,Math.max(.15,s/g)).toFixed(2)}" aria-hidden="true"></span>`:``}
      </button>
    `}).join(``);return`
    <div class="adv-ledger-cal">
      <div class="adv-ledger-cal__main">
      <div class="adv-ledger-cal__grid">
        ${[...se].map(e=>`<span class="adv-ledger-cal__wd">${e}</span>`).join(``)}
        ${`<span></span>`.repeat(l)}
        ${_}
      </div>
      <p class="adv-ledger-cal__legend">
        ${m?`${m} 天有花錢，平均一天 ${w(Math.round(h/m))}・色條滿格＝平均的兩倍以上・`:``}📍 去了哪・✈️ 旅行中
      </p>
      </div>
      ${o?Le(o,d.get(o)||[],n,r,i):``}
    </div>
  `}function Le(e,t,n,r,i){let a=Fe(e,n,t,r),o=A(t.filter(e=>e.kind===`expense`)),s=t.length?je(e,[...t].sort((e,t)=>t.id-e.id),r,i):`<p class="adv-empty">這天沒有記帳</p>`;return`
    <div class="adv-ledger-day adv-ledger-cal__day">
      <div class="adv-ledger-day__head"><span>${D(e)}・${t.length} 筆</span>${o?`<span>小計 ${w(o)}</span>`:``}</div>
      ${a.length?`<p class="adv-ledger-cal__places">${a.map(e=>`<span>${e.status===`done`?`📍`:`🗓️`} ${b(e.name)}</span>`).join(``)}</p>`:``}
      ${s}
      <button type="button" class="adv-card-btn" data-ledger-add-day="${e}">＋ 記這天的帳</button>
    </div>
  `}var Re=``,ze=200;function Be(){return`
    <div class="adv-ledger-search">
      <input type="search" class="adv-search-input" data-ledger-search value="${b(Re)}"
        placeholder="🔍 搜尋所有月份：備註、金額、地點、分類" aria-label="搜尋公帳" autocomplete="off" enterkeyhint="search" />
    </div>`}function Ve(e,t,n,r){let i=e.place_id==null?void 0:n.get(e.place_id),a=e.trip_slug?r.get(e.trip_slug):void 0,o=[G(e),e.note,W(e)?.label,i?.name,a?.title,e.paid_by,wt[e.kind],e.method?_[e.method]:``,e.orig_currency].filter(Boolean).join(` `).toLowerCase();return t.every(t=>{if(o.includes(t))return!0;let n=t.replace(/[$,，＄]/g,``);if(!/^\d+(\.\d+)?$/.test(n))return!1;let r=Number(n);return Math.abs(e.amount)===r||e.orig_amount!=null&&Math.abs(Number(e.orig_amount))===r})}function He(e,t,n,r){let i=t.trim().toLowerCase().split(/\s+/),a=e.filter(e=>Ve(e,i,n,r));if(!a.length)return`<p class="adv-empty">所有月份都找不到符合的帳</p>`;let o=[...a].sort((e,t)=>t.spent_on.localeCompare(e.spent_on)||t.id-e.id).slice(0,ze),s=A(a.filter(e=>e.kind===`expense`));return`
    <p class="adv-ledger-sub">找到 ${a.length} 筆${s?`・支出合計 <b>${w(s)}</b>`:``}${a.length>ze?`・只列最近 ${ze} 筆，多打幾個字縮小範圍`:``}</p>
    ${Me(o,n,r,{withYear:!0})}`}function Ue(e,t){return g(e,t,Object.entries(o).map(([e,t])=>({key:e,budget:t.budget}))).map(e=>({...e,cfg:o[e.key]}))}function We(e,t){let r=n();return r?{budget:r,spent:A(j(e,t))}:null}var Ge=(e,t)=>i(e,t,w);function Ke(e,t){let n=We(e,t),r=Ue(e,t).filter(e=>e.spent>=e.budget*m),i=[...n&&n.spent>=n.budget*.9?[`<span>🎯 這個月總共 ${Ge(n.spent,n.budget)}</span>`]:[],...r.map(e=>`<span>${b(e.cfg.emoji)} ${b(e.cfg.label)} ${Ge(e.spent,e.budget)}</span>`)];return i.length?`<div class="adv-ledger-remind adv-ledger-remind--budget">${i.join(``)}</div>`:``}var qe=`<svg viewBox="0 0 24 32" aria-hidden="true"><path class="adv-drink-cup__straw" d="M14 9 16 2h4" /><path class="adv-drink-cup__body" d="M4 9h16l-2 20a2 2 0 0 1-2 1.8H8A2 2 0 0 1 6 29Z" /><path class="adv-drink-cup__lid" d="M2.5 9h19" /></svg>`;function Je(e){let t=Math.max(2,e);return`<span class="adv-drink-cups" role="img" aria-label="本週喝了 ${e} 次，上限 2 次">${Array.from({length:t},(t,n)=>`<span class="adv-drink-cup ${n>=e?`is-empty`:n>=2?`is-over`:`is-full`}">${qe}</span>`).join(``)}</span>`}function Ye(e,t){let n=ne(e,t);return n==null?``:n?`🌱 已經 <b>${n}</b> 天沒喝`:`今天喝過`}function Xe(e){let t=x(),n=a(e,t,1)[0].count,r=Ye(e,t);return`
    <div class="adv-drink-row">
      ${Je(n)}
      <span class="adv-drink-row__text">
        <span class="adv-drink-row__count">🧋 本週 <b>${n}</b>／2</span>
        ${r?`<span class="adv-drink-row__free">${r}</span>`:``}
      </span>
    </div>`}function Ze(e){return`<div class="adv-drink-strip">${Xe(e)}</div>`}var Qe=8;function $e(e,t){let n=a(e,x(),Qe),r=Math.max(3,...n.map(e=>e.count)),i=X-Z-dt,o=e=>Z+(1-e/r)*i,s=Z+i,c=Y/n.length,l=Math.min(28,c*.62),u=n.map((e,t)=>{let r=c*t+(c-l)/2,i=e.count>2,a=`${Number(e.start.slice(5,7))}/${Number(e.start.slice(8))}`;return`
      <g class="adv-drink-chart__col ${i?`is-over`:``} ${t===n.length-1?`is-current`:``}">
        <title>${a} 那週：${e.count} 次</title>
        ${e.count?`<rect class="adv-drink-chart__bar" x="${r}" y="${o(e.count)}" width="${l}" height="${s-o(e.count)}" rx="4" />`:``}
        <text x="${r+l/2}" y="${o(e.count)-4}" text-anchor="middle">${e.count}</text>
        <text class="adv-trend__month" x="${r+l/2}" y="${X-4}" text-anchor="middle">${a}</text>
      </g>`}).join(``),d=n.filter(e=>e.count<=2).length,f=j(e,t).filter(re);return`
    <section class="adv-ledger-box adv-drink-box">
      <h4 class="adv-ledger-box__title">🧋 寶寶的飲料</h4>
      ${Xe(e)}
      <svg class="adv-trend adv-drink-chart" viewBox="0 0 ${Y} ${X}" role="img" aria-label="最近 ${n.length} 週每週喝飲料次數長條圖，上限 2 次">
        <line class="adv-trend__axis" x1="0" x2="${Y}" y1="${s}" y2="${s}" />
        <line class="adv-drink-chart__limit" x1="0" x2="${Y}" y1="${o(2)}" y2="${o(2)}" />
        ${u}
      </svg>
      <p class="adv-ledger-sub">最近 ${n.length} 週守住 <b>${d}</b> 週・虛線是一週 2 次</p>
      <p class="adv-ledger-sub">${E(t)}喝了 <b>${f.length}</b> 次・花 <b>${w(A(f))}</b></p>
    </section>`}function et(e,t,n){let r=We(e,t),i=Ue(e,t);if(!r&&!i.length)return`<section class="adv-ledger-box"><h4 class="adv-ledger-box__title">🎯 預算</h4><p class="adv-ledger-sub">還沒設定。到「⚙️ 分類」幫分類設每月上限，這裡就會出現進度條。</p></section>`;let a=t===S(),o=H(t),s=new Date().getDate(),c=a?s/o*100:0,l=(e,t,n,r)=>{let i=n>r,o=r-n,s=d(n,r,x());return`
      <div class="adv-ledger-bar ${i?`adv-ledger-bar--over`:``}" style="--cat-color:${t}">
        <span class="adv-ledger-bar__label">${e}</span>
        <span class="adv-ledger-bar__track">
          <span class="adv-ledger-bar__fill" style="width:${Math.min(100,Math.max(0,n/r*100))}%"></span>
          ${c?`<span class="adv-ledger-bar__pace" style="left:${c}%" title="照天數到今天該用到這裡"></span>`:``}
        </span>
        <span class="adv-ledger-bar__amt">${w(n)}<small>／${w(r)}</small></span>
        <span class="adv-ledger-bar__note">${i?`超過 ${w(-o)}`:a?`還能花 ${w(o)}，剩 ${s.daysLeft} 天每天約 ${w(s.perDay)}`:`剩 ${w(o)}`}</span>
      </div>`},u=r&&n?`<p class="adv-ledger-sub">🔮 照目前速度月底約 ${w(n.total)}，${n.total>r.budget?`會超過 ${w(n.total-r.budget)}`:`還會剩 ${w(r.budget-n.total)}`}</p>`:``,f=i.reduce((e,t)=>e+t.spent,0),p=i.reduce((e,t)=>e+t.budget,0);return`
    <section class="adv-ledger-box">
      <h4 class="adv-ledger-box__title">🎯 預算</h4>
      ${r?`<div class="adv-ledger-bars">${l(`🎯 總預算`,`var(--adv-coral)`,r.spent,r.budget)}</div>${u}`:``}
      ${i.length?`
        <div class="adv-ledger-bars">${i.map(e=>l(`${b(e.cfg.emoji)} ${b(e.cfg.label)}`,e.cfg.color,e.spent,e.budget)).join(``)}</div>
        <p class="adv-ledger-sub">有設預算的分類合計 ${w(f)}／${w(p)}</p>`:``}
      ${c?`<p class="adv-ledger-sub">直線是照天數到今天該用到的位置</p>`:``}
    </section>`}function tt(e,t){let n=e.querySelector(`[data-ledger-bank]`);if(!n)return null;let r=e=>n.querySelector(e)?.value.trim()||``,i=r(`[data-bank-date]`),a=r(`[data-bank-bank]`);if(!i||!a)return null;let o=Math.round($(a)),s=Math.round($(r(`[data-bank-card]`))),c=N(t,i);return{date:i,bank:o,card:s,book:c,diff:B({bank:o,card_owed:s,own_pending:0},c)}}function nt(e){let t=e.bank-e.card;return`
    銀行 ${w(e.bank)} − 卡費未繳 ${w(e.card)} ＝ <b>${w(t)}</b>
    <br>帳上算到 ${D(e.date)} 是 <b>${w(e.book)}</b>・<b class="${e.diff?`adv-ledger-warn`:``}">${be(e.diff)}</b>`}function rt(e,t){let n=t.slice(0,6).map(t=>{let n=B(t,N(e,t.checked_on)),r=B(t,t.book_balance);return`
      <li>
        <span>${D(t.checked_on)} 銀行 ${w(t.bank)}${t.created_by?` <small>${b(t.created_by)}</small>`:``}
          <br><small class="${n?`adv-ledger-warn`:``}">現在${be(n)}${r===n?``:`（記錄時${r?`差 ${w(r)}`:`對得上`}，之後這天以前的帳有變動）`}</small></span>
        <button type="button" class="adv-lcat-btn" data-bank-del="${t.id}" aria-label="刪除這個核對點">✕</button>
      </li>`}).join(``);return`
    <div class="adv-ledger-gap"></div>
    <div class="adv-ledger-subhead">🏦 對銀行餘額</div>
    <p class="adv-modal-hint adv-ledger-hint">打開網銀看公帳帳戶餘額，再看信用卡 App 還沒繳的金額（含未出帳）。對得上就記一個核對點；之後有人改了那天以前的帳，這裡會提醒。</p>
    <div class="adv-ledger-bank" data-ledger-bank>
      <label>日期<input type="date" data-bank-date value="${x()}" max="${x()}" /></label>
      <label>銀行帳戶餘額<input type="text" inputmode="numeric" data-bank-bank placeholder="例如 23450" autocomplete="off" /></label>
      <label>信用卡還沒繳<input type="text" inputmode="numeric" data-bank-card placeholder="0" autocomplete="off" /></label>
      <p class="adv-ledger-sub adv-ledger-bank__result" data-bank-result>填好銀行餘額就會算差額</p>
      <div class="adv-ledger-actions">
        <button type="button" class="adv-card-btn adv-card-btn--primary" data-bank-save disabled>📌 記下核對點</button>
        <button type="button" class="adv-card-btn" data-bank-adjust hidden>⚖️ 差額記成調整</button>
      </div>
    </div>
    ${n?`<div class="adv-ledger-subhead">之前的核對點</div><ul class="adv-ledger-bank__past">${n}</ul>`:``}
  `}function it(e,t,n=t===`on`?`✓ 標記已核對`:`取消核對`,r=`勾選對得上的那幾筆`){return`
    <div class="adv-ledger-checklist">
      <label class="adv-ledger-check adv-ledger-check--all"><input type="checkbox" data-ledger-all /> 全選</label>
      ${e.map(e=>`
        <label class="adv-ledger-check">
          <input type="checkbox" value="${e.id}" />
          <span class="adv-ledger-check__date">${D(e.spent_on)}</span>
          <span class="adv-ledger-check__title">${xe(e)} ${b(G(e))}${e.paid_by?` <small>${b(e.paid_by)}</small>`:``}${e.orig_currency?` <small>🌏 ${ve(e)}（台幣是估的，照帳單改）</small>`:``}</span>
          <span class="adv-ledger-check__amt">${K(e)}</span>
        </label>`).join(``)}
      <div class="adv-ledger-checklist__bar">
        <span class="adv-ledger-checklist__status" data-hint="${r}">${r}</span>
        <button type="button" class="adv-card-btn ${t===`on`?`adv-card-btn--primary`:t===`delete`?`adv-card-btn--danger`:``}" data-ledger-check="${t}" disabled>${n}</button>
      </div>
    </div>
  `}function at(e){let t=new Map;e.forEach(e=>{let n=O(e.spent_on);t.set(n,[...t.get(n)||[],e])});let n=x();return[...t.entries()].map(([e,t])=>{let[r,i,a]=e.split(`-`).map(Number),o=r===Number(n.slice(0,4))?``:`${r}/`;return`
      <div class="adv-ledger-sub adv-ledger-period"><span>${e<n?`📄 ${o}${i}/${a} 結帳的帳單（${k(e)}）`:`🕒 未出帳（${k(e)}，${i}/${a} 結帳）`}</span><span>${t.length} 筆・<b>${w(A(t))}</b></span></div>
      ${it(t,`on`)}`}).join(``)}function ot(e,t,n){let r=(e,t)=>e.spent_on.localeCompare(t.spent_on)||e.id-t.id;return`
    <div class="adv-ledger-subhead">🤝 誰出了多少（到今天）</div>
    ${F(n,x(),``)}
    <div class="adv-ledger-gap"></div>
    <div class="adv-ledger-subhead">💳 對信用卡帳單</div>
    <p class="adv-modal-hint adv-ledger-hint">打開信用卡帳單逐筆對：對得上就勾起來。帳單上有、這裡沒有的就是漏記，按「＋ 記一筆」補上；金額不同就點流水那筆改掉。依每月 6 號結帳分期，結帳日前一兩天刷的可能入帳在下一期。</p>
    ${e.length?`<div class="adv-ledger-subhead">待核對 ${e.length} 筆・合計 ${w(A(e))}</div>${at([...e].sort(r))}`:`<p class="adv-empty">🎉 刷卡紀錄都核對過了</p>`}
    ${t.length?`
      <details class="adv-ledger-done">
        <summary>本月已核對 ${t.length} 筆</summary>
        ${it([...t].sort(r),`off`)}
      </details>`:``}
  `}function st(e,t,n,r){let i=j(e,t),a=j(e,T(t,-1)),s=[...new Set([...Object.keys(o),...i.map(e=>e.category).filter(e=>!!e)])].map(e=>{let t=i.filter(t=>t.category===e);return{key:e,amount:A(t),count:t.length,lastAmount:A(a.filter(t=>t.category===e))}}).filter(e=>e.amount!==0||e.count>0).sort((e,t)=>t.amount-e.amount),c=(e,t)=>{let n=new Map;return e.forEach(e=>{let r=t(e);r!=null&&n.set(r,[...n.get(r)||[],e])}),[...n.entries()]};return{total:A(i),lastTotal:A(a),count:i.length,days:new Set(i.map(e=>e.spent_on)).size,categories:s,top:[...i].sort((e,t)=>t.amount-e.amount).slice(0,5),places:c(i,e=>e.place_id).map(([e,t])=>({name:n.get(e)?.name||`已刪除的地點`,amount:A(t),count:t.length})).sort((e,t)=>t.amount-e.amount).slice(0,8),trips:c(i,e=>e.trip_slug).map(([e,t])=>({title:r.get(e)?.title||e,amount:A(t)})).sort((e,t)=>t.amount-e.amount),selfPaid:A(i.filter(M)),special:A(i.filter(e=>e.is_special)),deposited:A(e.filter(e=>e.kind===`deposit`&&e.spent_on.startsWith(t))),balance:P(e,t)}}function ct(e,t){if(!t)return`上個月沒有紀錄`;let n=e-t;if(!n)return`跟上個月一樣`;let r=Math.round(Math.abs(n)/t*100);return`比上個月${n>0?`多`:`少`} ${w(Math.abs(n))}（${r}%）`}function lt(e,t){if(t!==S())return null;let n=new Date().getDate(),r=H(t),i=j(e,t),a=[1,2,3].map(e=>T(t,-e)).map(t=>({m:t,list:j(e,t)})).filter(e=>e.list.length),o=n/r,s=e=>{let t=t=>A(t.filter(t=>!V(t)&&e(t))),r=t(i)/n,s=a.map(e=>t(e.list)/H(e.m));return s.length?o*r+(1-o)*(s.reduce((e,t)=>e+t,0)/s.length):r},c=s(()=>!0),l=r-n;return{total:Math.round(A(i)+c*l),big:A(i.filter(V)),daily:Math.round(c),remaining:l,balance:Math.round(P(e,t)-s(e=>!M(e))*l),basis:a.length?`本月和前 ${a.length} 個月的平均`:`本月到今天的速度`}}function ut(e,t){let n=e.reduce((e,t)=>t.spent_on<e?t.spent_on:e,t).slice(0,7),r=[];for(let e=t;r.length<12&&e>=n;e=T(e,-1))r.unshift(e);return r}var J=``,Y=320,X=150,Z=16,dt=18;function ft(t,n,r){let i=ut(t,n),a=i.flatMap(e=>j(t,e)),o=[...new Set(a.map(e=>e.category).filter(e=>!!e))];J&&!o.includes(J)&&(J=``);let s=i.map(e=>A(j(t,e).filter(e=>!J||e.category===J))),c=!J&&r?r.total:0,l=Math.max(1,...s,c),u=X-Z-dt,d=e=>Z+(1-Math.max(0,e)/l)*u,f=Z+u,p=Y/i.length,m=Math.min(28,p*.62),h=J?e(J).color:``,g=i.map((e,t)=>{let r=s[t],a=p*t+(p-m)/2,o=c>0&&t===i.length-1,l=d(Math.max(r,o?c:0));return`
      <g class="adv-trend__col ${e===n?`is-current`:``}" data-ledger-goto="${e}">
        <title>${E(e)}：${w(r)}${o?`（預估整月 ${w(c)}）`:``}</title>
        <rect class="adv-trend__hit" x="${p*t}" y="0" width="${p}" height="${X}" />
        ${o?`<rect class="adv-trend__est" x="${a}" y="${d(c)}" width="${m}" height="${f-d(c)}" rx="4" />`:``}
        <rect class="adv-trend__bar" x="${a}" y="${d(r)}" width="${m}" height="${f-d(r)}" rx="4" ${h?`style="fill:${h}"`:``} />
        ${r||o?`<text x="${a+m/2}" y="${l-4}" text-anchor="middle">${U(o?c:r)}${o?`?`:``}</text>`:``}
        <text class="adv-trend__month" x="${a+m/2}" y="${X-4}" text-anchor="middle">${Number(e.slice(5))}月</text>
      </g>`}).join(``),_=i.filter(e=>e<S()).map(e=>s[i.indexOf(e)]),v=_.length?Math.round(_.reduce((e,t)=>e+t,0)/_.length):0,ee=(e,t)=>`<button type="button" class="adv-guide-season ${J===e?`is-active`:``}" data-ledger-trend-cat="${e}" aria-pressed="${J===e}">${t}</button>`;return`
    <section class="adv-ledger-box" data-ledger-trend>
      <h4 class="adv-ledger-box__title">📈 每月花費</h4>
      <div class="adv-ledger-chips adv-trend__cats">
        ${ee(``,`全部`)}
        ${o.map(t=>ee(t,`${e(t).emoji} ${b(e(t).label)}`)).join(``)}
      </div>
      <svg class="adv-trend" viewBox="0 0 ${Y} ${X}" role="img" aria-label="近 ${i.length} 個月${J?b(e(J).label):``}花費長條圖">
        <line class="adv-trend__axis" x1="0" x2="${Y}" y1="${f}" y2="${f}" />
        ${g}
      </svg>
      <p class="adv-ledger-sub">${v?`已過完的 ${_.length} 個月平均每月 <b>${w(v)}</b>`:`下個月起就看得到平均`}${c?`・虛線框是本月預估`:``}・點長條看那個月</p>
    </section>`}function pt(e,t,n){let r=ut(e,t);if(r.length<2)return``;let i=r.map(t=>P(e,t)),a=n?[...i,n.balance]:i,o=Math.min(0,...a),s=Math.max(1,...a),c=X-Z-dt,l=e=>Z+(s-e)/(s-o||1)*c,u=Y/r.length,d=e=>u*e+u/2,f=r.length-1,p=i.map((e,t)=>`${d(t)},${l(e)}`).join(` `);return`
    <section class="adv-ledger-box">
      <h4 class="adv-ledger-box__title">🐷 公帳餘額走勢</h4>
      <svg class="adv-trend" viewBox="0 0 ${Y} ${X}" role="img" aria-label="近 ${r.length} 個月月底公帳餘額折線圖">
        ${o<0?`<line class="adv-trend__target" x1="0" x2="${Y}" y1="${l(0)}" y2="${l(0)}" />`:``}
        <polyline class="adv-trend__line" points="${p}" />
        ${n?`<line class="adv-trend__line adv-trend__line--est" x1="${d(f)}" y1="${l(i[f])}" x2="${d(f)+u*.42}" y2="${l(n.balance)}" />`:``}
        ${r.map((e,n)=>`
          <g class="adv-trend__col ${e===t?`is-current`:``}" data-ledger-goto="${e}">
            <title>${E(e)}月底：${w(i[n])}</title>
            <rect class="adv-trend__hit" x="${u*n}" y="0" width="${u}" height="${X}" />
            <circle class="adv-trend__dot" cx="${d(n)}" cy="${l(i[n])}" r="${e===t?5:3.5}" />
            ${n===f||e===t?`<text x="${d(n)-7}" y="${l(i[n])-7}" text-anchor="end">${U(i[n])}</text>`:``}
            <text class="adv-trend__month" x="${d(n)}" y="${X-4}" text-anchor="middle">${Number(e.slice(5))}月</text>
          </g>`).join(``)}
      </svg>
      <p class="adv-ledger-sub">每個月底的餘額${n?`・虛線是本月底預估 ${w(n.balance)}`:``}</p>
    </section>`}function mt(e,t){return`
    <section class="adv-ledger-box">
      <h4 class="adv-ledger-box__title">🔮 這個月預估</h4>
      <p class="adv-ledger-big">${w(e.total)}</p>
      <p class="adv-ledger-sub">已花 ${w(t)}，剩 ${e.remaining} 天，每天約 ${w(e.daily)}（照${e.basis}）</p>
      ${e.big?`<p class="adv-ledger-sub">已記的大額 ${w(e.big)} 算進去了，但不拿來推每天的速度</p>`:``}
      <p class="adv-ledger-sub">月底公帳預計還有 <b>${w(e.balance)}</b>（還沒記的入金不算）</p>
      ${e.balance<0?`<p class="adv-ledger-sub adv-ledger-warn">照這個速度月底會不夠，要補錢或省一點</p>`:``}
    </section>`}var ht={expense:`支出`,deposit:`入金`,adjust:`調整`},gt={card:`公帳卡`,account:`公帳帳戶`,own:`自己付`};function Q(e,t=!1){let n=e==null?``:String(e);return t&&/^[=+\-@]/.test(n)&&(n=`'${n}`),/[",\r\n]/.test(n)?`"${n.replace(/"/g,`""`)}"`:n}function _t(t,n,r,i){if(!t.length){ae(`沒有可以下載的帳`);return}let a=[`日期`,`類型`,`分類`,`金額`,`公帳增減`,`付款方式`,`誰付`,`備註`,`地點`,`旅行`,`已核對／已轉回`,`外幣`,`原幣金額`],o=[...t].sort((e,t)=>e.spent_on.localeCompare(t.spent_on)||e.id-t.id).map(t=>[Q(t.spent_on),Q(ht[t.kind]),Q(t.category?e(t.category).label:``,!0),Q(t.amount),Q(le(t)),Q(gt[t.method]||t.method),Q(t.paid_by,!0),Q(t.note,!0),Q(t.place_id==null?``:r.get(t.place_id)?.name||`已刪除的地點`,!0),Q(t.trip_slug?i.get(t.trip_slug)?.title||t.trip_slug:``,!0),Q(t.kind===`expense`&&t.checked?`是`:``),Q(t.orig_currency),Q(t.orig_amount)].join(`,`)),s=new Blob([`﻿`+[a.join(`,`),...o].join(`\r
`)],{type:`text/csv;charset=utf-8`}),c=URL.createObjectURL(s),l=document.createElement(`a`);l.href=c,l.download=n,document.body.appendChild(l),l.click(),l.remove(),setTimeout(()=>URL.revokeObjectURL(c),1e3),ae(`已下載 ${t.length} 筆`)}function vt(t,n){let r=t.filter(e=>e.amount>0),i=r.reduce((e,t)=>e+t.amount,0);if(!i)return``;let a=(e,t)=>`${(e*Math.sin(t)).toFixed(2)} ${(-e*Math.cos(t)).toFixed(2)}`,o=0,s=r.map(t=>{let n=e(t.key),r=t.amount/i,s=o+r*Math.PI*2,c=s-o>Math.PI?1:0,l=r>=.9999?`<path d="M0 -80A80 80 0 1 1 0 80A80 80 0 1 1 0 -80ZM0 -46A46 46 0 1 0 0 46A46 46 0 1 0 0 -46Z" fill-rule="evenodd"/>`:`<path d="M${a(80,o)}A80 80 0 ${c} 1 ${a(80,s)}L${a(46,s)}A46 46 0 ${c} 0 ${a(46,o)}Z"/>`,u=(o+s)/2,d=r>=.08?`<text x="${(126/2*Math.sin(u)).toFixed(1)}" y="${(-63*Math.cos(u)).toFixed(1)}">${n.emoji}</text>`:``;o=s;let f=`<g class="adv-ledger-donut__info"><text y="-14">${n.emoji} ${b(n.label)}</text><text class="adv-ledger-donut__total" y="4">${w(t.amount)}</text><text class="adv-ledger-donut__sub" y="21">${Math.round(r*100)}%</text></g>`;return`<g class="adv-ledger-donut__slice" tabindex="0" style="--cat-color:${n.color}"><title>${b(n.label)} ${Math.round(r*100)}%・${w(t.amount)}</title>${l}${d}${f}</g>`}).join(``);return`
    <svg class="adv-ledger-donut" viewBox="-86 -86 172 172" role="img" aria-label="各分類佔比">
      <g class="adv-ledger-donut__center">
        <text class="adv-ledger-donut__total" y="-2">${w(n)}</text>
        <text class="adv-ledger-donut__sub" y="16">本月花費</text>
      </g>
      ${s}
    </svg>`}function yt(t,n,r,i,a,o){let s=st(t,i,a,o),c=lt(t,i),l=t.length?$e(t,i)+ft(t,i,c)+pt(t,i,c):``,u=ge(t,n,i)+_e(r,i);if(!s.count&&!s.deposited){let e=u+l;return`<p class="adv-empty">這個月還沒有公帳紀錄，回顧會在記帳後出現</p>${e?`<div class="adv-ledger-review">${e}</div>${St(!1)}`:``}`}let d=Math.max(1,...s.categories.map(e=>e.amount)),f=j(t,i).filter(V),p=[...s.categories].sort((e,t)=>t.count-e.count)[0],m=(e,t)=>`<section class="adv-ledger-box"><h4 class="adv-ledger-box__title">${e}</h4>${t}</section>`,h=[m(`🧾 這個月`,`
      <p class="adv-ledger-big">${w(s.total)}</p>
      <p class="adv-ledger-sub">${ct(s.total,s.lastTotal)}・${s.count} 筆・${s.days} 天有花錢</p>
      ${p&&p.count>1?`<p class="adv-ledger-sub">最常記的是 ${b(e(p.key).emoji)} ${b(e(p.key).label)} ×${p.count}</p>`:``}
    `)];c&&s.count&&h.push(mt(c,s.total)),h.push(et(t,i,c));let g=h.length;if(s.categories.length){g++;let t=vt(s.categories,s.total);h.push(m(`🍰 花在哪裡`,`${t}<div class="adv-ledger-bars">${s.categories.map(t=>{let n=e(t.key),r=s.total?Math.round(t.amount/s.total*100):0,i=t.amount-t.lastAmount;return`
        <div class="adv-ledger-bar" style="--cat-color:${n.color}">
          <span class="adv-ledger-bar__label">${b(n.emoji)} ${b(n.label)}</span>
          <span class="adv-ledger-bar__track"><span class="adv-ledger-bar__fill" style="width:${Math.max(0,t.amount/d*100)}%"></span></span>
          <span class="adv-ledger-bar__amt">${w(t.amount)}<small>${r>0?`${r}%`:`退款`}${t.lastAmount&&i?`・${i>0?`+`:`−`}${w(Math.abs(i))}`:``}</small></span>
        </div>`}).join(``)}</div>`))}return s.top.length&&h.push(m(`🏅 最大的幾筆`,`${f.length?`<p class="adv-ledger-sub adv-ledger-sub--top">🔺 大額（${w(y)} 以上）${f.length} 筆・共 <b>${w(A(f))}</b>，佔本月 ${s.total>0?Math.round(A(f)/s.total*100):0}%</p>`:``}<ol class="adv-ledger-top">${s.top.map(e=>`<li><span>${D(e.spent_on)} ${xe(e)} ${b(G(e))}${V(e)?` 🔺`:``}</span><b>${w(e.amount)}</b></li>`).join(``)}</ol>`)),s.places.length&&h.push(m(`📍 去了哪些地方`,`<ul class="adv-ledger-top">${s.places.map(e=>`<li><span>${b(e.name)}${e.count>1?` ×${e.count}`:``}</span><b>${w(e.amount)}</b></li>`).join(``)}</ul>`)),s.trips.length&&h.push(m(`✈️ 旅行`,`<ul class="adv-ledger-top">${s.trips.map(e=>`<li><span>${b(e.title)}</span><b>${w(e.amount)}</b></li>`).join(``)}</ul>`)),u&&h.push(u),h.push(m(`🤝 誰出了多少`,F(t,`${i}-31`,`累計到${E(i)}底：`))),h.push(m(`🐷 公帳`,`
    <p class="adv-ledger-sub">入金 ${w(s.deposited)} − 公帳付的花費 ${w(s.total-s.selfPaid)} ＝ 本月結餘 <b>${w(s.deposited-s.total+s.selfPaid)}</b>${s.selfPaid?`（另外自己付 ${w(s.selfPaid)}，不從公帳出）`:``}</p>
    <p class="adv-ledger-sub">到月底公帳還有 <b>${w(s.balance)}</b></p>
  `)),h.splice(g,0,l),`
    <div class="adv-ledger-review">${h.join(``)}</div>
    ${St(!0)}
  `}function bt(e){let t=e.querySelector(`.adv-ledger-review`);if(!t||!window.matchMedia(`(min-width: 900px)`).matches)return;let n=[...t.children],r=[0,1].map(()=>{let e=document.createElement(`div`);return e.className=`adv-ledger-review__col`,e});t.append(...r);for(let e of n){let[t,n]=r;(t.offsetHeight<=n.offsetHeight?t:n).appendChild(e)}}function xt(e,t){let n=e.querySelector(`.adv-ledger-review`);if(!n)return;document.getElementById(`adv-ledger-print`)?.remove();let r=document.createElement(`div`);r.id=`adv-ledger-print`,r.innerHTML=`
    <h1 class="adv-ledger-print__title">💰 ${E(t)}公帳回顧</h1>
    <p class="adv-ledger-sub">${x()} 印出</p>`,r.appendChild(n.cloneNode(!0)),document.body.appendChild(r),document.documentElement.classList.add(`adv-printing`);let i=()=>{r.remove(),document.documentElement.classList.remove(`adv-printing`),window.removeEventListener(`afterprint`,i)};window.addEventListener(`afterprint`,i),window.print()}function St(e){return`
    <div class="adv-ledger-actions">
      ${e?`<button type="button" class="adv-card-btn" data-ledger-copy>📋 複製成文字（貼到 LINE）</button>`:``}
      <button type="button" class="adv-card-btn" data-ledger-pdf title="列印視窗的印表機選「另存為 PDF」">📄 存 PDF</button>
      <button type="button" class="adv-card-btn" data-ledger-csv="month">⬇️ 下載本月 CSV</button>
      <button type="button" class="adv-card-btn" data-ledger-csv="all">⬇️ 下載全部 CSV</button>
      <button type="button" class="adv-card-btn" data-ledger-history>🕘 改帳紀錄</button>
    </div>`}function Ct(t,n,r,i){let a=st(t,n,r,i),o=[`💰 公帳回顧｜${E(n)}`,`花了 ${w(a.total)}，${ct(a.total,a.lastTotal)}`,``,...a.categories.map(t=>`${e(t.key).emoji} ${e(t.key).label} ${w(t.amount)}（${a.total?Math.round(t.amount/a.total*100):0}%）`)];a.top.length&&o.push(``,`最大的幾筆：`,...a.top.map((e,t)=>`${t+1}. ${G(e)} ${w(e.amount)}`)),a.places.length&&o.push(``,`去了：${a.places.map(e=>e.name).join(`、`)}`),o.push(``,`入金 ${w(a.deposited)} − 公帳付的花費 ${w(a.total-a.selfPaid)} ＝ 結餘 ${w(a.deposited-a.total+a.selfPaid)}${a.selfPaid?`（另外自己付 ${w(a.selfPaid)}）`:``}`,`公帳還有 ${w(a.balance)}`);let s=lt(t,n);s&&o.push(``,`🔮 照目前速度，這個月約花 ${w(s.total)}，月底公帳預計 ${w(s.balance)}`),navigator.clipboard.writeText(o.join(`
`)).then(()=>ae(`已複製，可以貼到 LINE 了`),()=>ae(`複製失敗`))}var wt={expense:`💸 支出`,deposit:`💰 入金`,adjust:`⚖️ 調整`};function $(e){let t=e.split(`+`).reduce((e,t)=>e+(Number(t.replace(/[^\d.]/g,``))||0),0);return e.trim().startsWith(`-`)?-t:t}var Tt=`adv-fx-`;async function Et(e){let t=x(),n=null;try{n=JSON.parse(localStorage.getItem(Tt+e)||`null`)}catch{n=null}if(n?.date===t)return{rate:n.rate,fresh:!0};try{let n=(await(await fetch(`https://open.er-api.com/v6/latest/${e}`)).json()).rates?.TWD;if(!n)throw Error(`沒有 TWD 匯率`);try{localStorage.setItem(Tt+e,JSON.stringify({rate:n,date:t}))}catch{}return{rate:n,fresh:!0}}catch(e){return console.error(`查匯率失敗`,e),n?{rate:n.rate,fresh:!1}:null}}var Dt=[[`kind`,`種類`],[`spent_on`,`日期`],[`amount`,`金額`],[`orig_amount`,`原幣金額`],[`orig_currency`,`幣別`],[`category`,`分類`],[`method`,`付款方式`],[`paid_by`,`誰付`],[`note`,`備註`],[`place_id`,`地點`],[`trip_slug`,`旅行`],[`is_special`,`特別的日子`],[`is_drink`,`寶寶的飲料`]];function Ot(t,n,r){if(n==null||n===``)return`（空白）`;switch(t){case`kind`:return wt[n]||String(n);case`spent_on`:return D(String(n));case`amount`:return w(Number(n));case`category`:return e(String(n)).label;case`method`:return _[n]||String(n);case`place_id`:return r.placeById.get(Number(n))?.name||`已刪除的地點`;case`trip_slug`:return r.tripBySlug.get(String(n))?.title||String(n);case`is_special`:case`is_drink`:return n?`是`:`否`;default:return String(n)}}function kt(e,t){let{old_row:n,new_row:r}=e;if(e.op!==`update`||!n||!r)return[];let i=Dt.filter(([e])=>String(n[e]??``)!==String(r[e]??``)).map(([e,i])=>`${i} ${b(Ot(e,n[e],t))} → ${b(Ot(e,r[e],t))}`);if(n.checked!==r.checked){let e=r.method===`own`;i.push(r.checked?e?`✓ 標記已轉回`:`✓ 標記已核對`:e?`取消已轉回`:`取消核對`)}return i}function At(e){let t=new Date(e);return`${t.getMonth()+1}/${t.getDate()} ${C(t.getHours())}:${C(t.getMinutes())}`}var jt={update:`✏️ 改了`,delete:`🗑️ 刪除`,restore:`↩️ 復原`};function Mt(e,t,n){let r=e.new_row||e.old_row,i=kt(e,t),a=r&&n.withTitle?` ${xe(r)} ${b(G(r))} ${K(r)}`:``;return`
    <li class="adv-ledger-hist__item">
      <span class="adv-ledger-hist__when">${At(e.changed_at)}${e.changed_by?`・${b(e.changed_by)}`:``}</span>
      <span class="adv-ledger-hist__what">${jt[e.op]}${a}${r&&e.op!==`update`&&n.withTitle?`<small>（${D(r.spent_on)}）</small>`:``}
        ${i.length?`<small>${i.join(`、`)}</small>`:``}</span>
      ${n.restorable?`<button type="button" class="adv-card-btn" data-restore="${e.id}">↩️ 復原</button>`:``}
    </li>`}function Nt(n){return new Promise(r=>{let i=n.existing||n.preset||{},a=i.kind||`expense`,s=new Map(n.places.map(e=>[e.id,e])),l=i.place_id??null,u=e=>{let n=e==null?void 0:s.get(e);return n?t(n.category):null},d=i.category||(n.existing?null:u(l)),f=i.paid_by??n.identity,p=i.method||`card`,m=(i.amount??0)<0,h=i.orig_currency||``,g=i.orig_amount==null?null:Math.abs(Number(i.orig_amount)),v=i.amount?Math.abs(i.amount):null,ee=new Map(n.trips.map(e=>[e.slug,e])),te=n.existing&&n.balances?ye(n.entries,n.balances):null,ne=!!(te&&n.existing&&n.existing.spent_on<=te),y=864e5,re=[[`今天`,x()],[`昨天`,x(new Date(Date.now()-y))],[`前天`,x(new Date(Date.now()-2*y))]],ae=i.spent_on||x(),S=[];if(!n.existing){let e=new Set;for(let t of n.entries){if(S.length>=8)break;t.kind!==`expense`||!t.note||t.amount<=0||e.has(t.note)||(e.add(t.note),S.push(t))}}let se=Object.entries(o).filter(([e,t])=>!t.hidden||e===d);d&&!o[d]&&se.push([d,e(d)]);let C=(e,t,n,r)=>`<button type="button" role="radio" class="adv-guide-season ${r?`is-active`:``}" ${e}="${b(t)}" aria-checked="${r}">${n}</button>`,T=!!(i.place_id||i.trip_slug||i.is_special||m),{root:E,close:ce}=oe(`
      <div class="adv-lf-head">
        <h3>${n.existing?`修改這筆`:`記一筆`}</h3>
        <div class="adv-ledger-chips" id="adv-lf-kinds" role="radiogroup" aria-label="種類">
          ${Object.keys(wt).map(e=>C(`data-kind`,e,wt[e],e===a)).join(``)}
        </div>
      </div>
      ${ne?`<p class="adv-modal-hint adv-ledger-warn">⚠️ 這筆在 ${D(te)} 對過銀行餘額的範圍內，改金額或日期會讓那次對好的餘額對不上</p>`:``}
      <label for="adv-lf-amount">金額</label>
      <div class="adv-ledger-amount">
        <span class="adv-ledger-amount__cur" id="adv-lf-cursym" aria-hidden="true">$</span>
        <input type="text" id="adv-lf-amount" inputmode="decimal" enterkeyhint="done" autocomplete="off" placeholder="0" value="${h&&g!=null?g:v??``}" />
        <select id="adv-lf-cur" class="adv-lf-cur" data-only="expense" aria-label="幣別" tabindex="-1">
          <option value="">台幣</option>
          ${Object.entries(c).map(([e,t])=>`<option value="${e}" ${e===h?`selected`:``}>${t.label}</option>`).join(``)}
        </select>
        <button type="button" class="adv-guide-season" id="adv-lf-sign" aria-pressed="false" tabindex="-1"></button>
      </div>
      <p class="adv-modal-hint adv-ledger-warn" id="adv-lf-refund-note" hidden>↩️ 這筆是退款：金額會加回公帳。不是退款的話到下方「更多」取消勾選</p>
      <div class="adv-lf-fx" id="adv-lf-fx" data-only="expense">
        <label>匯率<input type="text" id="adv-lf-rate" inputmode="decimal" autocomplete="off" tabindex="-1" /></label>
        <label>≈ 台幣 $<input type="text" id="adv-lf-twd" inputmode="numeric" autocomplete="off" tabindex="-1" value="${h&&v?v:``}" /></label>
        <small id="adv-lf-fxnote"></small>
      </div>
      ${S.length?`
        <div class="adv-ledger-recent" data-only="expense" aria-label="最近記過，點一下帶入" tabindex="-1">
          
          ${S.map(e=>`<button type="button" class="adv-card-btn" data-recent="${e.id}" tabindex="-1">${xe(e)} ${b(e.note)} <small>${w(e.amount)}</small></button>`).join(``)}
        </div>`:``}
      <div data-only="expense">
        <label id="adv-lf-cat-label">分類</label>
        <div class="adv-ledger-cats" role="radiogroup" aria-labelledby="adv-lf-cat-label" data-cols="4">
          ${se.map(([e,t])=>`
            <button type="button" role="radio" class="adv-ledger-cat ${e===d?`is-active`:``}" data-cat="${b(e)}" style="--cat-color:${b(t.color)}" aria-checked="${e===d}">
              <span aria-hidden="true">${b(t.emoji)}</span>${b(t.label)}
            </button>`).join(``)}
        </div>
        <label class="adv-ledger-special adv-lf-drink"><input type="checkbox" id="adv-lf-drink" ${i.is_drink?`checked`:``} /> 🧋 寶寶的飲料</label>
      </div>
      <div class="adv-lf-pair">
        <div>
          <label id="adv-lf-who-label"></label>
          <div class="adv-ledger-chips" id="adv-lf-who" role="radiogroup" aria-labelledby="adv-lf-who-label">
            ${ie.map(e=>C(`data-who`,e,e,e===f)).join(``)}
          </div>
        </div>
        <div data-only="expense">
          <label id="adv-lf-method-label">怎麼付</label>
          <div class="adv-ledger-chips" id="adv-lf-method" role="radiogroup" aria-labelledby="adv-lf-method-label">
            ${Object.keys(_).map(e=>C(`data-method`,e,_[e],e===p)).join(``)}
          </div>
        </div>
      </div>
      <label id="adv-lf-date-label" for="adv-lf-date">日期</label>
      <div class="adv-lf-dates">
        <div class="adv-ledger-chips" id="adv-lf-quickdate" role="radiogroup" aria-labelledby="adv-lf-date-label">
          ${re.map(([e,t])=>C(`data-date`,t,e,t===ae)).join(``)}
        </div>
        <input type="date" id="adv-lf-date" value="${b(ae)}" />
      </div>
      <label for="adv-lf-note">備註（選填）</label>
      <input type="text" id="adv-lf-note" enterkeyhint="done" value="${b(i.note)}" placeholder="例如：鼎泰豐、高鐵台中來回" />
      <details class="adv-ledger-more" data-only="expense" ${T?`open`:``}>
        <summary>更多：地點、旅行、退款<span id="adv-lf-more-sum"></span></summary>
        <label for="adv-lf-place">地點</label>
        <div class="adv-ach-picked" id="adv-lf-picked"></div>
        <input type="text" id="adv-lf-place" placeholder="搜尋破關地圖的地點" autocomplete="off" />
        <div class="adv-ach-results" id="adv-lf-results"></div>
        <label for="adv-lf-trip">哪趟旅行</label>
        <select id="adv-lf-trip">
          <option value="">不是旅行</option>
          ${n.trips.map(e=>`<option value="${b(e.slug)}" ${e.slug===i.trip_slug?`selected`:``}>${b(e.emoji||`✈️`)} ${b(e.title)}</option>`).join(``)}
        </select>
        
        <label class="adv-ledger-special"><input type="checkbox" id="adv-lf-refund" ${m?`checked`:``} /> ↩️ 這筆是退款（錢退回來，加回公帳）</label>
      </details>
      ${n.existing?`
        <details class="adv-ledger-more adv-ledger-hist">
          <summary>🕘 改帳紀錄${n.history?.length?`（改過 ${n.history.length} 次）`:``}</summary>
          <ul>
            ${(n.history||[]).map(e=>Mt(e,{placeById:s,tripBySlug:ee},{withTitle:!1,restorable:!1})).join(``)}
            <li class="adv-ledger-hist__item">
              <span class="adv-ledger-hist__when">${n.existing.created_at?At(n.existing.created_at):``}${n.existing.created_by?`・${b(n.existing.created_by)}`:``}</span>
              <span class="adv-ledger-hist__what">📝 記下這筆</span>
            </li>
          </ul>
        </details>`:``}
      <div class="adv-lf-foot">
        <div class="adv-modal-error" id="adv-lf-error" role="alert" style="display:none;"></div>
        <div class="adv-modal-actions">
          ${n.existing?`<button class="adv-modal-btn adv-modal-btn--ghost adv-lf-small" id="adv-lf-delete">🗑️ 刪除</button>`:``}
          <button class="adv-modal-btn adv-modal-btn--ghost adv-lf-small" id="adv-lf-cancel">取消</button>
          ${n.existing?``:`<button class="adv-modal-btn adv-modal-btn--ghost" id="adv-lf-again">再記一筆</button>`}
          <button class="adv-modal-btn adv-modal-btn--primary adv-lf-save" id="adv-lf-submit">${n.existing?`儲存修改`:`記下來`}</button>
        </div>
        <p class="adv-lf-keys"><kbd>Enter</kbd> 記下來　${n.existing?``:`<kbd>Shift</kbd>+<kbd>Enter</kbd> 記下來再記一筆　`}<kbd>Esc</kbd> 取消　<kbd>←</kbd><kbd>→</kbd> 選分類</p>
      </div>
    `);E.querySelector(`.adv-modal`).classList.add(`adv-lf`);let O=e=>E.querySelector(e),k=O(`#adv-lf-amount`),A=O(`#adv-lf-sign`),j=O(`#adv-lf-refund`),le=O(`#adv-lf-drink`),M=!!n.existing,N=()=>{M||(le.checked=d===`cafe`)};le.addEventListener(`change`,()=>{M=!0}),N();let P=O(`#adv-lf-date`),ue=O(`#adv-lf-note`),F=O(`#adv-lf-trip`),I=O(`#adv-lf-place`),de=O(`#adv-lf-picked`),fe=O(`#adv-lf-results`),pe=O(`#adv-lf-error`),me=O(`#adv-lf-cur`),he=O(`#adv-lf-cursym`),ge=O(`#adv-lf-fx`),L=O(`#adv-lf-rate`),R=O(`#adv-lf-twd`),z=O(`#adv-lf-fxnote`),_e=()=>{let e=Math.abs($(k.value)),t=$(L.value);e&&t&&(R.value=String(Math.round(e*t)))},ve=()=>{let e=a===`expense`&&!!h;ge.hidden=!e,he.textContent=e?c[h]?.symbol||h:`$`},B=()=>{let e=h;e&&(z.textContent=`查匯率中…`,Et(e).then(t=>{if(h===e){if(!t){z.textContent=`查不到匯率，自己填`;return}L.value=String(Number(t.rate.toFixed(4))),z.textContent=t.fresh?`今天的參考匯率；核對帳單時把台幣改成實際扣款`:`查不到今天的匯率，先用上次的`,_e()}}))},be=e=>{h=e,me.value=e,e||(L.value=``,R.value=``,z.textContent=``),ve(),B()},V=()=>{E.querySelectorAll(`[role="radiogroup"]`).forEach(e=>{let t=[...e.querySelectorAll(`[role="radio"]`)],n=t.find(e=>e.classList.contains(`is-active`))||t[0];t.forEach(e=>e.tabIndex=e===n?0:-1)})},H=(e,t,n)=>{E.querySelectorAll(`${e} [${t}]`).forEach(e=>{let r=e.getAttribute(t)===n;e.classList.toggle(`is-active`,r),e.setAttribute(`aria-checked`,String(r))}),V()},U=()=>{E.querySelectorAll(`[data-only="expense"]`).forEach(e=>e.hidden=a!==`expense`),O(`#adv-lf-who-label`).textContent=a===`deposit`?`誰入金`:a===`adjust`?`跟誰有關（選填）`:`誰付的`,A.hidden=a!==`adjust`,a===`deposit`&&(m=!1),A.textContent=m?`➖ 減少`:`➕ 增加`,A.classList.toggle(`is-active`,m),A.setAttribute(`aria-pressed`,String(m)),j.checked=a===`expense`&&m,O(`#adv-lf-refund-note`).hidden=!j.checked,ve(),W()},W=()=>{let e=[l==null?null:s.get(l)?.name,F.value?n.trips.find(e=>e.slug===F.value)?.title:null,j.checked?`↩️ 退款`:null].filter(Boolean);O(`#adv-lf-more-sum`).textContent=e.length?`：${e.join(`、`)}`:``},G=()=>{let e=l==null?void 0:s.get(l);de.innerHTML=e?`<button type="button" class="adv-ach-place" data-unpick>${b(e.name)} ✕</button>`:``,I.hidden=!!e,W()},K=()=>{let e=I.value.trim().toLowerCase();return e?n.places.filter(t=>t.name.toLowerCase().includes(e)).slice(0,8):[]},Se=()=>{fe.innerHTML=K().map(e=>`<button type="button" class="adv-ach-place" data-pick="${e.id}">＋ ${b(e.name)}${e.area?` <small>${b(e.area)}</small>`:``}</button>`).join(``)},Ce=e=>{l=e,I.value=``,fe.innerHTML=``,G(),!d&&a===`expense`&&(d=u(e),H(`.adv-ledger-cats`,`data-cat`,d),N())},we=()=>{pe.style.display=`none`},Te=(e,t)=>{pe.style.display=`block`,pe.textContent=e,t?.focus(),t?.scrollIntoView({block:`center`,behavior:`smooth`})},q=e=>{e.dataset.kind?(a=e.dataset.kind,H(`#adv-lf-kinds`,`data-kind`,a),U()):e.dataset.cat?(d=e.dataset.cat,H(`.adv-ledger-cats`,`data-cat`,d),N()):e.dataset.who?(f=e.dataset.who,H(`#adv-lf-who`,`data-who`,f)):e.dataset.method?(p=e.dataset.method,H(`#adv-lf-method`,`data-method`,p)):e.dataset.date&&(P.value=e.dataset.date,H(`#adv-lf-quickdate`,`data-date`,e.dataset.date)),we()};E.addEventListener(`click`,e=>{let t=e.target,n=t.closest(`[role="radio"]`);if(n){if(a===`adjust`&&n.dataset.who&&n.dataset.who===f){f=null,H(`#adv-lf-who`,`data-who`,null);return}q(n);return}let r=t.closest(`[data-recent]`);if(r){let e=S.find(e=>e.id===Number(r.dataset.recent));if(!e)return;(e.orig_currency||``)!==h&&be(e.orig_currency||``),k.value=String(e.orig_currency&&e.orig_amount!=null?Number(e.orig_amount):e.amount),_e(),ue.value=e.note||``,d=e.category,p=e.method,l=e.place_id,H(`.adv-ledger-cats`,`data-cat`,d),H(`#adv-lf-method`,`data-method`,p),N(),G(),we(),k.focus(),k.select();return}if(t.closest(`[data-unpick]`)){l=null,G(),I.focus();return}let i=t.closest(`[data-pick]`);i&&Ce(Number(i.dataset.pick))}),A.addEventListener(`click`,()=>{m=!m,U()}),j.addEventListener(`change`,()=>{m=j.checked,U()}),I.addEventListener(`input`,Se),F.addEventListener(`change`,W),P.addEventListener(`change`,()=>H(`#adv-lf-quickdate`,`data-date`,P.value)),k.addEventListener(`input`,()=>{we(),h&&_e()}),me.addEventListener(`change`,()=>be(me.value)),L.addEventListener(`input`,_e),R.addEventListener(`input`,()=>{let e=Math.abs($(k.value)),t=$(R.value);e&&t&&(L.value=String(Number((t/e).toFixed(4))))});let Ee=!1,De=e=>{Ee||(Ee=!0,document.removeEventListener(`keydown`,Ae,!0),ce(),r(e))},Oe=e=>{let t=m?-1:1,r=a===`expense`&&!!h,o=$(k.value),s=a===`adjust`?o:Math.abs(o);if(!s)return Te(r?`外幣金額要填一個不是 0 的數字`:`金額要填一個不是 0 的數字`,k);let c=(r?Math.round(Math.abs($(R.value))):Math.round(s))*t;if(!c)return Te(r?`台幣金額要填（填了匯率會自動算）`:`金額要填一個不是 0 的數字`,r?L:k);let u=r?Math.round(Math.abs(s)*100)/100*t:null;if(a===`expense`&&!d)return Te(`選一個分類`,E.querySelector(`.adv-ledger-cats [role="radio"]`));if(a!==`adjust`&&!f)return Te(a===`deposit`?`選一下是誰入金`:`選一下是誰付的`,E.querySelector(`#adv-lf-who [role="radio"]`));if(!P.value)return Te(`日期不能空白`,P);let g=a===`expense`;De({action:`save`,again:e&&!n.existing,input:{spent_on:P.value,kind:a,amount:c,category:g?d:null,method:g?p:`account`,paid_by:f,note:ue.value.trim()||null,place_id:g?l:null,trip_slug:g&&F.value||null,is_special:g?i.is_special??!1:!1,is_drink:g&&le.checked,orig_amount:u,orig_currency:r?h:null}})},ke=(e,t)=>{let n=e.closest(`[role="radiogroup"]`);if(!n)return!1;let r=[...n.querySelectorAll(`[role="radio"]`)],i=Number(n.dataset.cols)||r.length,a={ArrowLeft:-1,ArrowRight:1,ArrowUp:-i,ArrowDown:i,Home:-r.length,End:r.length};if(!(t in a))return!1;let o=r.indexOf(e),s=r[Math.max(0,Math.min(r.length-1,o+a[t]))];return s&&s!==e&&(q(s),s.focus()),!0},Ae=e=>{if(e.isComposing||e.keyCode===229)return;let t=e.target;if(e.key===`Escape`){if(e.preventDefault(),I.value){I.value=``,Se();return}De(null);return}if(t.getAttribute(`role`)===`radio`&&ke(t,e.key)){e.preventDefault();return}if(e.key===`Enter`){if(t===I&&K().length){e.preventDefault(),Ce(K()[0].id);return}t.matches(`button:not([role="radio"]):not(#adv-lf-submit):not(#adv-lf-again), summary`)||(e.preventDefault(),Oe(e.shiftKey||t.id===`adv-lf-again`))}};document.addEventListener(`keydown`,Ae,!0),O(`#adv-lf-cancel`).addEventListener(`click`,()=>De(null)),E.querySelector(`#adv-lf-delete`)?.addEventListener(`click`,()=>De({action:`delete`})),E.querySelector(`#adv-lf-again`)?.addEventListener(`click`,()=>Oe(!0)),O(`#adv-lf-submit`).addEventListener(`click`,()=>Oe(!1)),E.addEventListener(`click`,e=>{e.target===E&&De(null)}),U(),V(),G(),h&&n.existing&&g&&v?(L.value=String(Number((v/g).toFixed(4))),z.textContent=`核對帳單後，把台幣改成實際扣款`):h&&B(),n.existing||k.focus()})}function Pt(e,t,n,r,i){let a={placeById:new Map(n.map(e=>[e.id,e])),tripBySlug:new Map(r.map(e=>[e.slug,e]))},o=new Set(t.map(e=>e.id)),s=e=>e.op===`update`&&!!e.old_row&&!!e.new_row&&Dt.every(([t])=>String(e.old_row?.[t]??``)===String(e.new_row?.[t]??``)),c=!1,{root:l,close:u}=oe(`
    <h3>🕘 改帳紀錄</h3>
    <p class="adv-modal-hint">最近 ${e.length} 次修改與刪除。刪掉的帳可以復原；改錯的帳點流水那筆照舊值改回來。</p>
    <label class="adv-ledger-special"><input type="checkbox" id="adv-lh-checks" /> 也顯示勾核對／已轉回</label>
    <ul class="adv-ledger-hist" id="adv-lh-list"></ul>
    <div class="adv-modal-error" id="adv-lh-error" style="display:none;"></div>
    <div class="adv-modal-actions">
      <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-lh-close">關閉</button>
    </div>
  `),d=l.querySelector(`#adv-lh-list`),f=()=>{let t=e.filter(e=>c||!s(e));d.innerHTML=t.length?t.map(e=>Mt(e,a,{withTitle:!0,restorable:e.op===`delete`&&!o.has(e.entry_id)})).join(``):`<li class="adv-empty">還沒有修改或刪除的紀錄</li>`};l.querySelector(`#adv-lh-checks`)?.addEventListener(`change`,e=>{c=e.target.checked,f()}),d.addEventListener(`click`,async e=>{let t=e.target.closest(`[data-restore]`);if(!t||t.disabled)return;if(t.disabled=!0,await i(Number(t.dataset.restore))){u();return}t.disabled=!1;let n=l.querySelector(`#adv-lh-error`);n.style.display=`block`,n.textContent=`復原失敗`}),l.querySelector(`#adv-lh-close`)?.addEventListener(`click`,u),f()}function Ft(e,t){let{root:n,close:r}=oe(`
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
  `),i=e=>n.querySelector(e),a=i(`#adv-lcat-list`),s=i(`#adv-lcat-emoji`),c=i(`#adv-lcat-label`),l=i(`#adv-lcat-color`),u=i(`#adv-lcat-budget`),d=i(`#adv-lcat-error`),f=null,p=!1,m=e=>{d.style.display=e?`block`:`none`,d.textContent=e||``},h=e=>{f=e;let t=e?o[e]:null;s.value=t?.emoji||``,c.value=t?.label||``,l.value=t?.color||`#8C6A55`,u.value=t?.budget?String(t.budget):``,i(`#adv-lcat-form-title`).textContent=t?`修改「${t.label}」`:`新增分類`,i(`#adv-lcat-submit`).textContent=t?`儲存修改`:`新增`,i(`#adv-lcat-cancel-edit`).hidden=!t,t&&c.focus()},g=()=>{let t=Object.keys(o);a.innerHTML=t.map((n,r)=>{let i=o[n],a=e.get(n)||0;return`
        <div class="adv-lcat-row ${i.hidden?`adv-lcat-row--hidden`:``}" style="--cat-color:${b(i.color)}">
          <span class="adv-lcat-row__emoji" aria-hidden="true">${b(i.emoji)}</span>
          <span class="adv-lcat-row__label">${b(i.label)}<small>${i.hidden?`隱藏中・`:``}${a?`用了 ${a} 筆`:`還沒用過`}${i.budget?`・預算 ${w(i.budget)}／月`:``}</small></span>
          <button type="button" class="adv-lcat-btn" data-move="-1" data-key="${b(n)}" ${r===0?`disabled`:``} aria-label="往前">↑</button>
          <button type="button" class="adv-lcat-btn" data-move="1" data-key="${b(n)}" ${r===t.length-1?`disabled`:``} aria-label="往後">↓</button>
          <button type="button" class="adv-lcat-btn" data-toggle="${b(n)}" aria-label="${i.hidden?`顯示`:`隱藏`}">${i.hidden?`顯示`:`隱藏`}</button>
          <button type="button" class="adv-lcat-btn" data-edit="${b(n)}" aria-label="修改">✏️</button>
          ${a?``:`<button type="button" class="adv-lcat-btn" data-del="${b(n)}" aria-label="刪除">🗑️</button>`}
        </div>`}).join(``)},_=async e=>{if(p)return!1;p=!0,m(null);let t=await e();return p=!1,m(t),g(),!t};a.addEventListener(`click`,async e=>{let n=e.target.closest(`button`);if(!n||n.disabled)return;let r=Object.keys(o);if(n.dataset.move){let e=r.indexOf(n.dataset.key||``),i=e+Number(n.dataset.move);[r[e],r[i]]=[r[i],r[e]],await _(()=>t.reorder(r))}else if(n.dataset.toggle){let e=n.dataset.toggle,r=o[e];await _(()=>t.save(e,{emoji:r.emoji,label:r.label,color:r.color,hidden:!r.hidden,budget:r.budget??null}))}else if(n.dataset.edit)h(n.dataset.edit);else if(n.dataset.del){let e=n.dataset.del;f===e&&h(null),await _(()=>t.remove(e))}}),i(`#adv-lcat-submit`).addEventListener(`click`,async()=>{let e=c.value.trim();if(!e)return m(`名稱不能空白`);if(Object.entries(o).some(([t,n])=>n.label===e&&t!==f))return m(`已經有同名的分類`);let n=f?!!o[f]?.hidden:!1,r=Math.round($(u.value));if(r<0)return m(`預算不能是負數`);await _(()=>t.save(f,{emoji:s.value.trim()||`🏷️`,label:e,color:l.value,hidden:n,budget:r||null}))&&h(null)}),i(`#adv-lcat-cancel-edit`).addEventListener(`click`,()=>h(null)),i(`#adv-lcat-close`).addEventListener(`click`,r),g()}export{S as currentMonth,Ee as endLedgerPick,x as localDate,Nt as openExpenseModal,Ft as openLedgerCategoryModal,Pt as openLedgerHistoryModal,Se as renderLedger};