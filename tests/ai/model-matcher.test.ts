import { describe, expect, it } from "vitest";
import { matchProviderAndModel } from "../../src/lib/ai/modelMatcher";

describe("provider and model alias matcher", () => {
  it("resolves unambiguous provider and model aliases", () => {
    const gpt = matchProviderAndModel("OpenAI", "gpt-4o");
    expect(gpt.status).toBe("exact");
    expect(gpt.provider).toBe("openai");
    expect(gpt.model).toBe("GPT-4o");
    expect(gpt.warning).toBeNull();

    const mini = matchProviderAndModel(null, "gpt-4o-mini");
    expect(mini.status).toBe("exact");
    expect(mini.provider).toBe("openai");
    expect(mini.model).toBe("GPT-4o mini");

    const sonnet = matchProviderAndModel("Anthropic", "Claude Sonnet 5.5");
    expect(sonnet.status).toBe("exact");
    expect(sonnet.provider).toBe("anthropic");
    expect(sonnet.model).toBe("claude-sonnet-5-5");

    const gptOss = matchProviderAndModel("Groq", "gpt-oss-120b");
    expect(gptOss.status).toBe("exact");
    expect(gptOss.provider).toBe("groq");
    expect(gptOss.model).toBe("openai/gpt-oss-120b");

    const gpt54 = matchProviderAndModel("OpenAI", "GPT-5.4");
    expect(gpt54.status).toBe("exact");
    expect(gpt54.provider).toBe("openai");
    expect(gpt54.model).toBe("gpt-5.4");

    const ministral3b = matchProviderAndModel("Mistral", "ministral-3b-latest");
    expect(ministral3b.status).toBe("exact");
    expect(ministral3b.provider).toBe("mistral");
    expect(ministral3b.model).toBe("ministral-3b-latest");
  });

  it("flags ambiguous model family names instead of guessing a version", () => {
    const sonnet = matchProviderAndModel("Anthropic", "Claude Sonnet");
    expect(sonnet.status).toBe("ambiguous");
    expect(sonnet.provider).toBe("anthropic");
    expect(sonnet.model).toBeNull();
    expect(sonnet.candidates.map((c) => c.modelId)).toContain(
      "claude-sonnet-5-5"
    );

    const geminiFlash = matchProviderAndModel("Google", "Gemini Flash");
    expect(geminiFlash.status).toBe("ambiguous");
    expect(geminiFlash.provider).toBe("google");
    expect(geminiFlash.model).toBeNull();
    expect(geminiFlash.candidates.map((c) => c.modelId)).toContain(
      "gemini-3.8-flash"
    );
  });

  it("keeps unpriced and enterprise Contact Sales catalog models visible with an unpriced warning", () => {
    const unpriced = matchProviderAndModel("Groq", "llama-3.1-8b-instant");
    expect(unpriced.status).toBe("unpriced");
    expect(unpriced.provider).toBe("groq");
    expect(unpriced.model).toBe("llama-3.1-8b-instant");
    expect(unpriced.warning).toContain("verified pricing is unavailable");

    const llama70 = matchProviderAndModel("Groq", "Llama 3.3 70B");
    expect(llama70.status).toBe("unpriced");
    expect(llama70.provider).toBe("groq");
    expect(llama70.model).toBe("llama-3.3-70b-versatile");
    expect(llama70.warning).toContain("verified pricing is unavailable");
  });

  it("never silently substitutes an unsupported model", () => {
    const unsupported = matchProviderAndModel("OpenAI", "GPT-3.5 Turbo");
    expect(unsupported.status).toBe("unsupported");
    expect(unsupported.provider).toBe("openai");
    expect(unsupported.model).toBeNull();
    expect(unsupported.rawModelText).toBe("GPT-3.5 Turbo");
    expect(unsupported.warning).toContain("GPT-3.5 Turbo");
  });

  it("flags conflicting provider and model pairs", () => {
    const conflict = matchProviderAndModel("Anthropic", "GPT-4o");
    expect(conflict.status).toBe("ambiguous");
    expect(conflict.model).toBeNull();
    expect(conflict.warning).toContain("conflicts");
  });
});
