"use client";
/* eslint-disable @next/next/no-img-element */

import React, { useRef, useState } from "react";
import {
  X,
  Upload,
  Loader2,
  Link as LinkIcon,
  User,
  AlertCircle,
  Trash2,
  Move,
  RotateCcw,
  ZoomIn,
} from "lucide-react";
import { uploadImageToSupabaseCdn } from "@/lib/cdnImageUpload";
import {
  AdminBoardMember,
  BodCategory,
  BodImageFocus,
  DEFAULT_BOD_IMAGE_FOCUS,
  getBodImageStyle,
  normalizeBodImageFocus,
  resolvePreviewImageUrl,
} from "./bodTypes";

export interface BodFormPayload {
  category: BodCategory;
  name: string;
  title: string;
  role: string;
  description: string;
  image: string;
  image_focus: BodImageFocus;
  linkedin: string;
  is_active: boolean;
}

interface BodEditorModalProps {
  isOpen: boolean;
  defaultCategory: BodCategory;
  editingMember: AdminBoardMember | null;
  onClose: () => void;
  onSave: (payload: BodFormPayload) => Promise<void>;
}

export default function BodEditorModal({
  isOpen,
  defaultCategory,
  editingMember,
  onClose,
  onSave,
}: BodEditorModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragStartRef = useRef<{
    clientX: number;
    clientY: number;
    startX: number;
    startY: number;
  } | null>(null);

  const [category, setCategory] = useState<BodCategory>(
    editingMember?.category ?? defaultCategory
  );
  const [name, setName] = useState(editingMember?.name ?? "");
  const [title, setTitle] = useState(editingMember?.title ?? "Director");
  const [role, setRole] = useState(editingMember?.role ?? "");
  const [description, setDescription] = useState(editingMember?.description ?? "");
  const [image, setImage] = useState(editingMember?.image ?? "");
  const [imageFocus, setImageFocus] = useState<BodImageFocus>(() =>
    normalizeBodImageFocus(editingMember?.image_focus)
  );
  const [linkedin, setLinkedin] = useState(editingMember?.linkedin ?? "");
  const [isActive, setIsActive] = useState(editingMember?.is_active ?? true);

  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [formError, setFormError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isPanningPreview, setIsPanningPreview] = useState(false);

  if (!isOpen) return null;

  const handleFileSelected = async (files: FileList | File[]) => {
    const file = Array.from(files).find((f) => f.type.startsWith("image/"));
    if (!file) {
      setUploadError("Please select a valid image file (JPG, PNG, or WebP).");
      return;
    }

    setUploadError("");
    setIsUploading(true);
    try {
      const publicUrl = await uploadImageToSupabaseCdn(
        file,
        "bod-images",
        "members",
        "bod_setup.sql"
      );
      setImage(publicUrl);
      setImageFocus({ x: 50, y: 20, zoom: 1 });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to upload photo.";
      setUploadError(message);
    } finally {
      setIsUploading(false);
    }
  };

  const handlePreviewPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!previewUrl) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsPanningPreview(true);
    dragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      startX: imageFocus.x,
      startY: imageFocus.y,
    };
  };

  const handlePreviewPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPanningPreview || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.clientX;
    const dy = e.clientY - dragStartRef.current.clientY;

    // Dragging the image down shows higher part of photo (lower y%); dragging right shows left side (lower x%)
    const sensitivity = 0.45;
    const nextX = Math.round(
      Math.min(100, Math.max(0, dragStartRef.current.startX - dx * sensitivity))
    );
    const nextY = Math.round(
      Math.min(100, Math.max(0, dragStartRef.current.startY - dy * sensitivity))
    );

    setImageFocus((prev) => ({ ...prev, x: nextX, y: nextY }));
  };

  const handlePreviewPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isPanningPreview) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      setIsPanningPreview(false);
      dragStartRef.current = null;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");

    if (!name.trim()) {
      setFormError("Please enter the member's full name.");
      return;
    }
    if (!title.trim()) {
      setFormError("Please enter the position title (e.g., Chairman, Director).");
      return;
    }
    if (isUploading) {
      setFormError("Please wait until the photo finishes uploading.");
      return;
    }

    setIsSaving(true);
    try {
      await onSave({
        category,
        name: name.trim(),
        title: title.trim(),
        role: role.trim(),
        description: description.trim(),
        image: image.trim(),
        image_focus: imageFocus,
        linkedin: linkedin.trim(),
        is_active: isActive,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to save member.";
      setFormError(message);
      setIsSaving(false);
    }
  };

  const previewUrl = resolvePreviewImageUrl(image);
  const previewStyle = getBodImageStyle(imageFocus);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div className="relative w-full max-w-4xl bg-[#0f1623] border border-white/10 rounded-2xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-[#111827] shrink-0">
          <div>
            <h2 className="text-xl font-bold text-white">
              {editingMember ? `Edit Member: ${editingMember.name}` : "Add New Board / Team Member"}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Changes and portrait framing sync automatically with the Board of Directors section on the main website.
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

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {formError && (
            <div className="flex items-center gap-2.5 p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-sm">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* Section 1: Member Profile */}
          <div className="bg-[#111827] border border-white/5 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-[#d4af37]">
                1. Member Details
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

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Section
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as BodCategory)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a0f1a] border border-white/10 text-white text-sm focus:border-[#d4af37] focus:outline-none"
                >
                  <option value="director">Board of Directors</option>
                  <option value="representative">Global Representatives</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Full Name <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Michael Wieser"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a0f1a] border border-white/10 text-white text-sm placeholder-slate-500 focus:border-[#d4af37] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Position Title <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Chairman, Vice Chairman, Director"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a0f1a] border border-white/10 text-white text-sm placeholder-slate-500 focus:border-[#d4af37] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Role / Designation
              </label>
              <input
                type="text"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="e.g. Business Strategy & Management Consultant"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a0f1a] border border-white/10 text-white text-sm placeholder-slate-500 focus:border-[#d4af37] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Bio / Description
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Brief biography and leadership expertise..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a0f1a] border border-white/10 text-white text-sm placeholder-slate-500 focus:border-[#d4af37] focus:outline-none resize-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                LinkedIn URL
              </label>
              <input
                type="url"
                value={linkedin}
                onChange={(e) => setLinkedin(e.target.value)}
                placeholder="https://www.linkedin.com/in/..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a0f1a] border border-white/10 text-white text-sm placeholder-slate-500 focus:border-[#d4af37] focus:outline-none"
              />
            </div>
          </div>

          {/* Section 2: Portrait Photo & Framing Editor */}
          <div className="bg-[#111827] border border-white/5 rounded-2xl p-5 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold uppercase tracking-wider text-[#d4af37]">
                  2. Portrait Photo &amp; Headroom Framing
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Drag the preview photo or adjust sliders to control headroom above the head, position, and zoom.
                </p>
              </div>
              {isUploading && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#d4af37]">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Uploading...
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Interactive Portrait Preview (Matches Website h-64 Card Aspect) */}
              <div className="lg:col-span-5 space-y-3">
                <div
                  onPointerDown={handlePreviewPointerDown}
                  onPointerMove={handlePreviewPointerMove}
                  onPointerUp={handlePreviewPointerUp}
                  onPointerCancel={handlePreviewPointerUp}
                  className={`relative h-64 w-full rounded-2xl overflow-hidden bg-[#0a0f1a] border border-white/15 select-none touch-none ${
                    previewUrl
                      ? isPanningPreview
                        ? "cursor-grabbing ring-2 ring-[#d4af37]"
                        : "cursor-grab hover:border-[#d4af37]/60"
                      : ""
                  }`}
                >
                  {previewUrl ? (
                    <>
                      <img
                        src={previewUrl}
                        alt={name || "Member portrait"}
                        draggable={false}
                        style={previewStyle}
                        className="w-full h-full object-cover pointer-events-none"
                      />
                      {/* Rule-of-thirds / headroom guide overlay while dragging */}
                      <div className="pointer-events-none absolute inset-0 border border-white/10">
                        <div className="absolute top-[18%] left-0 right-0 border-t border-dashed border-[#d4af37]/40" />
                      </div>
                      <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between pointer-events-none">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/75 backdrop-blur-md text-[10px] font-medium text-slate-200 border border-white/10">
                          <Move className="w-3 h-3 text-[#d4af37]" />
                          Drag to adjust framing
                        </span>
                      </div>
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={() => setImage("")}
                        title="Remove photo"
                        className="absolute top-2.5 right-2.5 p-1.5 rounded-lg bg-red-500/85 hover:bg-red-500 text-white transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-slate-500 text-xs gap-1.5">
                      <User className="w-10 h-10" />
                      <span>No photo selected</span>
                    </div>
                  )}
                </div>

                {/* Mobile Avatar Preview + Quick Presets */}
                {previewUrl && (
                  <div className="flex items-center justify-between gap-3 bg-[#0a0f1a] border border-white/10 rounded-xl p-2.5">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-full overflow-hidden border border-white/15 shrink-0 bg-white/5">
                        <img
                          src={previewUrl}
                          alt="Mobile preview"
                          style={previewStyle}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <span className="text-[11px] text-slate-400">Mobile circle preview</span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setImageFocus((p) => ({ ...p, y: 12 }))}
                        className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-[10px] font-semibold text-slate-300 transition"
                        title="Align near top edge"
                      >
                        Top
                      </button>
                      <button
                        type="button"
                        onClick={() => setImageFocus(DEFAULT_BOD_IMAGE_FOCUS)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-[10px] font-semibold text-slate-300 transition"
                        title="Reset framing"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Reset
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Framing Sliders + Uploader */}
              <div className="lg:col-span-7 space-y-4">
                {/* Precision Framing Sliders */}
                <div className="bg-[#0a0f1a] border border-white/10 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white">
                      Fine-Tune Framing &amp; Head Space
                    </span>
                    <span className="text-[11px] text-slate-400">
                      X: {imageFocus.x}% · Y: {imageFocus.y}% · {imageFocus.zoom.toFixed(2)}×
                    </span>
                  </div>

                  {/* Vertical (Headroom) */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-300">
                      <span>Vertical Position (Headroom Space)</span>
                      <span className="text-[#d4af37] font-semibold">{imageFocus.y}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={imageFocus.y}
                      onChange={(e) =>
                        setImageFocus((p) => ({ ...p, y: Number(e.target.value) }))
                      }
                      className="w-full accent-[#d4af37] cursor-pointer"
                    />
                    <div className="flex justify-between text-[10px] text-slate-500">
                      <span>Show Top / More Above Head (0%)</span>
                      <span>Show Lower (100%)</span>
                    </div>
                  </div>

                  {/* Horizontal */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-300">
                      <span>Horizontal Position (Left ↔ Right)</span>
                      <span className="text-[#d4af37] font-semibold">{imageFocus.x}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={imageFocus.x}
                      onChange={(e) =>
                        setImageFocus((p) => ({ ...p, x: Number(e.target.value) }))
                      }
                      className="w-full accent-[#d4af37] cursor-pointer"
                    />
                  </div>

                  {/* Zoom */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-300">
                      <span className="inline-flex items-center gap-1">
                        <ZoomIn className="w-3.5 h-3.5 text-[#d4af37]" />
                        Zoom Scale
                      </span>
                      <span className="text-[#d4af37] font-semibold">
                        {imageFocus.zoom.toFixed(2)}×
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={2.5}
                      step={0.05}
                      value={imageFocus.zoom}
                      onChange={(e) =>
                        setImageFocus((p) => ({ ...p, zoom: Number(e.target.value) }))
                      }
                      className="w-full accent-[#d4af37] cursor-pointer"
                    />
                  </div>
                </div>

                {/* Upload New Photo Dropzone */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingFile(true);
                  }}
                  onDragLeave={() => setIsDraggingFile(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDraggingFile(false);
                    if (e.dataTransfer.files?.length) {
                      void handleFileSelected(e.dataTransfer.files);
                    }
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition ${
                    isDraggingFile
                      ? "border-[#d4af37] bg-[#d4af37]/10"
                      : "border-white/10 hover:border-[#d4af37]/50 bg-[#0a0f1a]/60"
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files?.length) {
                        void handleFileSelected(e.target.files);
                        e.target.value = "";
                      }
                    }}
                  />
                  <Upload className="w-5 h-5 text-[#d4af37] mx-auto mb-1.5" />
                  <p className="text-xs font-medium text-white">
                    Replace portrait photo (click or drag &amp; drop)
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Auto-optimized to WebP &amp; hosted on Supabase CDN
                  </p>
                </div>

                {uploadError && (
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">
                    {uploadError}
                  </div>
                )}

                <div className="relative">
                  <LinkIcon className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={image}
                    onChange={(e) => setImage(e.target.value)}
                    placeholder="Or paste image URL / path (e.g. https://... or /images/board_of_directers/...)"
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#0a0f1a] border border-white/10 text-white text-xs placeholder-slate-500 focus:border-[#d4af37] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Footer */}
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
              disabled={isSaving || isUploading}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#d4af37] hover:bg-[#c49f28] text-black text-sm font-bold transition shadow-lg shadow-[#d4af37]/20 disabled:opacity-50"
            >
              {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {isSaving
                  ? "Saving..."
                  : editingMember
                  ? "Save Changes"
                  : "Add Member"}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
