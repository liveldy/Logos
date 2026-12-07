export interface DroppedEntryFile {
  file: File;
  relPath: string;
}

export interface DroppedDirectoryBundle {
  dirName: string;
  files: DroppedEntryFile[];
}

const IGNORED_OS_FILENAMES = new Set(['.ds_store', 'thumbs.db', 'desktop.ini']);

export function isMarkdownFilename(name: string, mimeType = ''): boolean {
  return /\.(md|markdown)$/i.test(name) || mimeType === 'text/markdown' || mimeType === 'text/x-markdown';
}

export function isAllMarkdownDirectory(bundle: DroppedDirectoryBundle): boolean {
  const meaningful = bundle.files.filter((item) => !IGNORED_OS_FILENAMES.has(item.file.name.toLowerCase()));
  return meaningful.length > 0 && meaningful.every((item) => isMarkdownFilename(item.file.name, item.file.type));
}

async function readDirectoryEntriesRecursive(dirEntry: any, prefix = ''): Promise<DroppedEntryFile[]> {
  const reader = dirEntry.createReader?.();
  if (!reader) return [];
  const allEntries: any[] = [];
  while (true) {
    const batch = await new Promise<any[]>((resolve, reject) => {
      reader.readEntries(resolve, reject);
    });
    if (!batch || batch.length === 0) break;
    allEntries.push(...batch);
  }
  const out: DroppedEntryFile[] = [];
  for (const child of allEntries) {
    if (child.isFile) {
      const f = await new Promise<File>((resolve, reject) => {
        child.file(resolve, reject);
      });
      const rel = prefix ? `${prefix}/${f.name}` : f.name;
      out.push({ file: f, relPath: rel });
    } else if (child.isDirectory) {
      const nextPrefix = prefix ? `${prefix}/${child.name}` : child.name;
      const sub = await readDirectoryEntriesRecursive(child, nextPrefix);
      out.push(...sub);
    }
  }
  return out;
}

export async function inspectDataTransferEntries(dt: DataTransfer | null | undefined): Promise<{
  directories: DroppedDirectoryBundle[];
  looseFiles: File[];
}> {
  const items = Array.from(dt?.items || []);
  const directories: DroppedDirectoryBundle[] = [];
  const looseFiles: File[] = [];

  let usedEntries = false;
  for (const item of items) {
    const entry = (item as any).webkitGetAsEntry?.();
    if (!entry) continue;
    usedEntries = true;
    if (entry.isDirectory) {
      const files = await readDirectoryEntriesRecursive(entry, '');
      directories.push({ dirName: entry.name, files });
    } else if (entry.isFile) {
      const f = item.getAsFile();
      if (f) looseFiles.push(f);
    }
  }

  if (!usedEntries) {
    return { directories: [], looseFiles: Array.from(dt?.files || []) };
  }
  return { directories, looseFiles };
}
