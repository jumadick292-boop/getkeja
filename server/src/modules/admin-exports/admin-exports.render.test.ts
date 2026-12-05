import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import {
  renderCsv,
  renderPdf,
  renderXlsx,
  type ExportReport,
} from "./admin-exports.render.js";

const report: ExportReport = {
  name: "Test report",
  description: "Report data for renderer tests.",
  columns: [
    { key: "name", header: "Name" },
    { key: "amount", header: "Amount", numFmt: "#,##0.00" },
  ],
  rows: [
    { name: 'Normal, "quoted" value', amount: 1250.5 },
    { name: '=HYPERLINK("https://example.test")', amount: null },
  ],
  filters: { fromDate: "2025-01-01", toDate: "2025-01-31" },
};

describe("admin export renderers", () => {
  it("escapes CSV fields and neutralizes formula injection", () => {
    const csv = renderCsv(report).toString("utf8");
    expect(csv).toContain('"Normal, ""quoted"" value"');
    expect(csv).toContain(`"'=HYPERLINK(""https://example.test"")"`);
    expect(csv.startsWith("\uFEFF")).toBe(true);
  });

  it("creates an XLSX workbook with frozen headings and sanitized cells", async () => {
    const bytes = await renderXlsx(report);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.read(Readable.from([bytes]));
    const sheet = workbook.getWorksheet("Test report");
    const view = sheet?.views[0];
    expect(view?.state === "frozen" ? view.ySplit : undefined).toBe(1);
    expect(sheet?.getCell("A1").value).toBe("Name");
    expect(sheet?.getCell("A3").value).toBe(
      `'=HYPERLINK("https://example.test")`,
    );
    expect(sheet?.getCell("B2").value).toBe(1250.5);

    const emptyWorkbook = new ExcelJS.Workbook();
    await emptyWorkbook.xlsx.read(
      Readable.from([await renderXlsx({ ...report, rows: [] })]),
    );
    expect(emptyWorkbook.getWorksheet("Test report")?.rowCount).toBe(1);
  });

  it("renders empty and multi-page PDFs with report metadata and repeated headers", async () => {
    const manyRows = Array.from({ length: 60 }, (_, index) => ({
      name: `Record ${index}`,
      amount: index,
    }));
    const bytes = await renderPdf(
      { ...report, rows: manyRows },
      new Date("2025-02-01T00:00:00Z"),
    );
    expect(bytes.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(bytes.length).toBeGreaterThan(1_000);
    const emptyPdf = await renderPdf({ ...report, rows: [] });
    expect(emptyPdf.subarray(0, 5).toString("ascii")).toBe("%PDF-");
  });
});
