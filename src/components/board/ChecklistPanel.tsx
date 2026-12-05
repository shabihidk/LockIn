"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import {
  addChecklistItem,
  deleteChecklistItem,
  toggleChecklistItem,
} from "@/actions/applications";
import type { Database } from "@/lib/db/types";
import { computeChecklistProgress } from "@/lib/domain/applications";

type ChecklistRow = Database["public"]["Tables"]["application_checklists"]["Row"];

export function ChecklistPanel({
  applicationId,
  items,
  editable = true,
}: {
  applicationId: string;
  items: ChecklistRow[];
  editable?: boolean;
}) {
  const router = useRouter();
  const [newLabel, setNewLabel] = useState("");
  const [newKey, setNewKey] = useState<"custom" | "lor">("custom");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const progress = computeChecklistProgress(items);

  async function handleToggle(item: ChecklistRow) {
    if (!editable) return;
    setBusyId(item.id);
    setError(null);
    const res = await toggleChecklistItem({ itemId: item.id, isDone: !item.is_done });
    setBusyId(null);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    router.refresh();
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!editable || !newLabel.trim()) return;
    setAdding(true);
    setError(null);
    const res = await addChecklistItem({
      applicationId,
      itemKey: newKey,
      label: newLabel.trim(),
    });
    setAdding(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setNewLabel("");
    router.refresh();
  }

  async function handleDelete(itemId: string) {
    if (!editable) return;
    setBusyId(itemId);
    setError(null);
    const res = await deleteChecklistItem({ itemId });
    setBusyId(null);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs tabular-nums">
        <span className="font-medium text-zinc-300">
          Checklist ({progress.done}/{progress.total})
        </span>
        <span className="text-zinc-500">{progress.percent}%</span>
      </div>

      <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-950">
        <div
          className="h-full rounded-full bg-emerald-400 transition-all"
          style={{ width: `${progress.percent}%` }}
        />
      </div>

      {error && (
        <p role="alert" className="text-xs text-rose-400">
          {error}
        </p>
      )}

      <ul className="space-y-1.5">
        {items.map((item) => (
          <li
            key={item.id}
            className="flex items-center justify-between gap-2 rounded-lg border border-white/5 bg-zinc-950/60 px-2.5 py-1.5 text-xs"
          >
            <label className="flex flex-1 cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={item.is_done}
                disabled={!editable || busyId === item.id}
                onChange={() => void handleToggle(item)}
                className="h-3.5 w-3.5 rounded border-white/20 bg-zinc-950 accent-emerald-400"
              />
              <span
                className={
                  item.is_done ? "text-zinc-500 line-through" : "text-zinc-200"
                }
              >
                {item.label}
              </span>
            </label>
            {editable && (item.item_key === "custom" || item.item_key === "lor") && (
              <button
                type="button"
                disabled={busyId === item.id}
                onClick={() => void handleDelete(item.id)}
                aria-label={`Remove ${item.label}`}
                className="text-zinc-500 hover:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </li>
        ))}
      </ul>

      {editable && (
        <form onSubmit={handleAdd} className="flex flex-wrap gap-1.5 pt-1">
          <select
            value={newKey}
            onChange={(e) => setNewKey(e.target.value as "custom" | "lor")}
            aria-label="Checklist item type"
            className="rounded-lg border border-white/10 bg-zinc-950 px-2 py-1 text-xs text-zinc-300 outline-hidden"
          >
            <option value="custom">Custom</option>
            <option value="lor">LOR</option>
          </select>
          <input
            type="text"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder="Add checklist item..."
            maxLength={120}
            className="min-w-0 flex-1 rounded-lg border border-white/10 bg-zinc-950 px-2.5 py-1 text-xs text-zinc-100 placeholder:text-zinc-500 outline-hidden"
          />
          <button
            type="submit"
            disabled={adding || !newLabel.trim()}
            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-zinc-200 hover:bg-white/[0.08] disabled:opacity-40"
          >
            <Plus className="h-3 w-3" />
            Add
          </button>
        </form>
      )}
    </div>
  );
}
