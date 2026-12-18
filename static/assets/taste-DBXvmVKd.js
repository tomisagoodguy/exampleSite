import{d as e,f as t,i as n,t as r}from"./taste-CcJ1mOl4.js";function i(e){return e.replace(/&/g,`&amp;`).replace(/</g,`&lt;`).replace(/>/g,`&gt;`).replace(/"/g,`&quot;`).replace(/'/g,`&#39;`)}function a(a,o,s){let{events:c,sources:l,stars:u,traits:d,trending:f,dislike:p,blind:m,confident:h}=e(o),g=i(s.name),_=Object.entries(l).filter(([,e])=>Number(e)>0).map(([e,t])=>`${r[e]??e} ${t}`).join(`・`),v=d.map(e=>{let r=n(e);return`<li class="adv-taste-trait"><span class="adv-taste-trait__label">${i(t(e.key,e.weight))}</span>${r?`<span class="adv-taste-trait__ev">${i(r)}</span>`:``}</li>`}).join(``),y=[];h&&f&&y.push(`📈 最近升溫：${i(t(f.key,f.recent))}`),p&&y.push(`🙅 比較不愛：${i(t(p.key,1))}`),m&&y.push(`🙈 盲點：還不知道「${i(`${m.a.label} vs ${m.b.label}`)}」`);let b=h?`<ul class="adv-taste-traits">${v}</ul>`:`<p class="adv-taste-thin">線索只有 ${c} 條，偵探還不敢下結論 🧐${d.length?`<br>目前隱約看到：${i(t(d[0].key,d[0].weight))}`:``}</p>`,x=!h||m?`<p class="adv-taste-hint">💡 請${g}在 LINE 傳「二選一」玩 5 題，馬上多 5 條線索；傳「寶寶喜歡什麼」看完整報告</p>`:``;a.hidden=!1,a.innerHTML=`<section class="adv-taste" aria-label="${g}偏好偵探">
      <div class="adv-taste-head">
        <span class="adv-taste-title">🕵️ ${g}偏好偵探</span>
        <span class="adv-taste-conf" title="可信度：線索越多越準">${u}</span>
      </div>
      <p class="adv-taste-meta">線索 ${c} 條${_?`（${i(_)}）`:``}・越近期的越算數</p>
      ${b}
      ${y.length?`<p class="adv-taste-lines">${y.join(`<br>`)}</p>`:``}
      ${x}
    </section>`}export{a as renderTasteCard};