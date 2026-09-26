import { NextResponse } from 'next/server';
import { listPosts } from '@/lib/server/storage';

export const dynamic = 'force-dynamic';
export async function GET() { return NextResponse.json({ posts: listPosts() }); }
