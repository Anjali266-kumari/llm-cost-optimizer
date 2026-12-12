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
  conditions?: string;
}
