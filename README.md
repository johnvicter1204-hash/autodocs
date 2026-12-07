# AutoDocs 서류정리

대출 서류, 이제 이름 바꾸고 폴더 만드는 일은 그만하세요.

AutoDocs는 PDF·사진 서류를 끌어다 놓기만 하면 **어떤 서류인지 알아보고**, `홍길동_등기.pdf`, `홍길동_소득금액증명원.pdf` 처럼 이름을 바꾼 뒤 **고객 이름 폴더**에 넣어 주는 윈도우 프로그램입니다.
대출상담사, 부동산 중개사무소, 세무·법무 사무실처럼 하루에 서류를 수십 장씩 받는 분들을 위해 만들었습니다.

## 이런 게 됩니다

- **끌어다 놓기** — 파일 여러 개를 창에 끌어다 놓으면 한 번에 정리
- **자동 감시** — 바탕화면·다운로드 폴더에 새 서류가 들어오면 알아서 정리 (폴더는 바꿀 수 있어요)
- **서류 48종 구분** — 등기, 건축물대장, 소득금액증명원, 원천징수영수증, 재직증명서, 건강보험 서류, 주민등록 등·초본, 사업자등록증명, 부가세 서류, 매매·임대차계약서, 신분증, 통장사본 등
- **사진도 읽음** — 휴대폰으로 찍은 서류 사진도 한국어 OCR(PaddleOCR)로 글자를 읽어서 구분
- **인터넷 없이 동작** — 글자 인식이 내 컴퓨터 안에서 돌아가서 고객 서류가 밖으로 나가지 않습니다
- **조견·금리표 정리** — 금융사 조견 이미지를 `금융권 폴더 / 금융사 폴더 / 금융사_날짜` 식으로 정리
- **기존 폴더 한 번에 정리** — 흩어져 있던 예전 서류 폴더도 처음 한 번 정리해 줌

## 설치해서 쓰기 (개발자용)

윈도우 10/11, [Node.js](https://nodejs.org) 18 이상이 필요합니다.

```bash
git clone https://github.com/johnvicter1204-hash/autodocs.git
cd autodocs
npm install
# models 폴더에 PaddleOCR PP-OCRv5 모델 2개를 넣으세요 (아래 참고)
npm start          # 바로 실행
npm run dist       # 설치파일(.exe) 만들기 → dist 폴더
```

처음 실행하면 **저장할 폴더**와 **감시할 폴더**를 고르는 화면이 나옵니다.

## 내 업무에 맞게 바꾸기

- 서류 종류와 알아보는 단어: `index.html` 안의 `TYPES` 목록
- 수당표를 중개처(거래처)별로 나누고 싶다면: `index.html` 안의 `BROKERS` 목록에 거래처 이름을 넣으세요
- 자동 업데이트 서버를 쓰려면 환경변수 `AUTODOCS_UPDATE_URL` 에 주소를 넣으세요. 비워 두면 업데이트 확인을 하지 않습니다.

## 폴더 구성

| 파일 | 하는 일 |
|---|---|
| `main.js` | 프로그램 본체 (폴더 감시, 파일 이동, 글자 인식) |
| `index.html` | 화면과 서류 구분 규칙 |
| `preload.js` | 화면과 본체 연결 |
| `models/` | 한국어 글자 인식 모델 자리 (아래 참고) |
| `vendor/` | PDF 읽기 (pdf.js) |

## 글자 인식 모델 넣기

모델 파일이 커서 저장소에는 글자 사전(`ppocrv5_korean_dict.txt`)만 들어 있습니다.
[PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR)의 PP-OCRv5 모델을 ONNX로 받아 `models` 폴더에 아래 이름으로 넣어 주세요.

- `PP-OCRv5_mobile_det_infer.onnx` — 글자 위치 찾기
- `korean_PP-OCRv5_mobile_rec_infer.onnx` — 한국어 글자 읽기

모델은 사진·스캔 서류의 글자를 읽을 때 씁니다.

## 사용한 오픈소스

- [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) PP-OCRv5 한국어 모델 — Apache-2.0
- [ppu-paddle-ocr](https://www.npmjs.com/package/ppu-paddle-ocr), [onnxruntime-node](https://www.npmjs.com/package/onnxruntime-node)
- [pdf.js](https://github.com/mozilla/pdf.js) — Apache-2.0
- [SheetJS](https://sheetjs.com) — Apache-2.0
- [Electron](https://www.electronjs.org)

## 만든 곳

[단지랩 DANJI LAB](https://danjilab.com) — 주택담보대출·사업자대출 상담과 부동산 데이터

## 라이선스

MIT
