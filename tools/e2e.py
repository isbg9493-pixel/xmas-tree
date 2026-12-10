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
    br=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=br.new_page(viewport={'width':2000,'height':1600})
    pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
    pg.on('pageerror', lambda e: errs.append('PAGEERR '+str(e)))
    pg.route('**/js/fb.js*', lambda r: r.fulfill(body=FAKE, content_type='text/javascript'))
    pg.route('**/qrcode.min.js', lambda r: r.fulfill(body=QR, content_type='text/javascript'))
    pg.route('**/pretendard*', lambda r: r.fulfill(body='', content_type='text/css'))
    # three.js: 시험 환경에서 CDN이 막혀 있으면 로컬 사본(npm i three@0.160.0 --prefix /tmp/three)을 쓰고, 없으면 2D로 떨어지는지 본다
    import re as _re, os as _os
    TH='/tmp/three/node_modules/three/'
    if _os.path.isdir(TH): pg.route('**/npm/three@*/**', lambda r: r.fulfill(path=TH+_re.search(r'three@[\d.]+/(.*)$', r.request.url).group(1), content_type='text/javascript'))
    else: pg.route('**/npm/three@*/**', lambda r: r.abort())
    pg.route('**/__h.html', lambda r: r.fulfill(body=H, content_type='text/html'))
    pg.goto('http://localhost:8123/__h.html'); time.sleep(1.5)
    T=pg.frame_locator('#t')
    T.locator('#pin').fill('1234abcd'); T.locator('#first').click(); time.sleep(0.8)
    T.locator('#cname').fill('5학년 1반'); T.locator('#mk').click(); time.sleep(0.8)
    T.locator('#rtext').fill('김민지\n이준호\n박서연'); T.locator('#rsave').click(); time.sleep(0.8)
    D=pg.evaluate('window.__DB.data')
    code=list(D['classes'].keys())[0]; print('code',code,'keys in DB:',D['classes'][code].get('keys'))
    pg.screenshot(path='s1_teacher.png', clip={'x':0,'y':0,'width':1000,'height':900})
    pg.evaluate(f"document.getElementById('a').src='/index.html?uid=A&c={code}';document.getElementById('b').src='/index.html?uid=B&c={code}';document.getElementById('v').src='/tree.html?uid=TV&c={code}'"); time.sleep(1.5)
    A=pg.frame_locator('#a'); B=pg.frame_locator('#b')
    # A: 처음 → 비밀번호 정하기 (다르게 두 번 → 거절, 쉬운 번호 → 거절, 제대로)
    A.locator('.nm[data-no="01"]').click(); A.locator('#key').fill('4829'); A.locator('#key2').fill('4828'); A.locator('#kok').click(); time.sleep(0.3)
    print('mismatch err', A.locator('#kerr').inner_text())
    A.locator('#key').fill('1111'); A.locator('#key2').fill('1111'); A.locator('#kok').click(); time.sleep(0.3)
    print('easy err', A.locator('#kerr').inner_text())
    A.locator('#key').fill('4829'); A.locator('#key2').fill('4829'); A.locator('#kok').click(); time.sleep(0.8)
    pg.screenshot(path='s1b_name.png', clip={'x':1000,'y':0,'width':1000,'height':900})
    B.locator('.nm[data-no="02"]').click(); B.locator('#key').fill('7315'); B.locator('#key2').fill('7315'); B.locator('#kok').click(); time.sleep(0.8)
    # 다른 기기(C)가 A 이름에 틀린 번호 → 거절, 맞는 번호 → 들어감(A 기기는 나감)
    pg.evaluate(f"document.getElementById('v').src='/index.html?uid=C&c={code}'"); time.sleep(1.2)
    Cf=pg.frame_locator('#v'); Cf.locator('.nm[data-no="01"]').click(); time.sleep(0.2)
    print('C sees enter-mode (no key2):', Cf.locator('#key2').count()==0)
    Cf.locator('#key').fill('1234'); Cf.locator('#kok').click(); time.sleep(0.5); print('C wrong:', Cf.locator('#kerr').inner_text())
    print('teacher reads keys:', pg.frame(url=lambda u:'uid=T' in u).evaluate(f"FB.get('classes/{code}/keys').then(()=> 'READ', ()=> 'DENIED')"))
    pg.evaluate(f"document.getElementById('v').src='/tree.html?uid=TV&c={code}'"); time.sleep(1.2)
    # A uploads ornament
    A.locator('.act-orn').click(); time.sleep(0.3)
    A.locator('#file').set_input_files('test_orn.png'); time.sleep(1)
    bb=A.locator('#pb').bounding_box(); A.locator('#pb').click(position={'x':bb['width']*0.5,'y':bb['height']*0.45}); time.sleep(0.3)
    pg.screenshot(path='s2_compose.png', clip={'x':1000,'y':0,'width':1000,'height':900})
    A.locator('#send').click(); time.sleep(0.8)
    # B gift + card
    B.locator('.act-gift').click(); B.locator('#file').set_input_files('test_gift.png'); time.sleep(1); B.locator('#gto').select_option('01')
    bb=B.locator('#pb').bounding_box(); B.locator('#pb').click(position={'x':bb['width']*0.62,'y':bb['height']*0.9}); time.sleep(0.2); B.locator('#send').click(); time.sleep(0.6)
    B.locator('.act-card').click(); B.locator('#txt').fill('메리 크리스마스! 모두 고마워 🎄'); bb=B.locator('#pb').bounding_box(); B.locator('#pb').click(position={'x':bb['width']*0.15,'y':bb['height']*0.3}); B.locator('#send').click(); time.sleep(0.6)
    B.locator('.act-stk').click(); B.locator('.sk').nth(3).click(); bb=B.locator('#pb').bounding_box(); B.locator('#pb').click(position={'x':bb['width']*0.85,'y':bb['height']*0.2}); B.locator('#send').click(); time.sleep(0.6)
    # B writes letter to A
    B.locator('.tabs button[data-tab=home]').click(); time.sleep(0.3); B.locator('#write').click(); B.locator('#to').select_option('01')
    B.locator('#ltxt').fill('야 바보야'); B.locator('#lsend').click(); time.sleep(0.2); print('badword:', B.locator('#lerr').inner_text())
    B.locator('#ltxt').fill('민지야 1년 동안 고마웠어! 새해에도 같이 놀자.'); B.locator('#lsend').click(); time.sleep(0.2); print('reread:', B.locator('#lerr').inner_text())
    B.locator('#reread').check(); B.locator('#lsend').click(); time.sleep(0.8)
    print('A unread', A.locator('#unread').inner_text())
    A.locator('.tabs button[data-tab=home]').click(); time.sleep(0.5)
    pg.screenshot(path='s3_studentA_mail.png', clip={'x':1000,'y':0,'width':1000,'height':900})
    print('A village envs', A.locator('.venv.open').count(), 'gifts', A.locator('.vgift').count()); A.locator('.venv').first.click(); time.sleep(0.4)
    pg.screenshot(path='s4_read.png', clip={'x':1000,'y':0,'width':1000,'height':900})
    # privacy: can B read A's letters? 
    ok=pg.frame(url=lambda u:'uid=B' in u).evaluate(f"FB.get('classes/{code}/letters/01').then(()=> 'READ', ()=> 'DENIED')")
    print('B reading A inbox:', ok)
    # report
    pg.frame(url=lambda u:'uid=A' in u).evaluate("window.confirm=()=>true")
    A.locator('#rep').click(); time.sleep(0.6)
    time.sleep(3)
    pg.screenshot(path='s5_tv.png', clip={'x':1000,'y':904,'width':1000,'height':600})
    pg.frame_locator('#v').locator('#bMap').dispatch_event('click'); time.sleep(0.6); pg.screenshot(path='s5c_tvmap.png', clip={'x':1000,'y':904,'width':1000,'height':600})
    A.locator('.x').click()
    B.locator('.tabs button[data-tab=map]').click(); time.sleep(0.3); B.locator('.vcard[data-v="01"]').click(); time.sleep(0.4)
    print('B visits A: sealed envs', B.locator('.venv.sealed').count(), 'gifts', B.locator('.vgift').count())
    pg.screenshot(path='s5b_visit.png', clip={'x':1000,'y':904,'width':1000,'height':900})
    A.locator('.tabs button[data-tab=plaza]').click(); time.sleep(0.3)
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
print('ERRORS:', [e for e in errs if 'favicon' not in e and 'GL Driver' not in e][:20])
