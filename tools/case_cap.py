import subprocess, time, sys, os, json
from playwright.sync_api import sync_playwright
srv=subprocess.Popen([sys.executable,'-m','http.server','8123'],cwd=os.path.dirname(os.path.dirname(os.path.abspath(__file__))),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(1)
os.chdir(os.path.dirname(os.path.abspath(__file__))); FAKE=open('fakefb.js').read(); os.makedirs('case',exist_ok=True)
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
    PL='/tmp/pdflibs/node_modules/'
    pg.route('**/cdnjs.cloudflare.com/ajax/libs/html2canvas/**', lambda r: r.fulfill(path=PL+'html2canvas/dist/html2canvas.min.js', content_type='text/javascript'))
    pg.route('**/cdnjs.cloudflare.com/ajax/libs/jspdf/**', lambda r: r.fulfill(path=PL+'jspdf/dist/jspdf.umd.min.js', content_type='text/javascript'))
    pg.route('**/cdnjs.cloudflare.com/ajax/libs/jszip/**', lambda r: r.fulfill(path=PL+'jszip/dist/jszip.min.js', content_type='text/javascript'))
    pg.route('**/__h.html', lambda r: r.fulfill(body=H, content_type='text/html'))
    pg.goto('http://localhost:8123/__h.html'); time.sleep(1.5)
    T=pg.frame_locator('#t')
    T.locator('#pin').fill('1234abcd'); T.locator('#first').click(); time.sleep(0.8)
    T.locator('#cname').fill('5학년 1반'); T.locator('#mk').click(); time.sleep(0.8)
    T.locator('#rtext').fill('학생1\n학생2\n학생3\n학생4\n학생5\n학생6\n학생7\n학생8\n학생9\n학생10\n학생11\n학생12'); T.locator('#rsave').click(); time.sleep(0.8)
    D=pg.evaluate('window.__DB.data')
    code=list(D['classes'].keys())[0]; print('code',code,'keys in DB:',D['classes'][code].get('keys'))
    pg.screenshot(path='case/s1_teacher.png', clip={'x':0,'y':0,'width':1000,'height':900})
    pg.evaluate(f"document.getElementById('a').src='/index.html?uid=A&2d=1&c={code}';document.getElementById('b').src='/index.html?uid=B&2d=1&c={code}';document.getElementById('v').src='/tree.html?uid=TV&c={code}'"); time.sleep(1.5)
    A=pg.frame_locator('#a'); B=pg.frame_locator('#b')
    # A: 처음 → 비밀번호 정하기 (다르게 두 번 → 거절, 쉬운 번호 → 거절, 제대로)
    A.locator('.nm[data-no="01"]').click(); A.locator('#key').fill('4829'); A.locator('#key2').fill('4828'); A.locator('#kok').click(); time.sleep(0.3)
    print('mismatch err', A.locator('#kerr').inner_text())
    A.locator('#key').fill('1111'); A.locator('#key2').fill('1111'); A.locator('#kok').click(); time.sleep(0.3)
    print('easy err', A.locator('#kerr').inner_text())
    A.locator('#key').fill('4829'); A.locator('#key2').fill('4829'); A.locator('#kok').click(); time.sleep(0.8)
    pg.screenshot(path='case/s1b_name.png', clip={'x':1000,'y':0,'width':1000,'height':900})
    B.locator('.nm[data-no="02"]').click(); B.locator('#key').fill('7315'); B.locator('#key2').fill('7315'); B.locator('#kok').click(); time.sleep(0.8)
    # 📸 수업사례용: 다른 학생들 작품(오너먼트 16·선물 6·카드 5·스티커 8)을 미리 걸어 둔다 (A=01 은 별·눈사람)
    ART=json.load(open('case_art.json'))
    pg.frame(url=lambda u:'teacher.html' in u).evaluate("""([code,ART])=>{const up={};let t=Date.now()-600000;const no=i=>String(3+(i%10)).padStart(2,'0');
      const orns=['o1','o2','o3','o4','o5','o7','o9','o10','o11','o12','o13','o14','o15','o16'];orns.forEach((k,i)=>{up['c'+k]={no:no(i),n:'학생'+(3+(i%10)),uid:'x'+i,t:'orn',x:.5,y:.55,at:t+i*1000,img:ART[k]};});
      ['o8'].forEach((k,i)=>{up['a'+k]={no:'01',n:'학생1',uid:'A',t:'orn',x:.5,y:.55,at:t+20000+i*1000,img:ART[k]};});
      ['g1','g2','g3','g4','g5','g6'].forEach((k,i)=>{up['c'+k]={no:no(i+3),n:'학생'+(3+((i+3)%10)),uid:'y'+i,t:'gift',x:.5,y:.9,at:t+30000+i*1000,img:ART[k]};});
      const cards=['우리 반 모두 1년 동안 고마웠어! 메리 크리스마스 🎄','5학년 1반 최고! 6학년 때도 사이좋게 지내자','새해 복 많이 받고 겨울방학 즐겁게 보내 ⛄','다 같이 꾸민 트리가 정말 예뻐요 ✨','선생님 친구들 모두 사랑해요 💛'];
      cards.forEach((c,i)=>{up['k'+i]={no:no(i+5),n:'학생'+(3+((i+5)%10)),uid:'z'+i,t:'card',x:i%2?.85:.15,y:.2+i*.12,at:t+40000+i*1000,txt:c,c:['#fff6d8','#ffe3e3','#e3f4ea','#e6efff','#f3e6ff'][i]};});
      ['❄️','⭐','🦌','🔔','⛄','🎅','🧦','🎶'].forEach((e,i)=>{up['s'+i]={no:no(i),n:'학생'+(3+(i%10)),uid:'w'+i,t:'stk',x:.3,y:.2,at:t+50000+i*1000,e:e};});
      return FB.update('classes/'+code+'/items',up);}""", [code, ART])
    pg.wait_for_timeout(800)
    # 다른 기기(C)가 A 이름에 틀린 번호 → 거절, 맞는 번호 → 들어감(A 기기는 나감)
    pg.evaluate(f"document.getElementById('v').src='/index.html?uid=C&2d=1&c={code}'"); time.sleep(1.2)
    Cf=pg.frame_locator('#v'); Cf.locator('.nm[data-no="01"]').click(); time.sleep(0.2)
    print('C sees enter-mode (no key2):', Cf.locator('#key2').count()==0)
    Cf.locator('#key').fill('1234'); Cf.locator('#kok').click(); time.sleep(0.5); print('C wrong:', Cf.locator('#kerr').inner_text())
    print('teacher reads keys:', pg.frame(url=lambda u:'uid=T' in u).evaluate(f"FB.get('classes/{code}/keys').then(()=> 'READ', ()=> 'DENIED')"))
    pg.evaluate(f"document.getElementById('v').src='/tree.html?uid=TV&c={code}'"); time.sleep(1.2)
    # A uploads ornament
    A.locator('.act-orn').click(); time.sleep(0.3)
    A.locator('#file').set_input_files('/home/claude/xt-case/art/o6.png'); time.sleep(1)
    if A.locator('#pb').is_visible(): bb=A.locator('#pb').bounding_box(); A.locator('#pb').click(position={'x':bb['width']*0.5,'y':bb['height']*0.45}); time.sleep(0.3)
    pg.screenshot(path='case/s2_compose.png', clip={'x':1000,'y':0,'width':1000,'height':900})
    A.locator('#send').click(); time.sleep(0.8)
    # ✏️ A 오너먼트 고치기: 자리 옮기기 → 같은 id, x 바뀜 / B가 A 작품 고치기 → 거절
    D0=pg.evaluate('window.__DB.data'); oid=[k for k,v in D0['classes'][code]['items'].items() if v['no']=='01'][0]; ox=D0['classes'][code]['items'][oid]['x']
    A.locator(f'[data-edit="{oid}"]').click(); pg.wait_for_timeout(300)
    print('edit modal title:', A.locator('#modal h3').inner_text(), 'send enabled:', A.locator('#send').is_enabled())
    if A.locator('#pb').is_visible(): bb=A.locator('#pb').bounding_box(); A.locator('#pb').click(position={'x':bb['width']*0.43,'y':bb['height']*0.6}); pg.wait_for_timeout(200)
    A.locator('#send').click(); pg.wait_for_timeout(600)
    D1=pg.evaluate('window.__DB.data')['classes'][code]['items']; print('edited same id:', oid in D1, 'img same:', D1[oid].get('img')==D0['classes'][code]['items'][oid].get('img'), 'count A items:', sum(1 for v in D1.values() if v['no']=='01'))
    print('B edits A item:', pg.frame(url=lambda u:'uid=B' in u).evaluate(f"FB.get('classes/{code}/items/{oid}').then(v=>{{v.x=0.5;return FB.set('classes/{code}/items/{oid}',v)}}).then(()=> 'WROTE', ()=> 'DENIED')"))
    # B gift + card
    B.locator('.act-gift').click(); B.locator('#file').set_input_files('/home/claude/xt-case/art/g2.png'); time.sleep(1); B.locator('#gto').select_option('01')
    B.locator('#send').click(); time.sleep(0.6)
    B.locator('.act-card').click(); B.locator('#txt').fill('메리 크리스마스! 모두 고마워 🎄'); bb=B.locator('#pb').bounding_box(); B.locator('#pb').click(position={'x':bb['width']*0.15,'y':bb['height']*0.3}); B.locator('#send').click(); time.sleep(0.6)
    B.locator('.act-stk').click(); B.locator('.sk').nth(3).click(); B.locator('#send').click(); time.sleep(0.6)
    # B writes letter to A
    B.locator('.tabs button[data-tab=home]').click(); time.sleep(0.3); B.locator('#write').click(); B.locator('#to').select_option('01')
    B.locator('#ltxt').fill('야 바보야'); B.locator('#lsend').click(); time.sleep(0.2); print('badword:', B.locator('#lerr').inner_text())
    B.locator('#ltxt').fill('1년 동안 모둠 활동 때 항상 도와줘서 고마웠어! 새해에도 같이 신나게 놀자 🎄'); B.locator('#lsend').click(); time.sleep(0.2); print('reread:', B.locator('#lerr').inner_text())
    B.locator('#reread').check(); B.locator('#lsend').click(); time.sleep(0.8)
    print('A unread', A.locator('#unread').inner_text())
    A.locator('.tabs button[data-tab=home]').click(); time.sleep(0.5)
    pg.screenshot(path='case/s3_studentA_mail.png', clip={'x':1000,'y':0,'width':1000,'height':900})
    print('A village envs', A.locator('.venv.open').count(), 'gifts', A.locator('.vgift').count()); A.locator('.venv').first.click(); time.sleep(0.4)
    pg.screenshot(path='case/s4_read.png', clip={'x':1000,'y':0,'width':1000,'height':900})
    # privacy: can B read A's letters? 
    ok=pg.frame(url=lambda u:'uid=B' in u).evaluate(f"FB.get('classes/{code}/letters/01').then(()=> 'READ', ()=> 'DENIED')")
    print('B reading A inbox:', ok)
    # report
    pg.frame(url=lambda u:'uid=A' in u).evaluate("window.confirm=()=>true")
    A.locator('[data-rep]').first.click(); time.sleep(0.6)
    # 💬 댓글처럼 답장: A가 B 편지에 답장 → B가 열면 대화 2개(왼쪽 B편지가 아니라 B 입장에선 오른쪽=내 편지, 왼쪽=A 답장)
    A.locator('#rtxt').fill('나도 정말 고마워! 너 덕분에 발표도 잘했어. 새해에도 잘 지내자 ⛄'); A.locator('#rre').check(); A.locator('#rsend').click(); time.sleep(1)
    print('A thread bubbles', A.locator('.thread .bub').count(), 'me', A.locator('.thread .bub.me').count())
    A.locator('.x').click(); time.sleep(0.2)
    bfr=pg.frame(url=lambda u:'uid=B' in u); nid=bfr.evaluate("Object.keys(S.inbox)[0]"); bfr.evaluate(f"readLetter('{nid}')"); time.sleep(0.5)
    print('B thread: you', B.locator('.thread .bub.you').count(), 'me', B.locator('.thread .bub.me').count())
    pg.screenshot(path='case/s4b_thread.png', clip={'x':1000,'y':904,'width':1000,'height':900})
    B.locator('.x').click(); time.sleep(0.2)
    time.sleep(3)
    pg.screenshot(path='case/s5_tv.png', clip={'x':1000,'y':904,'width':1000,'height':600})
    pg.frame_locator('#v').locator('#bMap').dispatch_event('click'); time.sleep(0.6); pg.screenshot(path='case/s5c_tvmap.png', clip={'x':1000,'y':904,'width':1000,'height':600})
    if A.locator('.x').count(): A.locator('.x').click()
    # 🎓 A → 선생님 편지, 선생님 답장
    A.locator('.tabs button[data-tab=home]').click(); time.sleep(0.3); A.locator('#write').click(); A.locator('#to').select_option('00')
    A.locator('#ltxt').fill('선생님 1년 동안 재미있게 가르쳐 주셔서 감사합니다! 3D 마을에서 친구 집에 놀러 가는 게 제일 재밌었어요.'); A.locator('#reread').check(); A.locator('#lsend').click(); time.sleep(0.8)
    print('names list has teacher?', A.locator('.nm[data-no="00"]').count())
    T.locator('.ttabs button[data-t=mail]').click(); time.sleep(0.5)
    print('teacher mail count', T.locator('.mailc').count())
    T.locator('[data-re]').first.fill('편지 정말 고마워! 네가 그린 반짝이는 별 오너먼트 덕분에 우리 반 트리가 더 예뻐졌단다. 친구를 먼저 챙기는 따뜻한 마음, 새해에도 지금처럼 활짝 웃자! 🌟')
    T.locator('[data-send]').first.click(); time.sleep(0.8)
    pg.screenshot(path='case/s9_teacher_mail.png', clip={'x':0,'y':0,'width':1000,'height':900})
    # 🔁 명단에 학생으로 넣은 '담임선생님'(03) → 🎓 선생님 합치기
    tf=pg.frame(url=lambda u:'teacher.html' in u); bf=pg.frame(url=lambda u:'uid=B' in u)
    tf.evaluate(f"FB.set('classes/{code}/roster/03',{{n:'담임선생님'}})"); pg.wait_for_timeout(500)
    bf.evaluate(f"(()=>{{const id='zzt1';const up={{}};up['letters/03/'+id]={{from:'02',fn:S.roster['02'].n,txt:'선생님 사랑해요',at:Date.now()}};up['sent/02/'+id]={{to:'03',tn:'담임선생님',txt:'선생님 사랑해요',at:Date.now()}};return FB.update('classes/{code}',up).then(()=>FB.set('classes/{code}/mailbox/03/'+id,{{at:Date.now()}}))}})()")
    pg.wait_for_timeout(500); tf.evaluate("window.confirm=()=>true")
    T.locator('.ttabs button[data-t=roster]').click(); time.sleep(0.3); T.locator('.ttabs button[data-t=mail]').click(); time.sleep(0.4)
    T.locator('[data-merge="03"]').click(); pg.wait_for_timeout(1500)
    D=pg.evaluate('window.__DB.data')['classes'][code]
    print('merge: teacher mail', len(D.get('letters',{}).get('00',{})), 'roster03', '03' in D['roster'], 'B sent to', D['sent']['02']['zzt1']['to'], 'mail cards', T.locator('.mailc').count())
    print('A got teacher reply:', pg.frame(url=lambda u:'uid=A' in u).evaluate("Object.values(S.inbox).filter(l=>l.from==='00').length"))
    B.locator('.tabs button[data-tab=map]').click(); time.sleep(0.3); B.locator('.vcard[data-v="01"]').click(); time.sleep(0.4)
    print('B visits A: sealed envs', B.locator('.venv.sealed').count(), 'gifts', B.locator('.vgift').count())
    pg.screenshot(path='case/s5b_visit.png', clip={'x':1000,'y':904,'width':1000,'height':900})
    A.locator('.tabs button[data-tab=plaza]').click(); time.sleep(0.3)
    pg.screenshot(path='case/s6_studentA_tree.png', clip={'x':1000,'y':0,'width':1000,'height':900})
    T.locator('.ttabs button[data-t=reports]').click(); time.sleep(0.4)
    pg.screenshot(path='case/s7_teacher_reports.png', clip={'x':0,'y':0,'width':1000,'height':900})
    T.locator('.ttabs button[data-t=items]').click(); time.sleep(0.4)
    pg.screenshot(path='case/s8_teacher_items.png', clip={'x':0,'y':0,'width':1000,'height':900})
    T.locator('.ttabs button[data-t=set]').click(); time.sleep(0.4)
    pg.screenshot(path='case/s9_teacher_set.png', clip={'x':0,'y':0,'width':1000,'height':900})
    # ── 🧊 학생 3D 마을: A를 3D로 다시 열기 → 내 집 안(봉투 읽기) → 밖으로 → 걷기 → B 집 문 → 작품 올리기 후 광장 트리 ──
    pg.evaluate(f"document.getElementById('a').src='/index.html?uid=A&c={code}'"); pg.wait_for_timeout(2500)
    fa=pg.frame(url=lambda u:'uid=A' in u and '2d=1' not in u)
    fa.locator('.nm[data-no="01"]').click(); pg.wait_for_timeout(300)
    if fa.locator('#key').count(): fa.locator('#key').fill('4829'); fa.locator('#kok').click(); pg.wait_for_timeout(1500)
    pg.wait_for_timeout(4000)
    pg.screenshot(path='case/w0_dbg_unused.png', clip={'x':1000,'y':0,'width':1000,'height':900}); print('DBG', fa.locator('body').inner_text()[:300].replace('\n',' | '), errs[-5:], fa.evaluate('location.href'))
    print('3D world open:', fa.locator('#w3wrap canvas').count(), 'where:', fa.locator('#w3where').inner_text())
    pg.screenshot(path='case/w1_inside.png', clip={'x':1000,'y':0,'width':1000,'height':900})
    fa.evaluate("document.querySelector('#w3exit').click()"); pg.wait_for_timeout(1500)
    print('outside where:', fa.locator('#w3where').inner_text(), 'joy visible:', fa.locator('#w3joy').is_visible())
    pg.screenshot(path='case/w2_outside.png', clip={'x':1000,'y':0,'width':1000,'height':900})
    fa.keyboard.down('w') if False else None
    p0=fa.evaluate("S.w3 && S.w3.debugPos ? S.w3.debugPos() : null")
    fa.locator('body').press('ArrowLeft'); pg.keyboard.down('w'); pg.wait_for_timeout(800); pg.keyboard.up('w')
    print('keyboard walk moved:', p0, fa.evaluate("S.w3.debugPos()"))
    jb=fa.locator('#w3joy').bounding_box()
    pg.mouse.move(jb['x']+jb['width']/2, jb['y']+jb['height']/2); pg.mouse.down(); pg.mouse.move(jb['x']+jb['width']/2, jb['y']+5, steps=5); pg.wait_for_timeout(2500); pg.mouse.up()
    pg.screenshot(path='case/w3_walk.png', clip={'x':1000,'y':0,'width':1000,'height':900})
    print('prompt after walk:', fa.locator('#w3prompt').is_visible() and fa.locator('#w3prompt').inner_text())
    fa.evaluate("window.__w3e=1"); 
    fa.locator('.w3b[data-a=compose]').click(); pg.wait_for_timeout(500)
    print('choose kinds:', fa.locator('#modal .act').count())
    fa.locator('#modal .act-orn').click(); pg.wait_for_timeout(300)
    fa.locator('#file').set_input_files('/home/claude/xt-case/art/o13.png'); pg.wait_for_timeout(1000)
    if fa.locator('#pb').is_visible(): bb=fa.locator('#pb').bounding_box(); fa.locator('#pb').click(position={'x':bb['width']*0.42,'y':bb['height']*0.6}); pg.wait_for_timeout(300)
    fa.locator('#send').click(); pg.wait_for_timeout(3500)
    print('after compose where:', fa.locator('#w3where').inner_text())
    pg.screenshot(path='case/w4_tree.png', clip={'x':1000,'y':0,'width':1000,'height':900})
    fa.locator('.w3b[data-a=compose]').click(); pg.wait_for_timeout(400)
    print('3D mine edit buttons:', fa.locator('#modal [data-edit]').count())
    fa.locator('#modal [data-edit]').first.click(); pg.wait_for_timeout(400)
    print('3D edit modal:', fa.locator('#modal h3').inner_text()); fa.locator('#modal [data-close]').first.click(); pg.wait_for_timeout(300)
    print('orn face saved:', [v.get('f') for v in pg.evaluate('window.__DB.data')['classes'][code]['items'].values() if v['t']=='orn'])
    pg.wait_for_timeout(3000); vf=pg.frame(url=lambda u:'tree.html' in u)
    pg.wait_for_timeout(3000)
    if '광장' in vf.locator('#bMap').inner_text(): vf.evaluate("document.getElementById('bMap').click()"); pg.wait_for_timeout(3500)
    pg.locator('#v').screenshot(path='case/w6_tv.png')
    # 👪 학부모 감상 페이지 (이름 숨김): QR 없음, 편지 수 없음
    pg.evaluate(f"document.getElementById('v').src='/tree.html?uid=P&c={code}&view=1&nm=0'"); pg.wait_for_timeout(5000)
    pf=pg.frame(url=lambda u:'view=1' in u)
    print('view: qr hidden', pf.locator('#join').is_hidden(), 'title', pf.locator('#title').inner_text())
    pg.locator('#v').screenshot(path='case/w7_view.png')
    pf.evaluate("document.getElementById('bMap').click()"); pg.wait_for_timeout(3500)
    pg.locator('#v').screenshot(path='case/w8_viewmap.png')
    fa.locator('.w3b[data-a=home]').click(); pg.wait_for_timeout(1500)
    # 봉투 누르기: 화면 가운데 위쪽(트리) 여러 곳을 눌러 편지 창이 뜨는지
    cv=fa.locator('#w3wrap canvas').bounding_box(); ep=fa.evaluate("S.w3.envPoint()"); print('env point', ep)
    pg.mouse.click(cv['x']+cv['width']*ep['x'], cv['y']+cv['height']*ep['y']); pg.wait_for_timeout(600)
    opened=fa.locator('.thread').count()>0
    print('envelope opened letter:', opened)
    pg.screenshot(path='case/w5_letter.png', clip={'x':1000,'y':0,'width':1000,'height':900})
    fa.locator('#modal [data-close]').last.click(); pg.wait_for_timeout(300)
    fa.locator('.w3b[data-a="2d"]').click(); pg.wait_for_timeout(500); print('2D switch, wrap gone:', fa.locator('#w3wrap').count()==0)
    # 📕 A 선물 PDF
    A.locator('.tabs button[data-tab=home]').click(); time.sleep(0.4); A.locator('#gpdf').click()
    A.locator('#popen').wait_for(timeout=120000)
    with pg.expect_download(timeout=60000) as dl: A.locator('#popen').click()
    dl.value.save_as('case/w9_gift.pdf'); print('PDF saved')
    # 📦 수업사례 자료 묶음
    T.locator('.ttabs button[data-t=set]').click(); time.sleep(0.5)
    try:
      with pg.expect_download(timeout=150000) as dl2: T.locator('#caseZip').click()
      dl2.value.save_as('case/case.zip'); print('ZIP saved')
    except Exception as ex:
      print('ZIP FAIL', T.locator('#caseZip').inner_text(), errs[-6:])
    br.close()
finally:
  srv.terminate()
print('ERRORS:', [e for e in errs if 'favicon' not in e and 'GL Driver' not in e][:20])
