import { promises as fs } from 'fs';
import path from 'path';

// Uploaded physical reports (CSV). One file per month; uploading the same month again replaces it.
// Folder: <app folder>\storage\physical   (kept outside app\app so saving a file does not restart the dev server)
const DIR = path.join(process.cwd(), 'storage', 'physical');
const fileOf = (year: number, month: number) =>
  path.join(DIR, `physical_${year}-${String(month).padStart(2, '0')}.csv`);

export async function savePhysical(year: number, month: number, csv: string) {
  await fs.mkdir(DIR, { recursive: true });
  const target = fileOf(year, month);
  const tmp = target + '.tmp';
  await fs.writeFile(tmp, csv, 'utf8');
  await fs.rename(tmp, target);            // replaces the previous file in one step
}

export async function readPhysical(year: number, month: number): Promise<string | null> {
  try { return await fs.readFile(fileOf(year, month), 'utf8'); }
  catch { return null; }
}