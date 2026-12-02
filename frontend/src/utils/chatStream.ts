/**
 * Reads an NDJSON chat stream (one Ollama ChatResponse per line) and calls
 * onChunk with each piece of assistant text. Lines can be split across
 * network chunks, so partial lines are buffered until their newline arrives.
 */
export async function readChatStream(response: Response, onChunk: (content: string) => void): Promise<void> {
  if (!response.ok) {
    throw new Error(`Chat request failed with status ${response.status}`);
  }

  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  const handleLine = (line: string) => {
    if (!line.trim()) return;
    const data = JSON.parse(line);
    // Stryker disable next-line OptionalChaining: the backend only sends objects; ?. guards a stray null line
    const content = data?.message?.content;
    if (content) onChunk(content);
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop()!;
    lines.forEach(handleLine);
  }

  buffer += decoder.decode();
  handleLine(buffer);
}
