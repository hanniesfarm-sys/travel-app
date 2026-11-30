# travel-app

개인 여행 웹앱(PWA). 첫 모듈은 **환율 반영 여행 가계부**입니다. 장소 검색·일정·지도 모듈은 같은 데이터 구조(장소 ID)로 이어서 붙일 예정입니다.

- 앱 주소: https://hanniesfarm-sys.github.io/travel-app/
- 앱은 각자의 휴대폰에서 실행됩니다. 지출 기록은 그 기기 안(IndexedDB)에만 저장되고, 이 저장소나 서버로 올라오지 않습니다.

## 파일 구조

| 경로 | 역할 |
|---|---|
| `index.html` | 화면 틀 |
| `css/app.css` | 스타일 (접힘: 1단, 펼침 700px 이상: 2단) |
| `js/core.js` | 계산 로직 (계산식, 영수증 합계 추출, 이름 분리, 공유 내용 해석, 일차 계산, 집계) |
| `js/store.js` | 저장소 (IndexedDB → localStorage → 메모리 순으로 대체) |
| `js/shell.js` | 웹앱 껍데기 (모듈 메뉴, 알림, 서비스워커·업데이트) |
| `js/ledger.js` | 가계부 모듈 |
| `config/trip.json` | **여행 설정**. 다른 여행에서는 이 파일만 바꿉니다 |
| `data/places.json` | 가이드북 장소 403곳 (MOBILE_SEARCH_403_V4에서 변환) |
| `sw.js` | 오프라인 캐시 |
| `manifest.webmanifest` | 설치 정보, 다른 앱의 "공유" 받기 |
| `tests/core.test.js` | 로직 테스트: `node tests/core.test.js` |

## 지출 기록 형식

```
{ id, trip, date, time, dayOverride, amount, cur, rate, homeFixed, cat, pay, memo,
  place: { src: guide|share|manual, gid(가이드 장소 ID), ko, local, addr, url } }
```

## 배포할 때 주의

- 파일을 바꾸면 **`sw.js`의 `VERSION`을 꼭 올립니다.** 안 올리면 설치된 앱이 옛 파일을 계속 씁니다.
- 업데이트해도 사용자 기록(IndexedDB)은 지워지지 않습니다.
- 공개 저장소입니다. 여권·예약증빙 같은 개인 자료는 절대 넣지 않습니다.

## 알려진 한계 (미검증)

- 영수증 인식(Tesseract.js)은 실제 영수증 사진으로 시험하지 않았습니다. 첫 사용 때 인터넷이 필요합니다.
- 구글맵 "공유"로 넘어오는 내용(이름·주소·링크)의 형식은 실기기에서 확인하지 않았습니다. 넘어온 값은 화면에서 확인·수정합니다.
- 자동 환율은 공개 참고 환율(api.frankfurter.dev, 실패 시 open.er-api.com)입니다. 카드사·환전소 환율과 다르며, 실제 앱에서의 조회는 아직 실기기로 확인하지 않았습니다. open.er-api.com은 이용 시 출처 표기("Rates By Exchange Rate API")를 요구하는데 아직 화면에 넣지 않았습니다.
- 구글 장소 검색 API(Places API)는 아직 넣지 않았습니다. 카드 등록·키 관리·약관(장소 ID만 장기 저장 가능) 검토 후 선택 모듈로 추가합니다.

## 시도했다가 바꾼 것 (Negative Log)

- 환율 자동 조회: 두 API 모두 서버 응답 헤더로 CORS 허용(`access-control-allow-origin: *`)과 JPY→KRW 조회를 확인함. 환율 키가 필요한 유료 API는 쓰지 않음.
- v1 단일 HTML(localStorage): 파일을 직접 열거나 아티팩트로 열면 기록 유지가 보장되지 않음 → GitHub Pages + 서비스워커 + IndexedDB로 전환.
- ChatGPT 라이브러리 링크(`chatgpt.com/library?...`)는 로그인 장벽으로 외부에서 받을 수 없음 → 필요한 파일은 직접 업로드.
- GitHub 연결을 커스텀 커넥터(api.githubcopilot.com/mcp, 자체 OAuth)로 하려던 경로는 사용하지 않음 → claude.ai의 GitHub 플러그인 연결 + Claude GitHub App 설치로 해결.
