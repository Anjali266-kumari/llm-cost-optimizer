"use client";

import { useState } from "react";
import { Table } from "lucide-react";
import type { LeverSavings } from "../../lib/cost-engine/optimizeWorkload";
import {
  buildLeverChartRows,
  formatCurrency,
} from "../../lib/results/presentation";

export default function SavingsBreakdown({
  leverSavings,
  totalMonthlySavings,
  pricedCount,
}: {
  leverSavings: LeverSavings;
  totalMonthlySavings: number;
  pricedCount: number;
}) {
  const [showTable, setShowTable] = useState(false);
  const rows = buildLeverChartRows(leverSavings, totalMonthlySavings);

  return (
    <article
      className="result-card savings-breakdown-card"
      aria-labelledby="savings-chart-heading"
    >
      <div className="breakdown-header">
        <div>
          <h3 id="savings-chart-heading">
            Incremental savings by optimization lever
          </h3>
          <p className="analysis-note">
            Steps 1–5 are applied sequentially across {pricedCount} priced{" "}
            {pricedCount === 1 ? "workload" : "workloads"} so the same dollar
            is never counted twice.
          </p>
        </div>
        <button
          type="button"
          className="btn-secondary"
          aria-expanded={showTable}
          aria-controls="savings-ledger-table"
          onClick={() => setShowTable((prev) => !prev)}
        >
          <Table size={14} />
          {showTable ? "Hide data table" : "View data table"}
        </button>
      </div>

      {totalMonthlySavings <= 0 && (
        <p className="zero-savings-note">
          No positive monthly savings were identified under the current
          workload parameters and assumptions.
        </p>
      )}

      <div
        className="lever-chart"
        role="region"
        aria-label="Sequential optimization savings bar chart"
      >
        {rows.map((row) => (
          <div
            key={row.key}
            className={`lever-row ${row.isHypothetical ? "is-hypothetical" : ""}`}
          >
            <div className="lever-row-top">
              <div className="lever-label-group">
                <span className="step-badge">Step {row.step}</span>
                <div>
                  <span className="lever-name">{row.label}</span>
                  {row.isHypothetical && (
                    <span className="pill pill-inferred">Hypothetical</span>
                  )}
                  <span className="lever-desc">{row.description}</span>
                </div>
              </div>
              <div className="lever-amount-group">
                <strong className="lever-amount">
                  {formatCurrency(row.amount)} / mo
                </strong>
                <span className="lever-share">
                  {totalMonthlySavings > 0
                    ? `${row.shareOfSavingsPercent.toFixed(1)}% of savings`
                    : "0.0%"}
                </span>
              </div>
            </div>

            <div className="lever-track" aria-hidden="true">
              <div
                className={`lever-fill ${row.isHypothetical ? "fill-hypothetical" : "fill-standard"}`}
                style={{ width: `${row.barPercent}%` }}
              />
            </div>
          </div>
        ))}
      </div>

      {showTable && (
        <div id="savings-ledger-table" className="table-scroll">
          <table className="ledger-table">
            <thead>
              <tr>
                <th scope="col">Order</th>
                <th scope="col">Optimization lever</th>
                <th scope="col">Type</th>
                <th scope="col">Monthly savings</th>
                <th scope="col">Share of savings</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key}>
                  <td>Step {row.step}</td>
                  <td>{row.label}</td>
                  <td>
                    {row.isHypothetical
                      ? "Fictional assumption"
                      : "Deterministic estimate"}
                  </td>
                  <td>{formatCurrency(row.amount)}</td>
                  <td>
                    {totalMonthlySavings > 0
                      ? `${row.shareOfSavingsPercent.toFixed(1)}%`
                      : "0.0%"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </article>
  );
}
