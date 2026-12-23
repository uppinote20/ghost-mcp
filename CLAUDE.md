# Ghost MCP Server

Ghost 블로그 관리 MCP 서버. Claude Code / Cursor 등에서 Ghost Admin API를 직접 호출.

## 빌드 & 테스트

```bash
pnpm install
pnpm run build
pnpm test
```

## 구조

- `src/cli.ts` - CLI entrypoint (args에 따라 `setup` | server 분기, npm bin)
- `src/index.ts` - legacy server entry (v1.0.x/1.1.x 사용자 backward compat)
- `src/setup.ts` - interactive setup wizard (discover → classify → multi-select → apply via each CLI's `mcp add`)
- `src/setup/types.ts` - McpClient interface + GhostEnv + RegisteredEntry + ClientState 공유 타입
- `src/setup/process.ts` - async spawn wrapper (스캔 spinner 애니메이션용; vi.spyOn 테스트 DI point)
- `src/setup/dispatch.ts` - detect / read / write / remove + SERVER_NAME/CANONICAL_CMD/CANONICAL_ARGS 상수
- `src/setup/classify.ts` - 상태 분류 (in-sync/stale/missing) + canonical 값 resolution
- `src/setup/clients/` - 클라이언트별 adapter (claude-code, codex, gemini) + `json-config.ts` 공용 reader. 쓰기는 `mcp add` CLI, 읽기는 codex만 CLI이고 claude/gemini는 설정 파일 직접
- `src/server.ts` - MCP server 인스턴스화 + 도구 등록
- `src/config.ts` - 환경변수 로딩 + HTTPS/API 키 검증
- `src/validation.ts` - 입력값 검증 (ghostId, safeSlug, path traversal 방지)
- `src/ghost/client.ts` - Ghost Admin API 클라이언트 (JWT 인증, 에러 정규화)
- `src/ghost/types.ts` - Ghost API 타입 정의
- `src/tools/` - MCP 도구 (post, page, tag, sync)
- `src/parsers/markdown-parser.ts` - 블로그 마크다운 → Ghost mobiledoc/lexical 변환
- `src/sync/index-manager.ts` - 로컬 ~/blog-drafts ↔ Ghost 동기화 인덱스

## 환경변수

`GHOST_URL`, `GHOST_ADMIN_API_KEY` — MCP 클라이언트 설정의 `env` 필드로 전달.
사용자: `npx -y @uppinote/ghost-mcp@latest setup` 으로 자동 등록 (또는 dev clone 후 `pnpm run setup`).

## 배포

- npm: `@uppinote/ghost-mcp` (public, scoped). v1.2.0+
- 사용자 등록 형식: `"command": "npx", "args": ["-y", "@uppinote/ghost-mcp@latest"]`
- Tag push 시 `.github/workflows/release.yml`이 npm publish + GitHub Release publish 자동 처리 (설치·빌드는 pnpm, publish 단계만 npm CLI)
- 인증: npm trusted publishing (OIDC, 토큰 없음). npmjs.com 패키지 설정의 Trusted Publisher가 `uppinote20/ghost-mcp` + `release.yml`을 가리킨다 — 워크플로 파일 이름을 바꾸면 거기도 다시 등록

## 패키지 매니저

pnpm (pnpm-lock.yaml) — 혼용 금지

## Engineering Handbook

상세한 코딩 패턴/아키텍처/Ghost API quirk를 정리한 핸드북은
**maintainer-private** (`~/.private-docs/ghost-mcp/docs/ENGINEERING_HANDBOOK.md`).
로컬에서는 `docs/ENGINEERING_HANDBOOK.md` symlink로 접근 가능. 외부 contributor를
위한 핵심 패턴 요약은 아래 Quick Reference / Boilerplate 표 참고.

**양방향 링크 시스템:**
- 코드의 `@handbook 3.1` → 핸드북 섹션 (maintainer 로컬에서만 해석 가능)
- 핸드북의 `<!-- @code -->` 마커 → 소스 파일 참조
- 변경 시 양쪽 동기화 (`/st:update-handbook` 스킬, maintainer 워크플로)
- 마커 검색: `grep -r "@handbook" src/` · 짝 검사: `/st:sync check`
- 진행 기준은 브랜치별 sync 태그 `sync/<종류>/<브랜치>` (종류는 `.claude/sync-tags.json` 의 `sync`). 작업 마무리는 `/st:ship-sync`, 상태는 `/st:sync status`

### Quick Reference

| 찾는 것 | HANDBOOK 섹션 |
|---------|---------------|
| 모듈 의존 방향 | 1.2 |
| MCP 부트스트랩 / Server Instructions / Setup wizard / Multi-client adapter system | 2 |
| JWT 토큰 / 에러 정규화 / Lazy-include | 3 |
| Post/Page 타입 분리 | 4 |
| Zod schema + 표 출력 / Optimistic locking / Empty-input guard | 5 |
| 검증 (ghostId, safeSlug, path traversal) / JWT 보안 | 6 |
| 마크다운 포맷 자동 감지 / Sync index / Lexical vs Mobiledoc | 7 |
| InMemoryTransport / fetch mock / Testable module 설계 / 양방향 마커 | 8 |

### Boilerplate Reference

| 패턴 | 참고 파일 |
|------|----------|
| 새 MCP 도구 추가 | `src/tools/tag-tools.ts` (가장 단순한 예) |
| Optimistic locking + visibility split | `src/tools/post-tools.ts` ghost_update_post · `src/tools/tag-tools.ts` ghost_update_tag |
| Ghost API 호출 추가 | `src/ghost/client.ts` getPost / getPosts |
| 입력 검증 helper 재사용 | `src/validation.ts` ghostId / safeSlug |
| MCP integration 테스트 | `src/tools/tools.test.ts` setupMcpClient |
| Ghost client 단위 테스트 | `src/ghost/client.test.ts` fetch stub |
