import { ImageResponse } from "next/og";
import { loadPublicReportById } from "../../../lib/reports/reportService";
import { buildOpenGraphImageSummary } from "../../../lib/reports/publicReportHelpers";

export const alt = "Meterline LLM Cost Optimization Report";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";
export const dynamic = "force-dynamic";

export default async function Image({
  params,
}: {
  params: Promise<{ reportId: string }>;
}) {
  const { reportId } = await params;
  const loaded = await loadPublicReportById(reportId);
  const summary = buildOpenGraphImageSummary(loaded);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 64px",
          backgroundColor: "#f7faf8",
          color: "#111815",
          fontFamily: "sans-serif",
          border: "12px solid #e4ece7",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "14px",
              fontSize: 30,
              fontWeight: 700,
              color: "#14533c",
            }}
          >
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 10,
                backgroundColor: "#14533c",
                color: "#ffffff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 22,
                fontWeight: 800,
              }}
            >
              M
            </div>
            <span>Meterline</span>
          </div>

          <div
            style={{
              padding: "8px 18px",
              borderRadius: 999,
              backgroundColor: summary.isCompleteCoverage
                ? "#e3f2ea"
                : "#fef3c7",
              color: summary.isCompleteCoverage ? "#14533c" : "#92400e",
              fontSize: 20,
              fontWeight: 600,
            }}
          >
            {summary.badgeText}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "16px",
          }}
        >
          <div
            style={{
              fontSize: 22,
              fontWeight: 700,
              letterSpacing: "0.08em",
              color: "#14533c",
            }}
          >
            {summary.eyebrow}
          </div>

          <div
            style={{
              fontSize: summary.isCompleteCoverage ? 84 : 56,
              fontWeight: 800,
              lineHeight: 1.05,
              color: "#0f1714",
            }}
          >
            {summary.headline}
          </div>

          <div
            style={{
              fontSize: 28,
              lineHeight: 1.35,
              color: "#3f4f48",
            }}
          >
            {summary.subtitle}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderTop: "2px solid #dbe5df",
            paddingTop: "22px",
            fontSize: 20,
            color: "#52635b",
          }}
        >
          <span>Deterministic LLM cost optimization estimate</span>
          <span>Includes hypothetical 20% Meterline assumption</span>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
