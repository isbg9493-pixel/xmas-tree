import subprocess, time, sys, os
from playwright.sync_api import sync_playwright
srv=subprocess.Popen([sys.executable,'-m','http.server','8123'],cwd=os.path.dirname(os.path.dirname(os.path.abspath(__file__))),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(1)
os.chdir(os.path.dirname(os.path.abspath(__file__))); FAKE=open('fakefb.js').read()
QR="window.QRCode=function(el,o){el.innerHTML='<div style=\"width:'+(o.width||100)+'px;height:'+(o.height||100)+'px;background:repeating-linear-gradient(45deg,#000 0 6px,#fff 6px 12px)\"></div>'};QRCode.CorrectLevel={M:0};"
H='''<html><body style="margin:0;display:grid;grid-template-columns:1fr 1fr;gap:4px">
<iframe id=t src="/teacher.html?uid=T" style="width:100%;height:900px"></iframe>
<iframe id=a src="about:blank" style="width:100%;height:900px"></iframe>
<iframe id=b src="about:blank" style="width:100%;height:900px"></iframe>
<iframe id=v src="about:blank" style="width:100%;height:600px"></iframe></body></html>'''
errs=[]
try:
  with sync_playwright() as p:
    br=p.chromium.launch()
    pg=br.new_page(viewport={'width':2000,'height':1600})
    pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
    pg.on('pageerror', lambda e: errs.append('PAGEERR '+str(e)))
    pg.route('**/js/fb.js*', lambda r: r.fulfill(body=FAKE, content_type='text/javascript'))
    pg.route('**/qrcode.min.js', lambda r: r.fulfill(body=QR, content_type='text/javascript'))
    pg.route('**/pretendard*', lambda r: r.fulfill(body='', content_type='text/css'))
    pg.route('**/__h.html', lambda r: r.fulfill(body=H, content_type='text/html'))
    pg.goto('http://localhost:8123/__h.html'); time.sleep(1.5)
    T=pg.frame_locator('#t')
    T.locator('#pin').fill('1234abcd'); T.locator('#first').click(); time.sleep(0.8)
    T.locator('#cname').fill('5학년 1반'); T.locator('#mk').click(); time.sleep(0.8)
    T.locator('#rtext').fill('김민지\n이준호\n박서연'); T.locator('#rsave').click(); time.sleep(0.8)
    D=pg.evaluate('window.__DB.data')
    code=list(D['classes'].keys())[0]; keys=D['classes'][code]['keys']; print('code',code,keys)
    pg.screenshot(path='s1_teacher.png', clip={'x':0,'y':0,'width':1000,'height':900})
    pg.evaluate(f"document.getElementById('a').src='/index.html?uid=A&c={code}';document.getElementById('b').src='/index.html?uid=B&c={code}';document.getElementById('v').src='/tree.html?uid=TV&c={code}'"); time.sleep(1.5)
    A=pg.frame_locator('#a'); B=pg.frame_locator('#b')
    # wrong key
    A.locator('.nm[data-no="01"]').click(); A.locator('#key').fill('0000' if keys['01']!='0000' else '1111'); A.locator('#kok').click(); time.sleep(0.5)
    print('wrongkey err visible', A.locator('#kerr').is_visible())
    A.locator('#key').fill(keys['01']); A.locator('#kok').click(); time.sleep(0.8)
    B.locator('.nm[data-no="02"]').click(); B.locator('#key').fill(keys['02']); B.locator('#kok').click(); time.sleep(0.8)
    # A uploads ornament
    A.locator('.act-orn').click(); time.sleep(0.3)
    A.locator('#file').set_input_files('test_orn.png'); time.sleep(1)
    bb=A.locator('#pb').bounding_box(); A.locator('#pb').click(position={'x':bb['width']*0.5,'y':bb['height']*0.45}); time.sleep(0.3)
    pg.screenshot(path='s2_compose.png', clip={'x':1000,'y':0,'width':1000,'height':900})
    A.locator('#send').click(); time.sleep(0.8)
    # B gift + card
    B.locator('.act-gift').click(); B.locator('#file').set_input_files('test_gift.png'); time.sleep(1)
    bb=B.locator('#pb').bounding_box(); B.locator('#pb').click(position={'x':bb['width']*0.62,'y':bb['height']*0.9}); time.sleep(0.2); B.locator('#send').click(); time.sleep(0.6)
    B.locator('.act-card').click(); B.locator('#txt').fill('메리 크리스마스! 모두 고마워 🎄'); bb=B.locator('#pb').bounding_box(); B.locator('#pb').click(position={'x':bb['width']*0.15,'y':bb['height']*0.3}); B.locator('#send').click(); time.sleep(0.6)
    B.locator('.act-stk').click(); B.locator('.sk').nth(3).click(); bb=B.locator('#pb').bounding_box(); B.locator('#pb').click(position={'x':bb['width']*0.85,'y':bb['height']*0.2}); B.locator('#send').click(); time.sleep(0.6)
    # B writes letter to A
    B.locator('.tabs button[data-tab=mail]').click(); time.sleep(0.3); B.locator('#write').click(); B.locator('#to').select_option('01'); B.locator('#ltxt').fill('민지야 1년 동안 고마웠어! 새해에도 같이 놀자.'); B.locator('#lsend').click(); time.sleep(0.8)
    print('A unread', A.locator('#unread').inner_text())
    A.locator('.tabs button[data-tab=mail]').click(); time.sleep(0.3)
    pg.screenshot(path='s3_studentA_mail.png', clip={'x':1000,'y':0,'width':1000,'height':900})
    A.locator('.env').first.click(); time.sleep(0.4)
    pg.screenshot(path='s4_read.png', clip={'x':1000,'y':0,'width':1000,'height':900})
    # privacy: can B read A's letters? 
    ok=pg.frame(url=lambda u:'uid=B' in u).evaluate(f"FB.get('classes/{code}/letters/01').then(()=> 'READ', ()=> 'DENIED')")
    print('B reading A inbox:', ok)
    # report
    pg.frame(url=lambda u:'uid=A' in u).evaluate("window.confirm=()=>true")
    A.locator('#rep').click(); time.sleep(0.6)
    time.sleep(3)
    pg.screenshot(path='s5_tv.png', clip={'x':1000,'y':904,'width':1000,'height':600})
    A.locator('.x').click(); A.locator('.tabs button[data-tab=tree]').click(); time.sleep(0.3)
    pg.screenshot(path='s6_studentA_tree.png', clip={'x':1000,'y':0,'width':1000,'height':900})
    T.locator('.ttabs button[data-t=reports]').click(); time.sleep(0.4)
    pg.screenshot(path='s7_teacher_reports.png', clip={'x':0,'y':0,'width':1000,'height':900})
    T.locator('.ttabs button[data-t=items]').click(); time.sleep(0.4)
    pg.screenshot(path='s8_teacher_items.png', clip={'x':0,'y':0,'width':1000,'height':900})
    T.locator('.ttabs button[data-t=set]').click(); time.sleep(0.4)
    pg.screenshot(path='s9_teacher_set.png', clip={'x':0,'y':0,'width':1000,'height':900})
    br.close()
finally:
  srv.terminate()
print('ERRORS:', [e for e in errs if 'favicon' not in e][:20])
