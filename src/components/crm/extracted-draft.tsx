"use client";

import * as React from "react";
import * as XLSX from "xlsx";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  RotateCw,
  Trash2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

import { ItemCombobox } from "@/components/stock/item-combobox";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { statusBadgeClass } from "@/lib/status-styles";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useCrmStore } from "@/lib/crm-store";

export interface ExtractedDraftRow {
  id: string;
  inputItem: string;
  source: string;
  matchedItem: string; // empty string if confidence < 100%
  confidence: number; // 0..100
  qty: string;
}

export function ExtractedDraft({
  files,
  rows,
  onChangeRows,
}: {
  files: File[];
  rows: ExtractedDraftRow[];
  onChangeRows: React.Dispatch<React.SetStateAction<ExtractedDraftRow[]>>;
}) {
  const { items } = useCrmStore();
  const [fileIndex, setFileIndex] = React.useState(0);
  const [zoom, setZoom] = React.useState(1);
  const [rotation, setRotation] = React.useState(0);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [csvRows, setCsvRows] = React.useState<string[][] | null>(null);

  const safeIndex = files.length > 0 ? Math.min(fileIndex, files.length - 1) : 0;
  const activeFile = files[safeIndex] ?? null;

  React.useEffect(() => {
    if (!activeFile) {
      setPreviewUrl(null);
      setCsvRows(null);
      return;
    }
    const url = URL.createObjectURL(activeFile);
    setPreviewUrl(url);
    setZoom(1);
    setRotation(0);

    const lower = activeFile.name.toLowerCase();
    if (lower.endsWith(".csv") || activeFile.type === "text/csv") {
      activeFile.text().then((text) => {
        const parsed = text
          .split(/\r?\n/)
          .filter((l) => l.trim().length > 0)
          .slice(0, 50)
          .map((line) => line.split(",").map((c) => c.trim()));
        setCsvRows(parsed);
      });
    } else if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
      activeFile.arrayBuffer().then((buf) => {
        const wb = XLSX.read(buf, { type: "array" });
        const firstSheet = wb.SheetNames[0];
        if (!firstSheet) {
          setCsvRows(null);
          return;
        }
        const rows = XLSX.utils.sheet_to_json<unknown[]>(
          wb.Sheets[firstSheet],
          { header: 1 }
        );
        setCsvRows(
          rows
            .slice(0, 100)
            .map((r) =>
              Array.isArray(r) ? r.map((c) => String(c ?? "")) : []
            )
            .filter((r) => r.some((c) => c.trim() !== ""))
        );
      });
    } else {
      setCsvRows(null);
    }

    return () => URL.revokeObjectURL(url);
  }, [activeFile]);

  const detectedCount = rows.length;
  const matchedCount = rows.filter((r) => Boolean(r.matchedItem)).length;
  const actionNeededCount = detectedCount - matchedCount;
  const matchRate =
    detectedCount > 0 ? Math.round((matchedCount / detectedCount) * 100) : 0;

  return (
    <div className="@container/draft min-w-0">
      <div className="grid min-w-0 grid-cols-1 items-start gap-5 @min-5xl/draft:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        {/* Left: Source File Preview */}
        <div className="min-w-0 rounded-lg border border-border/60 bg-background/35 p-4 backdrop-blur-md @min-5xl/draft:sticky @min-5xl/draft:top-24">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold">Media Preview</h3>
                {files.length > 0 && (
                  <Badge variant="outline" className="text-[10px]">
                    {safeIndex + 1}/{files.length}
                  </Badge>
                )}
              </div>
              {activeFile && (
                <p className="mt-0.5 max-w-[200px] truncate text-[11px] text-muted-foreground">
                  {activeFile.name}
                </p>
              )}
            </div>
            {files.length > 1 && (
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-7 w-7"
                  onClick={() =>
                    setFileIndex((i) => (i - 1 + files.length) % files.length)
                  }
                  aria-label="Previous file"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-7 w-7"
                  onClick={() => setFileIndex((i) => (i + 1) % files.length)}
                  aria-label="Next file"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}
          </div>

          <div className="relative flex h-72 items-center justify-center overflow-hidden rounded-md border border-border/60 bg-background/50">
            {activeFile && previewUrl ? (
              activeFile.type.startsWith("image/") ? (
                <>
                  <img
                    src={previewUrl}
                    alt={activeFile.name}
                    className="max-h-full max-w-full object-contain transition-transform duration-150"
                    style={{
                      transform: `scale(${zoom}) rotate(${rotation}deg)`,
                    }}
                  />
                  <div className="absolute right-2 top-2 flex flex-col gap-1 rounded-md border border-border/60 bg-background/80 p-1 backdrop-blur-md">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      onClick={() => setZoom((z) => Math.min(2.5, z + 0.25))}
                      aria-label="Zoom in"
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
                      aria-label="Zoom out"
                    >
                      <ZoomOut className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      onClick={() => setRotation((r) => (r + 90) % 360)}
                      aria-label="Rotate"
                    >
                      <RotateCw className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </>
              ) : activeFile.type === "application/pdf" ? (
                <iframe
                  src={previewUrl}
                  title={activeFile.name}
                  className="h-full w-full border-0"
                />
              ) : csvRows ? (
                <div className="h-full w-full overflow-auto p-2">
                  <table className="w-full border-collapse text-left text-[11px]">
                    <tbody>
                      {csvRows.map((row, rIdx) => (
                        <tr
                          key={rIdx}
                          className={
                            rIdx === 0
                              ? "border-b border-border/60 font-semibold"
                              : "border-b border-border/30"
                          }
                        >
                          {row.map((cell, cIdx) => (
                            <td key={cIdx} className="px-2 py-1 whitespace-nowrap">
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : activeFile.name.toLowerCase().endsWith(".xlsx") ||
                activeFile.name.toLowerCase().endsWith(".xls") ? (
                <div className="flex flex-col items-center gap-2.5 p-4 text-center text-xs text-muted-foreground">
                  <FileSpreadsheet className="h-9 w-9 text-[#16a34a]" />
                  <span className="max-w-[220px] truncate font-medium text-foreground">
                    {activeFile.name}
                  </span>
                  <span className="text-[11px]">
                    {(activeFile.size / 1024).toFixed(1)} KB • Excel Spreadsheet
                  </span>
                  <a
                    href={previewUrl}
                    download={activeFile.name}
                    className="inline-flex items-center gap-1.5 rounded-md border border-border/60 bg-background/70 px-3 py-1.5 text-xs font-medium text-foreground hover:bg-background"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download / Open
                  </a>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2 p-4 text-center text-xs text-muted-foreground">
                  <FileText className="h-8 w-8" />
                  <span className="max-w-[220px] truncate font-medium text-foreground">
                    {activeFile.name}
                  </span>
                  <span>Preview not available for this file type</span>
                </div>
              )
            ) : (
              <div className="max-h-full w-full overflow-y-auto p-4 text-xs text-muted-foreground">
                <p className="text-center">No source file attached.</p>
              </div>
            )}
          </div>
        </div>

        {/* Right: Extracted Draft Table */}
        <div className="min-w-0 space-y-4 rounded-lg border border-border/60 bg-background/35 p-5 backdrop-blur-md">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold">Extracted Draft</h3>
              <Badge variant="outline" className="text-[11px]">
                Detected: {detectedCount}
              </Badge>
              <Badge
                variant="secondary"
                className={statusBadgeClass("Matched", { tone: "successAlt" })}
              >
                Matched: {matchedCount}
              </Badge>
              <Badge
                variant="secondary"
                className={statusBadgeClass("Action Needed", { tone: "warning" })}
              >
                Action Needed: {actionNeededCount}
              </Badge>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="font-semibold tabular-nums">{matchRate}%</span>
              <span className="text-muted-foreground">Match Rate</span>
              <div className="h-1.5 w-16 overflow-hidden rounded-full bg-foreground/10 dark:bg-white/15">
                <div
                  className="h-full rounded-full bg-[#16a34a] transition-all"
                  style={{ width: `${matchRate}%` }}
                />
              </div>
            </div>
          </div>

          {rows.length === 0 ? (
            <p className="rounded-md border border-border/60 px-3 py-8 text-center text-xs text-muted-foreground">
              No items extracted yet.
            </p>
          ) : (
            <div className="rounded-md border border-border/60">
              <Table>
                <TableHeader>
                  <TableRow className="border-border/60 hover:bg-transparent">
                    <TableHead className="w-12 text-center">SL #</TableHead>
                    <TableHead className="min-w-[150px]">Input Item</TableHead>
                    <TableHead className="min-w-[200px]">
                      Matched Item
                    </TableHead>
                    <TableHead className="w-16">Qty</TableHead>
                    <TableHead className="w-16">UOM</TableHead>
                    <TableHead className="w-24 text-center">Status</TableHead>
                    <TableHead className="w-14 text-center">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row, idx) => {
                    const isMatched = Boolean(row.matchedItem);
                    return (
                      <TableRow key={row.id} className="border-border/60">
                        <TableCell className="text-center align-middle text-xs text-muted-foreground tabular-nums">
                          {idx + 1}
                        </TableCell>
                        <TableCell>
                          <div className="space-y-1">
                            <p className="text-xs font-medium">{row.inputItem}</p>
                            <span className="inline-block rounded bg-foreground/5 px-1.5 py-0.5 text-[10px] text-muted-foreground dark:bg-white/10">
                              From: {row.source}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <ItemCombobox
                            value={row.matchedItem}
                            className="h-7 text-xs [&_input]:text-xs"
                            onValueChange={(val) =>
                              onChangeRows((prev) =>
                                prev.map((r) =>
                                  r.id === row.id ? { ...r, matchedItem: val } : r
                                )
                              )
                            }
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            min={1}
                            value={row.qty}
                            onChange={(e) =>
                              onChangeRows((prev) =>
                                prev.map((r) =>
                                  r.id === row.id
                                    ? { ...r, qty: e.target.value }
                                    : r
                                )
                              )
                            }
                            className="h-7 w-14 text-xs tabular-nums"
                          />
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {items.find(
                            (it) =>
                              it.id === row.matchedItem ||
                              it.itemCode === row.matchedItem
                          )?.uom ?? "—"}
                        </TableCell>
                        <TableCell className="text-center align-middle">
                          <StatusBadge
                            status={isMatched ? "Matched" : "Select Item"}
                            tone={isMatched ? "successAlt" : "danger"}
                            compact
                          />
                        </TableCell>
                        <TableCell className="text-center align-middle">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() =>
                              onChangeRows((prev) =>
                                prev.filter((r) => r.id !== row.id)
                              )
                            }
                            aria-label="Remove extracted item"
                            className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
