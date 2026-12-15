import {
  ArrowDownRight,
  ArrowRight,
  Box,
  Check,
  Database,
  FileCode2,
  Layers3,
  LockKeyhole,
  Sparkles,
  Timer,
  Workflow,
} from "lucide-react";
import WorkloadList from "../components/WorkloadList";

export default function Home() {
  return (
    <>
      <header className="header">
        <div className="container nav">
          <a className="brand" href="#top">
            <span className="logo">
              <Layers3 size={17} />
            </span>
            Meterline
          </a>
          <nav aria-label="Primary navigation">
            <a href="#how">How it works</a>
            <a href="#workloads">My workloads</a>
            <a href="#about">Trust &amp; resources</a>
          </nav>
          <a className="button button-small" href="#workloads">
            Analyze my workload <ArrowRight size={13} />
          </a>
        </div>
      </header>

      <main id="top">
        <section className="hero">
          <div className="container hero-grid">
            <div>
              <div className="eyebrow">
                <span className="dot" /> LLM COST INTELLIGENCE
              </div>
              <h1>
                Find out what your LLM
                <br className="desktop" /> stack is costing you.
              </h1>
              <p className="hero-copy">
                Describe your AI workloads and explore deterministic estimates
                for model switching, prompt caching, batch processing, routing,
                and capacity discounts.
              </p>
              <div className="hero-actions">
                <a className="button" href="#workloads">
                  Analyze my workload <ArrowRight size={15} />
                </a>
                <a className="text-link" href="#how">
                  Explore the workflow <ArrowDownRight size={15} />
                </a>
              </div>
              <p className="micro">
                No login required. Manual entries stay in your browser; optional
                AI extraction sends your submitted description to the configured
                AI provider (Google by default). Results are estimates and
                depend on the assumptions used.
              </p>
              <p className="providers">
                BUILT FOR &nbsp; OpenAI · Anthropic · Google Gemini · Mistral ·
                DeepSeek · Groq
              </p>
            </div>

            <div className="preview-wrap">
              <div className="preview-top">
                <span>
                  <span className="dot" /> WORKLOAD.JSON
                </span>
                <span>✦ &nbsp; Structured data</span>
              </div>
              <div className="code">
                <div className="code-dots">
                  <i />
                  <i />
                  <i />
                </div>
                <pre>{`{
  "workload": "Customer support",
  "provider": "openai",
  "model": "GPT-4o",
  "requests_per_month": 40000,
  "avg_input_tokens": 2000,
  "avg_output_tokens": 500,
  "task": "chat",
  "shared_context": "60%",
  "batch_eligible": "30%"
}`}</pre>
              </div>
              <div className="preview-bottom">
                <span>Deterministic cost breakdown</span>
                <span>✳ &nbsp; METERLINE</span>
              </div>
            </div>
          </div>
        </section>

        <section className="section how" id="how">
          <div className="container">
            <div className="section-head">
              <div className="eyebrow">A CLEARER STARTING POINT</div>
              <h2>From raw usage to structured cost data</h2>
              <p>
                Capture your workload assumptions once, then evaluate
                transparent, deterministic optimization levers.
              </p>
            </div>
            <div className="steps">
              <article>
                <span className="step-icon">
                  <FileCode2 size={17} />
                </span>
                <div>
                  <h3>1. Describe workloads</h3>
                  <p>
                    Record your provider, model, monthly requests, token
                    volumes, task type, and quality bar.
                  </p>
                </div>
              </article>
              <article>
                <span className="step-icon">
                  <Workflow size={17} />
                </span>
                <div>
                  <h3>2. Validate &amp; persist</h3>
                  <p>
                    Your entries are validated into structured workload data and
                    saved locally in your browser.
                  </p>
                </div>
              </article>
              <article>
                <span className="step-icon">
                  <Sparkles size={17} />
                </span>
                <div>
                  <h3>3. Calculate savings</h3>
                  <p>
                    A deterministic TypeScript engine models model swaps,
                    caching, batching, routing, and discounts without double
                    counting.
                  </p>
                </div>
              </article>
            </div>
          </div>
        </section>

        <WorkloadList />

        <section className="section trust" id="about">
          <div className="container">
            <div className="eyebrow">THOUGHTFUL BY DESIGN</div>
            <h2>Built for engineering trust</h2>
            <p className="section-sub">
              Transparent math, explicit pricing sources, and zero fabricated
              numbers when provider data is incomplete.
            </p>
            <div className="trust-grid">
              <article>
                <Box size={18} />
                <h3>Model</h3>
                <p>
                  Verified list prices determine your baseline spend and
                  task-aware candidate model comparisons.
                </p>
              </article>
              <article>
                <Database size={18} />
                <h3>Tokens</h3>
                <p>
                  Input and output token volumes are priced independently using
                  published per-million-token rates.
                </p>
              </article>
              <article>
                <Layers3 size={18} />
                <h3>Repeated context</h3>
                <p>
                  Shared prompt prefixes estimate potential prompt caching
                  savings where verified cache pricing exists.
                </p>
              </article>
              <article>
                <Timer size={18} />
                <h3>Delay tolerance</h3>
                <p>
                  Requests that can wait up to 24 hours are evaluated
                  conservatively against batch pricing without stacking twice.
                </p>
              </article>
            </div>
            <div className="privacy">
              <span className="privacy-item">
                <LockKeyhole size={15} /> Manual entries stay in browser
              </span>
              <span className="privacy-sep" aria-hidden="true">·</span>
              <span className="privacy-item">
                <Check size={15} /> AI intake keys stay on server
              </span>
              <span className="privacy-sep" aria-hidden="true">·</span>
              <span className="privacy-item">No account required</span>
            </div>
          </div>
        </section>
      </main>

      <footer>
        <div className="container footer">
          <span>
            <strong>Meterline</strong> <span>— A fictional company</span>
          </span>
          <span>Built as a deterministic LLM cost optimization prototype</span>
        </div>
      </footer>
    </>
  );
}
