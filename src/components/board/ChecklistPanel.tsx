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
    <div className="space-y-3 rounded-xl border border-white/[0.06] bg-[#141417] p-3.5">
      <div className="flex items-center justify-between text-xs tabular-nums">
        <span className="font-medium text-[#F5F2EB]">
          Checklist ({progress.done}/{progress.total})
        </span>
        <span className="text-[#A3A3A8]">{progress.percent}%</span>
      </div>

      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#111113]">
        <div
          className="h-full rounded-full bg-[#34D399] transition-all"
          style={{ width: `${progress.percent}%` }}
        />
      </div>

      {error && (
        <p role="alert" className="text-xs text-[#FECACA]">
          {error}
        </p>
      )}

      {items.length === 0 ? (
        <p className="py-1 text-xs text-[#7A7A82]">No checklist items yet.</p>
      ) : (
        <ul className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.06] bg-[#18181B]">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex min-h-[42px] items-center justify-between gap-2 px-3 py-1.5 text-xs transition hover:bg-[#232327]/70"
            >
              <label
                className={`flex flex-1 items-center gap-2.5 py-1 ${
                  editable ? "cursor-pointer" : "cursor-default"
                }`}
              >
                <input
                  type="checkbox"
                  checked={item.is_done}
                  disabled={!editable || busyId === item.id}
                  onChange={() => void handleToggle(item)}
                  className="h-4 w-4 shrink-0 rounded border-white/20 bg-[#141417] accent-[#34D399]"
                />
                <span
                  className={
                    item.is_done ? "text-[#7A7A82] line-through" : "text-[#F5F2EB]"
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
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#7A7A82] transition hover:bg-[#232327] hover:text-[#F87171]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {editable && (
        <form onSubmit={handleAdd} className="flex flex-wrap items-center gap-2 pt-0.5">
          <select
            value={newKey}
            onChange={(e) => setNewKey(e.target.value as "custom" | "lor")}
            aria-label="Checklist item type"
            className="min-h-[40px] rounded-xl border border-white/[0.08] bg-[#18181B] px-2.5 py-1.5 text-base text-[#F5F2EB] outline-hidden focus:border-[#D47E52]/65 sm:min-h-[36px] sm:text-xs"
          >
            <option value="custom">Custom</option>
            <option value="lor">LOR</option>
          </select>

          <input
            type="text"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder="Add checklist step..."
            maxLength={120}
            className="min-h-[40px] min-w-[140px] flex-1 rounded-xl border border-white/[0.08] bg-[#18181B] px-3 py-1.5 text-base text-[#F5F2EB] placeholder:text-[#7A7A82] outline-hidden focus:border-[#D47E52]/65 sm:min-h-[36px] sm:text-xs"
          />

          <button
            type="submit"
            disabled={adding || !newLabel.trim()}
            className="inline-flex min-h-[40px] items-center gap-1 rounded-full bg-[#232327] px-3.5 py-1.5 text-xs font-medium text-[#F5F2EB] transition hover:bg-[#2C2C32] disabled:opacity-40 sm:min-h-[36px]"
          >
            <Plus className="h-3.5 w-3.5 text-[#D47E52]" />
            Add
          </button>
        </form>
      )}
    </div>
  );
}
