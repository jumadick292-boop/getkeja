import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";

export type ExportColumn = {
  key: string;
  header: string;
  width?: number;
  numFmt?: string;
};

export type ExportReport = {
  name: string;
  description: string;
  columns: ExportColumn[];
  rows: Record<string, unknown>[];
  filters: Record<string, string | undefined>;
};

function cellValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function csvSafe(value: unknown): string {
  const text = cellValue(value);
  const safe = /^[\t\r\n ]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function renderCsv(report: ExportReport): Buffer {
  const rows = [
    report.columns.map((column) => csvSafe(column.header)).join(","),
    ...report.rows.map((row) =>
      report.columns.map((column) => csvSafe(row[column.key])).join(","),
    ),
  ];
  return Buffer.from(`\uFEFF${rows.join("\r\n")}`, "utf8");
}

export async function renderXlsx(report: ExportReport): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Get Keja";
  workbook.created = new Date();
  const details = workbook.addWorksheet("Report details");
  details.addRows([
    ["Report", report.name],
    ["Description", report.description],
    ["Generated at", new Date()],
    ["From date", report.filters.fromDate ?? "Not selected"],
    ["To date", report.filters.toDate ?? "Not selected"],
    ["Records", report.rows.length],
  ]);
  details.getColumn(1).width = 22;
  details.getColumn(2).width = 80;
  details.getColumn(1).font = { bold: true };
  details.getCell("B3").numFmt = "dd mmm yyyy hh:mm";
  const sheet = workbook.addWorksheet(report.name.slice(0, 31), {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  sheet.columns = report.columns.map((column) => ({
    header: column.header,
    key: column.key,
    width: column.width ?? Math.min(Math.max(column.header.length + 2, 14), 32),
    style: column.numFmt ? { numFmt: column.numFmt } : undefined,
  }));
  sheet.autoFilter = {
    from: "A1",
    to: `${columnName(report.columns.length)}1`,
  };
  sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  sheet.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF173D35" },
  };
  for (const row of report.rows) {
    const safeRow: Record<string, unknown> = {};
    for (const column of report.columns) {
      const value = row[column.key];
      if (typeof value === "string" && /^[\t\r\n ]*[=+\-@]/.test(value)) {
        safeRow[column.key] = `'${value}`;
      } else if (
        typeof value === "string" &&
        column.numFmt &&
        Number.isFinite(Number(value))
      ) {
        safeRow[column.key] = Number(value);
      } else if (
        typeof value === "string" &&
        column.numFmt?.startsWith("dd ") &&
        !Number.isNaN(Date.parse(value))
      ) {
        safeRow[column.key] = new Date(value);
      } else {
        safeRow[column.key] = value;
      }
    }
    sheet.addRow(safeRow);
  }
  const bytes = await workbook.xlsx.writeBuffer();
  return Buffer.from(bytes);
}

function columnName(index: number): string {
  let name = "";
  let value = Math.max(index, 1);
  while (value > 0) {
    const remainder = (value - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    value = Math.floor((value - 1) / 26);
  }
  return name;
}

export function renderPdf(
  report: ExportReport,
  generatedAt = new Date(),
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const document = new PDFDocument({
      size: "A4",
      layout: "landscape",
      margin: 36,
      bufferPages: true,
    });
    const chunks: Buffer[] = [];
    document.on("data", (chunk: Buffer) => chunks.push(chunk));
    document.on("error", reject);
    document.on("end", () => resolve(Buffer.concat(chunks)));

    const pageWidth =
      document.page.width -
      document.page.margins.left -
      document.page.margins.right;
    const widths = report.columns.map(
      (column) => column.width ?? pageWidth / report.columns.length,
    );
    const totalWidth = widths.reduce((sum, width) => sum + width, 0);
    const scale = totalWidth > pageWidth ? pageWidth / totalWidth : 1;
    const scaledWidths = widths.map((width) => width * scale);
    const left = document.page.margins.left;
    const bottom = document.page.height - document.page.margins.bottom;
    const rowHeight = 24;
    let pageNumber = 0;

    const drawHeader = () => {
      document
        .font("Helvetica-Bold")
        .fontSize(18)
        .fillColor("#173d35")
        .text("Get Keja", left, 24);
      document
        .font("Helvetica-Bold")
        .fontSize(13)
        .fillColor("#1f2937")
        .text(report.name, left, 48);
      document
        .font("Helvetica")
        .fontSize(8)
        .fillColor("#4b5563")
        .text(report.description, left, 66, { width: pageWidth });
      document
        .fontSize(8)
        .text(
          `Generated ${generatedAt.toISOString()}${report.filters.fromDate ? ` | From ${report.filters.fromDate}` : ""}${report.filters.toDate ? ` | To ${report.filters.toDate}` : ""}`,
          left,
          82,
          { width: pageWidth },
        );
      drawTableHeader(104);
    };

    const drawTableHeader = (y: number) => {
      document.rect(left, y, pageWidth, rowHeight).fill("#e8efed");
      let x = left;
      report.columns.forEach((column, index) => {
        document
          .font("Helvetica-Bold")
          .fontSize(7)
          .fillColor("#173d35")
          .text(column.header, x + 4, y + 7, {
            width: scaledWidths[index]! - 8,
            height: 12,
            ellipsis: true,
          });
        x += scaledWidths[index]!;
      });
    };

    drawHeader();
    let y = 128;
    if (report.rows.length === 0) {
      document
        .font("Helvetica-Oblique")
        .fontSize(9)
        .fillColor("#6b7280")
        .text("No records match the selected filters.", left, y + 8, {
          width: pageWidth,
        });
    }
    for (const row of report.rows) {
      if (y + rowHeight > bottom - 18) {
        document.addPage();
        y = 128;
        drawHeader();
      }
      if (pageNumber % 2 === 1)
        document.rect(left, y, pageWidth, rowHeight).fill("#f7f9f8");
      let x = left;
      report.columns.forEach((column, index) => {
        document
          .font("Helvetica")
          .fontSize(7)
          .fillColor("#1f2937")
          .text(cellValue(row[column.key]), x + 4, y + 6, {
            width: scaledWidths[index]! - 8,
            height: 14,
            ellipsis: true,
          });
        x += scaledWidths[index]!;
      });
      document
        .moveTo(left, y + rowHeight)
        .lineTo(left + pageWidth, y + rowHeight)
        .strokeColor("#e5e7eb")
        .stroke();
      y += rowHeight;
      pageNumber += 1;
    }

    const range = document.bufferedPageRange();
    for (
      let index = range.start;
      index < range.start + range.count;
      index += 1
    ) {
      document.switchToPage(index);
      document
        .font("Helvetica")
        .fontSize(8)
        .fillColor("#6b7280")
        .text(`Page ${index + 1} of ${range.count}`, left, bottom + 4, {
          width: pageWidth,
          align: "right",
        });
    }
    document.end();
  });
}
