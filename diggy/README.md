# Diggy

비밀번호 · 메모 · 캘린더를 한 곳에서, 끝단 암호화로 지키는 네이티브 앱 (Expo SDK 58).

- 금고 형식은 `../vault/` 웹 프로토타입과 호환 (AES-256-GCM, PBKDF2-SHA256 600000회). 서버(Supabase)에는 암호문만 저장.
- `react-native-quick-crypto` 를 쓰므로 **Expo Go 가 아니라 개발 빌드**가 필요합니다.

## 실행
```bash
npm install
npx expo prebuild            # ios/ android/ 생성 (직접 수정하지 않음)
npx expo run:android         # 또는 eas build --profile development
npx expo start --web         # 웹 테스트용 (생체인증/알림/파일 공유 제외)
```

## 검증
```bash
TZ=Australia/Sydney npx tsx --test tests/core.test.ts   # 암호/병합/캘린더 17개 테스트 (웹 금고와 상호운용 포함)
npx tsc --noEmit && npx expo lint
```

## 구조
- `src/lib` 암호·병합·캘린더·동기화 (플랫폼별 `.native.ts` 로 저장소/알림/생체인증 분리)
- `src/state/session.tsx` 잠금·저장·동기화·클립보드·생체인증
- `src/app` 화면 (expo-router)

## 알려진 한계 (v1)
- 첨부 PDF는 이 기기에만 저장 (동기화 안 됨)
- 생체인증/알림은 실기기에서 확인 필요

## EAS 개발 빌드
```bash
npm i -g eas-cli && eas login
cd diggy && eas init                         # app.json 에 projectId 기록
eas build --profile development --platform android   # APK 링크가 나옴 → 폰에서 설치
npx expo start --dev-client                  # 설치한 앱에서 접속
```
iOS 는 Apple Developer 계정이 필요합니다 (`--platform ios`, 기기 등록은 `eas device:create`).
