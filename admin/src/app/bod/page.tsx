"use client";
/* eslint-disable @next/next/no-img-element */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Plus,
  RefreshCw,
  Search,
  Edit3,
  Trash2,
  Eye,
  EyeOff,
  AlertTriangle,
  Copy,
  CheckCircle2,
  ExternalLink,
  DownloadCloud,
  Users,
  Globe,
  Loader2,
  X,
  Move,
  GripVertical,
  Check,
  LayoutGrid,
  User,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import BodEditorModal, { BodFormPayload } from "./BodEditorModal";
import {
  AdminBoardMember,
  BOD_IMAGE_FOCUS_SQL,
  BOD_SQL_SETUP,
  BodCategory,
  BodGridColumns,
  BodLayoutConfig,
  DEFAULT_BOD_LAYOUT,
  DEFAULT_SEED_BOARD_MEMBERS,
  bodLayoutSettingsKey,
  getBodImageStyle,
  normalizeBodLayout,
  parseBodCustomPatternInput,
  resolvePreviewImageUrl,
  splitBodIntoRows,
} from "./bodTypes";

const ADMIN_BOD_GRID_CLASSES: Record<BodGridColumns, string> = {
  2: "grid grid-cols-1 md:grid-cols-2 gap-6",
  3: "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6",
  4: "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5",
  5: "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4",
};

const ADMIN_BOD_CUSTOM_ROW_CLASSES: Record<number, string> = {
  1: "grid grid-cols-1 gap-6 max-w-md mx-auto",
  2: "grid grid-cols-1 md:grid-cols-2 gap-6",
  3: "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6",
  4: "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5",
  5: "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4",
  6: "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4",
};

const BOD_PATTERN_OPTIONS: { cols: BodGridColumns; label: string }[] = [
  { cols: 2, label: "2×" },
  { cols: 3, label: "3×" },
  { cols: 4, label: "4×" },
  { cols: 5, label: "5×" },
];

