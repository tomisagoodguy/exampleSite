import{d as e,f as t,i as n,t as r}from"./taste-CT7ihcip.js";function i(e){return e.replace(/&/g,`&amp;`).replace(/</g,`&lt;`).replace(/>/g,`&gt;`).replace(/"/g,`&quot;`).replace(/'/g,`&#39;`)}var a=`adv_panel_open_taste`;function o(){try{return localStorage.getItem(a)===`1`}catch{return!1}}function s(e){try{localStorage.setItem(a,e?`1`:`0`)}catch{}}function c(a,c,l){let{events:u,sources:d,stars:f,traits:p,trending:m,dislike:h,blind:g,confident:_}=e(c),v=i(l.name),y=Object.entries(d).filter(([,e])=>Number(e)>0).map(([e,t])=>`${r[e]??e} ${t}`).join(`・`),b=p.map(e=>{let r=n(e);return`<li class="adv-taste-trait"><span class="adv-taste-trait__label">${i(t(e.key,e.weight))}</span>${r?`<span class="adv-taste-trait__ev">${i(r)}</span>`:``}</li>`}).join(``),x=[];_&&m&&x.push(`📈 最近升溫：${i(t(m.key,m.recent))}`),h&&x.push(`🙅 比較不愛：${i(t(h.key,1))}`),g&&x.push(`🙈 盲點：還不知道「${i(`${g.a.label} vs ${g.b.label}`)}」`);let S=_?`<ul class="adv-taste-traits">${b}</ul>`:`<p class="adv-taste-thin">線索只有 ${u} 條，偵探還不敢下結論 🧐${p.length?`<br>目前隱約看到：${i(t(p[0].key,p[0].weight))}`:``}</p>`,C=!_||g?`<p class="adv-taste-hint">💡 請${v}在 LINE 傳「二選一」玩 5 題，馬上多 5 條線索；傳「寶寶喜歡什麼」看完整報告</p>`:``;a.hidden=!1,a.innerHTML=`<details class="adv-taste adv-panel" aria-label="${v}偏好偵探"${o()?` open`:``}>
      <summary class="adv-panel__summary adv-taste-head">
        <span class="adv-taste-title">🕵️ ${v}偏好偵探</span>
        <span class="adv-taste-conf" title="可信度：線索越多越準">${f}</span>
      </summary>
      <div class="adv-panel__body adv-taste__body">
        <p class="adv-taste-meta">線索 ${u} 條${y?`（${i(y)}）`:``}・越近期的越算數</p>
        ${S}
        ${x.length?`<p class="adv-taste-lines">${x.join(`<br>`)}</p>`:``}
        ${C}
      </div>
    </details>`;let w=a.querySelector(`details.adv-panel`);w?.addEventListener(`toggle`,()=>s(w.open))}export{c as renderTasteCard};