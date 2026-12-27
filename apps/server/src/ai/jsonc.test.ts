import { describe, expect, it } from "vitest";
import { parseJsonc } from "./index.js";

describe("JSONC parser", () => {
  it("strips comments and trailing commas while preserving URLs and escaped quotes", () => {
    const raw = `{
      // Ollama local endpoint
      "providers": {
        "ollama": {
          /* block comment with https://ignored */
          "baseUrl": "http://localhost:11434/v1",
          "api": "openai-completions",
          "models": [{ "id": "llama3.3", },],
        },
      },
    }`;
    expect(parseJsonc(raw)).toMatchObject({
      providers: { ollama: { baseUrl: "http://localhost:11434/v1", api: "openai-completions" } },
    });
    expect(parseJsonc('{"a": "hello \\"world\\" \\\\ // keep",}')).toStrictEqual({
      a: 'hello "world" \\ // keep',
    });
    expect(
      parseJsonc(
        '{"odd": "quote \\" // keep /* also keep */ ,}", /* real block */ "slash": "end \\\\" // real line\n, "arr": [1,],}',
      ),
    ).toStrictEqual({
      odd: 'quote " // keep /* also keep */ ,}',
      slash: "end \\",
      arr: [1],
    });
    expect(parseJsonc("   // empty\n")).toStrictEqual({});
  });
});
