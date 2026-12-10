# CLAUDE.md — 우리 반 크리스마스트리 (Firebase + GitHub Pages)

학생이 **키노트로 그린** 오너먼트·받고 싶은 선물을 PNG로 올리면 교실 TV의 큰 트리에 **실시간으로 걸리는** 웹앱.
카드·배경 스티커도 붙이고, 친구끼리 **받는 사람만 읽을 수 있는 편지**를 주고받는다.
2026-12 한려초 5학년 1반 '12월 크리스마스 한 달 프로젝트'용으로 만듦. (그리기는 키노트, 걸기는 웹앱 — "섞어 쓰는 버전")

## 1. 한눈에 보기

| 파일 | 하는 일 |
|---|---|
| `index.html` + `js/student.js` + `css/student.css` | 학생(아이패드). 학급 코드 → 이름 → 비밀번호(처음엔 스스로 정함) → [🎄 트리 꾸미기] / [✉️ 편지함] |
| `tree.html` + `js/tree.js` + `css/tree.css` | 교실 TV 트리 (`?c=학급코드`). 새 작품이 떨어지며 걸림·반짝·종소리·배너, 눈 내림, 이름표/QR/전체 화면 |
| `teacher.html` + `js/teacher.js` + `css/teacher.css` | 교사. 비밀번호 → 학급 만들기 → 명단·학생 비밀번호 초기화 / 작품 관리 / 편지 신고 / 설정·주소 |
| `setup.html` + `js/setup.js` + `css/setup.css` | 다른 학교 선생님용 Firebase 연결 안내 (골든벨과 같은 흐름) |
| `js/common.js` | 공통: fbReady·toast·store·esc, **트리 판 좌표(BOARD/TREE)**, 종류(KINDS)·스티커·카드 색, `zoneOK`, `itemHTML`, `boardSkeleton`, **그림 손질 `prepImage`**, 효과음 |
| `js/fb.js` | Firebase 연결(모듈). 다른 파일은 SDK 대신 `window.FB`만 쓴다 (골든벨 fb.js와 같음, 저장 키만 `xt_fb`) |
| `js/config.js` | `DEFAULT_FB` 연결 코드 (비밀 아님) |
| `img/tree.png` | 큰 트리 그림 (800×1000, 투명 배경, 직접 그림) |
| `database.rules.json` | 보안 규칙 — setup.html이 이 파일을 그대로 복사해 준다 |

빌드 도구 없음. 고치고 푸시하면 GitHub Pages에 그대로 올라간다.
**Pages는 최대 10분 캐시** → js/css를 고치면 html 네 개의 `?v=날짜+글자`를 함께 올린다 (예 `20261210a` → `20261210b`).

## 2. 흐름

```
교사: 학급 만들기(코드 4자리) → 명단 저장 → TV 트리 열기 (학생 비밀번호는 교사가 만들지 않음)
학생: 키노트에서 그림 → 내보내기 → 이미지 → PNG → 사진에 저장
      → index.html: 코드 → 이름 → 비밀번호(처음: 4자리 두 번 넣어 정함 / 다음부터: 넣기) → [오너먼트/선물/카드/스티커] → 그림 고르기(흰 배경 자동 제거)
      → 미니 트리에서 자리 탭 → '트리에 걸기' → TV에 실시간 반영
설정 상태(meta): open(제출 열림) · letters(편지 보내기) · locked(감상 모드: 모든 제출 멈춤) · lim(종류별 개수)
```
- 자리 규칙(`zoneOK`): 오너먼트=트리 가지 위(삼각형 안), 선물=트리 아래 눈밭(y ≥ 0.82), 카드·스티커=어디든(가장자리 제외).
- 좌표는 판(16:9)에 대한 비율 x,y(0~1). 크기는 `KINDS[t].w`(판 너비 %) × `s`. 판 안 글자·크기는 `cqw` 단위.
- 그림 손질: 최대 700px로 작업 → 가장자리와 이어진 흰색만 투명(그림 속 흰색은 남김) → 투명 테두리 자르기 → 최대 320px PNG(dataURL, 38만 자 넘으면 더 줄임). Storage 없이 실시간 DB에만 저장 = 무료 요금제.

## 3. Firebase 데이터 구조

