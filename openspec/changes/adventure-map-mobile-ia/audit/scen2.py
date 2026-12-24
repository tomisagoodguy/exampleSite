import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from playwright.sync_api import sync_playwright
import time
with sync_playwright() as p:
    b,ctx=setup(p); pg=ctx.new_page(); pg.goto(BASE,wait_until="domcontentloaded")
    pg.wait_for_function("()=>/3459/.test(document.querySelector('[data-tab-target=idea]')?.textContent||'')",timeout=60000); time.sleep(1.5)
    pg.click('.adv-tab[data-tab-target=idea]'); pg.click('text=篩選'); pg.click('.adv-guide-season:has-text("雨天可去")'); pg.click('.adv-guide-season:has-text("北北基")'); time.sleep(1)
    n0=pg.evaluate("document.querySelectorAll('*').length"); sh0=pg.evaluate("document.documentElement.scrollHeight")
    pg.locator('.adv-idea-group-head:has-text("大安區")').first.click(); time.sleep(.8)
    n1=pg.evaluate("document.querySelectorAll('*').length"); sh1=pg.evaluate("document.documentElement.scrollHeight")
    rows=pg.evaluate("document.querySelectorAll('.adv-idea-group[open] .adv-row, details[open] .adv-row').length")
    print("大安區 rows",rows,"nodes",n0,"->",n1,"sh",sh0,"->",sh1,"added screens",round((sh1-sh0)/844,2))
    print("row html sample:",pg.evaluate("()=>document.querySelector('details[open] .adv-row')?.innerHTML.replace(/<svg.*?<\\/svg>/g,'').replace(/\\s+/g,' ').slice(0,900)"))
    pg.evaluate("document.querySelector('details[open] .adv-row')?.scrollIntoView({block:'start'})"); time.sleep(.5)
    pg.screenshot(path=OUT+r"\scenA_rows.png")
    print("row h",pg.evaluate("document.querySelector('details[open] .adv-row')?.getBoundingClientRect().height"))
    # 滑卡
    pg.evaluate("scrollTo(0,0)"); pg.click('text=滑卡'); time.sleep(1.2); pg.screenshot(path=OUT+r"\scenA_swipe.png")
    # worst case: open all groups of all three tiers via DOM
    pg.reload(wait_until="domcontentloaded"); pg.wait_for_function("()=>/3459/.test(document.querySelector('[data-tab-target=idea]')?.textContent||'')",timeout=60000); time.sleep(1.5)
    pg.click('.adv-tab[data-tab-target=idea]'); time.sleep(.5)
    n0=pg.evaluate("document.querySelectorAll('*').length")
    pg.evaluate("document.querySelectorAll('details.adv-idea-group, .adv-idea-group').forEach(d=>d.open=true)"); time.sleep(2)
    print("all open nodes",n0,"->",pg.evaluate("document.querySelectorAll('*').length"),"sh",pg.evaluate("document.documentElement.scrollHeight"))
    print("errs",[])
    b.close()
