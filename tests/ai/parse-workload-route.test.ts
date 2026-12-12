import { describe, expect, it } from "vitest";
import { MAX_DESCRIPTION_LENGTH } from "../../src/schemas/workloadExtraction";
import { handleParseWorkloadPost } from "../../src/lib/ai/parseWorkloadHandler";

function jsonRequest(body: unknown) {
  return new Request("http://localhost:3000/api/parse-workload", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("parse-workload API handler", () => {
  it("rejects empty and oversized descriptions with 400", async () => {
    const emptyRes = await handleParseWorkloadPost(
      jsonRequest({ description: "   " }),
      { provider: "gemini", apiKey: "test-key" }
    );
    expect(emptyRes.status).toBe(400);

    const longRes = await handleParseWorkloadPost(
      jsonRequest({ description: "x".repeat(MAX_DESCRIPTION_LENGTH + 5) }),
      { provider: "gemini", apiKey: "test-key" }
    );
    expect(longRes.status).toBe(400);
  });

  it("handles missing API key gracefully for both Gemini and OpenAI", async () => {
    const prevGemini = process.env.GEMINI_API_KEY;
    const prevOpenAi = process.env.OPENAI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;

    try {
      const geminiRes = await handleParseWorkloadPost(
        jsonRequest({ description: "We use GPT-4o for 10k requests/month." }),
        { provider: "gemini", apiKey: "" }
      );
      expect(geminiRes.status).toBe(503);
      const geminiData = await geminiRes.json();
      expect(geminiData.code).toBe("not_configured");
      expect(geminiData.error).toContain("GEMINI_API_KEY");

      const openaiRes = await handleParseWorkloadPost(
        jsonRequest({ description: "We use GPT-4o for 10k requests/month." }),
        { provider: "openai", apiKey: "" }
      );
      expect(openaiRes.status).toBe(503);
      const openaiData = await openaiRes.json();
      expect(openaiData.code).toBe("not_configured");
      expect(openaiData.error).toContain("OPENAI_API_KEY");
    } finally {
      if (prevGemini !== undefined) process.env.GEMINI_API_KEY = prevGemini;
      if (prevOpenAi !== undefined) process.env.OPENAI_API_KEY = prevOpenAi;
    }
  });

  it("handles provider timeout gracefully with 504", async () => {
    const mockFetch: typeof fetch = async () => {
      const err = new Error("Aborted");
      err.name = "AbortError";
      throw err;
    };

    const res = await handleParseWorkloadPost(
      jsonRequest({ description: "We use GPT-4o for 10k requests/month." }),
      { provider: "gemini", apiKey: "test-key", fetchFn: mockFetch }
    );
    expect(res.status).toBe(504);
    const data = await res.json();
    expect(data.code).toBe("timeout");
  });

  it("handles invalid AI JSON or schema failure safely with 502", async () => {
    const badJsonFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: "STOP",
              content: { parts: [{ text: "{not valid json" }] },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );

    const res1 = await handleParseWorkloadPost(
      jsonRequest({ description: "We use GPT-4o." }),
      { provider: "gemini", apiKey: "test-key", fetchFn: badJsonFetch }
    );
    expect(res1.status).toBe(502);
    expect((await res1.json()).code).toBe("invalid_response");

    const badSchemaFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          output: [
            {
              type: "message",
              content: [
                {
                  type: "output_text",
                  text: JSON.stringify({ workloads: [{ bad: true }] }),
                },
              ],
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );

    const res2 = await handleParseWorkloadPost(
      jsonRequest({ description: "We use GPT-4o." }),
      { provider: "openai", apiKey: "test-key", fetchFn: badSchemaFetch }
    );
    expect(res2.status).toBe(502);
    expect((await res2.json()).code).toBe("invalid_response");
  });

  it("returns 422 when description contains no LLM workload", async () => {
    const emptyWorkloadsFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: "STOP",
              content: {
                parts: [{ text: JSON.stringify({ workloads: [] }) }],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );

    const res = await handleParseWorkloadPost(
      jsonRequest({ description: "Hello there, how is the weather?" }),
      { provider: "gemini", apiKey: "test-key", fetchFn: emptyWorkloadsFetch }
    );
    expect(res.status).toBe(422);
    expect((await res.json()).code).toBe("no_workloads");
  });

  it("returns validated candidates with resolved aliases and preserved nulls via Gemini", async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: "STOP",
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      workloads: [
                        {
                          name: "Customer support",
                          providerText: "OpenAI",
                          modelText: "GPT-4o",
                          requestsPerMonth: 40000,
                          averageInputTokens: 2000,
                          averageOutputTokens: 500,
                          taskType: "chat",
                          qualityRequirement: null,
                          repeatedPrefixPercentage: null,
                          batchEligiblePercentage: null,
                          inferredFields: ["taskType"],
                          missingFields: [
                            "qualityRequirement",
                            "repeatedPrefixPercentage",
                            "batchEligiblePercentage",
                          ],
                          notes: [
                            "Repeated context described as 'most requests' without a numeric percentage.",
                          ],
                        },
                        {
                          name: "Code helper",
                          providerText: "Anthropic",
                          modelText: "Claude Sonnet",
                          requestsPerMonth: 5000,
                          averageInputTokens: 1500,
                          averageOutputTokens: 800,
                          taskType: "code_generation",
                          qualityRequirement: "good_enough",
                          repeatedPrefixPercentage: 50,
                          batchEligiblePercentage: 0,
                          inferredFields: [],
                          missingFields: [],
                          notes: [],
                        },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );

    const res = await handleParseWorkloadPost(
      jsonRequest({
        description:
          "We use GPT-4o for customer support (40k/mo) and Claude Sonnet for code helper (5k/mo).",
      }),
      { provider: "gemini", apiKey: "test-key", fetchFn: mockFetch }
    );

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.providerId).toBe("gemini");
    expect(data.provider).toBe("Google Gemini");
    expect(data.candidates).toHaveLength(2);
    expect(data.candidates[0].modelMatch.status).toBe("exact");
    expect(data.candidates[0].modelMatch.model).toBe("GPT-4o");
    expect(data.candidates[0].extracted.repeatedPrefixPercentage).toBeNull();
    expect(data.candidates[1].modelMatch.status).toBe("ambiguous");
    expect(data.candidates[1].modelMatch.model).toBeNull();
  });
});
