// Reading photos through a user-granted directory handle.
//
// On Android Chrome, showDirectoryPicker() is backed by the Storage
// Access Framework document tree. That is a different path from the
// media/photo picker: the page reads files from the folder the user
// granted (for example DCIM/Camera) instead of receiving a media copy.
// Whether GPS survives still depends on the device/provider, so the UI
// must never promise it; this module only collects the original files.

const IMAGE_EXTENSION = /\.(?:jpe?g|jfif|png|webp|heic|heif|avif)$/i;

export function isDirectoryImageName(name) {
  return IMAGE_EXTENSION.test(String(name || ""));
}

async function collectHandles(directory, depth, maxDepth, budget, out) {
  if (!directory || depth > maxDepth || budget.remaining <= 0) return;
  for await (const entry of directory.values()) {
    if (budget.remaining <= 0) return;
    budget.remaining -= 1;
    if (entry.kind === "file" && isDirectoryImageName(entry.name)) {
      out.push(entry);
    } else if (entry.kind === "directory" && depth < maxDepth) {
      // DCIM itself contains Camera; one extra level also covers
      // manufacturer subfolders without walking the whole phone.
      await collectHandles(entry, depth + 1, maxDepth, budget, out);
    }
  }
}

export async function collectDirectoryPhotos(directory, {
  maxDepth = 2,
  maxEntries = 4000,
  limit = 60,
} = {}) {
  const handles = [];
  await collectHandles(directory, 0, maxDepth, { remaining: maxEntries }, handles);
  const files = [];
  for (const handle of handles) {
    try {
      const file = await handle.getFile();
      if (file && file.size > 0) files.push(file);
    } catch {
      // A file removed while scanning should not block the rest.
    }
  }
  files.sort((a, b) => (b.lastModified || 0) - (a.lastModified || 0));
  return files.slice(0, limit);
}