```
secret/pin                         교사 비밀번호 (아무도 못 읽음)
hosts/{uid}                        이 기기가 넣은 비밀번호 → 규칙이 secret/pin과 비교해 교사로 인정
classList/{코드}                   {name, created}  교사만
classes/{코드}/meta                {name, open, letters, locked, created, lim{orn,gift,card,stk}}  로그인한 누구나 읽기
classes/{코드}/roster/{번호2자리}   {n:이름}  누구나 읽기, 교사만 쓰기
classes/{코드}/keys/{번호}          학생이 정한 비밀번호 4자리 — 아무도 못 읽음(교사도). 비어 있을 때만 학생이 쓸 수 있음, 교사는 지우기(초기화)만
classes/{코드}/try/{uid}            학생이 넣은 비밀번호 (자기 것만)
classes/{코드}/claim/{번호}         그 이름을 쓰는 기기 uid — try가 keys와 같을 때만 쓸 수 있음(기기 바꿔도 번호 알면 다시 잡힘). 교사 화면의 '비밀번호 정함 ✅'은 claim으로 판단
classes/{코드}/items/{id}           {no,n,uid,t:orn|gift|card|stk,x,y,at, img|txt+c|e, s?, hid?}
classes/{코드}/letters/{받는번호}/{id}  {from,fn,txt,at,read?}  🔒 받는 학생(claim)만 읽기. 교사도 못 읽음
classes/{코드}/sent/{보낸번호}/{id}     {to,tn,txt,at}  보낸 학생만
classes/{코드}/reports/{id}         학생이 '선생님께 알리기'한 편지 사본 — 교사만 읽기
```
- ⚠️ RTDB 읽기 규칙은 아래로 상속된다 → `classes/{코드}`에 `.read`를 주면 편지까지 열린다. **절대 classes/$c 단계에 .read를 두지 않는다.** 필요한 하위 경로마다 따로 준다.
- 교사는 `classes/$c` 쓰기 권한이 있어(학급 지우기·관리) 편지를 지울 수는 있지만 읽을 수는 없다.
- 개수 제한(lim)은 화면에서만 막는다(규칙으로 셀 수 없음). 넘친 것은 교사가 작품 관리에서 뺀다.

## 4. 고칠 때 지킬 것
- 코드 응답은 **전체 파일**로. 주석은 한국어로 "무엇을, 왜". 화면 문구는 존댓말, 초등 5학년이 읽을 수 있게.
- 새 Firebase 경로를 만들면 `database.rules.json`도 함께. 규칙은 setup.html이 그대로 복사해 준다.
- Firebase SDK가 거부하는 것: 빈 경로 `''`(fb.js가 최상위로 처리), 한 update 안 겹치는 경로, `undefined`, 키의 `. # $ [ ] /`.
- 편지·학생 비밀번호를 TV나 교사 화면에 보이게 하는 기능을 넣지 않는다(학생에게 "선생님도 못 읽어요/못 봐요"라고 안내함). keys에 .read를 주지 않는다.
- 학생 비밀번호 저장 순서: try → keys(처음만) → claim. 규칙의 root는 쓰기 전 값이라 한 번의 update로 묶으면 claim이 거절된다 → 꼭 차례로.

### 검증 (푸시 전)
1. `node --check js/*.js` + 규칙 JSON 파싱
2. `cd tools && python3 e2e.py` — 가짜 Firebase(`tools/fakefb.js`)로 교사1·학생2·TV1을 한 화면(iframe)에 띄워 전체 흐름 시험 (Playwright). 비밀번호 정하기(다름·쉬운 번호 거절), 다른 기기 틀린 비밀번호 거절, **교사 keys 읽기 거절**, 올리기 4종, 편지 보내기·읽기·신고, **다른 학생이 남의 편지함 읽기 → 거절**, ERRORS: [] 확인

## 5. 엣지케이스 (처리됨)
- 처음 정할 때: 두 번 넣은 번호가 다르면·0000/1234 같은 쉬운 번호면 거절 / 그사이 다른 기기가 먼저 정했으면 '비밀번호 넣기'로 바뀜
- 틀린 비밀번호 → claim 거절 / 다른 기기가 같은 번호로 이름을 다시 잡으면 이전 기기는 이름 고르기로 돌아감
- ⚠️ 친구가 내 이름으로 먼저 비밀번호를 정할 수 있다 → 학생 화면에 '처음인데 이미 정해져 있으면 선생님께' 안내, 교사 [초기화](keys·claim 지움, 받은 편지는 남음)
- 비밀번호 잊음 → 교사 [초기화] → 다시 정함 / 명단 다시 저장: 이름이 바뀐·빠진 번호만 keys·claim 지움
- 이미 투명 배경 PNG → 흰색 지우기 건너뜀 / 거의 빈 그림 → 안내 / 큰 사진 → 자동 축소
- 자리 밖을 누르면 판이 흔들리며 안내 / 버튼 연타 → 보내는 중 비활성
- 제출 닫힘·잠금 → 올리기·빼기 막힘(규칙도 거절) / 편지 끔 → 새 편지만 막고 받은 편지는 읽기 가능
- TV 새로고침 → 전부 조용히 다시 그림(애니메이션은 새로 들어온 것만, 여러 개면 차례로)
- 교사가 숨긴 작품 → TV·학생 판에서 사라지고, 본인은 '선생님이 숨겼어요'로 봄

## 6. 배포
GitHub Pages: Settings → Pages → `main` / `(root)`.
주소: `https://isbg9493-pixel.github.io/xmas-tree/` (학생) · `…/tree.html?c=코드` (TV) · `…/teacher.html` (교사) · `…/setup.html` (연결 안내)
내 Firebase 연결 코드를 `js/config.js`의 `DEFAULT_FB`에 넣으면 QR·주소가 짧아진다.
