import{Gt as e,Ht as t,Jt as n,Kt as r,Qt as i,Ut as a,Vt as o,Wt as s,Xt as c,Yt as l,Zt as u,a as d,at as f,ct as p,et as m,g as h,gt as g,ht as _,lt as v,mt as ee,nt as y,ot as b,qt as x,rt as te,st as ne,tt as re,z as S}from"./ui-CZZzLJ2M.js";import"./ranking-CnO88vvk.js";import"./taste-CcJ1mOl4.js";import"./pairtaste-AFKcKVu_.js";import{t as ie}from"./supabase-BP2N7xkQ.js";import{n as C,t as w}from"./dates-BmG1YG1b.js";var ae=`日一二三四五六`,T=e=>String(e).padStart(2,`0`);function E(e){return`${e<0?`−`:``}$${Math.abs(e).toLocaleString(`zh-TW`)}`}function D(e,t){let[n,r]=e.split(`-`).map(Number),i=new Date(n,r-1+t,1);return`${i.getFullYear()}-${T(i.getMonth()+1)}`}function O(e){let[t,n]=e.split(`-`).map(Number);return`${t} 年 ${n} 月`}function k(e,t=!1){let[n,r,i]=e.split(`-`).map(Number);return`${t&&n!==new Date().getFullYear()?`${n}/`:``}${r}/${i}（${ae[new Date(n,r-1,i).getDay()]}）`}function oe(e,t=0){let n=D(e,t);return`${n}-${T(Math.min(6,U(n)))}`}function A(e){let t=oe(e.slice(0,7));return e<=t?t:oe(e.slice(0,7),1)}function j(e){let[t,n,r]=oe(e.slice(0,7),-1).split(`-`).map(Number),i=new Date(t,n-1,r+1),[,a,o]=e.split(`-`).map(Number);return`${i.getMonth()+1}/${i.getDate()}–${a}/${o}`}var M=e=>i(e),N=(e,t)=>n(e,t),se=e=>u(e),P=e=>c(e),F=(e,n)=>t(e,n);function I(e,t){return F(e,`${t}-31`)}function ce(e,t){return ie.map(n=>{let r=e.filter(e=>e.paid_by===n&&e.spent_on<=t),i=M(r.filter(e=>e.kind===`deposit`)),a=M(r.filter(P));return{who:n,deposit:i,self:a,total:i+a}})}function le(e,t,n){let r=ce(e,t),[i,a]=[...r].sort((e,t)=>t.total-e.total),o=i&&a?i.total-a.total:0;return`
    ${r.map(e=>`<p class="adv-ledger-sub">${d(e.who)} 出了 <b>${E(e.total)}</b>（入金 ${E(e.deposit)}${e.self?`＋自己付 ${E(e.self)}`:``}）</p>`).join(``)}
    <p class="adv-ledger-sub">${n}${o?`${d(i.who)}多出 <b>${E(o)}</b>，${d(a.who)}想打平可以存 ${E(o)} 進公帳`:`兩人出的一樣多`}</p>`}var L=`阿康`,ue={cathay:`國泰`,fubon:`富邦`},de=e=>Math.round(Date.parse(`${e}T00:00:00Z`)/864e5);function fe(e,t){let n=new Set,r=new Map;for(let i of[...e].sort((e,t)=>e.spent_on.localeCompare(t.spent_on)||e.id-t.id)){let e=de(i.spent_on),a=t.filter(t=>!n.has(t.id)&&t.amount===i.amount&&Math.abs(de(t.spent_on)-e)<=1).sort((t,n)=>Math.abs(de(t.spent_on)-e)-Math.abs(de(n.spent_on)-e))[0];a&&(n.add(a.id),r.set(i.id,a))}return r}function pe(e,t,n){let r=t.filter(e=>e.spent_on.startsWith(n)),i=new Map;for(let e of r)i.set(e.category,(i.get(e.category)||0)+e.amount);let a=Object.keys(v),o=[...i].map(([e,t])=>({key:e,amount:t})).sort((e,t)=>t.amount-e.amount||a.indexOf(e.key)-a.indexOf(t.key)),s=e.filter(e=>e.paid_by===L&&e.spent_on.startsWith(n)),c=M(s.filter(e=>e.kind===`deposit`)),l=s.filter(P),u=fe(l,t),d=M(l.filter(e=>!u.has(e.id))),f=r.reduce((e,t)=>e+t.amount,0);return{personal:f,byCategory:o,deposit:c,self:d,selfOnCard:M(l.filter(e=>u.has(e.id))),onCard:u,shared:c+d,total:f+c+d,sharedExpenses:M(N(e,n)),hasPersonal:r.length>0,cardRows:[...r].sort((e,t)=>t.spent_on.localeCompare(e.spent_on)||t.auth_time.localeCompare(e.auth_time)),sharedRows:s.filter(e=>e.kind===`deposit`||P(e)).sort((e,t)=>t.spent_on.localeCompare(e.spent_on)||t.id-e.id)}}function me(e){let t=e.cardRows.length+e.sharedRows.length;if(!t)return``;let n=e=>`${Number(e.slice(5,7))}/${Number(e.slice(8,10))}`,r=(e,t,n,r=!1)=>`
    <li class="adv-ledger-outflow__row${r?` is-uncounted`:``}">
      <span class="adv-ledger-outflow__when">${e}</span>
      <span class="adv-ledger-outflow__what">${t}</span>
      <span class="adv-ledger-outflow__amt">${E(n)}</span>
    </li>`,i=new Set([...e.onCard.values()].map(e=>e.id)),a=e.byCategory.map(t=>{let a=v[t.key]||v.other,o=e.cardRows.filter(e=>e.category===t.key).map(e=>r(`${n(e.spent_on)} ${d(e.auth_time)}`,`${d(e.merchant)}<small>${ue[e.card]||d(e.card)}${i.has(e.id)?`・公帳自己付`:``}</small>`,e.amount)).join(``);return`<div class="adv-ledger-outflow__group">${a.emoji} ${a.label}・${E(t.amount)}</div><ul class="adv-ledger-outflow__list">${o}</ul>`});if(e.sharedRows.length){let t=e.sharedRows.map(t=>{let i=t.kind===`deposit`?`入金${t.note?`・${d(t.note)}`:``}`:`${_(t.category).emoji} ${d(t.note||_(t.category).label)}<small>${e.onCard.has(t.id)?`自己付・個人卡刷的，已算在個人卡`:`自己付`}</small>`;return r(n(t.spent_on),i,t.amount,e.onCard.has(t.id))}).join(``);a.push(`<div class="adv-ledger-outflow__group">💰 掏進公帳・${E(e.shared)}</div><ul class="adv-ledger-outflow__list">${t}</ul>`)}return`
    <details class="adv-ledger-done adv-ledger-outflow__detail">
      <summary>📋 逐筆明細（${t} 筆）</summary>
      ${a.join(``)}
    </details>`}function he(e,t,n){let r=pe(e,t||[],n);if(!r.hasPersonal&&!r.shared)return``;let i=Math.max(1,...r.byCategory.map(e=>e.amount)),a=r.byCategory.map(e=>{let t=v[e.key]||v.other,n=r.personal>0?Math.round(e.amount/r.personal*100):0;return`
      <div class="adv-ledger-bar" style="--cat-color:${t.color}">
        <span class="adv-ledger-bar__label">${t.emoji} ${t.label}</span>
        <span class="adv-ledger-bar__track"><span class="adv-ledger-bar__fill" style="width:${Math.max(0,e.amount/i*100)}%"></span></span>
        <span class="adv-ledger-bar__amt">${E(e.amount)}<small>${e.amount<0?`刷退`:`${n}%`}</small></span>
      </div>`}).join(``),o=r.shared?`（入金 ${E(r.deposit)}${r.self?`＋自己付 ${E(r.self)}`:``}）`:``;return`
    <section class="adv-ledger-box adv-ledger-outflow">
      <h4 class="adv-ledger-box__title">💳 ${d(L)}這個月流出多少</h4>
      <p class="adv-ledger-big">${E(r.total)}</p>
      <p class="adv-ledger-sub">個人卡 <b>${E(r.personal)}</b>＋掏進公帳 <b>${E(r.shared)}</b>${o}</p>
      ${r.selfOnCard?`<p class="adv-ledger-sub">自己付另有 ${E(r.selfOnCard)} 是用個人卡刷的，只算在個人卡</p>`:``}
      ${t===null?`<p class="adv-ledger-sub">⚠️ 個人卡消費沒讀到，上面只算了公帳的部分</p>`:``}
      ${a?`<div class="adv-ledger-bars">${a}</div>`:``}
      <p class="adv-ledger-sub">公帳這個月兩人共花 ${E(r.sharedExpenses)}</p>
      ${me(r)}
    </section>`}function R(e,t){let n=`${t}-31`,r=new Map;for(let t of e){if(t.as_of>n)continue;let e=`${t.institution}|${t.account}`,i=r.get(e);(!i||t.as_of>i.as_of)&&r.set(e,t)}if(!r.size)return null;let i={total:0,deposit:0,securities:0,loan:0,carried:[]},a=new Map;for(let e of r.values())if(i[e.kind]+=e.balance,!e.as_of.startsWith(t)){let t=re[e.institution]||e.institution;a.set(t,Math.min(a.get(t)??12,Number(e.as_of.slice(5,7))))}return i.total=i.deposit+i.securities-i.loan,i.carried=[...a].map(([e,t])=>({name:e,month:t})),i}function z(e){let t=new Map;for(let n of e)t.set(n.kind,(t.get(n.kind)||0)+Math.abs(n.amount));return[...t].map(([e,t])=>({kind:e,amount:t})).sort((e,t)=>t.amount-e.amount)}function B(e,t){let n=e.reduce((e,t)=>t.as_of.slice(0,7)<e?t.as_of.slice(0,7):e,t),r=[];for(let e=t,i=0;i<12&&e>=n;e=D(e,-1),i++)r.unshift(e);let i=r.map(t=>R(e,t)?.total??0);if(r.length<2)return``;let a=Math.min(0,...i),o=Math.max(1,...i),s=X-Z-dt,c=e=>Z+(o-e)/(o-a||1)*s,l=Y/r.length,u=e=>l*e+l/2,d=r.length-1;return`
    <svg class="adv-trend" viewBox="0 0 ${Y} ${X}" role="img" aria-label="近 ${r.length} 個月月底淨值折線圖">
      ${a<0?`<line class="adv-trend__target" x1="0" x2="${Y}" y1="${c(0)}" y2="${c(0)}" />`:``}
      <polyline class="adv-trend__line" points="${i.map((e,t)=>`${u(t)},${c(e)}`).join(` `)}" />
      ${r.map((e,n)=>`
        <g class="adv-trend__col ${e===t?`is-current`:``}" data-ledger-goto="${e}">
          <title>${O(e)}月底淨值：${E(i[n])}</title>
          <rect class="adv-trend__hit" x="${l*n}" y="0" width="${l}" height="${X}" />
          <circle class="adv-trend__dot" cx="${u(n)}" cy="${c(i[n])}" r="${e===t?5:3.5}" />
          ${n===d||e===t?`<text x="${u(n)-7}" y="${c(i[n])-7}" text-anchor="end">${W(i[n])}</text>`:``}
          <text class="adv-trend__month" x="${u(n)}" y="${X-4}" text-anchor="middle">${Number(e.slice(5))}月</text>
        </g>`).join(``)}
    </svg>`}function ge(e,t){let n=`<h4 class="adv-ledger-box__title">🏦 ${d(L)}的錢</h4>`;if(!e)return`<section class="adv-ledger-box adv-ledger-money">${n}<p class="adv-ledger-sub">⚠️ 銀行資料沒讀到，其他回顧照常</p></section>`;let r=e.tx.filter(e=>e.tx_date.startsWith(t)),i=R(e.balances,t);if(!r.length&&!i)return``;let a=r.filter(e=>e.flow===`income`),o=r.filter(e=>e.flow===`expense`),s=r.filter(e=>e.flow===`unknown`).sort((e,t)=>e.tx_date.localeCompare(t.tx_date)||e.id-t.id),c=e=>Math.abs(e.reduce((e,t)=>e+t.amount,0)),l=e=>`${Number(e.slice(5,7))}/${Number(e.slice(8,10))}`,u=e=>`<ul class="adv-ledger-top">${z(e).map(e=>`<li><span>${te[e.kind].emoji} ${te[e.kind].label}</span><b>${E(e.amount)}</b></li>`).join(``)}</ul>`,f=R(e.balances,D(t,-1)),p=i&&f?i.total-f.total:null,h=i?`
      <p class="adv-ledger-sub">月底淨值</p>
      <p class="adv-ledger-big">${E(i.total)}</p>
      <p class="adv-ledger-sub">${p===null?`上個月沒有資料可比`:`比上個月 <b>${p>=0?`+`:`−`}${E(Math.abs(p))}</b>`}</p>
      <p class="adv-ledger-sub">存款 ${E(i.deposit)}${i.securities?`＋證券 ${E(i.securities)}`:``}${i.loan?`−貸款 ${E(i.loan)}`:``}</p>
      ${i.carried.length?`<p class="adv-ledger-sub">這個月沒有對帳單，沿用舊餘額：${i.carried.map(e=>`${d(e.name)}沿用 ${e.month} 月`).join(`、`)}</p>`:``}
      ${B(e.balances,t)}`:``;return`
    <section class="adv-ledger-box adv-ledger-money">
      ${n}
      ${r.length?`
        <p class="adv-ledger-sub">💰 收入 <b>${E(c(a))}</b></p>
        ${a.length?u(a):``}
        <p class="adv-ledger-sub">🧾 刷卡以外的支出 <b>${E(c(o))}</b></p>
        ${o.length?u(o):``}`:``}
      ${s.length?`
        <p class="adv-ledger-sub">❓ 待確認 ${s.length} 筆（不算收入也不算支出，確認後告訴 Claude）</p>
        <ul class="adv-ledger-top">${s.map(e=>`<li><span>${l(e.tx_date)} ${d(re[e.institution]||e.institution)} ${d(e.summary.replace(/\s|\u3000/g,``))}${e.memo?`・${d(e.memo)}`:``}</span><b>${E(e.amount)}</b></li>`).join(``)}</ul>`:``}
      ${h}
      <p class="adv-ledger-sub">不含 ${y.join(`、`)}；自己帳戶互轉、繳卡費不算收支</p>
      <p class="adv-ledger-sub">${m.join(`、`)}沒有對帳單時是估算</p>
    </section>`}function _e(e){if(e.orig_amount==null||!e.orig_currency)return``;let t=Number(e.orig_amount),n=ne[e.orig_currency]?.symbol||`${e.orig_currency} `;return`${t<0?`−`:``}${n}${Math.abs(t).toLocaleString(`zh-TW`,{maximumFractionDigits:2})}`}function V(e,t){return e.bank-e.card_owed-e.own_pending-t}function ve(e,t){return t.find(t=>V(t,F(e,t.checked_on))===0)?.checked_on||null}function ye(e){return e?e>0?`實際多 ${E(e)}（可能漏記入金或退款）`:`實際少 ${E(-e)}（可能漏記支出）`:`✅ 對得上`}var H=e=>e.kind===`expense`&&e.amount>=3e3;function U(e){let[t,n]=e.split(`-`).map(Number);return new Date(t,n,0).getDate()}function W(e){let t=Math.abs(e),n=t>=1e4?`${(t/1e4).toFixed(t>=1e5?0:1).replace(/\.0$/,``)}萬`:t.toLocaleString(`zh-TW`);return`${e<0?`−`:``}${n}`}function G(e){return e.category?_(e.category):null}function be(e){return e.kind===`deposit`?`💰`:e.kind===`adjust`?`⚖️`:G(e)?.emoji||`📦`}function K(e){return e.note?e.note:e.kind===`deposit`?`${e.paid_by||``} 入金`:e.kind===`adjust`?`對帳調整`:G(e)?.label||`支出`}function xe(e){let t=se(e);return`${t>0?`+`:``}${E(t)}`}function Se(e,t,n,r,i,a,o,s){let c=document.getElementById(`adv-section-ledger`);if(!c)return;let{month:l,view:u}=o,d=new Map(t.map(e=>[e.id,e])),f=new Map(n.map(e=>[e.slug,e])),p=e.filter(e=>e.spent_on.startsWith(l)),m=e.filter(e=>e.kind===`expense`&&e.method===`card`&&!e.checked),h=l>w(),g=(e,t,n,r)=>`<button type="button" class="adv-ledger-view ${u===e?`is-active`:``}" data-ledger-view="${e}" aria-pressed="${u===e}">
      <span class="adv-ledger-view__emoji" aria-hidden="true">${t}</span>${n}${r?`<span class="adv-ledger-view__count" aria-label="${r} 筆待核對">${r}</span>`:``}</button>`,_=()=>Re.trim()?He(e,Re,d,f):(l===w()?Ze(e):``)+(h?``:Ke(e,l))+Ne(p,d,f),v=u===`check`?ot(m,p.filter(e=>e.kind===`expense`&&e.method===`card`&&e.checked),e)+rt(e,r):u===`review`?yt(e,i,a,l,d,f):u===`calendar`?Ie(p,l,t,d,f):q&&p.length?De(p):`${Be()}<div data-ledger-results>${_()}</div>`;c.innerHTML=`
    <div class="adv-ledger-views" role="group" aria-label="切換公帳畫面">
      ${g(`list`,`📒`,`流水`)}
      ${g(`calendar`,`📅`,`月曆`)}
      ${g(`check`,`✅`,`核對`,m.length)}
      ${g(`review`,`📊`,`回顧`)}
    </div>
    <div class="adv-ledger-month">
      <button type="button" class="adv-ledger-month__nav" data-ledger-month="-1" aria-label="上個月">‹</button>
      <span class="adv-ledger-month__label">${O(l)}</span>
      <button type="button" class="adv-ledger-month__nav" data-ledger-month="1" aria-label="下個月">›</button>
      ${l===w()?``:`<button type="button" class="adv-card-btn adv-ledger-month__today" data-ledger-month="0">回本月</button>`}
    </div>
    <div class="adv-ach-stats adv-ledger-stats">
      <div class="adv-ach-stat"><b>${E(M(N(e,l)))}</b><span>本月花費</span></div>
      <div class="adv-ach-stat"><b>${E(M(p.filter(e=>e.kind===`deposit`)))}</b><span>本月入金</span></div>
      <div class="adv-ach-stat"><b>${E(I(e,l))}</b><span>公帳餘額</span></div>
    </div>
    ${v}
  `,bt(c);let ee=new Map(e.map(e=>[e.id,e]));c.onclick=t=>{let n=t.target,r=n.closest(`[data-ledger-month]`);if(r){let e=Number(r.dataset.ledgerMonth);q=!1,s.onStateChange({view:u,month:e?D(l,e):w()});return}let i=n.closest(`[data-ledger-view]`);if(i){q=!1,s.onStateChange({month:l,view:i.dataset.ledgerView});return}let a=n.closest(`[data-ledger-pick]`);if(a){q=a.dataset.ledgerPick===`on`,s.onStateChange({month:l,view:u});return}let o=n.closest(`[data-ledger-fold]`);if(o){let e=o.dataset.ledgerFold||``;o.parentElement.open?ke.delete(e):ke.add(e);return}let m=n.closest(`[data-ledger-day]`);if(m){Pe=m.dataset.ledgerDay||null,s.onStateChange({month:l,view:u});return}let h=n.closest(`[data-ledger-add-day]`);if(h){s.onAdd({spent_on:h.dataset.ledgerAddDay});return}let g=n.closest(`[data-ledger-id]`);if(g){let e=ee.get(Number(g.dataset.ledgerId));e&&s.onEdit(e);return}let _=n.closest(`[data-ledger-check]`);if(_){let e=[..._.closest(`.adv-ledger-checklist`)?.querySelectorAll(`input[value]:checked`)||[]].map(e=>Number(e.value));if(!e.length)return;_.dataset.ledgerCheck===`delete`?s.onDeleteMany(e):s.onSetChecked(e,_.dataset.ledgerCheck===`on`);return}let v=n.closest(`[data-ledger-goto]`);if(v){let e=v.getAttribute(`data-ledger-goto`);e&&e!==l&&s.onStateChange({view:u,month:e});return}let y=n.closest(`[data-ledger-trend-cat]`);if(y){J=y.dataset.ledgerTrendCat||``;let t=c.querySelector(`[data-ledger-trend]`);t&&(t.outerHTML=ft(e,l,lt(e,l)));return}let b=n.closest(`[data-ledger-csv]`);if(b){let t=b.dataset.ledgerCsv===`all`;_t(t?e:p,t?`公帳-全部-${C().replace(/-/g,``)}.csv`:`公帳-${l}.csv`,d,f);return}if(n.closest(`[data-ledger-history]`)){s.onOpenHistory();return}if(n.closest(`[data-ledger-pdf]`)){xt(c,l);return}let x=tt(c,e);if(n.closest(`[data-bank-save]`)&&x){s.onSaveBalance({checked_on:x.date,bank:x.bank,card_owed:x.card,note:null});return}if(n.closest(`[data-bank-adjust]`)&&x?.diff){s.onAdd({kind:`adjust`,amount:x.diff,spent_on:x.date,note:`對銀行餘額的差額`});return}let te=n.closest(`[data-bank-del]`);if(te){s.onDeleteBalance(Number(te.dataset.bankDel));return}n.closest(`[data-ledger-copy]`)&&Ct(e,l,d,f)},c.oninput=t=>{let n=t.target.closest(`[data-ledger-search]`);if(n){Re=n.value;let e=c.querySelector(`[data-ledger-results]`);e&&(e.innerHTML=_());return}if(!t.target.closest(`[data-ledger-bank]`))return;let r=tt(c,e),i=c.querySelector(`[data-bank-result]`);i&&(i.innerHTML=r?nt(r):`填好銀行餘額就會算差額`),c.querySelector(`[data-bank-save]`)?.toggleAttribute(`disabled`,!r);let a=c.querySelector(`[data-bank-adjust]`);a&&(a.hidden=!r?.diff)},c.onchange=e=>{let t=e.target,n=t.closest(`.adv-ledger-checklist`);if(!n)return;t.dataset.ledgerAll!==void 0&&n.querySelectorAll(`input[value]`).forEach(e=>e.checked=t.checked);let r=[...n.querySelectorAll(`input[value]:checked`)].map(e=>ee.get(Number(e.value))),i=r.reduce((e,t)=>e+(t?.amount||0),0),a=n.querySelector(`.adv-ledger-checklist__status`);a&&(a.textContent=r.length?`已選 ${r.length} 筆，合計 ${E(i)}`:a.dataset.hint||``),n.querySelector(`[data-ledger-check]`)?.toggleAttribute(`disabled`,!r.length)}}function Ce(e,t,n){let r=[];e.kind===`expense`&&(e.orig_currency&&r.push(`🌏 ${_e(e)}`),e.note&&r.push(d(G(e)?.label)),e.paid_by&&r.push(`${d(e.paid_by)}${e.method===`card`?`刷卡`:e.method===`own`?`自己付`:`轉帳`}`));let i=e.place_id==null?void 0:t.get(e.place_id);i&&r.push(`📍 ${d(i.name)}`);let a=e.trip_slug?n.get(e.trip_slug):void 0;return a&&r.push(`✈️ ${d(a.title)}`),e.is_drink&&r.push(`🧋 寶寶的飲料`),H(e)&&r.push(`🔺 大額`),e.kind===`expense`&&e.checked&&r.push(e.method===`own`?`✓ 已轉回`:`✓ 已核對`),r}function we(e,t,n){let r=Ce(e,t,n),i=e.kind===`expense`?e.amount<0:e.amount>0;return`
    <button type="button" class="adv-ledger-row ${H(e)?`adv-ledger-row--big`:``}" data-ledger-id="${e.id}" style="--cat-color:${G(e)?.color||`var(--adv-yellow)`}">
      <span class="adv-ledger-row__icon" aria-hidden="true">${be(e)}</span>
      <span class="adv-ledger-row__main">
        <span class="adv-ledger-row__title">${d(K(e))}</span>
        ${r.length?`<span class="adv-ledger-row__meta">${r.join(` · `)}</span>`:``}
      </span>
      <span class="adv-ledger-row__amt ${i?`adv-ledger-row__amt--in`:``}">${xe(e)}</span>
    </button>
  `}var Te=`<button type="button" class="adv-ledger-link" data-ledger-history>🕘 改帳紀錄（誰改了什麼、復原刪掉的帳）</button>`,q=!1;function Ee(){q=!1}function De(e){return`
    <div class="adv-ledger-pickhead">
      <span>勾選要刪除的帳，刪掉的可從改帳紀錄復原</span>
      <button type="button" class="adv-card-btn" data-ledger-pick="off">取消</button>
    </div>
    ${it([...e].sort((e,t)=>t.spent_on.localeCompare(e.spent_on)||t.id-e.id),`delete`,`🗑️ 刪除`,`勾選要刪除的幾筆`)}
  `}var Oe=7,ke=new Set,Ae=6;function je(e,t,n,r){let i=e=>we(e,n,r);if(t.length<Ae+3)return t.map(i).join(``);let a=new Map;t.filter(e=>e.kind===`expense`).forEach(e=>a.set(e.category||``,(a.get(e.category||``)||0)+e.amount));let o=[...a.entries()].sort((e,t)=>t[1]-e[1]).map(([e,t])=>{let n=e?_(e):null;return`<span>${n?.emoji||`📦`} ${d(n?.label||`其他`)} ${E(t)}</span>`}).join(``),s=[...t].sort((e,t)=>Math.abs(t.amount)-Math.abs(e.amount)||t.id-e.id),c=`more:${e}`;return`
    ${o?`<p class="adv-ledger-busy__cats">${o}</p>`:``}
    ${s.slice(0,Ae).map(i).join(``)}
    <details class="adv-ledger-busy__more" ${ke.has(c)?`open`:``}>
      <summary data-ledger-fold="${c}">其餘 ${t.length-Ae} 筆</summary>
      ${s.slice(Ae).map(i).join(``)}
    </details>
  `}function Me(e,t,n,r={}){let{withYear:i=!1,folding:a=!1}=r,o=new Map;return[...e].sort((e,t)=>t.spent_on.localeCompare(e.spent_on)||t.id-e.id).forEach(e=>o.set(e.spent_on,[...o.get(e.spent_on)||[],e])),[...o.entries()].map(([e,r],o)=>{let s=M(r.filter(e=>e.kind===`expense`)),c=a?je(e,r,t,n):r.map(e=>we(e,t,n)).join(``);return a&&o>=Oe?`
        <details class="adv-ledger-day adv-ledger-day--folded" ${ke.has(e)?`open`:``}>
          <summary class="adv-ledger-day__head" data-ledger-fold="${e}"><span>${k(e,i)}・${r.length} 筆</span>${s?`<span>小計 ${E(s)}</span>`:``}</summary>
          ${c}
        </details>
      `:`
      <div class="adv-ledger-day">
        <div class="adv-ledger-day__head"><span>${k(e,i)}</span>${s?`<span>小計 ${E(s)}</span>`:``}</div>
        ${c}
      </div>
    `}).join(``)}function Ne(e,t,n){return e.length?Me(e,t,n,{folding:!0})+`<button type="button" class="adv-ledger-link" data-ledger-pick="on">☑️ 一次選幾筆刪除</button><button type="button" class="adv-ledger-link" data-ledger-history>🕘 改帳紀錄（誰改了什麼、復原刪掉的帳）</button>`:`<p class="adv-empty">這個月還沒有記帳，按「＋ 記一筆」開始</p>${Te}`}var Pe=null;function Fe(e,t,n,r){let i=new Map;return t.filter(t=>t.visit_date?.slice(0,10)===e).forEach(e=>i.set(e.id,e)),n.forEach(e=>{let t=e.place_id==null?void 0:r.get(e.place_id);t&&i.set(t.id,t)}),[...i.values()]}function Ie(e,t,n,r,i){let a=C(),o=Pe?.startsWith(t)?Pe:a.startsWith(t)?a:null,[s,c]=t.split(`-`).map(Number),l=new Date(s,c-1,1).getDay(),u=U(t),d=new Map;e.forEach(e=>d.set(e.spent_on,[...d.get(e.spent_on)||[],e]));let f=e=>M((d.get(e)||[]).filter(e=>e.kind===`expense`)),p=Array.from({length:u},(e,n)=>`${t}-${T(n+1)}`),m=p.filter(e=>f(e)>0).length,h=M(e.filter(e=>e.kind===`expense`)),g=m?h/m*2:0,_=p.map((e,t)=>{let i=d.get(e)||[],s=f(e),c=Fe(e,n,i,r).length,l=i.some(e=>e.trip_slug);return`
      <button type="button" class="${[`adv-ledger-cal__cell`,e===o?`is-active`:``,e===a?`is-today`:``].filter(Boolean).join(` `)}" data-ledger-day="${e}" aria-pressed="${e===o}" aria-label="${k(e)}${s?` 花 ${E(s)}`:``}${c?`，去了 ${c} 個地方`:``}">
        <span class="adv-ledger-cal__num">${t+1}</span>
        <span class="adv-ledger-cal__amt">${s?W(s):``}</span>
        <span class="adv-ledger-cal__mark" aria-hidden="true">${l?`✈️`:``}${c?`📍`:``}</span>
        ${s>0&&g>0?`<span class="adv-ledger-cal__bar" style="--heat:${Math.min(1,Math.max(.15,s/g)).toFixed(2)}" aria-hidden="true"></span>`:``}
      </button>
    `}).join(``);return`
    <div class="adv-ledger-cal">
      <div class="adv-ledger-cal__main">
      <div class="adv-ledger-cal__grid">
        ${[...ae].map(e=>`<span class="adv-ledger-cal__wd">${e}</span>`).join(``)}
        ${`<span></span>`.repeat(l)}
        ${_}
      </div>
      <p class="adv-ledger-cal__legend">
        ${m?`${m} 天有花錢，平均一天 ${E(Math.round(h/m))}・色條滿格＝平均的兩倍以上・`:``}📍 去了哪・✈️ 旅行中
      </p>
      </div>
      ${o?Le(o,d.get(o)||[],n,r,i):``}
    </div>
  `}function Le(e,t,n,r,i){let a=Fe(e,n,t,r),o=M(t.filter(e=>e.kind===`expense`)),s=t.length?je(e,[...t].sort((e,t)=>t.id-e.id),r,i):`<p class="adv-empty">這天沒有記帳</p>`;return`
    <div class="adv-ledger-day adv-ledger-cal__day">
      <div class="adv-ledger-day__head"><span>${k(e)}・${t.length} 筆</span>${o?`<span>小計 ${E(o)}</span>`:``}</div>
      ${a.length?`<p class="adv-ledger-cal__places">${a.map(e=>`<span>${e.status===`done`?`📍`:`🗓️`} ${d(e.name)}</span>`).join(``)}</p>`:``}
      ${s}
      <button type="button" class="adv-card-btn" data-ledger-add-day="${e}">＋ 記這天的帳</button>
    </div>
  `}var Re=``,ze=200;function Be(){return`
    <div class="adv-ledger-search">
      <input type="search" class="adv-search-input" data-ledger-search value="${d(Re)}"
        placeholder="🔍 搜尋所有月份：備註、金額、地點、分類" aria-label="搜尋公帳" autocomplete="off" enterkeyhint="search" />
    </div>`}function Ve(e,t,n,r){let i=e.place_id==null?void 0:n.get(e.place_id),a=e.trip_slug?r.get(e.trip_slug):void 0,o=[K(e),e.note,G(e)?.label,i?.name,a?.title,e.paid_by,wt[e.kind],e.method?p[e.method]:``,e.orig_currency].filter(Boolean).join(` `).toLowerCase();return t.every(t=>{if(o.includes(t))return!0;let n=t.replace(/[$,，＄]/g,``);if(!/^\d+(\.\d+)?$/.test(n))return!1;let r=Number(n);return Math.abs(e.amount)===r||e.orig_amount!=null&&Math.abs(Number(e.orig_amount))===r})}function He(e,t,n,r){let i=t.trim().toLowerCase().split(/\s+/),a=e.filter(e=>Ve(e,i,n,r));if(!a.length)return`<p class="adv-empty">所有月份都找不到符合的帳</p>`;let o=[...a].sort((e,t)=>t.spent_on.localeCompare(e.spent_on)||t.id-e.id).slice(0,ze),s=M(a.filter(e=>e.kind===`expense`));return`
    <p class="adv-ledger-sub">找到 ${a.length} 筆${s?`・支出合計 <b>${E(s)}</b>`:``}${a.length>ze?`・只列最近 ${ze} 筆，多打幾個字縮小範圍`:``}</p>
    ${Me(o,n,r,{withYear:!0})}`}function Ue(t,n){return e(t,n,Object.entries(b).map(([e,t])=>({key:e,budget:t.budget}))).map(e=>({...e,cfg:b[e.key]}))}function We(e,t){let n=ee();return n?{budget:n,spent:M(N(e,t))}:null}var Ge=(e,t)=>s(e,t,E);function Ke(e,t){let n=We(e,t),r=Ue(e,t).filter(e=>e.spent>=e.budget*o),i=[...n&&n.spent>=n.budget*.9?[`<span>🎯 這個月總共 ${Ge(n.spent,n.budget)}</span>`]:[],...r.map(e=>`<span>${d(e.cfg.emoji)} ${d(e.cfg.label)} ${Ge(e.spent,e.budget)}</span>`)];return i.length?`<div class="adv-ledger-remind adv-ledger-remind--budget">${i.join(``)}</div>`:``}var qe=`<svg viewBox="0 0 24 32" aria-hidden="true"><path class="adv-drink-cup__straw" d="M14 9 16 2h4" /><path class="adv-drink-cup__body" d="M4 9h16l-2 20a2 2 0 0 1-2 1.8H8A2 2 0 0 1 6 29Z" /><path class="adv-drink-cup__lid" d="M2.5 9h19" /></svg>`;function Je(e){let t=Math.max(2,e);return`<span class="adv-drink-cups" role="img" aria-label="本週喝了 ${e} 次，上限 2 次">${Array.from({length:t},(t,n)=>`<span class="adv-drink-cup ${n>=e?`is-empty`:n>=2?`is-over`:`is-full`}">${qe}</span>`).join(``)}</span>`}function Ye(e,t){let n=r(e,t);return n==null?``:n?`🌱 已經 <b>${n}</b> 天沒喝`:`今天喝過`}function Xe(e){let t=C(),n=x(e,t,1)[0].count,r=Ye(e,t);return`
    <div class="adv-drink-row">
      ${Je(n)}
      <span class="adv-drink-row__text">
        <span class="adv-drink-row__count">🧋 本週 <b>${n}</b>／2</span>
        ${r?`<span class="adv-drink-row__free">${r}</span>`:``}
      </span>
    </div>`}function Ze(e){return`<div class="adv-drink-strip">${Xe(e)}</div>`}var Qe=8;function $e(e,t){let n=x(e,C(),Qe),r=Math.max(3,...n.map(e=>e.count)),i=X-Z-dt,a=e=>Z+(1-e/r)*i,o=Z+i,s=Y/n.length,c=Math.min(28,s*.62),u=n.map((e,t)=>{let r=s*t+(s-c)/2,i=e.count>2,l=`${Number(e.start.slice(5,7))}/${Number(e.start.slice(8))}`;return`
      <g class="adv-drink-chart__col ${i?`is-over`:``} ${t===n.length-1?`is-current`:``}">
        <title>${l} 那週：${e.count} 次</title>
        ${e.count?`<rect class="adv-drink-chart__bar" x="${r}" y="${a(e.count)}" width="${c}" height="${o-a(e.count)}" rx="4" />`:``}
        <text x="${r+c/2}" y="${a(e.count)-4}" text-anchor="middle">${e.count}</text>
        <text class="adv-trend__month" x="${r+c/2}" y="${X-4}" text-anchor="middle">${l}</text>
      </g>`}).join(``),d=n.filter(e=>e.count<=2).length,f=N(e,t).filter(l);return`
    <section class="adv-ledger-box adv-drink-box">
      <h4 class="adv-ledger-box__title">🧋 寶寶的飲料</h4>
      ${Xe(e)}
      <svg class="adv-trend adv-drink-chart" viewBox="0 0 ${Y} ${X}" role="img" aria-label="最近 ${n.length} 週每週喝飲料次數長條圖，上限 2 次">
        <line class="adv-trend__axis" x1="0" x2="${Y}" y1="${o}" y2="${o}" />
        <line class="adv-drink-chart__limit" x1="0" x2="${Y}" y1="${a(2)}" y2="${a(2)}" />
        ${u}
      </svg>
      <p class="adv-ledger-sub">最近 ${n.length} 週守住 <b>${d}</b> 週・虛線是一週 2 次</p>
      <p class="adv-ledger-sub">${O(t)}喝了 <b>${f.length}</b> 次・花 <b>${E(M(f))}</b></p>
    </section>`}function et(e,t,n){let r=We(e,t),i=Ue(e,t);if(!r&&!i.length)return`<section class="adv-ledger-box"><h4 class="adv-ledger-box__title">🎯 預算</h4><p class="adv-ledger-sub">還沒設定。到「⚙️ 分類」幫分類設每月上限，這裡就會出現進度條。</p></section>`;let o=t===w(),s=U(t),c=new Date().getDate(),l=o?c/s*100:0,u=(e,t,n,r)=>{let i=n>r,s=r-n,c=a(n,r,C());return`
      <div class="adv-ledger-bar ${i?`adv-ledger-bar--over`:``}" style="--cat-color:${t}">
        <span class="adv-ledger-bar__label">${e}</span>
        <span class="adv-ledger-bar__track">
          <span class="adv-ledger-bar__fill" style="width:${Math.min(100,Math.max(0,n/r*100))}%"></span>
          ${l?`<span class="adv-ledger-bar__pace" style="left:${l}%" title="照天數到今天該用到這裡"></span>`:``}
        </span>
        <span class="adv-ledger-bar__amt">${E(n)}<small>／${E(r)}</small></span>
        <span class="adv-ledger-bar__note">${i?`超過 ${E(-s)}`:o?`還能花 ${E(s)}，剩 ${c.daysLeft} 天每天約 ${E(c.perDay)}`:`剩 ${E(s)}`}</span>
      </div>`},f=r&&n?`<p class="adv-ledger-sub">🔮 照目前速度月底約 ${E(n.total)}，${n.total>r.budget?`會超過 ${E(n.total-r.budget)}`:`還會剩 ${E(r.budget-n.total)}`}</p>`:``,p=i.reduce((e,t)=>e+t.spent,0),m=i.reduce((e,t)=>e+t.budget,0);return`
    <section class="adv-ledger-box">
      <h4 class="adv-ledger-box__title">🎯 預算</h4>
      ${r?`<div class="adv-ledger-bars">${u(`🎯 總預算`,`var(--adv-coral)`,r.spent,r.budget)}</div>${f}`:``}
      ${i.length?`
        <div class="adv-ledger-bars">${i.map(e=>u(`${d(e.cfg.emoji)} ${d(e.cfg.label)}`,e.cfg.color,e.spent,e.budget)).join(``)}</div>
        <p class="adv-ledger-sub">有設預算的分類合計 ${E(p)}／${E(m)}</p>`:``}
      ${l?`<p class="adv-ledger-sub">直線是照天數到今天該用到的位置</p>`:``}
    </section>`}function tt(e,t){let n=e.querySelector(`[data-ledger-bank]`);if(!n)return null;let r=e=>n.querySelector(e)?.value.trim()||``,i=r(`[data-bank-date]`),a=r(`[data-bank-bank]`);if(!i||!a)return null;let o=Math.round($(a)),s=Math.round($(r(`[data-bank-card]`))),c=F(t,i);return{date:i,bank:o,card:s,book:c,diff:V({bank:o,card_owed:s,own_pending:0},c)}}function nt(e){let t=e.bank-e.card;return`
    銀行 ${E(e.bank)} − 卡費未繳 ${E(e.card)} ＝ <b>${E(t)}</b>
    <br>帳上算到 ${k(e.date)} 是 <b>${E(e.book)}</b>・<b class="${e.diff?`adv-ledger-warn`:``}">${ye(e.diff)}</b>`}function rt(e,t){let n=t.slice(0,6).map(t=>{let n=V(t,F(e,t.checked_on)),r=V(t,t.book_balance);return`
      <li>
        <span>${k(t.checked_on)} 銀行 ${E(t.bank)}${t.created_by?` <small>${d(t.created_by)}</small>`:``}
          <br><small class="${n?`adv-ledger-warn`:``}">現在${ye(n)}${r===n?``:`（記錄時${r?`差 ${E(r)}`:`對得上`}，之後這天以前的帳有變動）`}</small></span>
        <button type="button" class="adv-lcat-btn" data-bank-del="${t.id}" aria-label="刪除這個核對點">✕</button>
      </li>`}).join(``);return`
    <div class="adv-ledger-gap"></div>
    <div class="adv-ledger-subhead">🏦 對銀行餘額</div>
    <p class="adv-modal-hint adv-ledger-hint">打開網銀看公帳帳戶餘額，再看信用卡 App 還沒繳的金額（含未出帳）。對得上就記一個核對點；之後有人改了那天以前的帳，這裡會提醒。</p>
    <div class="adv-ledger-bank" data-ledger-bank>
      <label>日期<input type="date" data-bank-date value="${C()}" max="${C()}" /></label>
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
          <span class="adv-ledger-check__date">${k(e.spent_on)}</span>
          <span class="adv-ledger-check__title">${be(e)} ${d(K(e))}${e.paid_by?` <small>${d(e.paid_by)}</small>`:``}${e.orig_currency?` <small>🌏 ${_e(e)}（台幣是估的，照帳單改）</small>`:``}</span>
          <span class="adv-ledger-check__amt">${xe(e)}</span>
        </label>`).join(``)}
      <div class="adv-ledger-checklist__bar">
        <span class="adv-ledger-checklist__status" data-hint="${r}">${r}</span>
        <button type="button" class="adv-card-btn ${t===`on`?`adv-card-btn--primary`:t===`delete`?`adv-card-btn--danger`:``}" data-ledger-check="${t}" disabled>${n}</button>
      </div>
    </div>
  `}function at(e){let t=new Map;e.forEach(e=>{let n=A(e.spent_on);t.set(n,[...t.get(n)||[],e])});let n=C();return[...t.entries()].map(([e,t])=>{let[r,i,a]=e.split(`-`).map(Number),o=r===Number(n.slice(0,4))?``:`${r}/`;return`
      <div class="adv-ledger-sub adv-ledger-period"><span>${e<n?`📄 ${o}${i}/${a} 結帳的帳單（${j(e)}）`:`🕒 未出帳（${j(e)}，${i}/${a} 結帳）`}</span><span>${t.length} 筆・<b>${E(M(t))}</b></span></div>
      ${it(t,`on`)}`}).join(``)}function ot(e,t,n){let r=(e,t)=>e.spent_on.localeCompare(t.spent_on)||e.id-t.id;return`
    <div class="adv-ledger-subhead">🤝 誰出了多少（到今天）</div>
    ${le(n,C(),``)}
    <div class="adv-ledger-gap"></div>
    <div class="adv-ledger-subhead">💳 對信用卡帳單</div>
    <p class="adv-modal-hint adv-ledger-hint">打開信用卡帳單逐筆對：對得上就勾起來。帳單上有、這裡沒有的就是漏記，按「＋ 記一筆」補上；金額不同就點流水那筆改掉。依每月 6 號結帳分期，結帳日前一兩天刷的可能入帳在下一期。</p>
    ${e.length?`<div class="adv-ledger-subhead">待核對 ${e.length} 筆・合計 ${E(M(e))}</div>${at([...e].sort(r))}`:`<p class="adv-empty">🎉 刷卡紀錄都核對過了</p>`}
    ${t.length?`
      <details class="adv-ledger-done">
        <summary>本月已核對 ${t.length} 筆</summary>
        ${it([...t].sort(r),`off`)}
      </details>`:``}
  `}function st(e,t,n,r){let i=N(e,t),a=N(e,D(t,-1)),o=[...new Set([...Object.keys(b),...i.map(e=>e.category).filter(e=>!!e)])].map(e=>{let t=i.filter(t=>t.category===e);return{key:e,amount:M(t),count:t.length,lastAmount:M(a.filter(t=>t.category===e))}}).filter(e=>e.amount!==0||e.count>0).sort((e,t)=>t.amount-e.amount),s=(e,t)=>{let n=new Map;return e.forEach(e=>{let r=t(e);r!=null&&n.set(r,[...n.get(r)||[],e])}),[...n.entries()]};return{total:M(i),lastTotal:M(a),count:i.length,days:new Set(i.map(e=>e.spent_on)).size,categories:o,top:[...i].sort((e,t)=>t.amount-e.amount).slice(0,5),places:s(i,e=>e.place_id).map(([e,t])=>({name:n.get(e)?.name||`已刪除的地點`,amount:M(t),count:t.length})).sort((e,t)=>t.amount-e.amount).slice(0,8),trips:s(i,e=>e.trip_slug).map(([e,t])=>({title:r.get(e)?.title||e,amount:M(t)})).sort((e,t)=>t.amount-e.amount),selfPaid:M(i.filter(P)),special:M(i.filter(e=>e.is_special)),deposited:M(e.filter(e=>e.kind===`deposit`&&e.spent_on.startsWith(t))),balance:I(e,t)}}function ct(e,t){if(!t)return`上個月沒有紀錄`;let n=e-t;if(!n)return`跟上個月一樣`;let r=Math.round(Math.abs(n)/t*100);return`比上個月${n>0?`多`:`少`} ${E(Math.abs(n))}（${r}%）`}function lt(e,t){if(t!==w())return null;let n=new Date().getDate(),r=U(t),i=N(e,t),a=[1,2,3].map(e=>D(t,-e)).map(t=>({m:t,list:N(e,t)})).filter(e=>e.list.length),o=n/r,s=e=>{let t=t=>M(t.filter(t=>!H(t)&&e(t))),r=t(i)/n,s=a.map(e=>t(e.list)/U(e.m));return s.length?o*r+(1-o)*(s.reduce((e,t)=>e+t,0)/s.length):r},c=s(()=>!0),l=r-n;return{total:Math.round(M(i)+c*l),big:M(i.filter(H)),daily:Math.round(c),remaining:l,balance:Math.round(I(e,t)-s(e=>!P(e))*l),basis:a.length?`本月和前 ${a.length} 個月的平均`:`本月到今天的速度`}}function ut(e,t){let n=e.reduce((e,t)=>t.spent_on<e?t.spent_on:e,t).slice(0,7),r=[];for(let e=t;r.length<12&&e>=n;e=D(e,-1))r.unshift(e);return r}var J=``,Y=320,X=150,Z=16,dt=18;function ft(e,t,n){let r=ut(e,t),i=r.flatMap(t=>N(e,t)),a=[...new Set(i.map(e=>e.category).filter(e=>!!e))];J&&!a.includes(J)&&(J=``);let o=r.map(t=>M(N(e,t).filter(e=>!J||e.category===J))),s=!J&&n?n.total:0,c=Math.max(1,...o,s),l=X-Z-dt,u=e=>Z+(1-Math.max(0,e)/c)*l,f=Z+l,p=Y/r.length,m=Math.min(28,p*.62),h=J?_(J).color:``,g=r.map((e,n)=>{let i=o[n],a=p*n+(p-m)/2,c=s>0&&n===r.length-1,l=u(Math.max(i,c?s:0));return`
      <g class="adv-trend__col ${e===t?`is-current`:``}" data-ledger-goto="${e}">
        <title>${O(e)}：${E(i)}${c?`（預估整月 ${E(s)}）`:``}</title>
        <rect class="adv-trend__hit" x="${p*n}" y="0" width="${p}" height="${X}" />
        ${c?`<rect class="adv-trend__est" x="${a}" y="${u(s)}" width="${m}" height="${f-u(s)}" rx="4" />`:``}
        <rect class="adv-trend__bar" x="${a}" y="${u(i)}" width="${m}" height="${f-u(i)}" rx="4" ${h?`style="fill:${h}"`:``} />
        ${i||c?`<text x="${a+m/2}" y="${l-4}" text-anchor="middle">${W(c?s:i)}${c?`?`:``}</text>`:``}
        <text class="adv-trend__month" x="${a+m/2}" y="${X-4}" text-anchor="middle">${Number(e.slice(5))}月</text>
      </g>`}).join(``),v=r.filter(e=>e<w()).map(e=>o[r.indexOf(e)]),ee=v.length?Math.round(v.reduce((e,t)=>e+t,0)/v.length):0,y=(e,t)=>`<button type="button" class="adv-guide-season ${J===e?`is-active`:``}" data-ledger-trend-cat="${e}" aria-pressed="${J===e}">${t}</button>`;return`
    <section class="adv-ledger-box" data-ledger-trend>
      <h4 class="adv-ledger-box__title">📈 每月花費</h4>
      <div class="adv-ledger-chips adv-trend__cats">
        ${y(``,`全部`)}
        ${a.map(e=>y(e,`${_(e).emoji} ${d(_(e).label)}`)).join(``)}
      </div>
      <svg class="adv-trend" viewBox="0 0 ${Y} ${X}" role="img" aria-label="近 ${r.length} 個月${J?d(_(J).label):``}花費長條圖">
        <line class="adv-trend__axis" x1="0" x2="${Y}" y1="${f}" y2="${f}" />
        ${g}
      </svg>
      <p class="adv-ledger-sub">${ee?`已過完的 ${v.length} 個月平均每月 <b>${E(ee)}</b>`:`下個月起就看得到平均`}${s?`・虛線框是本月預估`:``}・點長條看那個月</p>
    </section>`}function pt(e,t,n){let r=ut(e,t);if(r.length<2)return``;let i=r.map(t=>I(e,t)),a=n?[...i,n.balance]:i,o=Math.min(0,...a),s=Math.max(1,...a),c=X-Z-dt,l=e=>Z+(s-e)/(s-o||1)*c,u=Y/r.length,d=e=>u*e+u/2,f=r.length-1,p=i.map((e,t)=>`${d(t)},${l(e)}`).join(` `);return`
    <section class="adv-ledger-box">
      <h4 class="adv-ledger-box__title">🐷 公帳餘額走勢</h4>
      <svg class="adv-trend" viewBox="0 0 ${Y} ${X}" role="img" aria-label="近 ${r.length} 個月月底公帳餘額折線圖">
        ${o<0?`<line class="adv-trend__target" x1="0" x2="${Y}" y1="${l(0)}" y2="${l(0)}" />`:``}
        <polyline class="adv-trend__line" points="${p}" />
        ${n?`<line class="adv-trend__line adv-trend__line--est" x1="${d(f)}" y1="${l(i[f])}" x2="${d(f)+u*.42}" y2="${l(n.balance)}" />`:``}
        ${r.map((e,n)=>`
          <g class="adv-trend__col ${e===t?`is-current`:``}" data-ledger-goto="${e}">
            <title>${O(e)}月底：${E(i[n])}</title>
            <rect class="adv-trend__hit" x="${u*n}" y="0" width="${u}" height="${X}" />
            <circle class="adv-trend__dot" cx="${d(n)}" cy="${l(i[n])}" r="${e===t?5:3.5}" />
            ${n===f||e===t?`<text x="${d(n)-7}" y="${l(i[n])-7}" text-anchor="end">${W(i[n])}</text>`:``}
            <text class="adv-trend__month" x="${d(n)}" y="${X-4}" text-anchor="middle">${Number(e.slice(5))}月</text>
          </g>`).join(``)}
      </svg>
      <p class="adv-ledger-sub">每個月底的餘額${n?`・虛線是本月底預估 ${E(n.balance)}`:``}</p>
    </section>`}function mt(e,t){return`
    <section class="adv-ledger-box">
      <h4 class="adv-ledger-box__title">🔮 這個月預估</h4>
      <p class="adv-ledger-big">${E(e.total)}</p>
      <p class="adv-ledger-sub">已花 ${E(t)}，剩 ${e.remaining} 天，每天約 ${E(e.daily)}（照${e.basis}）</p>
      ${e.big?`<p class="adv-ledger-sub">已記的大額 ${E(e.big)} 算進去了，但不拿來推每天的速度</p>`:``}
      <p class="adv-ledger-sub">月底公帳預計還有 <b>${E(e.balance)}</b>（還沒記的入金不算）</p>
      ${e.balance<0?`<p class="adv-ledger-sub adv-ledger-warn">照這個速度月底會不夠，要補錢或省一點</p>`:``}
    </section>`}var ht={expense:`支出`,deposit:`入金`,adjust:`調整`},gt={card:`公帳卡`,account:`公帳帳戶`,own:`自己付`};function Q(e,t=!1){let n=e==null?``:String(e);return t&&/^[=+\-@]/.test(n)&&(n=`'${n}`),/[",\r\n]/.test(n)?`"${n.replace(/"/g,`""`)}"`:n}function _t(e,t,n,r){if(!e.length){S(`沒有可以下載的帳`);return}let i=[`日期`,`類型`,`分類`,`金額`,`公帳增減`,`付款方式`,`誰付`,`備註`,`地點`,`旅行`,`已核對／已轉回`,`外幣`,`原幣金額`],a=[...e].sort((e,t)=>e.spent_on.localeCompare(t.spent_on)||e.id-t.id).map(e=>[Q(e.spent_on),Q(ht[e.kind]),Q(e.category?_(e.category).label:``,!0),Q(e.amount),Q(se(e)),Q(gt[e.method]||e.method),Q(e.paid_by,!0),Q(e.note,!0),Q(e.place_id==null?``:n.get(e.place_id)?.name||`已刪除的地點`,!0),Q(e.trip_slug?r.get(e.trip_slug)?.title||e.trip_slug:``,!0),Q(e.kind===`expense`&&e.checked?`是`:``),Q(e.orig_currency),Q(e.orig_amount)].join(`,`)),o=new Blob([`﻿`+[i.join(`,`),...a].join(`\r
