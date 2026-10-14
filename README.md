# 나만의 르탄마켓 + Fish Audio TTS

상품 카드의 **🔊 듣기** 버튼을 누르면 [Fish Audio](https://fish.audio) **S2.1 Pro (Free)** 모델(`s2.1-pro-free`)로 상품 설명을 읽어줍니다.

## 실행 방법

1. https://fish.audio 에서 API 키를 발급받습니다.
2. `.env.example`을 `.env`로 복사하고 `FISH_API_KEY`를 채웁니다.
3. Node.js 22 이상에서 실행합니다 (추가 설치할 패키지 없음).

```bash
cp .env.example .env   # FISH_API_KEY 입력
npm start              # http://localhost:3000
```

> API 키가 브라우저에 노출되지 않도록 `server.js`가 `/api/tts` 요청을 받아 Fish Audio API(`POST https://api.fish.audio/v1/tts`, 헤더 `model: s2.1-pro-free`)로 대신 전달합니다.
> 그래서 GitHub Pages처럼 정적 호스팅만으로는 듣기 버튼이 동작하지 않고, `server.js`를 실행할 수 있는 곳(로컬, Render, Railway 등)에서 띄워야 합니다.

| 환경변수 | 설명 | 기본값 |
| --- | --- | --- |
| `FISH_API_KEY` | Fish Audio API 키 (필수) | — |
| `FISH_MODEL` | TTS 모델 | `s2.1-pro-free` |
| `FISH_REFERENCE_ID` | 사용할 보이스 ID (선택, fish.audio 보이스 페이지 URL의 ID) | 기본 음성 |
| `PORT` | 서버 포트 | `3000` |

## 코딩 에이전트 연결 (llms.txt · MCP · Agent Skills)

Fish Audio 공식 가이드([llms.txt, MCP, Agent Skills](https://fish.audio/ko/blog/llms-txt-mcp-agent-skills/))에 따라 연결해 두었습니다.

- **MCP** — `.mcp.json`에 프로젝트 범위로 등록되어 있어 Claude Code에서 이 폴더를 열면 승인 후 바로 사용됩니다.
  - `fish-audio` (`https://api.fish.audio/mcp`): 보이스 검색, 음성 생성, 음성 인식 도구. 처음 사용할 때 `/mcp`에서 OAuth 로그인.
  - `fish-audio-docs` (`https://docs.fish.audio/mcp`): 최신 공식 문서 검색.
- **Agent Skills** — 아래 명령으로 공식 스킬(`fish-audio-api`, `fish-audio-sdk`)을 설치합니다.
  ```bash
  npx skills add https://docs.fish.audio
  ```
- **llms.txt** — 문서 인덱스: https://docs.fish.audio/llms.txt (전체: `llms-full.txt`)
