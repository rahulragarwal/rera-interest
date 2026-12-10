export declare const SBI_MCLR_URL: string;
export interface SbiMclrRow {
  effectiveDate: string;
  y3: number;
}
export declare function fetchSbiMclr(options?: { timeoutMs?: number }): Promise<SbiMclrRow[]>;
export declare function parseSbiMclrHtml(html: string): SbiMclrRow[];
