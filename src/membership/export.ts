import type { listMemberExportRows } from "./operations.ts";
import { membershipStatusLabels } from "./presentation.ts";

function csvCell(value: string | null) {
  if (!value) return "";
  // Guard spreadsheet formulas even when preceded by whitespace.
  const safe = /^[\t\r\n]|^\s*[=+\-@＝＋－＠]/.test(value) ? "'" + value : value;
  return /[",\r\n]/.test(safe) ? '"' + safe.replaceAll('"', '""') + '"' : safe;
}

export function formatMembersCsv(
  rows: Awaited<ReturnType<typeof listMemberExportRows>>,
) {
  const lines = ["Name,Gmail,Join Date,Status"];
  for (const row of rows) {
    const status = row.status ? membershipStatusLabels[row.status] : "";
    const label = row.departure_reason
      ? `${status} · ${row.departure_reason}`
      : status;
    lines.push(
      [row.display_name, row.email, row.joined_on, label].map(csvCell).join(","),
    );
  }
  return lines.join("\r\n") + "\r\n";
}
