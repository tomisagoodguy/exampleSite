import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from playwright.sync_api import sync_playwright
import time
def boot(p):
    b,ctx=setup(p); pg=ctx.new_page()
    pg.goto(BASE,wait_until="domcontentloaded")
    pg.wait_for_function("()=>/3459/.test(document.querySelector('[data-tab-target=idea]')?.textContent||'')",timeout=60000); time.sleep(1.5)
    return b,pg
with sync_playwright() as p:
    # Scenario B
    b,pg=boot(p)
    print("B default tab",pg.evaluate("document.querySelector('#adv-app-root').dataset.activeTab"))
    y=pg.evaluate("""()=>{const hs=[...document.querySelectorAll('.adv-board *')].filter(e=>e.children.length===0&&/2026[-\\/]12[-\\/]2[67]|12\\/2[67]/.test(e.textContent));return hs.map(e=>[e.textContent.trim().slice(0,30),Math.round(e.getBoundingClientRect().top+scrollY)])}""")
    print("B confirmed date headings (text,y)",y[:6],"sh",pg.evaluate("document.documentElement.scrollHeight"))
    pg.click('text=最近行程要去哪'); time.sleep(1.5)
    print("B after hero btn: scrollY",pg.evaluate("scrollY"),"modal?",pg.evaluate("!!document.querySelector('.adv-modal,[role=dialog],.adv-sheet')"))
    pg.screenshot(path=OUT+r"\scenB_hero_btn.png")
    print(pg.evaluate("()=>document.body.innerText.slice(0,0)"))
    pg.evaluate("window.scrollTo(0,0)")
    # listing day headings
    print(pg.evaluate("()=>[...document.querySelectorAll('.adv-day-head,.adv-itin-day,.adv-day,[class*=day]')].slice(0,5).map(e=>e.className+'|'+e.textContent.trim().slice(0,30))"))
    b.close()
    # Scenario A
    b,pg=boot(p)
    steps=[]
    pg.click('.adv-tab[data-tab-target=idea]'); steps.append("tap 願望清單")
    pg.click('text=篩選'); steps.append("tap 篩選")
    pg.click('.adv-guide-season:has-text("雨天可去")'); steps.append("tap 雨天可去")
    pg.click('.adv-guide-season:has-text("北北基")'); steps.append("tap 北北基"); time.sleep(1)
    pg.screenshot(path=OUT+r"\scenA_after_filters.png")
    print("A steps",steps)
    print(pg.evaluate("()=>{const g=[...document.querySelectorAll('.adv-idea-group-head')].filter(e=>e.offsetParent);return {groups:g.length,first:g[0]&&Math.round(g[0].getBoundingClientRect().top+scrollY),txt:g.slice(0,4).map(e=>e.textContent.trim().replace(/\\s+/g,' '))}}"))
    print(pg.evaluate("()=>[...document.querySelectorAll('.adv-chip,.adv-guide-season,.adv-idea-tier,button')].filter(e=>e.offsetParent&&/下班|週末一日|排趟|地圖選|小黃|寶寶|讚|喜歡/.test(e.textContent)).map(e=>e.textContent.trim().replace(/\\s+/g,' ').slice(0,30))"))
    # expand first group in 台北 大安區 if present
    pg.evaluate("document.querySelector('.adv-idea-group-head')?.scrollIntoView()")
    heads=pg.locator('.adv-idea-group-head:visible'); print("heads",heads.count())
    h0=heads.first; txt=h0.inner_text().replace("\n"," "); print("expand",txt)
    n0=pg.evaluate("document.querySelectorAll('*').length"); sh0=pg.evaluate("document.documentElement.scrollHeight")
    t=time.time(); h0.click(); time.sleep(.5); print("expand ms~",round((time.time()-t)*1000))
    n1=pg.evaluate("document.querySelectorAll('*').length"); sh1=pg.evaluate("document.documentElement.scrollHeight")
    print("nodes",n0,"->",n1,"sh",sh0,"->",sh1,"screens added",round((sh1-sh0)/844,2))
    pg.screenshot(path=OUT+r"\scenA_group_open.png")
    print(pg.evaluate("()=>{const r=document.querySelector('.adv-row');return r?r.innerText.replace(/\\n+/g,' / '):null}"))
    print("liked indicator rows:",pg.evaluate("()=>[...document.querySelectorAll('.adv-row')].slice(0,3).map(r=>r.innerHTML.match(/小黃|♥|❤|寶寶/g))"))
    # all tiers expanded worst-case row count
    b.close()
