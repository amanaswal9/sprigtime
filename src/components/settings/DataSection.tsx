// The Data part of Settings: export a backup, import one, or reset everything.
import { Download, RotateCcw, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/common/Button";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { Dialog } from "@/components/common/Dialog";
import {
  backupFilename,
  createBackup,
  importBackup,
  MAX_BACKUP_BYTES,
  resetAllData,
  validateBackup,
  type Backup,
  type BackupSummary,
  type ImportMode,
} from "@/features/backup/backup";
import { sessionsRepo } from "@/services/database/repositories";
import { platform } from "@/services/platform";
import { useSettingsStore } from "@/stores/settingsStore";
import { useTasksStore } from "@/stores/tasksStore";
import { useTimerStore } from "@/stores/timerStore";
import { formatLongDay } from "@/utils/date";
import { Row, SettingsSection } from "./SettingsParts";

// The feedback line under the buttons, either a success or an error.
type Notice = { tone: "ok" | "error"; text: string } | null;

// After an import or reset, adopt the stored timer FIRST: loading settings can
// queue a timer step, which must start from the new stored state, not the old
// in-memory one (which could re-attach a task that no longer exists).
async function refreshStores() {
  await useTimerStore.getState().reloadFromStorage();
  await useSettingsStore.getState().load();
  await useTasksStore.getState().load();
}

// Shows how much is stored, and runs export, import and reset, asking first
// wherever data could be lost.
export function DataSection() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<{ backup: Backup; summary: BackupSummary; filename: string } | null>(null);
  const [mode, setMode] = useState<ImportMode>("merge");
  const [confirmReset, setConfirmReset] = useState(false);
  const [counts, setCounts] = useState<{ tasks: number; sessions: number } | null>(null);
  const tasks = useTasksStore((s) => s.tasks.length);
  const version = useTimerStore((s) => s.sessionsVersion);

  // Recount when tasks change or a session is recorded.
  useEffect(() => {
    void sessionsRepo.count().then((sessions) => setCounts({ tasks, sessions }));
  }, [tasks, version]);

  // The platform decides where the file goes, since each system saves files its own way.
  async function exportData() {
    setBusy(true);
    setNotice(null);
    try {
      const backup = await createBackup();
      const { location } = await platform().saveTextFile(backupFilename(), JSON.stringify(backup, null, 2));
      setNotice({ tone: "ok", text: `Backup saved to ${location}.` });
    } catch (err) {
      setNotice({ tone: "error", text: `The backup could not be saved: ${err instanceof Error ? err.message : String(err)}` });
    } finally {
      setBusy(false);
    }
  }

  // Checks the whole file before anything is touched, then asks how to import it.
  async function chooseFile(file: File | undefined) {
    if (!file) return;
    setNotice(null);
    // Check the size before reading, so a huge file is never loaded into memory.
    if (file.size > MAX_BACKUP_BYTES) {
      setNotice({ tone: "error", text: "Nothing was imported. The file is too large to be a backup from this app." });
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    try {
      const result = validateBackup(await file.text());
      if (!result.ok) {
        setNotice({ tone: "error", text: `Nothing was imported. ${result.errors.join(" ")}` });
        return;
      }
      setMode("merge");
      setPending({ backup: result.backup, summary: result.summary, filename: file.name });
    } catch (err) {
      setNotice({ tone: "error", text: `The file could not be read: ${err instanceof Error ? err.message : String(err)}` });
    } finally {
      // Clear the input so picking the same file again still fires onChange.
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  // Runs the import the user chose, then reloads the stores so every screen shows the new data.
  async function runImport() {
    if (!pending) return;
    setBusy(true);
    try {
      const res = await importBackup(pending.backup, mode);
      await refreshStores();
      setNotice({
        tone: "ok",
        text:
          mode === "replace"
            ? `Imported ${res.tasksAdded} tasks and ${res.sessionsAdded} sessions, and restored the backup's settings.`
            : `Added ${res.tasksAdded} new tasks and ${res.sessionsAdded} new sessions. Existing data was kept.`,
      });
      setPending(null);
    } catch (err) {
      setNotice({ tone: "error", text: `Import failed and nothing was changed: ${err instanceof Error ? err.message : String(err)}` });
    } finally {
      setBusy(false);
    }
  }

  return (
    <SettingsSection title="Data" description="Everything is stored only on this device. Android and Windows keep separate data; use a backup to move it.">
      <Row
        label="Stored here"
        description={counts ? `${counts.tasks} task${counts.tasks === 1 ? "" : "s"} and ${counts.sessions} recorded session${counts.sessions === 1 ? "" : "s"}` : "Counting"}
      >
        {/* Row expects something on the right; this one is text only. */}
        <span />
      </Row>
      <Row label="Export a backup" description="Saves tasks, sessions and settings as a JSON file.">
        <Button variant="secondary" onClick={() => void exportData()} disabled={busy}>
          <Download className="size-4" aria-hidden />
          Export
        </Button>
      </Row>
      <Row label="Import a backup" description="Checks the whole file first and shows what it contains before changing anything.">
        {/* The real file input is visually hidden; the Import button opens it. */}
        <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" id="import-file" onChange={(e) => void chooseFile(e.target.files?.[0])} />
        <Button variant="secondary" onClick={() => fileRef.current?.click()} disabled={busy}>
          <Upload className="size-4" aria-hidden />
          Import
        </Button>
      </Row>
      <Row label="Reset all data" description="Deletes every task, session and setting on this device.">
        <Button variant="secondary" className="hover:!text-danger" onClick={() => setConfirmReset(true)} disabled={busy}>
          <RotateCcw className="size-4" aria-hidden />
          Reset
        </Button>
      </Row>

      {notice && (
        <p role={notice.tone === "error" ? "alert" : "status"} className={`py-3 text-sm ${notice.tone === "error" ? "text-danger" : "text-success"}`}>
          {notice.text}
        </p>
      )}

      <Dialog
        open={pending !== null}
        title="Import this backup?"
        onClose={() => setPending(null)}
        actions={
          <>
            <Button variant="secondary" onClick={() => setPending(null)} disabled={busy}>
              Cancel
            </Button>
            <Button variant={mode === "replace" ? "danger" : "primary"} onClick={() => void runImport()} disabled={busy}>
              {mode === "replace" ? "Replace my data" : "Add to my data"}
            </Button>
          </>
        }
      >
        {pending && (
          <div className="flex flex-col gap-4 text-sm">
            <p className="text-muted">
              <span className="font-medium text-fg">{pending.filename}</span>
              {pending.summary.exportedAt > 0 && `, exported ${formatLongDay(pending.summary.exportedAt)}`}
              <br />
              Contains {pending.summary.tasks} tasks and {pending.summary.sessions} sessions.
            </p>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 font-medium">How should it be imported?</legend>
              <label className="flex cursor-pointer gap-3 rounded-[var(--radius-control)] border border-line p-3">
                <input type="radio" name="import-mode" checked={mode === "merge"} onChange={() => setMode("merge")} className="mt-1" />
                <span>
                  <span className="font-medium">Add to my data</span>
                  <span className="block text-muted">Only tasks and sessions that aren't here yet are added. Nothing is overwritten.</span>
                </span>
              </label>
              <label className="flex cursor-pointer gap-3 rounded-[var(--radius-control)] border border-line p-3">
                <input type="radio" name="import-mode" checked={mode === "replace"} onChange={() => setMode("replace")} className="mt-1" />
                <span>
                  <span className="font-medium">Replace my data</span>
                  <span className="block text-muted">
                    Deletes the {counts?.tasks ?? 0} tasks and {counts?.sessions ?? 0} sessions on this device and uses the backup's tasks, sessions and settings instead.
                  </span>
                </span>
              </label>
            </fieldset>
          </div>
        )}
      </Dialog>

      <ConfirmDialog
        open={confirmReset}
        title="Delete all data on this device?"
        confirmLabel="Delete everything"
        destructive
        onClose={() => setConfirmReset(false)}
        onConfirm={async () => {
          await resetAllData();
          await refreshStores();
          setNotice({ tone: "ok", text: "All data was deleted. Settings are back to their defaults." });
        }}
      >
        <p>
          This permanently deletes {counts?.tasks ?? 0} tasks, {counts?.sessions ?? 0} recorded sessions and your settings. It can't be
          undone. Export a backup first if you might want them back.
        </p>
      </ConfirmDialog>
    </SettingsSection>
  );
}