`)],{type:`text/csv;charset=utf-8`}),s=URL.createObjectURL(o),c=document.createElement(`a`);c.href=s,c.download=t,document.body.appendChild(c),c.click(),c.remove(),setTimeout(()=>URL.revokeObjectURL(s),1e3),S(`已下載 ${e.length} 筆`)}function vt(e,t){let n=e.filter(e=>e.amount>0),r=n.reduce((e,t)=>e+t.amount,0);if(!r)return``;let i=(e,t)=>`${(e*Math.sin(t)).toFixed(2)} ${(-e*Math.cos(t)).toFixed(2)}`,a=0,o=n.map(e=>{let t=_(e.key),n=e.amount/r,o=a+n*Math.PI*2,s=o-a>Math.PI?1:0,c=n>=.9999?`<path d="M0 -80A80 80 0 1 1 0 80A80 80 0 1 1 0 -80ZM0 -46A46 46 0 1 0 0 46A46 46 0 1 0 0 -46Z" fill-rule="evenodd"/>`:`<path d="M${i(80,a)}A80 80 0 ${s} 1 ${i(80,o)}L${i(46,o)}A46 46 0 ${s} 0 ${i(46,a)}Z"/>`,l=(a+o)/2,u=n>=.08?`<text x="${(126/2*Math.sin(l)).toFixed(1)}" y="${(-63*Math.cos(l)).toFixed(1)}">${t.emoji}</text>`:``;a=o;let f=`<g class="adv-ledger-donut__info"><text y="-14">${t.emoji} ${d(t.label)}</text><text class="adv-ledger-donut__total" y="4">${E(e.amount)}</text><text class="adv-ledger-donut__sub" y="21">${Math.round(n*100)}%</text></g>`;return`<g class="adv-ledger-donut__slice" tabindex="0" style="--cat-color:${t.color}"><title>${d(t.label)} ${Math.round(n*100)}%・${E(e.amount)}</title>${c}${u}${f}</g>`}).join(``);return`
    <svg class="adv-ledger-donut" viewBox="-86 -86 172 172" role="img" aria-label="各分類佔比">
      <g class="adv-ledger-donut__center">
        <text class="adv-ledger-donut__total" y="-2">${E(t)}</text>
        <text class="adv-ledger-donut__sub" y="16">本月花費</text>
      </g>
      ${o}
    </svg>`}function yt(e,t,n,r,i,a){let o=st(e,r,i,a),s=lt(e,r),c=e.length?$e(e,r)+ft(e,r,s)+pt(e,r,s):``,l=he(e,t,r)+ge(n,r);if(!o.count&&!o.deposited){let e=l+c;return`<p class="adv-empty">這個月還沒有公帳紀錄，回顧會在記帳後出現</p>${e?`<div class="adv-ledger-review">${e}</div>${St(!1)}`:``}`}let u=Math.max(1,...o.categories.map(e=>e.amount)),p=N(e,r).filter(H),m=[...o.categories].sort((e,t)=>t.count-e.count)[0],h=(e,t)=>`<section class="adv-ledger-box"><h4 class="adv-ledger-box__title">${e}</h4>${t}</section>`,g=[h(`🧾 這個月`,`
      <p class="adv-ledger-big">${E(o.total)}</p>
      <p class="adv-ledger-sub">${ct(o.total,o.lastTotal)}・${o.count} 筆・${o.days} 天有花錢</p>
      ${m&&m.count>1?`<p class="adv-ledger-sub">最常記的是 ${_(m.key).emoji} ${_(m.key).label} ×${m.count}</p>`:``}
    `)];s&&o.count&&g.push(mt(s,o.total)),g.push(et(e,r,s));let v=g.length;if(o.categories.length){v++;let e=vt(o.categories,o.total);g.push(h(`🍰 花在哪裡`,`${e}<div class="adv-ledger-bars">${o.categories.map(e=>{let t=_(e.key),n=o.total?Math.round(e.amount/o.total*100):0,r=e.amount-e.lastAmount;return`
        <div class="adv-ledger-bar" style="--cat-color:${t.color}">
          <span class="adv-ledger-bar__label">${t.emoji} ${t.label}</span>
          <span class="adv-ledger-bar__track"><span class="adv-ledger-bar__fill" style="width:${Math.max(0,e.amount/u*100)}%"></span></span>
          <span class="adv-ledger-bar__amt">${E(e.amount)}<small>${n>0?`${n}%`:`退款`}${e.lastAmount&&r?`・${r>0?`+`:`−`}${E(Math.abs(r))}`:``}</small></span>
        </div>`}).join(``)}</div>`))}return o.top.length&&g.push(h(`🏅 最大的幾筆`,`${p.length?`<p class="adv-ledger-sub adv-ledger-sub--top">🔺 大額（${E(f)} 以上）${p.length} 筆・共 <b>${E(M(p))}</b>，佔本月 ${o.total>0?Math.round(M(p)/o.total*100):0}%</p>`:``}<ol class="adv-ledger-top">${o.top.map(e=>`<li><span>${k(e.spent_on)} ${be(e)} ${d(K(e))}${H(e)?` 🔺`:``}</span><b>${E(e.amount)}</b></li>`).join(``)}</ol>`)),o.places.length&&g.push(h(`📍 去了哪些地方`,`<ul class="adv-ledger-top">${o.places.map(e=>`<li><span>${d(e.name)}${e.count>1?` ×${e.count}`:``}</span><b>${E(e.amount)}</b></li>`).join(``)}</ul>`)),o.trips.length&&g.push(h(`✈️ 旅行`,`<ul class="adv-ledger-top">${o.trips.map(e=>`<li><span>${d(e.title)}</span><b>${E(e.amount)}</b></li>`).join(``)}</ul>`)),l&&g.push(l),g.push(h(`🤝 誰出了多少`,le(e,`${r}-31`,`累計到${O(r)}底：`))),g.push(h(`🐷 公帳`,`
    <p class="adv-ledger-sub">入金 ${E(o.deposited)} − 公帳付的花費 ${E(o.total-o.selfPaid)} ＝ 本月結餘 <b>${E(o.deposited-o.total+o.selfPaid)}</b>${o.selfPaid?`（另外自己付 ${E(o.selfPaid)}，不從公帳出）`:``}</p>
    <p class="adv-ledger-sub">到月底公帳還有 <b>${E(o.balance)}</b></p>
  `)),g.splice(v,0,c),`
    <div class="adv-ledger-review">${g.join(``)}</div>
    ${St(!0)}
  `}function bt(e){let t=e.querySelector(`.adv-ledger-review`);if(!t||!window.matchMedia(`(min-width: 900px)`).matches)return;let n=[...t.children],r=[0,1].map(()=>{let e=document.createElement(`div`);return e.className=`adv-ledger-review__col`,e});t.append(...r);for(let e of n){let[t,n]=r;(t.offsetHeight<=n.offsetHeight?t:n).appendChild(e)}}function xt(e,t){let n=e.querySelector(`.adv-ledger-review`);if(!n)return;document.getElementById(`adv-ledger-print`)?.remove();let r=document.createElement(`div`);r.id=`adv-ledger-print`,r.innerHTML=`
    <h1 class="adv-ledger-print__title">💰 ${O(t)}公帳回顧</h1>
    <p class="adv-ledger-sub">${C()} 印出</p>`,r.appendChild(n.cloneNode(!0)),document.body.appendChild(r),document.documentElement.classList.add(`adv-printing`);let i=()=>{r.remove(),document.documentElement.classList.remove(`adv-printing`),window.removeEventListener(`afterprint`,i)};window.addEventListener(`afterprint`,i),window.print()}function St(e){return`
    <div class="adv-ledger-actions">
      ${e?`<button type="button" class="adv-card-btn" data-ledger-copy>📋 複製成文字（貼到 LINE）</button>`:``}
      <button type="button" class="adv-card-btn" data-ledger-pdf title="列印視窗的印表機選「另存為 PDF」">📄 存 PDF</button>
      <button type="button" class="adv-card-btn" data-ledger-csv="month">⬇️ 下載本月 CSV</button>
      <button type="button" class="adv-card-btn" data-ledger-csv="all">⬇️ 下載全部 CSV</button>
      <button type="button" class="adv-card-btn" data-ledger-history>🕘 改帳紀錄</button>
    </div>`}function Ct(e,t,n,r){let i=st(e,t,n,r),a=[`💰 公帳回顧｜${O(t)}`,`花了 ${E(i.total)}，${ct(i.total,i.lastTotal)}`,``,...i.categories.map(e=>`${_(e.key).emoji} ${_(e.key).label} ${E(e.amount)}（${i.total?Math.round(e.amount/i.total*100):0}%）`)];i.top.length&&a.push(``,`最大的幾筆：`,...i.top.map((e,t)=>`${t+1}. ${K(e)} ${E(e.amount)}`)),i.places.length&&a.push(``,`去了：${i.places.map(e=>e.name).join(`、`)}`),a.push(``,`入金 ${E(i.deposited)} − 公帳付的花費 ${E(i.total-i.selfPaid)} ＝ 結餘 ${E(i.deposited-i.total+i.selfPaid)}${i.selfPaid?`（另外自己付 ${E(i.selfPaid)}）`:``}`,`公帳還有 ${E(i.balance)}`);let o=lt(e,t);o&&a.push(``,`🔮 照目前速度，這個月約花 ${E(o.total)}，月底公帳預計 ${E(o.balance)}`),navigator.clipboard.writeText(a.join(`
