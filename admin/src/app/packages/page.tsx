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
  Clock,
  Image as ImageIcon,
  Compass,
  ExternalLink,
  DownloadCloud,
  Map,
  Loader2,
  X,
  Move,
  GripVertical,
  Check,
  LayoutGrid,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import PackageEditorModal, { PackageFormPayload } from "./PackageEditorModal";
import {
  AdminPackage,
  DEFAULT_PACKAGES_LAYOUT,
  DEFAULT_SEED_PACKAGES,
  PACKAGES_SQL_SETUP,
  PackageGridColumns,
  PackagesLayoutConfig,
  SITE_SETTINGS_SQL_SETUP,
  normalizePackagesLayout,
  parseCustomPatternInput,
  resolvePreviewImageUrl,
  splitPackagesIntoRows,
} from "./packageTypes";

const ADMIN_GRID_CLASSES: Record<PackageGridColumns, string> = {
  2: "grid grid-cols-1 md:grid-cols-2 gap-6",
  3: "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6",
  4: "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5",
};

const ADMIN_CUSTOM_ROW_CLASSES: Record<number, string> = {
  1: "grid grid-cols-1 gap-6 max-w-xl mx-auto",
  2: "grid grid-cols-1 md:grid-cols-2 gap-6",
  3: "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6",
  4: "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5",
  5: "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4",
  6: "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4",
};

const PATTERN_OPTIONS: { cols: PackageGridColumns; label: string; sub: string }[] = [
  { cols: 2, label: "2 Columns", sub: "2 per row" },
  { cols: 3, label: "3 Columns", sub: "3×N (Default)" },
  { cols: 4, label: "4 Columns", sub: "4×N Grid" },
];

