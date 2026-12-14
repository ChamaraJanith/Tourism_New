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
} from "lucide-react";
import { uploadImageToSupabaseCdn } from "@/lib/cdnImageUpload";
import {
  AdminBoardMember,
  BodCategory,
  resolvePreviewImageUrl,
} from "./bodTypes";

export interface BodFormPayload {
  category: BodCategory;
  name: string;
  title: string;
  role: string;
  description: string;
  image: string;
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

  const [category, setCategory] = useState<BodCategory>(
    editingMember?.category ?? defaultCategory
  );
  const [name, setName] = useState(editingMember?.name ?? "");
  const [title, setTitle] = useState(editingMember?.title ?? "Director");
  const [role, setRole] = useState(editingMember?.role ?? "");
  const [description, setDescription] = useState(editingMember?.description ?? "");
  const [image, setImage] = useState(editingMember?.image ?? "");
  const [linkedin, setLinkedin] = useState(editingMember?.linkedin ?? "");
  const [isActive, setIsActive] = useState(editingMember?.is_active ?? true);

  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [formError, setFormError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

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
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to upload photo.";
      setUploadError(message);
    } finally {
      setIsUploading(false);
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div className="relative w-full max-w-3xl bg-[#0f1623] border border-white/10 rounded-2xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-[#111827] shrink-0">
          <div>
            <h2 className="text-xl font-bold text-white">
              {editingMember ? `Edit Member: ${editingMember.name}` : "Add New Board / Team Member"}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Changes sync automatically with the Board of Directors section on the main website.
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

          {/* Section 2: Portrait Photo (CDN Upload) */}
          <div className="bg-[#111827] border border-white/5 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold uppercase tracking-wider text-[#d4af37]">
                  2. Portrait Photo (CDN Upload)
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Upload a portrait photo directly to Supabase CDN storage or paste an image URL.
                </p>
              </div>
              {isUploading && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#d4af37]">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Uploading...
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
              {/* Preview */}
              <div className="relative h-52 rounded-xl overflow-hidden bg-[#0a0f1a] border border-white/10 flex items-center justify-center">
                {previewUrl ? (
                  <>
                    <img
                      src={previewUrl}
                      alt={name || "Member portrait"}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setImage("")}
                      title="Remove photo"
                      className="absolute top-2 right-2 p-1.5 rounded-lg bg-red-500/85 hover:bg-red-500 text-white transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                ) : (
                  <div className="flex flex-col items-center text-slate-500 text-xs gap-1.5">
                    <User className="w-8 h-8" />
                    <span>No photo</span>
                  </div>
                )}
              </div>

              {/* Dropzone + URL */}
              <div className="md:col-span-2 space-y-3">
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
                      void handleFileSelected(e.dataTransfer.files);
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
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files?.length) {
                        void handleFileSelected(e.target.files);
                        e.target.value = "";
                      }
                    }}
                  />
                  <Upload className="w-6 h-6 text-[#d4af37] mx-auto mb-2" />
                  <p className="text-sm font-medium text-white">
                    Click to upload portrait or drag &amp; drop
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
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
