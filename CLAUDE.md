# 프로젝트 메모

- Fish Audio TTS 모델은 항상 `s2.1-pro-free` (S2.1 Pro Free)를 사용한다. `model` 헤더로 지정.
- API 키는 `FISH_API_KEY` 환경변수로만 읽고, 브라우저 코드에 넣지 않는다 (`server.js`의 `/api/tts` 프록시 사용).
- Fish Audio 문서가 필요하면 `fish-audio-docs` MCP 또는 https://docs.fish.audio/llms.txt 를 참고한다.
