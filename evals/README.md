# LLM evals

Unit and integration tests mock Ollama, so they check this app's code, not the model's answers. This folder checks the model's answers against a real Ollama. It is opt-in and never blocks a build.

## Run locally

```bash
docker compose up -d
docker exec -it ollama ollama pull deepseek-r1:1.5b
docker exec -it ollama ollama pull nomic-embed-text   # for the similarity check
npx promptfoo@latest eval -c evals/promptfooconfig.yaml
npx promptfoo@latest view                             # browse results
```

Set `OLLAMA_BASE_URL` if Ollama is not on `http://localhost:11434`.

## What is checked

The checks are layered from cheap and deterministic to fuzzy:

| Layer | Assertions | Example |
| --- | --- | --- |
| Deterministic | `contains`, `icontains`, `regex`, `is-json`, `javascript`, `latency` | the answer contains `36`; the JSON parses |
| Semantic | `similar` (embedding similarity to a reference answer) | photosynthesis explanation |
| LLM-as-judge | `llm-rubric` | "gives two concrete tips" |

Most checks strip `<think>…</think>` and look at the answer only.

> [!NOTE]
> Model output varies from run to run, so treat the pass rate as a trend to watch, not a gate. A 1.5B model also makes a weak judge: point the `llm-rubric` provider at a stronger model when you have one.

## In CI

`.github/workflows/llm-eval.yml` runs this suite weekly and on manual dispatch. It uploads the results as an artifact and never blocks merging.
