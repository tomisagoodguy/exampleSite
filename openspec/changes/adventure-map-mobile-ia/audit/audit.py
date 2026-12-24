import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from playwright.sync_api import sync_playwright
import time
JS_SMALL="""()=>{const out=[];document.querySelectorAll('a,button,input,select,textarea,summary,[role=button]').forEach(e=>{const r=e.getBoundingClientRect();const cs=getComputedStyle(e);if(r.width===0||r.height===0||cs.visibility==='hidden'||cs.display==='none')return;if(e.closest('[hidden]'))return;if(r.width<44||r.height<44)out.push((e.className||e.tagName).toString().slice(0,30)+'|'+Math.round(r.width)+'x'+Math.round(r.height))});return out}"""
JS_FIRST="""()=>{const sels='.adv-board .adv-section:not([hidden])';const vh=innerHeight;const hits=[];document.querySelectorAll('a,button,input,select,summary,[role=button]').forEach(e=>{const r=e.getBoundingClientRect();const cs=getComputedStyle(e);if(r.width===0||r.height===0||cs.display==='none'||cs.visibility==='hidden')return;if(e.closest('#adv-tabbar,.adv-tabbar,#adv-deskbar,.adv-fab,#adv-fab'))return;if(r.top>=0&&r.bottom<=vh-120)hits.push((e.textContent||e.getAttribute('aria-label')||e.placeholder||e.tagName).trim().replace(/\\s+/g,' ').slice(0,28)+'@'+Math.round(r.top))});return hits}"""
JS_INFO="""()=>({sh:document.documentElement.scrollHeight,nodes:document.querySelectorAll('*').length,
 visNodes:[...document.querySelectorAll('.adv-board *')].filter(e=>e.offsetParent!==null).length,
 tab:document.querySelector('#adv-app-root')?.dataset.activeTab,
 cards:document.querySelectorAll('.adv-card').length,rows:document.querySelectorAll('.adv-row').length,
 trunc:[...document.querySelectorAll('.adv-tab,.adv-mode')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.textContent.trim())})"""
res={}
with sync_playwright() as p:
    b,ctx=setup(p); pg=ctx.new_page(); errs=[]
    pg.on("console",lambda m: errs.append(m.text[:140]) if m.type=="error" else None)
    pg.on("pageerror",lambda e: errs.append("PAGEERR "+str(e)[:140]))
    t0=time.time(); pg.goto(BASE,wait_until="domcontentloaded")
    pg.wait_for_function("()=>/3459/.test(document.querySelector('[data-tab-target=idea]')?.textContent||'')",timeout=60000)
    res["render_ms"]=round((time.time()-t0)*1000)
    res["perf"]=pg.evaluate("()=>{const n=performance.getEntriesByType('navigation')[0];return {dcl:Math.round(n.domContentLoadedEventEnd),load:Math.round(n.loadEventEnd)}}")
    time.sleep(2)
    tabs=[("itinerary","🧭"),("idea",""),("proposed",""),("guides",""),("achievements",""),("trips",""),("events","")]
    for t,_ in tabs:
        pg.click(f'.adv-tab[data-tab-target={t}]'); time.sleep(1.5)
        pg.evaluate("window.scrollTo(0,0)"); time.sleep(.5)
        pg.screenshot(path=f"{OUT}\\tab_{t}_viewport.png")
        info=pg.evaluate(JS_INFO); info["screens"]=round(info["sh"]/844,2)
        info["first"]=pg.evaluate(JS_FIRST)[:12]; info["small"]=len(pg.evaluate(JS_SMALL))
        pg.screenshot(path=f"{OUT}\\tab_{t}_full.png",full_page=True)
        res[t]=info
    pg.click('.adv-mode--ledger'); time.sleep(2); pg.evaluate("window.scrollTo(0,0)")
    pg.screenshot(path=f"{OUT}\\tab_ledger_viewport.png")
    info=pg.evaluate(JS_INFO); info["screens"]=round(info["sh"]/844,2); info["first"]=pg.evaluate(JS_FIRST)[:12]; info["small"]=len(pg.evaluate(JS_SMALL))
    pg.screenshot(path=f"{OUT}\\tab_ledger_full.png",full_page=True); res["ledger"]=info
    pg.click('.adv-mode--play'); time.sleep(1)
    pg.click('.adv-tab[data-tab-target=idea]'); time.sleep(1)
    smalls=pg.evaluate(JS_SMALL); res["idea_small_list"]=smalls[:40]
    res["errors"]=errs
    json.dump(res,open(OUT+r"\audit.json","w",encoding="utf-8"),ensure_ascii=False,indent=1)
    print(json.dumps(res,ensure_ascii=False,indent=1))
    b.close()
