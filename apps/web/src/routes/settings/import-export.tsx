import { Badge } from "@kiroku/ui/components/badge";
import { Button } from "@kiroku/ui/components/button";
import { createFileRoute } from "@tanstack/react-router";
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Lock,
  LockOpen,
  Upload,
} from "lucide-react";
import { type ChangeEvent, useCallback, useRef, useState } from "react";
import { toast } from "sonner";

import { usePrivateMemos } from "@/hooks/use-private-memos";
import { resetCollectionsForSessionChange } from "@/lib/collections";
import {
  MEMO_CSV_HEADERS,
  type ParsedCsvMemoItem,
  parseMemosFromCsv,
  serializeMemosToCsv,
} from "@/lib/memo-csv";
import { client } from "@/utils/orpc";

export const Route = createFileRoute("/settings/import-export")({
  component: ImportExportSettingsPage,
});

const IMPORT_CHUNK_SIZE = 500;

interface ImportPreviewState {
  fileName: string;
  items: ParsedCsvMemoItem[];
  privateCount: number;
  skippedEmptyRows: number;
}

interface ImportSummaryState {
  createdTagsCount: number;
  importedCount: number;
  skippedCount: number;
}

function downloadCsvFile(csvContent: string, filename: string) {
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

async function importItemsInChunks(
  items: ParsedCsvMemoItem[],
  startIndex = 0,
  acc: ImportSummaryState = {
    importedCount: 0,
    skippedCount: 0,
    createdTagsCount: 0,
  }
): Promise<ImportSummaryState> {
  if (startIndex >= items.length) {
    return acc;
  }

  const chunk = items.slice(startIndex, startIndex + IMPORT_CHUNK_SIZE);
  const batchResult = await client.memos.importCsvData({ items: chunk });
  return importItemsInChunks(items, startIndex + IMPORT_CHUNK_SIZE, {
    importedCount: acc.importedCount + batchResult.importedCount,
    skippedCount: acc.skippedCount + batchResult.skippedCount,
    createdTagsCount: acc.createdTagsCount + batchResult.createdTagsCount,
  });
}

function ExportCsvSection() {
  const { hasPin, isUnlocked, privateMemoCount, requestUnlock } =
    usePrivateMemos();

  const [isExporting, setIsExporting] = useState(false);
  const [lastExportStats, setLastExportStats] = useState<{
    exportedCount: number;
    skippedLockedCount: number;
  } | null>(null);

  const handleRequestUnlock = useCallback(() => {
    requestUnlock().catch(() => undefined);
  }, [requestUnlock]);

  const handleExportCsv = useCallback(async () => {
    setIsExporting(true);
    try {
      const result = await client.memos.exportCsvData();
      const csv = serializeMemosToCsv(result.memos);
      const dateSlug = new Date().toISOString().slice(0, 10);
      downloadCsvFile(csv, `kiroku-memos-${dateSlug}.csv`);

      setLastExportStats({
        exportedCount: result.memos.length,
        skippedLockedCount: result.skippedLockedCount,
      });

      if (result.skippedLockedCount > 0) {
        toast.success(
          `Exported ${result.memos.length} memos (${result.skippedLockedCount} locked private skipped)`
        );
      } else {
        toast.success(`Exported ${result.memos.length} memos to CSV`);
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not export memos"
      );
    } finally {
      setIsExporting(false);
    }
  }, []);

  const showLockedWarning = hasPin && !isUnlocked && privateMemoCount > 0;

  return (
    <div className="rounded-xl border border-border/80 bg-card/60 p-5 shadow-2xs">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-muted/40 text-foreground">
            <Download className="size-4" />
          </div>
          <div className="space-y-1">
            <h3 className="font-medium text-base text-foreground">
              Export memos to CSV
            </h3>
            <p className="max-w-lg text-muted-foreground text-xs leading-relaxed">
              Downloads all visible memos with content, tags, tag colors,
              pinned/private flags, and timestamps.
            </p>
          </div>
        </div>

        <Button
          disabled={isExporting}
          onClick={handleExportCsv}
          size="sm"
          type="button"
        >
          <Download className="size-3.5" />
          {isExporting ? "Exporting..." : "Export CSV"}
        </Button>
      </div>

      {showLockedWarning ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/70 bg-background/60 px-4 py-3 text-xs">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Lock className="size-3.5 shrink-0" />
            <span>
              {privateMemoCount} private{" "}
              {privateMemoCount === 1 ? "memo is" : "memos are"} locked and will
              be skipped unless unlocked first.
            </span>
          </div>
          <Button
            onClick={handleRequestUnlock}
            size="sm"
            type="button"
            variant="outline"
          >
            <LockOpen className="size-3.5" />
            Unlock private memos
          </Button>
        </div>
      ) : null}

      {lastExportStats ? (
        <p className="mt-4 flex items-center gap-1.5 text-muted-foreground text-xs">
          <CheckCircle2 className="size-3.5 text-emerald-600 dark:text-emerald-400" />
          <span>
            Last export: {lastExportStats.exportedCount} memos downloaded
            {lastExportStats.skippedLockedCount > 0
              ? ` (${lastExportStats.skippedLockedCount} locked private skipped)`
              : ""}
            .
          </span>
        </p>
      ) : null}
    </div>
  );
}

