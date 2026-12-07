# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Chat UI for a local Ollama model (`deepseek-r1:1.5b`). Spring Boot 4.2 / Spring AI 2.1 backend (Java 21) in `src/`, React 18 + TypeScript + Vite + Tailwind frontend in `frontend/`.

## Commands

Backend (always pass the skip flags unless you want Maven to download Node and build the frontend):

```bash
mvn spring-boot:run                                              # run on :8080 (needs Ollama at OLLAMA_BASE_URL, default http://localhost:11434, and PostgreSQL)
mvn clean verify -Dskip.npm -Dskip.installnodenpm                # tests + JaCoCo gate (80% line and branch); needs Docker
mvn test -Dskip.npm -Dskip.installnodenpm -Dtest=OllamaServiceTest            # one class
mvn test -Dskip.npm -Dskip.installnodenpm -Dtest='OllamaServiceTest#method'   # one method
mvn -Dskip.npm -Dskip.installnodenpm test-compile org.pitest:pitest-maven:mutationCoverage   # PIT, fails below 80%
```

Use `clean` before `verify`: JaCoCo appends to `target/jacoco.exec`, so stale runs skew coverage.

Frontend (from `frontend/`):

```bash
npm run dev                         # Vite on :5173, proxies /api/chat to :8080
npm test                            # Vitest watch mode
npx vitest run src/utils/chatStream.test.ts     # one file
npx vitest run -t "test name"                   # by name
npm run test:coverage               # 80% thresholds (lines/branches/functions/statements)
npm run test:mutation               # Stryker, fails below 80%
npm run lint                        # ESLint, zero warnings allowed
npm run typecheck                   # tsc, no emit
npm run build                       # tsc, then vite build
```

TypeScript is `strict` (plus `noUnusedLocals`/`noUnusedParameters`) via `frontend/tsconfig.json`, which also types Vitest globals. Vitest and Vite don't type-check, so a passing test run doesn't mean `tsc` passes: run `npm run typecheck`. Shared chat types (`Message`, `Role`) are in `src/types.ts`.

ESLint 8 with legacy config in `frontend/.eslintrc.cjs`: `@typescript-eslint` parser and `recommended`, plus `react`, `react/jsx-runtime`, `react-hooks`, `react-refresh`. `react/prop-types` is off (props are typed). The JSX runtime is automatic, so don't `import React` just for JSX.

Ollama via Docker: `docker-compose up -d`, then `docker exec -it ollama ollama pull deepseek-r1:1.5b`. PostgreSQL alone: `docker-compose up -d postgres`; its credentials match the defaults in `application.properties` (`DB_URL`, `DB_USERNAME`, `DB_PASSWORD` override them).

CI (`.github/workflows/ci.yml`) runs backend verify, frontend lint + typecheck + coverage + build, then both mutation suites.

## Architecture

Request flow: `App.tsx` → `POST /api/chat` with `{conversationId, prompt}` → `ChatController` → `OllamaService` → Spring AI `ChatClient` with `SessionMemoryAdvisor` (loads history from and saves turns to PostgreSQL) → Ollama → NDJSON stream back → `readChatStream` (`frontend/src/utils/chatStream.ts`) appends each `message.content` to the last assistant message.

Contract details that span both sides:
- The backend owns the history. The frontend sends only the conversation id and the new prompt; the advisor reads the stored history before storing the prompt, and stores the full reply once the stream ends.
- Context is `EventFilter.lastN(MAX_HISTORY_SIZE)` (100). The window never starts on an assistant reply: it reaches back to that reply's user turn, so it can hold 101 messages.
- Conversation ids must be UUIDs (normalized to lowercase); anything else is a 400 via `ChatController`'s `IllegalArgumentException` handler. `GET /api/chat/{id}/messages` returns user and assistant messages (empty for an unknown id); `DELETE /api/chat/{id}` removes the conversation.
- This uses Spring AI's session API (`spring-ai-starter-model-session-jdbc`, tables `ai_session*`, created by `spring.ai.session.repository.jdbc.initialize-schema`). `ChatMemory`/`JdbcChatMemoryRepository` are deprecated in 2.1: don't use them.
- The response is `Flux<ChatResponse>` served as `application/x-ndjson`. `ChatResponse` (`model.ChatResponse`, not Spring AI's) mimics Ollama's `/api/chat` shape: `{model, message:{role,content}, done}`. The frontend parser depends on that shape and buffers lines split across network chunks.
- `stream=false` in the request returns a single-element Flux via `chatModel.call`.
- Model name defaults come from both `ChatRequest.model` and `spring.ai.ollama.chat.options.model`; the per-request value is passed through `OllamaChatOptions`.

The browser keeps only the conversation id (`localStorage` key `conversationId`, managed in `hooks/useMessages.ts`). On load it fetches the history; **New chat** deletes the conversation and starts a new id. Backend calls other than the chat stream are in `frontend/src/utils/chatApi.ts`.

Serving: `mvn package` without skip flags builds `frontend/dist` (via frontend-maven-plugin, Node installed into `target/`) and copies it into `classes/static`. `HomeController` forwards extensionless paths to `/` for the SPA. CORS for the Vite dev origin is in `WebConfig`.

## Testing approach

- Tests never need a real Ollama. Backend integration tests point `spring.ai.ollama.base-url` at an OkHttp `MockWebServer` replaying recorded fixtures in `src/test/resources/ollama/`. That server is shared by the class, so tests drop unread requests first.
- Any `@SpringBootTest` needs a database: `@Import(TestcontainersConfiguration.class)` starts PostgreSQL via `@ServiceConnection`. `OllamaServiceTest` uses `InMemorySessionRepository` instead.
- Frontend tests stub `fetch` with `src/test/fakeBackend.ts` (history GET, DELETE, streamed chat POST built by `src/test/ollamaStream.ts`). Hook tests that render `useMessages` should let the history load settle inside `act` to avoid act warnings.
- Coverage and mutation gates are both 80% on each side. When a mutant survives, add a test for the behavior it changes. If it only changes styling/copy or can't change behavior, mark it with `// Stryker disable ... : <reason>` (see existing examples in `App.tsx`, `chatStream.ts`) instead of a test that just pins the value.
- `OllamaChatApplication` is excluded from JaCoCo and PIT.

## Repo conventions

- Plans go in the gitignored `.plans/` directory.
