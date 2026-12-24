import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from playwright.sync_api import sync_playwright
import time
JS_SMALL="""()=>{const out=[];document.querySelectorAll('a,button,input,select,textarea,summary,[role=button]').forEach(e=>{const r=e.getBoundingClientRect();const cs=getComputedStyle(e);if(r.width===0||r.height===0||cs.visibility==='hidden'||cs.display==='none')return;if(e.closest('[hidden]'))return;if(r.width<44||r.height<44)out.push((e.className||e.tagName).toString().slice(0,40)+'|'+Math.round(r.width)+'x'+Math.round(r.height))});return out}"""
with sync_playwright() as p:
    b,ctx=setup(p); pg=ctx.new_page(); errs=[]
    pg.on("console",lambda m: errs.append(m.text[:150]) if m.type=="error" else None)
    pg.on("pageerror",lambda e: errs.append("PAGEERR "+str(e)[:150]))
    t0=time.time(); pg.goto(BASE,wait_until="domcontentloaded")
    try: pg.wait_for_selector(".adv-card, .adv-row",timeout=30000)
    except Exception as e: print("wait fail",e)
    print("render ms",(time.time()-t0)*1000)
    time.sleep(2); pg.screenshot(path=OUT+r"\explore0.png")
    print(pg.evaluate("()=>({sh:document.documentElement.scrollHeight,tab:document.querySelector('#adv-app-root')?.dataset.activeTab,nodes:document.querySelectorAll('*').length})"))
    print(errs[:10])
    print(pg.evaluate("()=>[...document.querySelectorAll('.adv-tab,.adv-mode')].map(e=>e.className+'|'+e.textContent.trim().replace(/\\s+/g,' ')+'|'+Math.round(e.getBoundingClientRect().width))"))
    b.close()
