import { NextResponse } from 'next/server';
import { supabase } from '@/lib/db';
import { CPA_ID_BUCKET, extractCpaIdStoragePath } from '@/lib/cpa-id';
import { createTimeout, withTimeout } from '@/lib/security';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  return NextResponse.json(
    { error: 'Method not allowed. Use DELETE.' },
    { status: 405 }
  );
}

export async function DELETE(request: Request) {
  const { timeoutId, timeoutPromise } = createTimeout(30000);

  try {
    const { searchParams } = new URL(request.url);
    const urlParam = searchParams.get('url') || searchParams.get('path') || '';
    const path = extractCpaIdStoragePath(urlParam);

    if (!path) {
      clearTimeout(timeoutId);
      return NextResponse.json(
        { error: 'A valid CPA ID image URL is required.' },
        { status: 400 }
      );
    }

    const { error: storageError } = await withTimeout(
      supabase.storage.from(CPA_ID_BUCKET).remove([path]),
      timeoutPromise
    ) as { error: any };

    if (storageError) {
      console.error('CPA ID storage delete error:', storageError);
      clearTimeout(timeoutId);
      return NextResponse.json(
        { error: 'Failed to delete PRC ID image from storage.' },
        { status: 500 }
      );
    }

    clearTimeout(timeoutId);
    return NextResponse.json({ success: true });
  } catch (error: any) {
    clearTimeout(timeoutId);

    if (error.name === 'AbortError') {
      return NextResponse.json(
        { error: 'Request timeout. Please try again.' },
        { status: 408 }
      );
    }

    console.error('CPA ID delete error:', error);
    return NextResponse.json(
      { error: 'Failed to delete PRC ID image.' },
      { status: 500 }
    );
  }
}