export default function ManageBodPage() {
  const [members, setMembers] = useState<AdminBoardMember[]>([]);
  const [activeCategory, setActiveCategory] = useState<BodCategory>("director");
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [tableMissing, setTableMissing] = useState(false);
  const [focusColumnMissing, setFocusColumnMissing] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);
  const [copiedFocusSql, setCopiedFocusSql] = useState(false);
  const [isSeeding, setIsSeeding] = useState(false);

  const [layouts, setLayouts] = useState<Record<BodCategory, BodLayoutConfig>>(DEFAULT_BOD_LAYOUT);
  const [customInput, setCustomInput] = useState("4, 5");
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [isSavingLayout, setIsSavingLayout] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "hidden">("all");

  // Move / Drag-and-drop reorder states
  const [isMoveMode, setIsMoveMode] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [isSavingOrder, setIsSavingOrder] = useState(false);
  const categoryMembersRef = useRef<AdminBoardMember[]>([]);

  // Modal states
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<AdminBoardMember | null>(null);
  const [deletingMember, setDeletingMember] = useState<AdminBoardMember | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const frontendUrl = (process.env.NEXT_PUBLIC_FRONTEND_URL || "http://localhost:3000").replace(/\/$/, "");

  const showToast = useCallback((type: "success" | "error", message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4000);
  }, []);

  const fetchLayoutSettings = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from("site_settings")
        .select("key, value")
        .in("key", ["bod_layout", "reps_layout"]);

      if (error || !data) return;

      const nextLayouts: Record<BodCategory, BodLayoutConfig> = { ...DEFAULT_BOD_LAYOUT };
      for (const row of data) {
        if (row.key === "bod_layout") {
          nextLayouts.director = normalizeBodLayout(row.value, "director");
        } else if (row.key === "reps_layout") {
          nextLayouts.representative = normalizeBodLayout(row.value, "representative");
        }
      }
      setLayouts(nextLayouts);
    } catch {
      // Keep defaults
    }
  }, []);

  const fetchMembers = useCallback(
    async (isManual = false) => {
      if (isManual) setIsRefreshing(true);
      try {
        const [{ data, error }] = await Promise.all([
          supabase
            .from("board_members")
            .select("*")
            .order("display_order", { ascending: true })
            .order("created_at", { ascending: true }),
          fetchLayoutSettings(),
        ]);

        if (error) {
          if (
            error.message.includes("does not exist") ||
            error.code === "42P01" ||
            error.message.includes("schema cache")
          ) {
            setTableMissing(true);
            setMembers(
              DEFAULT_SEED_BOARD_MEMBERS.map((m, idx) => ({
                ...m,
                id: `preview-${idx + 1}`,
              }))
            );
          } else {
            showToast("error", `Failed to load members: ${error.message}`);
          }
        } else if (data) {
          setTableMissing(false);
          const rows = data as AdminBoardMember[];
          setMembers(rows);
          if (rows.length > 0 && !("image_focus" in rows[0])) {
            setFocusColumnMissing(true);
          } else {
            setFocusColumnMissing(false);
          }
        }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Failed to connect to database.";
        showToast("error", message);
      } finally {
        setLoading(false);
        setIsRefreshing(false);
      }
    },
    [fetchLayoutSettings, showToast]
  );

  useEffect(() => {
    let active = true;
    const init = async () => {
      if (active) {
        await fetchMembers();
      }
    };
    void init();

    const channel = supabase
      .channel("admin-bod-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "board_members" },
        () => {
          void fetchMembers();
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "site_settings" },
        () => {
          void fetchLayoutSettings();
        }
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [fetchLayoutSettings, fetchMembers]);

  const currentLayout = layouts[activeCategory];

  const categoryMembers = useMemo(
    () =>
      members
        .filter((m) => m.category === activeCategory)
        .sort((a, b) => (a.display_order || 0) - (b.display_order || 0)),
    [members, activeCategory]
  );

  useEffect(() => {
    categoryMembersRef.current = categoryMembers;
  }, [categoryMembers]);

  const handleSwitchCategory = (cat: BodCategory) => {
    setActiveCategory(cat);
    setIsMoveMode(false);
    setDraggedId(null);
    setSearchQuery("");
    setStatusFilter("all");
    const targetLayout = layouts[cat];
    setCustomInput(targetLayout.customRows.join(", "));
    setShowCustomInput(targetLayout.mode === "custom");
  };

  const handleCopySql = () => {
    navigator.clipboard.writeText(BOD_SQL_SETUP);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 3000);
  };

  const handleCopyFocusSql = () => {
    navigator.clipboard.writeText(BOD_IMAGE_FOCUS_SQL);
    setCopiedFocusSql(true);
    setTimeout(() => setCopiedFocusSql(false), 3000);
  };

  const handleSeedDefaults = async () => {
    if (tableMissing) {
      showToast("error", "Please run bod_setup.sql in Supabase SQL Editor first.");
      return;
    }
    setIsSeeding(true);
    try {
      const { error } = await supabase
        .from("board_members")
        .insert(DEFAULT_SEED_BOARD_MEMBERS);
      if (error) throw error;
      showToast("success", "Imported all 9 Directors & 5 Global Representatives!");
      await fetchMembers();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to import default members.";
      showToast("error", message);
    } finally {
      setIsSeeding(false);
    }
  };

  const handleOpenCreate = () => {
    if (tableMissing) {
      showToast("error", "Run bod_setup.sql in Supabase first to enable adding members.");
      return;
    }
    setEditingMember(null);
    setIsEditorOpen(true);
  };

  const handleOpenEdit = (member: AdminBoardMember) => {
    if (tableMissing) {
      showToast("error", "Run bod_setup.sql in Supabase first to enable editing members.");
      return;
    }
    setEditingMember(member);
    setIsEditorOpen(true);
  };

  const handleSaveMember = async (payload: BodFormPayload) => {
    if (editingMember) {
      const { error } = await supabase
        .from("board_members")
        .update({
          ...payload,
          updated_at: new Date().toISOString(),
        })
        .eq("id", editingMember.id);

      if (error) {
        if (error.message.includes("image_focus")) {
          setFocusColumnMissing(true);
          const { image_focus: _ignored, ...withoutFocus } = payload;
          void _ignored;
          const fallbackRes = await supabase
            .from("board_members")
            .update({
              ...withoutFocus,
              updated_at: new Date().toISOString(),
            })
            .eq("id", editingMember.id);
          if (fallbackRes.error) throw new Error(fallbackRes.error.message);
          showToast(
            "error",
            "Saved member details, but run the Image Framing SQL banner above to save headroom/zoom adjustments."
          );
        } else {
          throw new Error(error.message);
        }
      } else {
        showToast("success", `"${payload.name}" updated and synced to the website.`);
      }
    } else {
      const targetOrder =
        members
          .filter((m) => m.category === payload.category)
          .reduce((max, m) => Math.max(max, m.display_order || 0), 0) + 1;

      const { error } = await supabase.from("board_members").insert([
        {
          ...payload,
          display_order: targetOrder,
        },
      ]);

      if (error) {
        if (error.message.includes("image_focus")) {
          setFocusColumnMissing(true);
          const { image_focus: _ignored, ...withoutFocus } = payload;
          void _ignored;
          const fallbackRes = await supabase.from("board_members").insert([
            {
              ...withoutFocus,
              display_order: targetOrder,
            },
          ]);
          if (fallbackRes.error) throw new Error(fallbackRes.error.message);
          showToast(
            "error",
            "Added member, but run the Image Framing SQL banner above to save headroom/zoom adjustments."
          );
        } else {
          throw new Error(error.message);
        }
      } else {
        showToast("success", `"${payload.name}" added and published!`);
      }
      setActiveCategory(payload.category);
    }

    setIsEditorOpen(false);
    setEditingMember(null);
    await fetchMembers();
  };

  const handleToggleActive = async (member: AdminBoardMember) => {
    if (tableMissing) return;
    const nextState = !member.is_active;

    setMembers((prev) =>
      prev.map((item) => (item.id === member.id ? { ...item, is_active: nextState } : item))
    );

    const { error } = await supabase
      .from("board_members")
      .update({ is_active: nextState, updated_at: new Date().toISOString() })
      .eq("id", member.id);

    if (error) {
      showToast("error", `Failed to update status: ${error.message}`);
      await fetchMembers();
    } else {
      showToast(
        "success",
        nextState
          ? `"${member.name}" is now visible on the website.`
          : `"${member.name}" is now hidden from the website.`
      );
    }
  };

  const handleToggleMoveMode = () => {
    if (tableMissing) {
      showToast("error", "Run bod_setup.sql in Supabase first to reorder members.");
      return;
    }
    if (!isMoveMode) {
      setSearchQuery("");
      setStatusFilter("all");
      setIsMoveMode(true);
    } else {
      setIsMoveMode(false);
      setDraggedId(null);
    }
  };

  const handleDragStart = (e: React.DragEvent<HTMLDivElement>, id: string) => {
    if (!isMoveMode || tableMissing) return;
    setDraggedId(id);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", id);
  };

  const handleDragEnterCard = (targetId: string) => {
    if (!isMoveMode || !draggedId || draggedId === targetId) return;

    const currentCat = [...categoryMembersRef.current];
    const fromIndex = currentCat.findIndex((m) => m.id === draggedId);
    const toIndex = currentCat.findIndex((m) => m.id === targetId);
    if (fromIndex === -1 || toIndex === -1 || fromIndex === toIndex) return;

    const [moved] = currentCat.splice(fromIndex, 1);
    currentCat.splice(toIndex, 0, moved);
    const reindexed = currentCat.map((item, idx) => ({ ...item, display_order: idx + 1 }));
    categoryMembersRef.current = reindexed;

    setMembers((prev) => [
      ...prev.filter((m) => m.category !== activeCategory),
      ...reindexed,
    ]);
  };

  const persistCurrentOrder = async (orderedMembers: AdminBoardMember[]) => {
    if (tableMissing) return;
    setIsSavingOrder(true);
    try {
      const now = new Date().toISOString();
      const results = await Promise.all(
        orderedMembers.map((member, idx) =>
          supabase
            .from("board_members")
            .update({ display_order: idx + 1, updated_at: now })
            .eq("id", member.id)
        )
      );
      const failed = results.find((r) => r.error);
      if (failed?.error) throw new Error(failed.error.message);
      showToast("success", "Display order saved and synced to the website!");
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to save new order.";
      showToast("error", message);
      await fetchMembers();
    } finally {
      setIsSavingOrder(false);
    }
  };

  const handleDragEnd = () => {
    if (!isMoveMode || !draggedId) return;
    setDraggedId(null);
    void persistCurrentOrder(categoryMembersRef.current);
  };

  const saveLayoutToDatabase = async (nextLayout: BodLayoutConfig, successMessage: string) => {
    setLayouts((prev) => ({ ...prev, [activeCategory]: nextLayout }));

    if (tableMissing) {
      showToast("success", "Preview updated. Run bod_setup.sql in Supabase to sync to the website.");
      return;
    }

    setIsSavingLayout(true);
    try {
      const { error } = await supabase.from("site_settings").upsert(
        {
          key: bodLayoutSettingsKey(activeCategory),
          value: nextLayout,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "key" }
      );

      if (error) throw error;
      showToast("success", successMessage);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to save grid pattern.";
      showToast("error", message);
    } finally {
      setIsSavingLayout(false);
    }
  };

  const handleChangeGridPattern = async (cols: BodGridColumns) => {
    setShowCustomInput(false);
    await saveLayoutToDatabase(
      { ...currentLayout, mode: "uniform", columns: cols },
      `Layout changed to ${cols} cards per row on Admin & Website!`
    );
  };

  const handleSelectCustomMode = () => {
    setShowCustomInput(true);
    if (currentLayout.mode !== "custom") {
      setCustomInput(currentLayout.customRows.join(", "));
    }
  };

  const handleApplyCustomPattern = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const parsed = parseBodCustomPatternInput(customInput);
    if (parsed.length === 0) {
      showToast("error", "Enter row counts between 1 and 6, e.g. 4, 5");
      return;
    }
    const formatted = parsed.join(", ");
    setCustomInput(formatted);
    await saveLayoutToDatabase(
      { ...currentLayout, mode: "custom", customRows: parsed },
      `Custom row pattern (${formatted}) applied to Admin & Website!`
    );
  };

  const handleConfirmDelete = async () => {
    if (!deletingMember || tableMissing) return;
    setIsDeleting(true);
    try {
      const { error } = await supabase
        .from("board_members")
        .delete()
        .eq("id", deletingMember.id);

      if (error) throw error;
      showToast("success", `"${deletingMember.name}" deleted.`);
      setDeletingMember(null);
      await fetchMembers();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to delete member.";
      showToast("error", message);
    } finally {
      setIsDeleting(false);
    }
  };

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return categoryMembers.filter((m) => {
      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "active" && m.is_active) ||
        (statusFilter === "hidden" && !m.is_active);
      const matchesSearch =
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.title.toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [categoryMembers, searchQuery, statusFilter]);

  const directorsCount = members.filter((m) => m.category === "director").length;
  const repsCount = members.filter((m) => m.category === "representative").length;
  const activeCount = categoryMembers.filter((m) => m.is_active).length;
  const hiddenCount = categoryMembers.length - activeCount;

  const renderMemberCard = (member: AdminBoardMember) => {
    const fullIndex = categoryMembers.findIndex((m) => m.id === member.id);
    const photoUrl = member.image ? resolvePreviewImageUrl(member.image) : "";
    const isBeingDragged = draggedId === member.id;

    return (
      <div
        key={member.id}
        draggable={isMoveMode && !tableMissing}
        onDragStart={(e) => handleDragStart(e, member.id)}
        onDragEnter={() => handleDragEnterCard(member.id)}
        onDragOver={(e) => {
          if (isMoveMode) e.preventDefault();
        }}
        onDrop={(e) => {
          if (isMoveMode) e.preventDefault();
        }}
        onDragEnd={handleDragEnd}
        className={`bg-[#111827] border rounded-2xl overflow-hidden flex flex-col transition-all select-none ${
          isMoveMode
            ? isBeingDragged
              ? "border-[#d4af37] ring-2 ring-[#d4af37]/50 opacity-50 scale-[0.98] cursor-grabbing"
              : "border-[#d4af37]/40 hover:border-[#d4af37] hover:shadow-[0_0_25px_-5px_rgba(212,175,55,0.25)] cursor-grab"
            : member.is_active
            ? "border-white/10 hover:border-emerald-500/40"
            : "border-white/5 opacity-75"
        }`}
      >
        {/* Portrait */}
        <div className="relative h-56 bg-[#0a0f1a] overflow-hidden">
          {photoUrl ? (
            <img
              src={photoUrl}
              alt={member.name}
              draggable={false}
              style={getBodImageStyle(member.image_focus)}
              className="w-full h-full object-cover pointer-events-none"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = "none";
              }}
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-slate-600">
              <User className="w-10 h-10 mb-1" />
              <span className="text-xs">No photo</span>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#111827] via-transparent to-black/40" />

          {/* Order & Status badges */}
          <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/75 backdrop-blur-md border border-white/10 text-xs font-bold text-[#d4af37]">
              {isMoveMode && <GripVertical className="w-3.5 h-3.5" />}
              #{fullIndex + 1}
            </span>

            {isMoveMode ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#d4af37] text-black text-[11px] font-bold shadow">
                <Move className="w-3 h-3" />
                Drag to Move
              </span>
            ) : (
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold backdrop-blur-md border ${
                  member.is_active
                    ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/30"
                    : "bg-slate-800/80 text-slate-300 border-white/10"
                }`}
              >
                {member.is_active ? "Published" : "Hidden"}
              </span>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="p-4 flex-1 flex flex-col space-y-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
              {member.title}
            </p>
            <h3 className="text-base font-bold text-white mt-0.5 leading-snug">
              {member.name}
            </h3>
          </div>

          {member.role && (
            <p className="text-xs font-medium text-slate-300 line-clamp-2">
              {member.role}
            </p>
          )}

          {member.description && (
            <p className="text-xs text-slate-400 leading-relaxed line-clamp-3">
              {member.description}
            </p>
          )}

          {/* Action Bar */}
          {!isMoveMode && (
            <div className="mt-auto pt-3 border-t border-white/5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleToggleMoveMode}
                  disabled={tableMissing || categoryMembers.length < 2}
                  title="Enter Move Mode to drag cards freely"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 text-xs font-medium disabled:opacity-30 transition"
                >
                  <Move className="w-3.5 h-3.5 text-[#d4af37]" />
                  <span>Move</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleActive(member)}
                  disabled={tableMissing}
                  title={member.is_active ? "Hide from website" : "Publish to website"}
                  className="p-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 disabled:opacity-30 transition"
                >
                  {member.is_active ? (
                    <EyeOff className="w-4 h-4 text-amber-300" />
                  ) : (
                    <Eye className="w-4 h-4 text-emerald-400" />
                  )}
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setDeletingMember(member)}
                  disabled={tableMissing}
                  title="Delete Member"
                  className="p-1.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 disabled:opacity-30 transition"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenEdit(member)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#d4af37] hover:bg-[#c49f28] text-black text-xs font-bold transition"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl border shadow-2xl text-sm font-medium transition-all ${
            toast.type === "success"
              ? "bg-emerald-950/95 border-emerald-500/40 text-emerald-200"
              : "bg-red-950/95 border-red-500/40 text-red-200"
          }`}
        >
          {toast.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white tracking-tight">
            Manage BOD &amp; Global Representatives
          </h1>
          <p className="text-slate-400 mt-1 text-sm">
            Switch tabs below to add, edit, reorder (drag &amp; drop), hide/publish, upload CDN photos, and customize grid patterns for both sections.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href={`${frontendUrl}/#board-of-directors`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-sm font-medium border border-white/5 transition"
          >
            <ExternalLink className="w-4 h-4 text-[#d4af37]" />
            <span>View Live Section</span>
          </a>

          <button
            onClick={() => fetchMembers(true)}
            disabled={isRefreshing}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-sm font-medium border border-white/5 transition"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>

          <button
            onClick={handleToggleMoveMode}
            disabled={tableMissing || categoryMembers.length < 2}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border transition disabled:opacity-40 ${
              isMoveMode
                ? "bg-emerald-500 hover:bg-emerald-400 text-black border-emerald-400 shadow-lg shadow-emerald-500/20"
                : "bg-white/5 hover:bg-white/10 text-slate-200 border-white/10"
            }`}
          >
            {isMoveMode ? <Check className="w-4 h-4" /> : <Move className="w-4 h-4 text-[#d4af37]" />}
            <span>{isMoveMode ? "Done Moving" : "Move Cards"}</span>
          </button>

          <button
            onClick={handleOpenCreate}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#d4af37] hover:bg-[#c49f28] text-black font-bold text-sm transition shadow-lg shadow-[#d4af37]/20"
          >
            <Plus className="w-4 h-4" />
            <span>Add Member</span>
          </button>
        </div>
      </div>

      {/* SQL Setup Banner */}
      {tableMissing && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-5 text-amber-200 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-6 h-6 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h4 className="font-semibold text-amber-300 text-sm">
                One-Time Supabase Setup Required
              </h4>
              <p className="text-xs text-amber-200/80 mt-0.5 leading-relaxed">
                The <code className="bg-black/30 px-1.5 py-0.5 rounded text-amber-300">board_members</code> table and{" "}
                <code className="bg-black/30 px-1.5 py-0.5 rounded text-amber-300">bod-images</code> CDN storage bucket are not created yet. Copy the SQL script (or open{" "}
                <code className="bg-black/30 px-1.5 py-0.5 rounded text-amber-300">bod_setup.sql</code>) and run it once in your Supabase SQL Editor, then click Refresh.
              </p>
            </div>
          </div>
          <button
            onClick={handleCopySql}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-xs font-semibold shrink-0 transition"
          >
            {copiedSql ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            <span>{copiedSql ? "Copied SQL!" : "Copy SQL Setup Script"}</span>
          </button>
        </div>
      )}

      {/* Image Framing Column SQL Banner (only if board_members existed before image_focus was added) */}
      {!tableMissing && focusColumnMissing && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 text-amber-200 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h4 className="font-semibold text-amber-300 text-sm">
                One-Time SQL Update for Portrait Framing / Headroom Controls
              </h4>
              <p className="text-xs text-amber-200/80 mt-0.5">
                Run this 1-line SQL once in your Supabase SQL Editor to save custom portrait headroom, position, and zoom adjustments.
              </p>
            </div>
          </div>
          <button
            onClick={handleCopyFocusSql}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-xs font-semibold shrink-0 transition"
          >
            {copiedFocusSql ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            <span>{copiedFocusSql ? "Copied SQL!" : "Copy Image Framing SQL"}</span>
          </button>
        </div>
      )}

      {/* Section Tabs + Stats */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1.5 bg-[#111827] p-1.5 rounded-2xl border border-white/10 w-fit">
          <button
            type="button"
            onClick={() => handleSwitchCategory("director")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition ${
              activeCategory === "director"
                ? "bg-[#d4af37] text-black shadow"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Board of Directors</span>
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                activeCategory === "director"
                  ? "bg-black/20 text-black"
                  : "bg-white/10 text-slate-300"
              }`}
            >
              {directorsCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleSwitchCategory("representative")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition ${
              activeCategory === "representative"
                ? "bg-[#d4af37] text-black shadow"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <Globe className="w-4 h-4" />
            <span>Global Representatives</span>
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                activeCategory === "representative"
                  ? "bg-black/20 text-black"
                  : "bg-white/10 text-slate-300"
              }`}
            >
              {repsCount}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="px-3.5 py-2 rounded-xl bg-[#111827] border border-white/5 text-slate-300">
            Total in Section: <strong className="text-white">{categoryMembers.length}</strong>
          </span>
          <span className="px-3.5 py-2 rounded-xl bg-[#111827] border border-emerald-500/20 text-emerald-300">
            Published: <strong>{activeCount}</strong>
          </span>
          <span className="px-3.5 py-2 rounded-xl bg-[#111827] border border-white/5 text-slate-400">
            Hidden: <strong className="text-slate-200">{hiddenCount}</strong>
          </span>
        </div>
      </div>

      {/* Move Mode Banner */}
      {isMoveMode && (
        <div className="bg-[#d4af37]/10 border border-[#d4af37]/40 rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-[#d4af37]/20 text-[#d4af37] shrink-0">
              <Move className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">
                Move Mode Active — Drag any card freely across rows or columns
              </p>
              <p className="text-xs text-slate-300 mt-0.5">
                Drop a card into its new position and the order updates live on the website automatically.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {isSavingOrder && (
              <span className="inline-flex items-center gap-1.5 text-xs text-[#d4af37] font-medium">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Saving order...
              </span>
            )}
            <button
              type="button"
              onClick={handleToggleMoveMode}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#d4af37] hover:bg-[#c49f28] text-black text-xs font-bold transition"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Done Moving</span>
            </button>
          </div>
        </div>
      )}

      {/* Search, Filter & Pattern Bar */}
      <div className="bg-[#111827] border border-white/5 rounded-2xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
          {!isMoveMode ? (
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name, title, role, or bio..."
                className="w-full pl-10 pr-4 py-2 rounded-xl bg-[#0a0f1a] border border-white/10 text-white text-sm placeholder-slate-500 focus:border-[#d4af37] focus:outline-none"
              />
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs text-slate-300 px-1">
              <LayoutGrid className="w-4 h-4 text-[#d4af37]" />
              <span>Choose a grid pattern or custom rows to preview &amp; align cards row-wise and column-wise:</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 justify-between lg:justify-end">
            {/* Pattern Selector */}
            <div className="flex flex-wrap items-center gap-1.5 bg-[#0a0f1a] p-1 rounded-xl border border-white/10">
              <span className="inline-flex items-center gap-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <LayoutGrid className="w-3.5 h-3.5 text-[#d4af37]" />
                Pattern
              </span>
              {BOD_PATTERN_OPTIONS.map((opt) => {
                const isSelected =
                  currentLayout.mode === "uniform" &&
                  currentLayout.columns === opt.cols &&
                  !showCustomInput;
                return (
                  <button
                    key={opt.cols}
                    type="button"
                    disabled={isSavingLayout}
                    onClick={() => handleChangeGridPattern(opt.cols)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                      isSelected
                        ? "bg-[#d4af37] text-black shadow"
                        : "text-slate-400 hover:text-white hover:bg-white/5"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
              <button
                type="button"
                disabled={isSavingLayout}
                onClick={handleSelectCustomMode}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  currentLayout.mode === "custom" || showCustomInput
                    ? "bg-[#d4af37] text-black shadow"
                    : "text-slate-400 hover:text-white hover:bg-white/5"
                }`}
              >
                Custom
              </button>
            </div>

            {!isMoveMode && (
              <div className="flex items-center gap-1.5 bg-[#0a0f1a] p-1 rounded-xl border border-white/5">
                {(["all", "active", "hidden"] as const).map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setStatusFilter(tab)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold capitalize transition ${
                      statusFilter === tab
                        ? "bg-[#d4af37] text-black"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    {tab === "all" ? "All" : tab === "active" ? "Published" : "Hidden"}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Custom Row Pattern Input */}
        {(showCustomInput || currentLayout.mode === "custom") && (
          <form
            onSubmit={handleApplyCustomPattern}
            className="pt-3 border-t border-white/5 flex flex-col md:flex-row md:items-center justify-between gap-3"
          >
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <label className="text-xs font-semibold text-[#d4af37] whitespace-nowrap">
                Cards per row:
              </label>
              <input
                type="text"
                value={customInput}
                onChange={(e) => setCustomInput(e.target.value)}
                placeholder="e.g. 4, 5"
                className="w-44 px-3 py-1.5 rounded-xl bg-[#0a0f1a] border border-white/15 text-white text-sm font-medium placeholder-slate-500 focus:border-[#d4af37] focus:outline-none"
              />
              <button
                type="submit"
                disabled={isSavingLayout}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#d4af37] hover:bg-[#c49f28] text-black text-xs font-bold transition disabled:opacity-50"
              >
                {isSavingLayout ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5" />
                )}
                <span>Apply Pattern</span>
              </button>
              <span className="text-[11px] text-slate-400">
                Type numbers (1–6) separated by commas, e.g. <code className="text-slate-200">4, 5</code> or <code className="text-slate-200">3, 3, 3</code>
              </span>
            </div>

            {currentLayout.mode === "custom" && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                {currentLayout.customRows.map((cnt, i) => (
                  <span
                    key={i}
                    className="px-2.5 py-1 rounded-lg bg-[#d4af37]/10 border border-[#d4af37]/25 text-[#d4af37] font-semibold"
                  >
                    Row {i + 1}: {cnt}
                  </span>
                ))}
              </div>
            )}
          </form>
        )}
      </div>

      {/* Members Grid */}
      {loading ? (
        <div className="bg-[#111827] border border-white/5 rounded-2xl p-16 text-center text-slate-400 flex flex-col items-center gap-3">
          <Loader2 className="w-7 h-7 text-[#d4af37] animate-spin" />
          <span className="text-sm">Loading members...</span>
        </div>
      ) : !tableMissing && members.length === 0 ? (
        <div className="bg-[#111827] border border-white/5 rounded-2xl p-12 text-center space-y-4">
          <Users className="w-10 h-10 text-[#d4af37] mx-auto" />
          <div>
            <h3 className="text-lg font-bold text-white">No Members in Database Yet</h3>
            <p className="text-sm text-slate-400 mt-1 max-w-md mx-auto">
              Import the existing 9 Board of Directors and 5 Global Representatives in one click, or add a new member.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              onClick={handleSeedDefaults}
              disabled={isSeeding}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-semibold transition disabled:opacity-50"
            >
              {isSeeding ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <DownloadCloud className="w-4 h-4 text-[#d4af37]" />
              )}
              <span>{isSeeding ? "Importing..." : "Import Default Members"}</span>
            </button>
            <button
              onClick={handleOpenCreate}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#d4af37] hover:bg-[#c49f28] text-black text-sm font-bold transition"
            >
              <Plus className="w-4 h-4" />
              <span>Add Member</span>
            </button>
          </div>
        </div>
      ) : filteredMembers.length === 0 ? (
        <div className="bg-[#111827] border border-white/5 rounded-2xl p-12 text-center text-slate-400 text-sm">
          No members match your current search or filter.
        </div>
      ) : currentLayout.mode === "custom" ? (
        <div className="space-y-6">
          {splitBodIntoRows(filteredMembers, currentLayout.customRows).map((row, rowIdx) => (
            <div key={`bod-row-${rowIdx}`} className="space-y-2.5">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-1">
                <span className="text-[#d4af37]">Row {rowIdx + 1}</span>
                <span>·</span>
                <span>
                  {row.items.length} of {row.targetCols} cards
                </span>
              </div>
              <div
                className={
                  ADMIN_BOD_CUSTOM_ROW_CLASSES[row.targetCols] || ADMIN_BOD_CUSTOM_ROW_CLASSES[5]
                }
              >
                {row.items.map((member) => renderMemberCard(member))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className={ADMIN_BOD_GRID_CLASSES[currentLayout.columns]}>
          {filteredMembers.map((member) => renderMemberCard(member))}
        </div>
      )}

      {/* Add / Edit Modal */}
      {isEditorOpen && (
        <BodEditorModal
          key={editingMember?.id || `new-${activeCategory}`}
          isOpen={isEditorOpen}
          defaultCategory={activeCategory}
          editingMember={editingMember}
          onClose={() => {
            setIsEditorOpen(false);
            setEditingMember(null);
          }}
          onSave={handleSaveMember}
        />
      )}

      {/* Delete Confirmation Modal */}
      {deletingMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="w-full max-w-md bg-[#111827] border border-white/10 rounded-2xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-red-500/10 text-red-400 border border-red-500/20">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">Remove Member?</h3>
                  <p className="text-xs text-slate-400">
                    This permanently deletes them from the website.
                  </p>
                </div>
              </div>
              <button
                onClick={() => !isDeleting && setDeletingMember(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-slate-300">
              Are you sure you want to delete{" "}
              <span className="font-semibold text-white">&ldquo;{deletingMember.name}&rdquo;</span>? If you only want to hide them temporarily, use the{" "}
              <span className="text-amber-300 font-medium">Hide</span> button instead.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeletingMember(null)}
                className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-sm font-medium transition"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-bold transition disabled:opacity-50"
              >
                {isDeleting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isDeleting ? "Deleting..." : "Yes, Delete"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
