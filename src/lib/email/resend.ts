import { formatCurrency } from "../results/presentation";

const RESEND_EMAILS_URL = "https://api.resend.com/emails";
const RESEND_TIMEOUT_MS = 8_000;

export interface SendReportEmailParams {
  to: string;
  reportId: string;
  reportUrl: string;
  totalMonthlySavings: number;
  totalAnnualSavings: number;
  complete: boolean;
}

export interface EmailSendOptions {
  apiKey?: string;
  fromEmail?: string;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
}

export type EmailSendResult =
  | {
      status: "sent";
      providerId: string | null;
    }
  | {
      status: "not_configured" | "failed";
      errorCode: string;
    };

export function isEmailConfigured(): boolean {
  return Boolean(
    process.env.RESEND_API_KEY?.trim() &&
      process.env.REPORT_FROM_EMAIL?.trim()
  );
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export async function sendReportEmail(
  params: SendReportEmailParams,
  options: EmailSendOptions = {}
): Promise<EmailSendResult> {
  const apiKey = options.apiKey ?? process.env.RESEND_API_KEY?.trim();
  const fromEmail = options.fromEmail ?? process.env.REPORT_FROM_EMAIL?.trim();
  const fetchFn = options.fetchFn ?? fetch;
  const timeoutMs = options.timeoutMs ?? RESEND_TIMEOUT_MS;

  if (!apiKey || !fromEmail) {
    return {
      status: "not_configured",
      errorCode: "missing_email_config",
    };
  }

  const savingsSummary = params.complete
    ? `Estimated potential savings: ${formatCurrency(params.totalMonthlySavings)}/month (${formatCurrency(params.totalAnnualSavings)}/year).`
    : "Note: Your saved report has partial pricing coverage for one or more workloads.";

  const safeUrl = escapeHtml(params.reportUrl);
  const safeSummary = escapeHtml(savingsSummary);

  const text = [
    "Meterline — Your LLM Cost Optimization Report",
    "",
    savingsSummary,
    "",
    `View your saved report: ${params.reportUrl}`,
    "",
    "Visibility notice: Anyone with this link can view the saved report's models, token volumes, costs, and savings. Your email address and company details are kept private and are not shown on the public report.",
  ].join("\n");

  const html = `
    <div style="font-family: Arial, Helvetica, sans-serif; color: #182520; max-width: 560px; margin: 0 auto; line-height: 1.6;">
      <p style="font-size: 12px; font-weight: 700; letter-spacing: 1px; color: #608778; margin: 0 0 8px;">METERLINE — LLM COST OPTIMIZER</p>
      <h1 style="font-size: 20px; margin: 0 0 12px;">Your saved optimization report is ready</h1>
      <p style="margin: 0 0 16px; color: #42524a;">${safeSummary}</p>
      <p style="margin: 0 0 20px;">
        <a href="${safeUrl}" style="display: inline-block; background: #063e36; color: #ffffff; text-decoration: none; padding: 11px 18px; border-radius: 24px; font-size: 13px; font-weight: 700;">
          View optimization report
        </a>
      </p>
      <p style="font-size: 12px; color: #617168; margin: 0 0 8px;">
        Direct link: <a href="${safeUrl}" style="color: #087a63;">${safeUrl}</a>
      </p>
      <p style="font-size: 11px; color: #7c8980; margin: 16px 0 0; border-top: 1px solid #e6ece6; padding-top: 12px;">
        Visibility notice: Anyone with this link can view the report's models, token volumes, costs, and savings. Your email address, company name, and role are excluded from the public report.
      </p>
    </div>
  `.trim();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchFn(RESEND_EMAILS_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `meterline-report-${params.reportId}`,
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [params.to],
        subject: "Your Meterline LLM Cost Optimization Report",
        html,
        text,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      return {
        status: "failed",
        errorCode: `resend_http_${response.status}`,
      };
    }

    const body = (await response.json().catch(() => null)) as {
      id?: string;
    } | null;

    return {
      status: "sent",
      providerId: typeof body?.id === "string" ? body.id : null,
    };
  } catch (error) {
    const isAbort =
      error instanceof Error &&
      (error.name === "AbortError" || error.name === "TimeoutError");
    return {
      status: "failed",
      errorCode: isAbort ? "resend_timeout" : "resend_network_error",
    };
  } finally {
    clearTimeout(timer);
  }
}
