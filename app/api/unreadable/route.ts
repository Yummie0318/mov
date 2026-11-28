import { NextRequest, NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { requireUser, scopeOf } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// GET /api/unreadable -> Drive files whose names could not be read in the latest run
// A CENRO user only gets files with their own office code in the name.
export async function GET(req: NextRequest) {
  const g = await requireUser(req); if (g.error) return g.error;
  try {
    const office = scopeOf(g.user) || null;   // null = all offices
    const rows = await q(
      `SELECT file_name, parse_notes, folder_path, web_view_link
       FROM drive_files
       WHERE NOT is_deleted
         AND parse_status = 'unparsed'
         AND last_seen_run_id = (SELECT max(id) FROM sync_runs WHERE kind = 'drive' AND status = 'ok')
         AND ($1::text IS NULL OR upper(file_name) ~ ('(^|[^A-Z])' || $1::text || '([^A-Z]|$)'))
       ORDER BY folder_path, file_name`, [office]);
    return NextResponse.json({ rows });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}