export default function PackagesPage() {
  const [packages, setPackages] = useState<AdminPackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [tableMissing, setTableMissing] = useState(false);
  const [settingsTableMissing, setSettingsTableMissing] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);
  const [copiedLayoutSql, setCopiedLayoutSql] = useState(false);
  const [isSeeding, setIsSeeding] = useState(false);

  const [layoutConfig, setLayoutConfig] = useState<PackagesLayoutConfig>(DEFAULT_PACKAGES_LAYOUT);
  const [customInput, setCustomInput] = useState("4, 3, 3");
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [isSavingLayout, setIsSavingLayout] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "hidden">("all");

  // Move / Drag-and-drop reorder states
  const [isMoveMode, setIsMoveMode] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [isSavingOrder, setIsSavingOrder] = useState(false);
  const packagesRef = useRef<AdminPackage[]>([]);

  // Modal states
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingPackage, setEditingPackage] = useState<AdminPackage | null>(null);
  const [deletingPackage, setDeletingPackage] = useState<AdminPackage | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Feedback toast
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
        .select("value")
        .eq("key", "packages_layout")
        .maybeSingle();

      if (error) {
        if (
          error.message.includes("does not exist") ||
          error.code === "42P01" ||
          error.message.includes("schema cache")
        ) {
          setSettingsTableMissing(true);
        }
        return;
      }

      setSettingsTableMissing(false);
      if (data?.value) {
        const normalized = normalizePackagesLayout(data.value);
        setLayoutConfig(normalized);
        setCustomInput(normalized.customRows.join(", "));
        setShowCustomInput(normalized.mode === "custom");
      }
    } catch {
      // Keep default layout if settings table not ready
    }
  }, []);

  const fetchPackages = useCallback(
    async (isManual = false) => {
      if (isManual) setIsRefreshing(true);
      try {
        const [{ data, error }] = await Promise.all([
          supabase
            .from("packages")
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
            setPackages(
              DEFAULT_SEED_PACKAGES.map((pkg, idx) => ({
                ...pkg,
                id: `preview-${idx + 1}`,
              }))
            );
          } else {
            showToast("error", `Failed to load packages: ${error.message}`);
          }
        } else if (data) {
          setTableMissing(false);
          setPackages(data as AdminPackage[]);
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
        await fetchPackages();
      }
    };
    void init();

    const channel = supabase
      .channel("admin-packages-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "packages" },
        () => {
          void fetchPackages();
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "site_settings", filter: "key=eq.packages_layout" },
        () => {
          void fetchLayoutSettings();
        }
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [fetchLayoutSettings, fetchPackages]);

  const handleCopySql = () => {
    navigator.clipboard.writeText(PACKAGES_SQL_SETUP);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 3000);
  };

  const handleCopyLayoutSql = () => {
    navigator.clipboard.writeText(SITE_SETTINGS_SQL_SETUP);
    setCopiedLayoutSql(true);
    setTimeout(() => setCopiedLayoutSql(false), 3000);
  };

  const saveLayoutToDatabase = async (nextLayout: PackagesLayoutConfig, successMessage: string) => {
    setLayoutConfig(nextLayout);

    if (tableMissing || settingsTableMissing) {
      showToast(
        "success",
        `Preview updated. Run the layout SQL in Supabase to sync it to the live website.`
      );
      return;
    }

    setIsSavingLayout(true);
    try {
      const { error } = await supabase.from("site_settings").upsert(
        {
          key: "packages_layout",
          value: nextLayout,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "key" }
      );

      if (error) {
        if (
          error.message.includes("does not exist") ||
          error.code === "42P01" ||
          error.message.includes("schema cache")
        ) {
          setSettingsTableMissing(true);
          showToast("error", "Run the Layout SQL snippet in Supabase to save the pattern to the website.");
          return;
        }
        throw error;
      }

      showToast("success", successMessage);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to save grid layout.";
      showToast("error", message);
    } finally {
      setIsSavingLayout(false);
    }
  };

  const handleChangeGridPattern = async (cols: PackageGridColumns) => {
    setShowCustomInput(false);
    const nextLayout: PackagesLayoutConfig = {
      ...layoutConfig,
      mode: "uniform",
      columns: cols,
    };
    await saveLayoutToDatabase(
      nextLayout,
      `Card pattern changed to ${cols} columns per row on Admin & Website!`
    );
  };

  const handleSelectCustomMode = () => {
    setShowCustomInput(true);
    if (layoutConfig.mode !== "custom") {
      setCustomInput(layoutConfig.customRows.join(", "));
    }
  };

  const handleApplyCustomPattern = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const parsed = parseCustomPatternInput(customInput);
    if (parsed.length === 0) {
      showToast("error", "Enter row counts between 1 and 6, e.g. 4, 3, 3");
      return;
    }

    const formatted = parsed.join(", ");
    setCustomInput(formatted);
    const nextLayout: PackagesLayoutConfig = {
      ...layoutConfig,
      mode: "custom",
      customRows: parsed,
    };
    await saveLayoutToDatabase(
      nextLayout,
      `Custom row pattern (${formatted}) applied to Admin & Website!`
    );
  };

  const handleSeedDefaults = async () => {
    if (tableMissing) {
      showToast("error", "Please run packages_setup.sql in Supabase SQL Editor first.");
      return;
    }
    setIsSeeding(true);
    try {
      const { error } = await supabase.from("packages").insert(DEFAULT_SEED_PACKAGES);
      if (error) throw error;
      showToast("success", "Imported all 10 Signature Packages!");
      await fetchPackages();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to import default packages.";
      showToast("error", message);
    } finally {
      setIsSeeding(false);
    }
  };

  const handleOpenCreate = () => {
    if (tableMissing) {
      showToast("error", "Run packages_setup.sql in Supabase first to enable adding packages.");
      return;
    }
    setEditingPackage(null);
    setIsEditorOpen(true);
  };

  const handleOpenEdit = (pkg: AdminPackage) => {
    if (tableMissing) {
      showToast("error", "Run packages_setup.sql in Supabase first to enable editing packages.");
      return;
    }
    setEditingPackage(pkg);
    setIsEditorOpen(true);
  };

  const handleSavePackage = async (payload: PackageFormPayload) => {
    if (editingPackage) {
      const { error } = await supabase
        .from("packages")
        .update({
          ...payload,
          updated_at: new Date().toISOString(),
        })
        .eq("id", editingPackage.id);

      if (error) throw new Error(error.message);
      showToast("success", `"${payload.title}" updated and synced to the website.`);
    } else {
      const maxOrder = packages.reduce((max, p) => Math.max(max, p.display_order || 0), 0);
      const { error } = await supabase.from("packages").insert([
        {
          ...payload,
          display_order: maxOrder + 1,
        },
      ]);

      if (error) throw new Error(error.message);
      showToast("success", `"${payload.title}" created and published!`);
    }

    setIsEditorOpen(false);
    setEditingPackage(null);
    await fetchPackages();
  };

  const handleToggleActive = async (pkg: AdminPackage) => {
    if (tableMissing) return;
    const nextState = !pkg.is_active;

    setPackages((prev) =>
      prev.map((item) => (item.id === pkg.id ? { ...item, is_active: nextState } : item))
    );

    const { error } = await supabase
      .from("packages")
      .update({ is_active: nextState, updated_at: new Date().toISOString() })
      .eq("id", pkg.id);

    if (error) {
      showToast("error", `Failed to update status: ${error.message}`);
      await fetchPackages();
    } else {
      showToast(
        "success",
        nextState
          ? `"${pkg.title}" is now visible on the website.`
          : `"${pkg.title}" is now hidden from the website.`
      );
    }
  };

  useEffect(() => {
    packagesRef.current = packages;
  }, [packages]);

  const handleToggleMoveMode = () => {
    if (tableMissing) {
      showToast("error", "Run packages_setup.sql in Supabase first to reorder packages.");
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
    setPackages((prev) => {
      const fromIndex = prev.findIndex((p) => p.id === draggedId);
      const toIndex = prev.findIndex((p) => p.id === targetId);
      if (fromIndex === -1 || toIndex === -1 || fromIndex === toIndex) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      const reindexed = next.map((item, idx) => ({ ...item, display_order: idx + 1 }));
      packagesRef.current = reindexed;
      return reindexed;
    });
  };

  const persistCurrentOrder = async (orderedPackages: AdminPackage[]) => {
    if (tableMissing) return;
    setIsSavingOrder(true);
    try {
      const now = new Date().toISOString();
      const results = await Promise.all(
        orderedPackages.map((pkg, idx) =>
          supabase
            .from("packages")
            .update({ display_order: idx + 1, updated_at: now })
            .eq("id", pkg.id)
        )
      );
      const failed = results.find((r) => r.error);
      if (failed?.error) {
        throw new Error(failed.error.message);
      }
      showToast("success", "Package order saved and synced to the website!");
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to save new order.";
      showToast("error", message);
      await fetchPackages();
    } finally {
      setIsSavingOrder(false);
    }
  };

  const handleDragEnd = () => {
    if (!isMoveMode || !draggedId) return;
    setDraggedId(null);
    void persistCurrentOrder(packagesRef.current);
  };

  const handleConfirmDelete = async () => {
    if (!deletingPackage || tableMissing) return;
    setIsDeleting(true);
    try {
      const { error } = await supabase
        .from("packages")
        .delete()
        .eq("id", deletingPackage.id);

      if (error) throw error;
      showToast("success", `"${deletingPackage.title}" deleted.`);
      setDeletingPackage(null);
      await fetchPackages();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to delete package.";
      showToast("error", message);
    } finally {
      setIsDeleting(false);
    }
  };

  const filteredPackages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return packages.filter((pkg) => {
      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "active" && pkg.is_active) ||
        (statusFilter === "hidden" && !pkg.is_active);
      const matchesSearch =
        !q ||
        pkg.title.toLowerCase().includes(q) ||
        pkg.duration.toLowerCase().includes(q) ||
        pkg.description.toLowerCase().includes(q) ||
        (pkg.ideal_for || "").toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [packages, searchQuery, statusFilter]);

  const activeCount = packages.filter((p) => p.is_active).length;
  const hiddenCount = packages.length - activeCount;
  const totalPhotos = packages.reduce((sum, p) => sum + (p.images?.length || 0), 0);

  const renderPackageCard = (pkg: AdminPackage) => {
    const fullIndex = packages.findIndex((p) => p.id === pkg.id);
    const coverImg = pkg.images?.[0] ? resolvePreviewImageUrl(pkg.images[0]) : "";
    const isBeingDragged = draggedId === pkg.id;

    return (
      <div
        key={pkg.id}
        draggable={isMoveMode && !tableMissing}
        onDragStart={(e) => handleDragStart(e, pkg.id)}
        onDragEnter={() => handleDragEnterCard(pkg.id)}
        onDragOver={(e) => {
          if (isMoveMode) e.preventDefault();
        }}
        onDrop={(e) => {
          if (isMoveMode) {
            e.preventDefault();
          }
        }}
        onDragEnd={handleDragEnd}
        className={`bg-[#111827] border rounded-2xl overflow-hidden flex flex-col transition-all select-none ${
          isMoveMode
            ? isBeingDragged
              ? "border-[#d4af37] ring-2 ring-[#d4af37]/50 opacity-50 scale-[0.98] cursor-grabbing"
              : "border-[#d4af37]/40 hover:border-[#d4af37] hover:shadow-[0_0_25px_-5px_rgba(212,175,55,0.25)] cursor-grab"
            : pkg.is_active
            ? "border-white/10 hover:border-[#d4af37]/40"
            : "border-white/5 opacity-75"
        }`}
      >
        {/* Cover Photo */}
        <div className="relative h-48 bg-[#0a0f1a] overflow-hidden">
          {coverImg ? (
            <img
              src={coverImg}
              alt={pkg.title}
              draggable={false}
              className="w-full h-full object-cover pointer-events-none"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = "none";
              }}
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-slate-600">
              <ImageIcon className="w-8 h-8 mb-1" />
              <span className="text-xs">No cover photo</span>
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
                  pkg.is_active
                    ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/30"
                    : "bg-slate-800/80 text-slate-300 border-white/10"
                }`}
              >
                {pkg.is_active ? "Published" : "Hidden"}
              </span>
            )}
          </div>

          {/* Photo count */}
          <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-black/70 backdrop-blur-md text-[11px] text-slate-200 flex items-center gap-1.5 border border-white/10">
            <ImageIcon className="w-3 h-3 text-[#d4af37]" />
            <span>{pkg.images?.length || 0} photos</span>
          </div>
        </div>

        {/* Card Body */}
        <div className="p-5 flex-1 flex flex-col space-y-3">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#d4af37]">
              <Clock className="w-3.5 h-3.5" />
              {pkg.duration}
            </span>
            <h3 className="text-lg font-bold text-white mt-1 leading-snug">
              {pkg.title}
            </h3>
          </div>

          <p className="text-xs text-slate-400 leading-relaxed line-clamp-3">
            {pkg.description}
          </p>

          <div className="flex flex-wrap gap-2 pt-1 text-[11px] text-slate-300">
            <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/5">
              {pkg.includes?.length || 0} inclusions
            </span>
            {pkg.itinerary && pkg.itinerary.length > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#d4af37]/10 text-[#d4af37] border border-[#d4af37]/20">
                <Compass className="w-3 h-3" />
                {pkg.itinerary.length} itinerary stages
              </span>
            )}
          </div>

          {/* Action Bar */}
          {!isMoveMode && (
            <div className="mt-auto pt-4 border-t border-white/5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleToggleMoveMode}
                  disabled={tableMissing || packages.length < 2}
                  title="Enter Move Mode to drag cards freely"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 text-xs font-medium disabled:opacity-30 transition"
                >
                  <Move className="w-3.5 h-3.5 text-[#d4af37]" />
                  <span>Move</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleActive(pkg)}
                  disabled={tableMissing}
                  title={pkg.is_active ? "Hide from website" : "Publish to website"}
                  className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 disabled:opacity-30 transition"
                >
                  {pkg.is_active ? (
                    <EyeOff className="w-4 h-4 text-amber-300" />
                  ) : (
                    <Eye className="w-4 h-4 text-emerald-400" />
                  )}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDeletingPackage(pkg)}
                  disabled={tableMissing}
                  title="Delete Package"
                  className="p-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 disabled:opacity-30 transition"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenEdit(pkg)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#d4af37] hover:bg-[#c49f28] text-black text-xs font-bold transition"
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
      {/* Toast Notification */}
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
          <h1 className="text-3xl font-bold text-white tracking-tight">Signature Packages</h1>
          <p className="text-slate-400 mt-1 text-sm">
            Manage travel packages, photos, inclusions, and day-by-day itineraries. Updates appear live on the main website.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href={`${frontendUrl}/journeys`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-sm font-medium border border-white/5 transition"
          >
            <ExternalLink className="w-4 h-4 text-[#d4af37]" />
            <span>View Live Page</span>
          </a>

          <button
            onClick={() => fetchPackages(true)}
            disabled={isRefreshing}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-sm font-medium border border-white/5 transition"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>

          <button
            onClick={handleToggleMoveMode}
            disabled={tableMissing || packages.length < 2}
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
            <span>Add Package</span>
          </button>
        </div>
      </div>

      {/* SQL Setup Banner (shown only if packages table doesn't exist yet) */}
      {tableMissing && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-5 text-amber-200 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-6 h-6 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h4 className="font-semibold text-amber-300 text-sm">
                One-Time Supabase Setup Required
              </h4>
              <p className="text-xs text-amber-200/80 mt-0.5 leading-relaxed">
                The <code className="bg-black/30 px-1.5 py-0.5 rounded text-amber-300">packages</code> table and{" "}
                <code className="bg-black/30 px-1.5 py-0.5 rounded text-amber-300">package-images</code> CDN storage bucket are not created yet. Copy the SQL script (or open{" "}
                <code className="bg-black/30 px-1.5 py-0.5 rounded text-amber-300">packages_setup.sql</code>) and run it once in your Supabase SQL Editor, then click Refresh.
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

      {/* Layout Settings SQL Banner (shown only if packages exists, but site_settings isn't created yet) */}
      {!tableMissing && settingsTableMissing && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 text-amber-200 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <LayoutGrid className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h4 className="font-semibold text-amber-300 text-sm">
                One-Time SQL Update for Card Grid Pattern Sync
              </h4>
              <p className="text-xs text-amber-200/80 mt-0.5">
                To save the 2×N / 3×N / 4×N card pattern to the main website, run the updated <code className="bg-black/30 px-1.5 py-0.5 rounded text-amber-300">site_settings</code> SQL once in Supabase SQL Editor, then click Refresh.
              </p>
            </div>
          </div>
          <button
            onClick={handleCopyLayoutSql}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-xs font-semibold shrink-0 transition"
          >
            {copiedLayoutSql ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            <span>{copiedLayoutSql ? "Copied Layout SQL!" : "Copy Layout SQL"}</span>
          </button>
        </div>
      )}

      {/* Stats Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#111827] border border-white/5 rounded-2xl p-5">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Total Packages</span>
            <Map className="w-4 h-4 text-slate-500" />
          </div>
          <div className="text-3xl font-bold text-white">{packages.length}</div>
          <p className="text-xs text-slate-500 mt-1">All curated journeys</p>
        </div>

        <div className="bg-[#111827] border border-emerald-500/20 rounded-2xl p-5">
          <div className="flex items-center justify-between text-emerald-400 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Published</span>
            <Eye className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-3xl font-bold text-emerald-400">{activeCount}</div>
          <p className="text-xs text-emerald-400/70 mt-1">Live on main website</p>
        </div>

        <div className="bg-[#111827] border border-white/5 rounded-2xl p-5">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Hidden</span>
            <EyeOff className="w-4 h-4 text-slate-500" />
          </div>
          <div className="text-3xl font-bold text-slate-300">{hiddenCount}</div>
          <p className="text-xs text-slate-500 mt-1">Saved as drafts</p>
        </div>

        <div className="bg-[#111827] border border-white/5 rounded-2xl p-5">
          <div className="flex items-center justify-between text-[#d4af37] mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">CDN Photos</span>
            <ImageIcon className="w-4 h-4 text-[#d4af37]" />
          </div>
          <div className="text-3xl font-bold text-white">{totalPhotos}</div>
          <p className="text-xs text-slate-500 mt-1">Across all packages</p>
        </div>
      </div>

      {/* Move Mode Instruction Banner */}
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

      {/* Search, Filter & Card Grid Pattern Selector */}
      <div className="bg-[#111827] border border-white/5 rounded-2xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
          {!isMoveMode ? (
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search packages by title, duration, or description..."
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
            {/* Card Pattern Selector (2x / 3x / 4x / Custom) */}
            <div className="flex flex-wrap items-center gap-1.5 bg-[#0a0f1a] p-1 rounded-xl border border-white/10">
              <span className="inline-flex items-center gap-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <LayoutGrid className="w-3.5 h-3.5 text-[#d4af37]" />
                Pattern
              </span>
              {PATTERN_OPTIONS.map((opt) => {
                const isSelected = layoutConfig.mode === "uniform" && layoutConfig.columns === opt.cols && !showCustomInput;
                return (
                  <button
                    key={opt.cols}
                    type="button"
                    disabled={isSavingLayout}
                    onClick={() => handleChangeGridPattern(opt.cols)}
                    title={`${opt.label} (${opt.sub})`}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 ${
                      isSelected
                        ? "bg-[#d4af37] text-black shadow"
                        : "text-slate-400 hover:text-white hover:bg-white/5"
                    }`}
                  >
                    <span>{opt.cols}×</span>
                    <span className="hidden sm:inline text-[11px] opacity-80">({opt.sub.split(" ")[0]} per row)</span>
                  </button>
                );
              })}
              <button
                type="button"
                disabled={isSavingLayout}
                onClick={handleSelectCustomMode}
                title="Set custom cards per row (e.g. 4, 3, 3)"
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  layoutConfig.mode === "custom" || showCustomInput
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

        {/* Custom Row Pattern Input Bar */}
        {(showCustomInput || layoutConfig.mode === "custom") && (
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
                placeholder="e.g. 4, 3, 3"
                className="w-48 px-3 py-1.5 rounded-xl bg-[#0a0f1a] border border-white/15 text-white text-sm font-medium placeholder-slate-500 focus:border-[#d4af37] focus:outline-none"
              />
              <button
                type="submit"
                disabled={isSavingLayout}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#d4af37] hover:bg-[#c49f28] text-black text-xs font-bold transition disabled:opacity-50"
              >
                {isSavingLayout ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                <span>Apply Pattern</span>
              </button>
              <span className="text-[11px] text-slate-400">
                Type numbers (1–6) separated by commas, e.g. <code className="text-slate-200">4, 3, 3</code> (Row 1: 4 cards, Row 2: 3 cards, Row 3: 3 cards)
              </span>
            </div>

            {layoutConfig.mode === "custom" && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                {layoutConfig.customRows.map((cnt, i) => (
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

      {/* Packages List */}
      {loading ? (
        <div className="bg-[#111827] border border-white/5 rounded-2xl p-16 text-center text-slate-400 flex flex-col items-center gap-3">
          <Loader2 className="w-7 h-7 text-[#d4af37] animate-spin" />
          <span className="text-sm">Loading signature packages...</span>
        </div>
      ) : !tableMissing && packages.length === 0 ? (
        <div className="bg-[#111827] border border-white/5 rounded-2xl p-12 text-center space-y-4">
          <Map className="w-10 h-10 text-[#d4af37] mx-auto" />
          <div>
            <h3 className="text-lg font-bold text-white">No Packages in Database Yet</h3>
            <p className="text-sm text-slate-400 mt-1 max-w-md mx-auto">
              Import the 10 built-in Signature Packages in one click, or create your own package from scratch.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              onClick={handleSeedDefaults}
              disabled={isSeeding}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-semibold transition disabled:opacity-50"
            >
              {isSeeding ? <Loader2 className="w-4 h-4 animate-spin" /> : <DownloadCloud className="w-4 h-4 text-[#d4af37]" />}
              <span>{isSeeding ? "Importing..." : "Import Default 10 Packages"}</span>
            </button>
            <button
              onClick={handleOpenCreate}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#d4af37] hover:bg-[#c49f28] text-black text-sm font-bold transition"
            >
              <Plus className="w-4 h-4" />
              <span>Create New Package</span>
            </button>
          </div>
        </div>
      ) : filteredPackages.length === 0 ? (
        <div className="bg-[#111827] border border-white/5 rounded-2xl p-12 text-center text-slate-400 text-sm">
          No packages match your current search or filter.
        </div>
      ) : layoutConfig.mode === "custom" ? (
        <div className="space-y-6">
          {splitPackagesIntoRows(filteredPackages, layoutConfig.customRows).map((row, rowIdx) => (
            <div key={`admin-row-${rowIdx}`} className="space-y-2.5">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-1">
                <span className="text-[#d4af37]">Row {rowIdx + 1}</span>
                <span>·</span>
                <span>{row.items.length} of {row.targetCols} cards</span>
              </div>
              <div className={ADMIN_CUSTOM_ROW_CLASSES[row.targetCols] || ADMIN_CUSTOM_ROW_CLASSES[3]}>
                {row.items.map((pkg) => renderPackageCard(pkg))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className={ADMIN_GRID_CLASSES[layoutConfig.columns]}>
          {filteredPackages.map((pkg) => renderPackageCard(pkg))}
        </div>
      )}

      {/* Add / Edit Modal */}
      {isEditorOpen && (
        <PackageEditorModal
          key={editingPackage?.id || "new-package"}
          isOpen={isEditorOpen}
          editingPackage={editingPackage}
          onClose={() => {
            setIsEditorOpen(false);
            setEditingPackage(null);
          }}
          onSave={handleSavePackage}
        />
      )}

      {/* Delete Confirmation Modal */}
      {deletingPackage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="w-full max-w-md bg-[#111827] border border-white/10 rounded-2xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-red-500/10 text-red-400 border border-red-500/20">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">Delete Package?</h3>
                  <p className="text-xs text-slate-400">This removes it from the website permanently.</p>
                </div>
              </div>
              <button
                onClick={() => !isDeleting && setDeletingPackage(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-slate-300">
              Are you sure you want to delete{" "}
              <span className="font-semibold text-white">&ldquo;{deletingPackage.title}&rdquo;</span>? If you only want to remove it temporarily, use the{" "}
              <span className="text-amber-300 font-medium">Hide</span> button instead.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeletingPackage(null)}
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
