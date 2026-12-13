export interface ModelPricing {
  provider: string;
  modelId: string;
  inputPerMillion: number;
  outputPerMillion: number;
  cachedInputPerMillion?: number;
  batchInputPerMillion?: number;
  batchOutputPerMillion?: number;
  sourceUrl: string;
  checkedAt: string;
  /** Optional last date (YYYY-MM-DD) for introductory or promotional rates. */
  validThrough?: string;
  conditions?: string;
}
