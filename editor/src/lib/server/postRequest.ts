import { NextResponse } from 'next/server';
import { StorageError } from './storage';

export function expectedRevision(req: Request): number | undefined {
  const value = req.headers.get('if-match');
  if (value === null) return undefined; // compatibility with existing local scripts
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value))) throw new StorageError('Invalid post revision.', 400);
  return Number(value);
}

export function postError(error: unknown) {
  const status = error instanceof StorageError ? error.status : error instanceof SyntaxError ? 400 : 500;
  return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : 'Could not save the post.' }, { status });
}
