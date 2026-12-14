"use client";
/* eslint-disable @next/next/no-img-element */

import React, { useRef, useState } from "react";
import {
  X,
  Upload,
  Plus,
  Trash2,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  Image as ImageIcon,
  Loader2,
  Link as LinkIcon,
  CheckCircle2,
  Compass,
  AlertCircle,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import {
  AdminPackage,
  PackageItineraryItem,
  resolvePreviewImageUrl,
} from "./packageTypes";

export interface PackageFormPayload {
  title: string;
  duration: string;
  description: string;
  ideal_for: string;
  images: string[];
  includes: string[];
  itinerary: PackageItineraryItem[] | null;
  is_active: boolean;
}

interface PackageEditorModalProps {
  isOpen: boolean;
  editingPackage: AdminPackage | null;
  onClose: () => void;
  onSave: (payload: PackageFormPayload) => Promise<void>;
}

async function optimizeImageForCdn(file: File): Promise<{ blob: Blob; ext: string; contentType: string }> {
  if (!file.type.startsWith("image/") || file.type === "image/gif" || file.type === "image/svg+xml") {
    const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
    return { blob: file, ext, contentType: file.type || "image/jpeg" };
  }

  return new Promise((resolve) => {
    const img = new window.Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxWidth = 1600;
      const scale = img.width > maxWidth ? maxWidth / img.width : 1;
      const width = Math.round(img.width * scale);
      const height = Math.round(img.height * scale);

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");

      if (!ctx) {
        const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
        resolve({ blob: file, ext, contentType: file.type || "image/jpeg" });
        return;
      }

      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (webpBlob) => {
          if (webpBlob && webpBlob.size > 0) {
            resolve({ blob: webpBlob, ext: "webp", contentType: "image/webp" });
          } else {
            canvas.toBlob(
              (jpegBlob) => {
                if (jpegBlob) {
                  resolve({ blob: jpegBlob, ext: "jpg", contentType: "image/jpeg" });
                } else {
                  const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
                  resolve({ blob: file, ext, contentType: file.type || "image/jpeg" });
                }
              },
              "image/jpeg",
              0.86
            );
          }
        },
        "image/webp",
        0.85
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
      resolve({ blob: file, ext, contentType: file.type || "image/jpeg" });
    };

    img.src = objectUrl;
  });
}