function ImportCsvSection() {
  const { hasPin } = usePrivateMemos();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<ImportPreviewState | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [importSummary, setImportSummary] = useState<ImportSummaryState | null>(
    null
  );

  const handlePickFileClick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleClearPreview = useCallback(() => {
    setPreview(null);
  }, []);

  const handleFileChange = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file) {
        return;
      }

      setImportSummary(null);
      try {
        const text = await file.text();
        const parsed = parseMemosFromCsv(text);
        if (parsed.items.length === 0) {
          toast.error("No non-empty memos were found in that CSV file");
          setPreview(null);
          return;
        }

        const privateCount = parsed.items.filter(
          (item) => item.isPrivate
        ).length;
        setPreview({
          fileName: file.name,
          items: parsed.items,
          privateCount,
          skippedEmptyRows: parsed.skippedEmptyRows,
        });
      } catch (err) {
        setPreview(null);
        toast.error(
          err instanceof Error ? err.message : "Could not parse CSV file"
        );
      }
    },
    []
  );

  const handleRunImport = useCallback(async () => {
    if (!preview || preview.items.length === 0) {
      return;
    }

    setIsImporting(true);
    try {
      const summary = await importItemsInChunks(preview.items);
      await resetCollectionsForSessionChange();

      setImportSummary(summary);
      setPreview(null);
      toast.success(`Imported ${summary.importedCount} memos`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not import CSV memos"
      );
    } finally {
      setIsImporting(false);
    }
  }, [preview]);

  return (
    <div className="rounded-xl border border-border/80 bg-card/60 p-5 shadow-2xs">
      <div className="flex items-start gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-muted/40 text-foreground">
          <Upload className="size-4" />
        </div>
        <div className="min-w-0 flex-1 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <h3 className="font-medium text-base text-foreground">
                Import memos from CSV
              </h3>
              <p className="max-w-lg text-muted-foreground text-xs leading-relaxed">
                Select a CSV exported from Kiroku. Missing tags are created
                automatically with their original colors.
              </p>
            </div>

            <Button
              disabled={isImporting}
              onClick={handlePickFileClick}
              size="sm"
              type="button"
              variant="secondary"
            >
              <FileSpreadsheet className="size-3.5" />
              Choose CSV file
            </Button>
          </div>

          <input
            accept=".csv,text/csv"
            className="sr-only"
            onChange={handleFileChange}
            ref={fileInputRef}
            type="file"
          />

          <div className="rounded-lg border border-border/60 bg-background/50 px-3.5 py-2.5 text-muted-foreground text-xs">
            <span className="font-medium text-foreground">Columns: </span>
            <code className="break-all font-mono text-[11px]">
              {MEMO_CSV_HEADERS.join(", ")}
            </code>
          </div>

          {preview ? (
            <div className="space-y-3 rounded-lg border border-border/80 bg-background/80 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-foreground text-sm">
                    {preview.fileName}
                  </span>
                  <Badge variant="secondary">
                    {preview.items.length}{" "}
                    {preview.items.length === 1 ? "memo" : "memos"} ready
                  </Badge>
                  {preview.privateCount > 0 ? (
                    <Badge variant="outline">
                      {preview.privateCount} private
                    </Badge>
                  ) : null}
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    disabled={isImporting}
                    onClick={handleClearPreview}
                    size="sm"
                    type="button"
                    variant="ghost"
                  >
                    Clear
                  </Button>
                  <Button
                    disabled={isImporting}
                    onClick={handleRunImport}
                    size="sm"
                    type="button"
                  >
                    <Upload className="size-3.5" />
                    {isImporting
                      ? "Importing..."
                      : `Import ${preview.items.length}`}
                  </Button>
                </div>
              </div>

              {preview.privateCount > 0 && !hasPin ? (
                <p className="text-muted-foreground text-xs">
                  Note: this workspace has no 6-digit PIN configured, so rows
                  marked private will be imported as public memos.
                </p>
              ) : null}

              {preview.skippedEmptyRows > 0 ? (
                <p className="text-muted-foreground text-xs">
                  {preview.skippedEmptyRows} rows without memo content will be
                  ignored.
                </p>
              ) : null}
            </div>
          ) : null}

          {importSummary ? (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5 text-foreground text-xs">
              <CheckCircle2 className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>
                Imported {importSummary.importedCount} memos
                {importSummary.createdTagsCount > 0
                  ? `, created ${importSummary.createdTagsCount} new tags`
                  : ""}
                {importSummary.skippedCount > 0
                  ? `, skipped ${importSummary.skippedCount} duplicate/invalid rows`
                  : ""}
                .
              </span>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function ImportExportSettingsPage() {
  return (
    <section aria-labelledby="import-export-heading" className="space-y-6">
      <div className="space-y-1">
        <h2
          className="font-heading font-semibold text-foreground text-lg tracking-tight"
          id="import-export-heading"
        >
          Import &amp; Export
        </h2>
        <p className="text-muted-foreground text-sm">
          Back up your memos to a portable CSV file or restore them into any
          Kiroku workspace using the same CSV schema.
        </p>
      </div>

      <div className="space-y-4">
        <ExportCsvSection />
        <ImportCsvSection />
      </div>
    </section>
  );
}
