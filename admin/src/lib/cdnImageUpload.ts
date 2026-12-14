import { supabase } from "@/lib/supabase";

async function optimizeImageForCdn(
  file: File
): Promise<{ blob: Blob; ext: string; contentType: string }> {
  if (
    !file.type.startsWith("image/") ||
    file.type === "image/gif" ||
    file.type === "image/svg+xml"
  ) {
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

export async function uploadImageToSupabaseCdn(
  file: File,
  bucketName: string,
  folderPrefix: string,
  setupFileHint: string
): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please select a valid image file (JPG, PNG, or WebP).");
  }
  if (file.size > 20 * 1024 * 1024) {
    throw new Error(`"${file.name}" is larger than 20 MB. Please choose a smaller photo.`);
  }

  const { blob, ext, contentType } = await optimizeImageForCdn(file);
  const safeBase = file.name
    .replace(/\.[^.]+$/, "")
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .slice(0, 40);
  const filePath = `${folderPrefix}/${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}-${safeBase || "photo"}.${ext}`;

  const { error: uploadErr } = await supabase.storage
    .from(bucketName)
    .upload(filePath, blob, {
      cacheControl: "31536000",
      contentType,
      upsert: false,
    });

  if (uploadErr) {
    throw new Error(
      `CDN upload failed (${uploadErr.message}). Make sure you ran ${setupFileHint} in Supabase SQL Editor, or paste an image URL below.`
    );
  }

  const { data: urlData } = supabase.storage.from(bucketName).getPublicUrl(filePath);
  if (!urlData?.publicUrl) {
    throw new Error("Could not generate public CDN URL after upload.");
  }

  return urlData.publicUrl;
}