export default function PackageEditorModal({
  isOpen,
  editingPackage,
  onClose,
  onSave,
}: PackageEditorModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState(editingPackage?.title ?? "");
  const [duration, setDuration] = useState(editingPackage?.duration ?? "");
  const [description, setDescription] = useState(editingPackage?.description ?? "");
  const [idealFor, setIdealFor] = useState(editingPackage?.ideal_for ?? "");
  const [isActive, setIsActive] = useState(editingPackage?.is_active ?? true);
  const [images, setImages] = useState<string[]>(
    Array.isArray(editingPackage?.images) ? editingPackage.images : []
  );
  const [includes, setIncludes] = useState<string[]>(
    Array.isArray(editingPackage?.includes) && editingPackage.includes.length > 0
      ? editingPackage.includes
      : [""]
  );
  const [itinerary, setItinerary] = useState<PackageItineraryItem[]>(
    Array.isArray(editingPackage?.itinerary) ? editingPackage.itinerary : []
  );

  const [manualImageUrl, setManualImageUrl] = useState("");
  const [uploadingCount, setUploadingCount] = useState(0);
  const [uploadError, setUploadError] = useState("");
  const [formError, setFormError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  if (!isOpen) return null;

  const handleFilesSelected = async (files: FileList | File[]) => {
    const fileArray = Array.from(files).filter((f) => f.type.startsWith("image/"));
    if (fileArray.length === 0) {
      setUploadError("Please select valid image files (JPG, PNG, or WebP).");
      return;
    }

    setUploadError("");
    setUploadingCount((c) => c + fileArray.length);

    for (const file of fileArray) {
      try {
        if (file.size > 20 * 1024 * 1024) {
          setUploadError(`"${file.name}" is larger than 20 MB. Please choose a smaller photo.`);
          continue;
        }

        const { blob, ext, contentType } = await optimizeImageForCdn(file);
        const safeBase = file.name
          .replace(/\.[^.]+$/, "")
          .toLowerCase()
          .replace(/[^a-z0-9-_]+/g, "-")
          .slice(0, 40);
        const filePath = `packages/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safeBase || "photo"}.${ext}`;

        const { error: uploadErr } = await supabase.storage
          .from("package-images")
          .upload(filePath, blob, {
            cacheControl: "31536000",
            contentType,
            upsert: false,
          });

        if (uploadErr) {
          setUploadError(
            `CDN upload failed (${uploadErr.message}). Make sure you ran packages_setup.sql in Supabase SQL Editor, or add an image URL below.`
          );
          continue;
        }

        const { data: urlData } = supabase.storage
          .from("package-images")
          .getPublicUrl(filePath);

        if (urlData?.publicUrl) {
          setImages((prev) => [...prev, urlData.publicUrl]);
        }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Failed to upload image.";
        setUploadError(message);
      } finally {
        setUploadingCount((c) => Math.max(0, c - 1));
      }
    }
  };

  const handleAddManualUrl = () => {
    const trimmed = manualImageUrl.trim();
    if (!trimmed) return;
    setImages((prev) => [...prev, trimmed]);
    setManualImageUrl("");
    setUploadError("");
  };

  const moveImage = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= images.length) return;
    setImages((prev) => {
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const removeImage = (index: number) => {
    setImages((prev) => prev.filter((_, idx) => idx !== index));
  };

  const updateInclude = (index: number, value: string) => {
    setIncludes((prev) => prev.map((item, idx) => (idx === index ? value : item)));
  };

  const addInclude = () => {
    setIncludes((prev) => [...prev, ""]);
  };

  const removeInclude = (index: number) => {
    setIncludes((prev) => (prev.length <= 1 ? [""] : prev.filter((_, idx) => idx !== index)));
  };

  const addItineraryDay = () => {
    const nextNum = String(itinerary.length + 1).padStart(2, "0");
    setItinerary((prev) => [...prev, { day: `DAY ${nextNum}`, title: "", description: "" }]);
  };

  const updateItineraryItem = (
    index: number,
    field: keyof PackageItineraryItem,
    value: string
  ) => {
    setItinerary((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, [field]: value } : item))
    );
  };

  const moveItineraryItem = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= itinerary.length) return;
    setItinerary((prev) => {
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const removeItineraryItem = (index: number) => {
    setItinerary((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");

    if (!title.trim()) {
      setFormError("Please enter a package title.");
      return;
    }
    if (!duration.trim()) {
      setFormError("Please enter the package duration (e.g., 8 Days | 7 Nights).");
      return;
    }
    if (!description.trim()) {
      setFormError("Please enter a short description for this package.");
      return;
    }
    if (uploadingCount > 0) {
      setFormError("Please wait until all photos finish uploading.");
      return;
    }

    const cleanedIncludes = includes.map((item) => item.trim()).filter(Boolean);
    const cleanedItinerary = itinerary
      .map((step) => ({
        day: step.day.trim(),
        title: step.title.trim(),
        description: step.description?.trim() || "",
      }))
      .filter((step) => step.day || step.title);

    setIsSaving(true);
    try {
      await onSave({
        title: title.trim(),
        duration: duration.trim(),
        description: description.trim(),
        ideal_for: idealFor.trim(),
        images: images.map((img) => img.trim()).filter(Boolean),
        includes: cleanedIncludes,
        itinerary: cleanedItinerary.length > 0 ? cleanedItinerary : null,
        is_active: isActive,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to save package.";
      setFormError(message);
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div className="relative w-full max-w-4xl bg-[#0f1623] border border-white/10 rounded-2xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-[#111827] shrink-0">
          <div>
            <h2 className="text-xl font-bold text-white">
              {editingPackage ? `Edit Package: ${editingPackage.title}` : "Add New Signature Package"}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Changes automatically sync with the main website&apos;s Signature Journeys page.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/5 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {formError && (
            <div className="flex items-center gap-2.5 p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-sm">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* Section 1: Basic Details */}
          <div className="bg-[#111827] border border-white/5 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-[#d4af37]">
                1. Basic Details
              </h3>

              <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="sr-only peer"
                />
                <span className="text-xs font-medium text-slate-300">
                  {isActive ? "Published on Website" : "Hidden (Draft)"}
                </span>
                <div className="w-10 h-5 bg-slate-700 peer-checked:bg-emerald-500 rounded-full relative transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-4 after:h-4 after:bg-white after:rounded-full after:transition-transform peer-checked:after:translate-x-5" />
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Package Title <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. The Grand Sri Lanka Discovery"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a0f1a] border border-white/10 text-white text-sm placeholder-slate-500 focus:border-[#d4af37] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Duration <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                  placeholder="e.g. 8 Days | 7 Nights"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a0f1a] border border-white/10 text-white text-sm placeholder-slate-500 focus:border-[#d4af37] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Description <span className="text-red-400">*</span>
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Write a clear summary shown on the package card..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a0f1a] border border-white/10 text-white text-sm placeholder-slate-500 focus:border-[#d4af37] focus:outline-none resize-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Ideal For
              </label>
              <input
                type="text"
                value={idealFor}
                onChange={(e) => setIdealFor(e.target.value)}
                placeholder="e.g. First-time visitors, couples, families, and small groups."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a0f1a] border border-white/10 text-white text-sm placeholder-slate-500 focus:border-[#d4af37] focus:outline-none"
              />
            </div>
          </div>

          {/* Section 2: Photos (CDN Upload + Manager) */}
          <div className="bg-[#111827] border border-white/5 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold uppercase tracking-wider text-[#d4af37]">
                  2. Package Photos ({images.length})
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Upload photos directly to CDN storage. Photo #1 is used as the cover image.
                </p>
              </div>
              {uploadingCount > 0 && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#d4af37]">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Uploading {uploadingCount}...
                </span>
              )}
            </div>

            {/* Drag & drop uploader */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                if (e.dataTransfer.files?.length) {
                  handleFilesSelected(e.dataTransfer.files);
                }
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition ${
                isDragging
                  ? "border-[#d4af37] bg-[#d4af37]/10"
                  : "border-white/10 hover:border-[#d4af37]/50 bg-[#0a0f1a]/60"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) {
                    handleFilesSelected(e.target.files);
                    e.target.value = "";
                  }
                }}
              />
              <Upload className="w-7 h-7 text-[#d4af37] mx-auto mb-2" />
              <p className="text-sm font-medium text-white">
                Click to upload photos or drag & drop here
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Automatically optimized to WebP &amp; hosted on Supabase CDN (JPG, PNG, WebP)
              </p>
            </div>

            {uploadError && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">
                {uploadError}
              </div>
            )}

            {/* Optional URL paste */}
            <div className="flex gap-2">
              <div className="relative flex-1">
                <LinkIcon className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={manualImageUrl}
                  onChange={(e) => setManualImageUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddManualUrl();
                    }
                  }}
                  placeholder="Or paste an image URL / path (e.g. https://... or /images/...)"
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#0a0f1a] border border-white/10 text-white text-xs placeholder-slate-500 focus:border-[#d4af37] focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={handleAddManualUrl}
                className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 text-xs font-medium border border-white/10 transition"
              >
                Add URL
              </button>
            </div>

            {/* Image Gallery Grid */}
            {images.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {images.map((img, idx) => (
                  <div
                    key={`${img}-${idx}`}
                    className="group relative rounded-xl overflow-hidden bg-[#0a0f1a] border border-white/10 aspect-[4/3]"
                  >
                    <img
                      src={resolvePreviewImageUrl(img)}
                      alt={`Photo ${idx + 1}`}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).style.display = "none";
                      }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent opacity-90" />

                    {idx === 0 && (
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-[#d4af37] text-black text-[10px] font-bold">
                        Cover
                      </span>
                    )}

                    <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveImage(idx, -1)}
                          disabled={idx === 0}
                          title="Move Left"
                          className="p-1.5 rounded-lg bg-black/70 text-white hover:bg-[#d4af37] hover:text-black disabled:opacity-30 transition"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveImage(idx, 1)}
                          disabled={idx === images.length - 1}
                          title="Move Right"
                          className="p-1.5 rounded-lg bg-black/70 text-white hover:bg-[#d4af37] hover:text-black disabled:opacity-30 transition"
                        >
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeImage(idx)}
                        title="Remove Photo"
                        className="p-1.5 rounded-lg bg-red-500/80 text-white hover:bg-red-500 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-6 text-center text-slate-500 text-xs flex flex-col items-center gap-1.5">
                <ImageIcon className="w-5 h-5" />
                <span>No photos added yet. Upload at least one photo above.</span>
              </div>
            )}
          </div>

          {/* Section 3: Journey Includes */}
          <div className="bg-[#111827] border border-white/5 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold uppercase tracking-wider text-[#d4af37] flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  3. Journey Includes
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Key highlights shown under &ldquo;Journey Includes&rdquo; when visitors expand the card.
                </p>
              </div>
              <button
                type="button"
                onClick={addInclude}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-[#d4af37] text-xs font-semibold border border-white/10 transition"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Item
              </button>
            </div>

            <div className="space-y-2">
              {includes.map((item, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <span className="text-xs text-slate-500 w-6 text-right shrink-0">{idx + 1}.</span>
                  <input
                    type="text"
                    value={item}
                    onChange={(e) => updateInclude(idx, e.target.value)}
                    placeholder="e.g. Luxury Accommodation & Private Chauffeur Guide"
                    className="flex-1 px-3 py-2 rounded-xl bg-[#0a0f1a] border border-white/10 text-white text-sm placeholder-slate-500 focus:border-[#d4af37] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => removeInclude(idx)}
                    className="p-2 rounded-xl text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition"
                    title="Remove"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Section 4: Optional Day-by-Day Itinerary */}
          <div className="bg-[#111827] border border-white/5 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold uppercase tracking-wider text-[#d4af37] flex items-center gap-1.5">
                  <Compass className="w-4 h-4" />
                  4. Day-by-Day Itinerary (Optional)
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Leave empty if not needed, or add days to show the full timeline on the website.
                </p>
              </div>
              <button
                type="button"
                onClick={addItineraryDay}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-[#d4af37] text-xs font-semibold border border-white/10 transition"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Day
              </button>
            </div>

            {itinerary.length > 0 && (
              <div className="space-y-3 pt-1">
                {itinerary.map((step, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-xl bg-[#0a0f1a] border border-white/10 space-y-2.5"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={step.day}
                        onChange={(e) => updateItineraryItem(idx, "day", e.target.value)}
                        placeholder="DAY 01"
                        className="w-32 px-3 py-1.5 rounded-lg bg-[#111827] border border-white/10 text-[#d4af37] text-xs font-bold uppercase focus:border-[#d4af37] focus:outline-none"
                      />
                      <input
                        type="text"
                        value={step.title}
                        onChange={(e) => updateItineraryItem(idx, "title", e.target.value)}
                        placeholder="e.g. ARRIVE COLOMBO | CITY TOUR"
                        className="flex-1 px-3 py-1.5 rounded-lg bg-[#111827] border border-white/10 text-white text-xs font-semibold focus:border-[#d4af37] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => moveItineraryItem(idx, -1)}
                        disabled={idx === 0}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-white disabled:opacity-30"
                        title="Move Up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveItineraryItem(idx, 1)}
                        disabled={idx === itinerary.length - 1}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-white disabled:opacity-30"
                        title="Move Down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeItineraryItem(idx)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-400"
                        title="Remove Day"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={step.description || ""}
                      onChange={(e) => updateItineraryItem(idx, "description", e.target.value)}
                      placeholder="Short description for this day (optional)..."
                      className="w-full px-3 py-1.5 rounded-lg bg-[#111827] border border-white/10 text-slate-300 text-xs focus:border-[#d4af37] focus:outline-none resize-none"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Modal Footer */}
          <div className="flex items-center justify-end gap-3 pt-2 border-t border-white/10 sticky bottom-0 bg-[#0f1623] py-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-sm font-medium transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving || uploadingCount > 0}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#d4af37] hover:bg-[#c49f28] text-black text-sm font-bold transition shadow-lg shadow-[#d4af37]/20 disabled:opacity-50"
            >
              {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {isSaving
                  ? "Saving..."
                  : editingPackage
                  ? "Save Changes"
                  : "Create Package"}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