`)).then(()=>S(`已複製，可以貼到 LINE 了`),()=>S(`複製失敗`))}var wt={expense:`💸 支出`,deposit:`💰 入金`,adjust:`⚖️ 調整`};function $(e){let t=e.split(`+`).reduce((e,t)=>e+(Number(t.replace(/[^\d.]/g,``))||0),0);return e.trim().startsWith(`-`)?-t:t}var Tt=`adv-fx-`;async function Et(e){let t=C(),n=null;try{n=JSON.parse(localStorage.getItem(Tt+e)||`null`)}catch{n=null}if(n?.date===t)return{rate:n.rate,fresh:!0};try{let n=(await(await fetch(`https://open.er-api.com/v6/latest/${e}`)).json()).rates?.TWD;if(!n)throw Error(`沒有 TWD 匯率`);try{localStorage.setItem(Tt+e,JSON.stringify({rate:n,date:t}))}catch{}return{rate:n,fresh:!0}}catch(e){return console.error(`查匯率失敗`,e),n?{rate:n.rate,fresh:!1}:null}}var Dt=[[`kind`,`種類`],[`spent_on`,`日期`],[`amount`,`金額`],[`orig_amount`,`原幣金額`],[`orig_currency`,`幣別`],[`category`,`分類`],[`method`,`付款方式`],[`paid_by`,`誰付`],[`note`,`備註`],[`place_id`,`地點`],[`trip_slug`,`旅行`],[`is_special`,`特別的日子`],[`is_drink`,`寶寶的飲料`]];function Ot(e,t,n){if(t==null||t===``)return`（空白）`;switch(e){case`kind`:return wt[t]||String(t);case`spent_on`:return k(String(t));case`amount`:return E(Number(t));case`category`:return _(String(t)).label;case`method`:return p[t]||String(t);case`place_id`:return n.placeById.get(Number(t))?.name||`已刪除的地點`;case`trip_slug`:return n.tripBySlug.get(String(t))?.title||String(t);case`is_special`:case`is_drink`:return t?`是`:`否`;default:return String(t)}}function kt(e,t){let{old_row:n,new_row:r}=e;if(e.op!==`update`||!n||!r)return[];let i=Dt.filter(([e])=>String(n[e]??``)!==String(r[e]??``)).map(([e,i])=>`${i} ${d(Ot(e,n[e],t))} → ${d(Ot(e,r[e],t))}`);if(n.checked!==r.checked){let e=r.method===`own`;i.push(r.checked?e?`✓ 標記已轉回`:`✓ 標記已核對`:e?`取消已轉回`:`取消核對`)}return i}function At(e){let t=new Date(e);return`${t.getMonth()+1}/${t.getDate()} ${T(t.getHours())}:${T(t.getMinutes())}`}var jt={update:`✏️ 改了`,delete:`🗑️ 刪除`,restore:`↩️ 復原`};function Mt(e,t,n){let r=e.new_row||e.old_row,i=kt(e,t),a=r&&n.withTitle?` ${be(r)} ${d(K(r))} ${xe(r)}`:``;return`
    <li class="adv-ledger-hist__item">
      <span class="adv-ledger-hist__when">${At(e.changed_at)}${e.changed_by?`・${d(e.changed_by)}`:``}</span>
      <span class="adv-ledger-hist__what">${jt[e.op]}${a}${r&&e.op!==`update`&&n.withTitle?`<small>（${k(r.spent_on)}）</small>`:``}
        ${i.length?`<small>${i.join(`、`)}</small>`:``}</span>
      ${n.restorable?`<button type="button" class="adv-card-btn" data-restore="${e.id}">↩️ 復原</button>`:``}
    </li>`}function Nt(e){return new Promise(t=>{let n=e.existing||e.preset||{},r=n.kind||`expense`,i=new Map(e.places.map(e=>[e.id,e])),a=n.place_id??null,o=e=>{let t=e==null?void 0:i.get(e);return t?g(t.category):null},s=n.category||(e.existing?null:o(a)),c=n.paid_by??e.identity,l=n.method||`card`,u=(n.amount??0)<0,f=n.orig_currency||``,m=n.orig_amount==null?null:Math.abs(Number(n.orig_amount)),v=n.amount?Math.abs(n.amount):null,ee=new Map(e.trips.map(e=>[e.slug,e])),y=e.existing&&e.balances?ve(e.entries,e.balances):null,x=!!(y&&e.existing&&e.existing.spent_on<=y),te=864e5,re=[[`今天`,C()],[`昨天`,C(new Date(Date.now()-te))],[`前天`,C(new Date(Date.now()-2*te))]],S=n.spent_on||C(),w=[];if(!e.existing){let t=new Set;for(let n of e.entries){if(w.length>=8)break;n.kind!==`expense`||!n.note||n.amount<=0||t.has(n.note)||(t.add(n.note),w.push(n))}}let ae=Object.entries(b).filter(([e,t])=>!t.hidden||e===s);s&&!b[s]&&ae.push([s,_(s)]);let T=(e,t,n,r)=>`<button type="button" role="radio" class="adv-guide-season ${r?`is-active`:``}" ${e}="${d(t)}" aria-checked="${r}">${n}</button>`,D=!!(n.place_id||n.trip_slug||n.is_special||u),{root:O,close:oe}=h(`
      <div class="adv-lf-head">
        <h3>${e.existing?`修改這筆`:`記一筆`}</h3>
        <div class="adv-ledger-chips" id="adv-lf-kinds" role="radiogroup" aria-label="種類">
          ${Object.keys(wt).map(e=>T(`data-kind`,e,wt[e],e===r)).join(``)}
        </div>
      </div>
      ${x?`<p class="adv-modal-hint adv-ledger-warn">⚠️ 這筆在 ${k(y)} 對過銀行餘額的範圍內，改金額或日期會讓那次對好的餘額對不上</p>`:``}
      <label for="adv-lf-amount">金額</label>
      <div class="adv-ledger-amount">
        <span class="adv-ledger-amount__cur" id="adv-lf-cursym" aria-hidden="true">$</span>
        <input type="text" id="adv-lf-amount" inputmode="decimal" enterkeyhint="done" autocomplete="off" placeholder="0" value="${f&&m!=null?m:v??``}" />
        <select id="adv-lf-cur" class="adv-lf-cur" data-only="expense" aria-label="幣別" tabindex="-1">
          <option value="">台幣</option>
          ${Object.entries(ne).map(([e,t])=>`<option value="${e}" ${e===f?`selected`:``}>${t.label}</option>`).join(``)}
        </select>
        <button type="button" class="adv-guide-season" id="adv-lf-sign" aria-pressed="false" tabindex="-1"></button>
      </div>
      <p class="adv-modal-hint adv-ledger-warn" id="adv-lf-refund-note" hidden>↩️ 這筆是退款：金額會加回公帳。不是退款的話到下方「更多」取消勾選</p>
      <div class="adv-lf-fx" id="adv-lf-fx" data-only="expense">
        <label>匯率<input type="text" id="adv-lf-rate" inputmode="decimal" autocomplete="off" tabindex="-1" /></label>
        <label>≈ 台幣 $<input type="text" id="adv-lf-twd" inputmode="numeric" autocomplete="off" tabindex="-1" value="${f&&v?v:``}" /></label>
        <small id="adv-lf-fxnote"></small>
      </div>
      ${w.length?`
        <div class="adv-ledger-recent" data-only="expense" aria-label="最近記過，點一下帶入" tabindex="-1">
          
          ${w.map(e=>`<button type="button" class="adv-card-btn" data-recent="${e.id}" tabindex="-1">${be(e)} ${d(e.note)} <small>${E(e.amount)}</small></button>`).join(``)}
        </div>`:``}
      <div data-only="expense">
        <label id="adv-lf-cat-label">分類</label>
        <div class="adv-ledger-cats" role="radiogroup" aria-labelledby="adv-lf-cat-label" data-cols="4">
          ${ae.map(([e,t])=>`
            <button type="button" role="radio" class="adv-ledger-cat ${e===s?`is-active`:``}" data-cat="${d(e)}" style="--cat-color:${d(t.color)}" aria-checked="${e===s}">
              <span aria-hidden="true">${d(t.emoji)}</span>${d(t.label)}
            </button>`).join(``)}
        </div>
        <label class="adv-ledger-special adv-lf-drink"><input type="checkbox" id="adv-lf-drink" ${n.is_drink?`checked`:``} /> 🧋 寶寶的飲料</label>
      </div>
      <div class="adv-lf-pair">
        <div>
          <label id="adv-lf-who-label"></label>
          <div class="adv-ledger-chips" id="adv-lf-who" role="radiogroup" aria-labelledby="adv-lf-who-label">
            ${ie.map(e=>T(`data-who`,e,e,e===c)).join(``)}
          </div>
        </div>
        <div data-only="expense">
          <label id="adv-lf-method-label">怎麼付</label>
          <div class="adv-ledger-chips" id="adv-lf-method" role="radiogroup" aria-labelledby="adv-lf-method-label">
            ${Object.keys(p).map(e=>T(`data-method`,e,p[e],e===l)).join(``)}
          </div>
        </div>
      </div>
      <label id="adv-lf-date-label" for="adv-lf-date">日期</label>
      <div class="adv-lf-dates">
        <div class="adv-ledger-chips" id="adv-lf-quickdate" role="radiogroup" aria-labelledby="adv-lf-date-label">
          ${re.map(([e,t])=>T(`data-date`,t,e,t===S)).join(``)}
        </div>
        <input type="date" id="adv-lf-date" value="${d(S)}" />
      </div>
      <label for="adv-lf-note">備註（選填）</label>
      <input type="text" id="adv-lf-note" enterkeyhint="done" value="${d(n.note)}" placeholder="例如：鼎泰豐、高鐵台中來回" />
      <details class="adv-ledger-more" data-only="expense" ${D?`open`:``}>
        <summary>更多：地點、旅行、退款<span id="adv-lf-more-sum"></span></summary>
        <label for="adv-lf-place">地點</label>
        <div class="adv-ach-picked" id="adv-lf-picked"></div>
        <input type="text" id="adv-lf-place" placeholder="搜尋破關地圖的地點" autocomplete="off" />
        <div class="adv-ach-results" id="adv-lf-results"></div>
        <label for="adv-lf-trip">哪趟旅行</label>
        <select id="adv-lf-trip">
          <option value="">不是旅行</option>
          ${e.trips.map(e=>`<option value="${d(e.slug)}" ${e.slug===n.trip_slug?`selected`:``}>${d(e.emoji||`✈️`)} ${d(e.title)}</option>`).join(``)}
        </select>
        
        <label class="adv-ledger-special"><input type="checkbox" id="adv-lf-refund" ${u?`checked`:``} /> ↩️ 這筆是退款（錢退回來，加回公帳）</label>
      </details>
      ${e.existing?`
        <details class="adv-ledger-more adv-ledger-hist">
          <summary>🕘 改帳紀錄${e.history?.length?`（改過 ${e.history.length} 次）`:``}</summary>
          <ul>
            ${(e.history||[]).map(e=>Mt(e,{placeById:i,tripBySlug:ee},{withTitle:!1,restorable:!1})).join(``)}
            <li class="adv-ledger-hist__item">
              <span class="adv-ledger-hist__when">${e.existing.created_at?At(e.existing.created_at):``}${e.existing.created_by?`・${d(e.existing.created_by)}`:``}</span>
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
    `);O.querySelector(`.adv-modal`).classList.add(`adv-lf`);let A=e=>O.querySelector(e),j=A(`#adv-lf-amount`),M=A(`#adv-lf-sign`),N=A(`#adv-lf-refund`),se=A(`#adv-lf-drink`),P=!!e.existing,F=()=>{P||(se.checked=s===`cafe`)};se.addEventListener(`change`,()=>{P=!0}),F();let I=A(`#adv-lf-date`),ce=A(`#adv-lf-note`),le=A(`#adv-lf-trip`),L=A(`#adv-lf-place`),ue=A(`#adv-lf-picked`),de=A(`#adv-lf-results`),fe=A(`#adv-lf-error`),pe=A(`#adv-lf-cur`),me=A(`#adv-lf-cursym`),he=A(`#adv-lf-fx`),R=A(`#adv-lf-rate`),z=A(`#adv-lf-twd`),B=A(`#adv-lf-fxnote`),ge=()=>{let e=Math.abs($(j.value)),t=$(R.value);e&&t&&(z.value=String(Math.round(e*t)))},_e=()=>{let e=r===`expense`&&!!f;he.hidden=!e,me.textContent=e?ne[f]?.symbol||f:`$`},V=()=>{let e=f;e&&(B.textContent=`查匯率中…`,Et(e).then(t=>{if(f===e){if(!t){B.textContent=`查不到匯率，自己填`;return}R.value=String(Number(t.rate.toFixed(4))),B.textContent=t.fresh?`今天的參考匯率；核對帳單時把台幣改成實際扣款`:`查不到今天的匯率，先用上次的`,ge()}}))},ye=e=>{f=e,pe.value=e,e||(R.value=``,z.value=``,B.textContent=``),_e(),V()},H=()=>{O.querySelectorAll(`[role="radiogroup"]`).forEach(e=>{let t=[...e.querySelectorAll(`[role="radio"]`)],n=t.find(e=>e.classList.contains(`is-active`))||t[0];t.forEach(e=>e.tabIndex=e===n?0:-1)})},U=(e,t,n)=>{O.querySelectorAll(`${e} [${t}]`).forEach(e=>{let r=e.getAttribute(t)===n;e.classList.toggle(`is-active`,r),e.setAttribute(`aria-checked`,String(r))}),H()},W=()=>{O.querySelectorAll(`[data-only="expense"]`).forEach(e=>e.hidden=r!==`expense`),A(`#adv-lf-who-label`).textContent=r===`deposit`?`誰入金`:r===`adjust`?`跟誰有關（選填）`:`誰付的`,M.hidden=r!==`adjust`,r===`deposit`&&(u=!1),M.textContent=u?`➖ 減少`:`➕ 增加`,M.classList.toggle(`is-active`,u),M.setAttribute(`aria-pressed`,String(u)),N.checked=r===`expense`&&u,A(`#adv-lf-refund-note`).hidden=!N.checked,_e(),G()},G=()=>{let t=[a==null?null:i.get(a)?.name,le.value?e.trips.find(e=>e.slug===le.value)?.title:null,N.checked?`↩️ 退款`:null].filter(Boolean);A(`#adv-lf-more-sum`).textContent=t.length?`：${t.join(`、`)}`:``},K=()=>{let e=a==null?void 0:i.get(a);ue.innerHTML=e?`<button type="button" class="adv-ach-place" data-unpick>${d(e.name)} ✕</button>`:``,L.hidden=!!e,G()},xe=()=>{let t=L.value.trim().toLowerCase();return t?e.places.filter(e=>e.name.toLowerCase().includes(t)).slice(0,8):[]},Se=()=>{de.innerHTML=xe().map(e=>`<button type="button" class="adv-ach-place" data-pick="${e.id}">＋ ${d(e.name)}${e.area?` <small>${d(e.area)}</small>`:``}</button>`).join(``)},Ce=e=>{a=e,L.value=``,de.innerHTML=``,K(),!s&&r===`expense`&&(s=o(e),U(`.adv-ledger-cats`,`data-cat`,s),F())},we=()=>{fe.style.display=`none`},Te=(e,t)=>{fe.style.display=`block`,fe.textContent=e,t?.focus(),t?.scrollIntoView({block:`center`,behavior:`smooth`})},q=e=>{e.dataset.kind?(r=e.dataset.kind,U(`#adv-lf-kinds`,`data-kind`,r),W()):e.dataset.cat?(s=e.dataset.cat,U(`.adv-ledger-cats`,`data-cat`,s),F()):e.dataset.who?(c=e.dataset.who,U(`#adv-lf-who`,`data-who`,c)):e.dataset.method?(l=e.dataset.method,U(`#adv-lf-method`,`data-method`,l)):e.dataset.date&&(I.value=e.dataset.date,U(`#adv-lf-quickdate`,`data-date`,e.dataset.date)),we()};O.addEventListener(`click`,e=>{let t=e.target,n=t.closest(`[role="radio"]`);if(n){if(r===`adjust`&&n.dataset.who&&n.dataset.who===c){c=null,U(`#adv-lf-who`,`data-who`,null);return}q(n);return}let i=t.closest(`[data-recent]`);if(i){let e=w.find(e=>e.id===Number(i.dataset.recent));if(!e)return;(e.orig_currency||``)!==f&&ye(e.orig_currency||``),j.value=String(e.orig_currency&&e.orig_amount!=null?Number(e.orig_amount):e.amount),ge(),ce.value=e.note||``,s=e.category,l=e.method,a=e.place_id,U(`.adv-ledger-cats`,`data-cat`,s),U(`#adv-lf-method`,`data-method`,l),F(),K(),we(),j.focus(),j.select();return}if(t.closest(`[data-unpick]`)){a=null,K(),L.focus();return}let o=t.closest(`[data-pick]`);o&&Ce(Number(o.dataset.pick))}),M.addEventListener(`click`,()=>{u=!u,W()}),N.addEventListener(`change`,()=>{u=N.checked,W()}),L.addEventListener(`input`,Se),le.addEventListener(`change`,G),I.addEventListener(`change`,()=>U(`#adv-lf-quickdate`,`data-date`,I.value)),j.addEventListener(`input`,()=>{we(),f&&ge()}),pe.addEventListener(`change`,()=>ye(pe.value)),R.addEventListener(`input`,ge),z.addEventListener(`input`,()=>{let e=Math.abs($(j.value)),t=$(z.value);e&&t&&(R.value=String(Number((t/e).toFixed(4))))});let Ee=!1,De=e=>{Ee||(Ee=!0,document.removeEventListener(`keydown`,Ae,!0),oe(),t(e))},Oe=t=>{let i=u?-1:1,o=r===`expense`&&!!f,d=$(j.value),p=r===`adjust`?d:Math.abs(d);if(!p)return Te(o?`外幣金額要填一個不是 0 的數字`:`金額要填一個不是 0 的數字`,j);let m=(o?Math.round(Math.abs($(z.value))):Math.round(p))*i;if(!m)return Te(o?`台幣金額要填（填了匯率會自動算）`:`金額要填一個不是 0 的數字`,o?R:j);let h=o?Math.round(Math.abs(p)*100)/100*i:null;if(r===`expense`&&!s)return Te(`選一個分類`,O.querySelector(`.adv-ledger-cats [role="radio"]`));if(r!==`adjust`&&!c)return Te(r===`deposit`?`選一下是誰入金`:`選一下是誰付的`,O.querySelector(`#adv-lf-who [role="radio"]`));if(!I.value)return Te(`日期不能空白`,I);let g=r===`expense`;De({action:`save`,again:t&&!e.existing,input:{spent_on:I.value,kind:r,amount:m,category:g?s:null,method:g?l:`account`,paid_by:c,note:ce.value.trim()||null,place_id:g?a:null,trip_slug:g&&le.value||null,is_special:g?n.is_special??!1:!1,is_drink:g&&se.checked,orig_amount:h,orig_currency:o?f:null}})},ke=(e,t)=>{let n=e.closest(`[role="radiogroup"]`);if(!n)return!1;let r=[...n.querySelectorAll(`[role="radio"]`)],i=Number(n.dataset.cols)||r.length,a={ArrowLeft:-1,ArrowRight:1,ArrowUp:-i,ArrowDown:i,Home:-r.length,End:r.length};if(!(t in a))return!1;let o=r.indexOf(e),s=r[Math.max(0,Math.min(r.length-1,o+a[t]))];return s&&s!==e&&(q(s),s.focus()),!0},Ae=e=>{if(e.isComposing||e.keyCode===229)return;let t=e.target;if(e.key===`Escape`){if(e.preventDefault(),L.value){L.value=``,Se();return}De(null);return}if(t.getAttribute(`role`)===`radio`&&ke(t,e.key)){e.preventDefault();return}if(e.key===`Enter`){if(t===L&&xe().length){e.preventDefault(),Ce(xe()[0].id);return}t.matches(`button:not([role="radio"]):not(#adv-lf-submit):not(#adv-lf-again), summary`)||(e.preventDefault(),Oe(e.shiftKey||t.id===`adv-lf-again`))}};document.addEventListener(`keydown`,Ae,!0),A(`#adv-lf-cancel`).addEventListener(`click`,()=>De(null)),O.querySelector(`#adv-lf-delete`)?.addEventListener(`click`,()=>De({action:`delete`})),O.querySelector(`#adv-lf-again`)?.addEventListener(`click`,()=>Oe(!0)),A(`#adv-lf-submit`).addEventListener(`click`,()=>Oe(!1)),O.addEventListener(`click`,e=>{e.target===O&&De(null)}),W(),H(),K(),f&&e.existing&&m&&v?(R.value=String(Number((v/m).toFixed(4))),B.textContent=`核對帳單後，把台幣改成實際扣款`):f&&V(),e.existing||j.focus()})}function Pt(e,t,n,r,i){let a={placeById:new Map(n.map(e=>[e.id,e])),tripBySlug:new Map(r.map(e=>[e.slug,e]))},o=new Set(t.map(e=>e.id)),s=e=>e.op===`update`&&!!e.old_row&&!!e.new_row&&Dt.every(([t])=>String(e.old_row?.[t]??``)===String(e.new_row?.[t]??``)),c=!1,{root:l,close:u}=h(`
    <h3>🕘 改帳紀錄</h3>
    <p class="adv-modal-hint">最近 ${e.length} 次修改與刪除。刪掉的帳可以復原；改錯的帳點流水那筆照舊值改回來。</p>
    <label class="adv-ledger-special"><input type="checkbox" id="adv-lh-checks" /> 也顯示勾核對／已轉回</label>
    <ul class="adv-ledger-hist" id="adv-lh-list"></ul>
    <div class="adv-modal-error" id="adv-lh-error" style="display:none;"></div>
    <div class="adv-modal-actions">
      <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-lh-close">關閉</button>
    </div>
  `),d=l.querySelector(`#adv-lh-list`),f=()=>{let t=e.filter(e=>c||!s(e));d.innerHTML=t.length?t.map(e=>Mt(e,a,{withTitle:!0,restorable:e.op===`delete`&&!o.has(e.entry_id)})).join(``):`<li class="adv-empty">還沒有修改或刪除的紀錄</li>`};l.querySelector(`#adv-lh-checks`)?.addEventListener(`change`,e=>{c=e.target.checked,f()}),d.addEventListener(`click`,async e=>{let t=e.target.closest(`[data-restore]`);if(!t||t.disabled)return;if(t.disabled=!0,await i(Number(t.dataset.restore))){u();return}t.disabled=!1;let n=l.querySelector(`#adv-lh-error`);n.style.display=`block`,n.textContent=`復原失敗`}),l.querySelector(`#adv-lh-close`)?.addEventListener(`click`,u),f()}function Ft(e,t){let{root:n,close:r}=h(`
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
  `),i=e=>n.querySelector(e),a=i(`#adv-lcat-list`),o=i(`#adv-lcat-emoji`),s=i(`#adv-lcat-label`),c=i(`#adv-lcat-color`),l=i(`#adv-lcat-budget`),u=i(`#adv-lcat-error`),f=null,p=!1,m=e=>{u.style.display=e?`block`:`none`,u.textContent=e||``},g=e=>{f=e;let t=e?b[e]:null;o.value=t?.emoji||``,s.value=t?.label||``,c.value=t?.color||`#8C6A55`,l.value=t?.budget?String(t.budget):``,i(`#adv-lcat-form-title`).textContent=t?`修改「${t.label}」`:`新增分類`,i(`#adv-lcat-submit`).textContent=t?`儲存修改`:`新增`,i(`#adv-lcat-cancel-edit`).hidden=!t,t&&s.focus()},_=()=>{let t=Object.keys(b);a.innerHTML=t.map((n,r)=>{let i=b[n],a=e.get(n)||0;return`
        <div class="adv-lcat-row ${i.hidden?`adv-lcat-row--hidden`:``}" style="--cat-color:${d(i.color)}">
          <span class="adv-lcat-row__emoji" aria-hidden="true">${d(i.emoji)}</span>
          <span class="adv-lcat-row__label">${d(i.label)}<small>${i.hidden?`隱藏中・`:``}${a?`用了 ${a} 筆`:`還沒用過`}${i.budget?`・預算 ${E(i.budget)}／月`:``}</small></span>
          <button type="button" class="adv-lcat-btn" data-move="-1" data-key="${d(n)}" ${r===0?`disabled`:``} aria-label="往前">↑</button>
          <button type="button" class="adv-lcat-btn" data-move="1" data-key="${d(n)}" ${r===t.length-1?`disabled`:``} aria-label="往後">↓</button>
          <button type="button" class="adv-lcat-btn" data-toggle="${d(n)}" aria-label="${i.hidden?`顯示`:`隱藏`}">${i.hidden?`顯示`:`隱藏`}</button>
          <button type="button" class="adv-lcat-btn" data-edit="${d(n)}" aria-label="修改">✏️</button>
          ${a?``:`<button type="button" class="adv-lcat-btn" data-del="${d(n)}" aria-label="刪除">🗑️</button>`}
        </div>`}).join(``)},v=async e=>{if(p)return!1;p=!0,m(null);let t=await e();return p=!1,m(t),_(),!t};a.addEventListener(`click`,async e=>{let n=e.target.closest(`button`);if(!n||n.disabled)return;let r=Object.keys(b);if(n.dataset.move){let e=r.indexOf(n.dataset.key||``),i=e+Number(n.dataset.move);[r[e],r[i]]=[r[i],r[e]],await v(()=>t.reorder(r))}else if(n.dataset.toggle){let e=n.dataset.toggle,r=b[e];await v(()=>t.save(e,{emoji:r.emoji,label:r.label,color:r.color,hidden:!r.hidden,budget:r.budget??null}))}else if(n.dataset.edit)g(n.dataset.edit);else if(n.dataset.del){let e=n.dataset.del;f===e&&g(null),await v(()=>t.remove(e))}}),i(`#adv-lcat-submit`).addEventListener(`click`,async()=>{let e=s.value.trim();if(!e)return m(`名稱不能空白`);if(Object.entries(b).some(([t,n])=>n.label===e&&t!==f))return m(`已經有同名的分類`);let n=f?!!b[f]?.hidden:!1,r=Math.round($(l.value));if(r<0)return m(`預算不能是負數`);await v(()=>t.save(f,{emoji:o.value.trim()||`🏷️`,label:e,color:c.value,hidden:n,budget:r||null}))&&g(null)}),i(`#adv-lcat-cancel-edit`).addEventListener(`click`,()=>g(null)),i(`#adv-lcat-close`).addEventListener(`click`,r),_()}export{w as currentMonth,Ee as endLedgerPick,C as localDate,Nt as openExpenseModal,Ft as openLedgerCategoryModal,Pt as openLedgerHistoryModal,Se as renderLedger};