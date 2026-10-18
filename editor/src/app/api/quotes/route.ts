import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import { loadConfig, ensureDir } from '@/lib/server/config';

export const dynamic = 'force-dynamic';

const CONTENT_DIR = path.join(process.cwd(), 'content');
const DATA_DIR = loadConfig().dataDir;
const REVIEW_FILE = path.join(DATA_DIR, 'quotes_review.json');

function loadReviews(): Record<string, string> {
  try {
    if (fs.existsSync(REVIEW_FILE)) {
      return JSON.parse(fs.readFileSync(REVIEW_FILE, 'utf8'));
    }
  } catch (e) {
    console.error(`Could not read ${REVIEW_FILE}; starting with no reviews.`, e);
  }
  return {};
}

function saveReviews(reviews: Record<string, string>) {
  ensureDir(DATA_DIR);
  const tmp = `${REVIEW_FILE}.${randomUUID()}.tmp`; // own temp file: two saves at once never share one
  fs.writeFileSync(tmp, JSON.stringify(reviews, null, 2), 'utf8');
  fs.renameSync(tmp, REVIEW_FILE);
}

// GET /api/quotes -> list of quotes with merged review status
export async function GET() {
  try {
    const scholarsPath = path.join(CONTENT_DIR, 'scholars.json');
    const scholars = fs.existsSync(scholarsPath) ? JSON.parse(fs.readFileSync(scholarsPath, 'utf8')) : [];
    
    const quotesDir = path.join(CONTENT_DIR, 'quotes');
    let allQuotes: any[] = [];
    if (fs.existsSync(quotesDir)) {
      const files = fs.readdirSync(quotesDir).filter((f) => f.endsWith('.json'));
      for (const file of files) {
        const fileContent = JSON.parse(fs.readFileSync(path.join(quotesDir, file), 'utf8'));
        if (Array.isArray(fileContent)) {
          allQuotes = allQuotes.concat(fileContent);
        }
      }
    }

    const reviews = loadReviews();
    const quotesWithReview = allQuotes.map((q) => {
      const key = `${q.scholarId || 'al-tarefe'}_${q.id}`;
      return {
        ...q,
        status: reviews[key] || q.status || 'needs_checking',
      };
    });

    return NextResponse.json({ scholars, quotes: quotesWithReview });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

// PATCH /api/quotes -> update review status { scholarId, id, status }
export async function PATCH(req: Request) {
  try {
    let body;
    try { body = await req.json(); } catch { return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 }); }
    const { scholarId = 'al-tarefe', id, status } = body ?? {};
    if ((typeof id !== 'string' && typeof id !== 'number') || typeof scholarId !== 'string' || !['checked', 'needs_checking', 'wrong'].includes(status)) {
      return NextResponse.json({ error: 'Missing id or status' }, { status: 400 });
    }
    const key = `${scholarId}_${id}`;
    const reviews = loadReviews();
    reviews[key] = status;
    saveReviews(reviews);
    return NextResponse.json({ ok: true, key, status });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
