# Ollama Chat Enigma

A modern chat application built with Spring Boot and React, featuring a clean UI with dark/light mode support.

## Features

- 🌓 Dark/Light mode toggle
- 💬 Real-time chat functionality
- 🎨 Clean and modern UI using Tailwind CSS
- 📝 New chat creation
- 🗂️ Multiple Chat history (Maybe, Coming Soon)
- 💾 Stores 100 messages per chat for context-aware responses

## Tech Stack

### Frontend
- React
- Tailwind CSS
- Heroicons
- Vite

### Backend
- Spring Boot
- WebSocket
- Java 21

## Disclaimer

This project is primarily generated using GitHub Copilot, with minimal manual code modifications. It serves as a demonstration of AI-assisted development capabilities. While the core functionality and structure were suggested by GitHub Copilot, some modifications and customizations were made by hand.

Please note: The current UI is not fully responsive and is provided as a proof-of-concept.

## Getting Started

### Prerequisites
- Node.js (>= 16)
- Java 21
- Maven
- Ollama (for local LLM support)
- Deepseek-r1:1.5 model installed in Ollama

### Before Running
1. Install Ollama from https://ollama.com/
2. Pull the Deepseek model:
```bash
ollama pull deepseek-r1:1.5b
```
3. Optionally, run the Docker Compose to start the Ollama container:
```bash
docker-compose up -d
```
4. If running Ollama inside Docker, install the model by executing:
```bash
docker exec -it ollama ollama pull deepseek-r1:1.5b
```


### Running the Application

1. **Backend**
```bash
mvn spring-boot:run
```

2. **Frontend**
```bash
cd frontend
npm install
npm run dev
```

The application will be available at `http://localhost:5173`

## Testing

Tests don't need Ollama. The backend replays recorded Ollama NDJSON from a stub HTTP server (OkHttp `MockWebServer`). The frontend mocks `fetch` with a streamed response. Both builds fail if coverage drops below 80%.

```bash
# Backend: JUnit + JaCoCo gate (80% line and branch); report in target/site/jacoco
mvn clean verify -Dskip.npm -Dskip.installnodenpm

# Frontend: Vitest + Testing Library (80% thresholds); report in frontend/coverage
cd frontend
npm run test:coverage
```

Run `mvn clean verify` from a clean build: JaCoCo appends to `target/jacoco.exec`, so a run without `clean` can report coverage left over from earlier runs.

### Mutation testing

Coverage only shows which code ran. Mutation testing checks whether the tests would notice if that code broke. It plants small bugs (flips a condition, drops a call, empties a string) and expects a test to fail for each one. Both suites fail below an 80% mutation score.

```bash
# Backend: PIT; report in target/pit-reports/index.html
mvn -Dskip.npm -Dskip.installnodenpm test-compile org.pitest:pitest-maven:mutationCoverage

# Frontend: Stryker; report in frontend/reports/mutation/index.html
cd frontend
npm run test:mutation
```

When a mutant survives, add a test that checks the behavior it changed. If the mutant only changes styling or text, or can't change behavior at all, mark the code with `// Stryker disable ... : <reason>` instead of writing a test that only pins the value.

To check the model's answers themselves against a real Ollama, see [evals/README.md](evals/README.md). That suite is opt-in and never blocks a build.


## License

[MIT](LICENSE)
