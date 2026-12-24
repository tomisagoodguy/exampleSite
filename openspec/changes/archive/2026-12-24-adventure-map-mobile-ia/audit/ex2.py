import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from playwright.sync_api import sync_playwright
import time
with sync_playwright() as p:
    b,ctx=setup(p); pg=ctx.new_page()
    pg.goto(BASE,wait_until="domcontentloaded")
    pg.wait_for_function("()=>/3459/.test(document.querySelector('[data-tab-target=idea]')?.textContent||'')",timeout=60000)
    pg.click('.adv-tab[data-tab-target=idea]'); time.sleep(1)
    pg.click('text=知道了') if pg.locator('text=知道了').count() else None
    pg.click('text=篩選'); time.sleep(1)
    pg.screenshot(path=OUT+r"\ex_filter.png")
    print(pg.evaluate("()=>[...document.querySelectorAll('#adv-filter-mount button,#adv-attr-mount button,#adv-region-mount button')].filter(e=>e.offsetParent).map(e=>e.className.slice(0,25)+'|'+e.textContent.trim().replace(/\\s+/g,' ')+'|'+Math.round(e.getBoundingClientRect().height))"))
    print(pg.evaluate("()=>document.querySelector('#adv-filter-mount')?.parentElement?.className"))
    b.close()
