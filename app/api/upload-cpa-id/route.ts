import { NextResponse } from 'next/server';
import { supabase } from '@/lib/db';
// @ts-ignore - sharp has built-in types but TypeScript may not recognize them in some environments
import sharp from 'sharp';
import {
  CPA_ID_BUCKET,
  CPA_ID_MAX_BYTES,
  isAllowedCpaIdFile,
  looksLikeJpegOrPng,
} from '@/lib/cpa-id';
import {
  validateRequestSize,
  validateContentType,
  createTimeout,
  withTimeout,
} from '@/lib/security';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const maxDuration = 60;

export async function POST(request: Request) {
  const { timeoutId, timeoutPromise } = createTimeout(60000);

  try {
    const contentTypeCheck = validateContentType(request, ['multipart/form-data']);
    if (!contentTypeCheck.isValid) {
      clearTimeout(timeoutId);
      return NextResponse.json(
        { error: contentTypeCheck.error },
        { status: 400 }
      );
    }

    const sizeCheck = validateRequestSize(request, 21 * 1024 * 1024);
    if (!sizeCheck.isValid) {
      clearTimeout(timeoutId);
      return NextResponse.json(
        { error: 'PRC ID image must be 20MB or smaller.' },
        { status: 413 }
      );
    }

    const formData = await request.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      clearTimeout(timeoutId);
      return NextResponse.json(
        { error: 'No file provided' },
        { status: 400 }
      );
    }

    const fileCheck = isAllowedCpaIdFile(file);
    if (!fileCheck.ok) {
      clearTimeout(timeoutId);
      return NextResponse.json(
        { error: fileCheck.error },
        { status: 400 }
      );
    }

    if (file.size > CPA_ID_MAX_BYTES) {
      clearTimeout(timeoutId);
      return NextResponse.json(
        { error: 'PRC ID image must be 20MB or smaller.' },
        { status: 400 }
      );
    }

    const bytes = await file.arrayBuffer();
    let buffer: Buffer = Buffer.from(bytes);

    if (!looksLikeJpegOrPng(buffer)) {
      clearTimeout(timeoutId);
      return NextResponse.json(
        { error: 'PRC ID image must be a JPEG, JPG, or PNG file.' },
        { status: 400 }
      );
    }

    let optimizedMimeType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
    let fileExtension = optimizedMimeType === 'image/png' ? 'png' : 'jpg';

    try {
      let sharpImage = sharp(buffer);
      const metadata = await sharpImage.metadata();
      const maxDimension = 2048;

      if (metadata.width && metadata.height) {
        if (metadata.width > maxDimension || metadata.height > maxDimension) {
          sharpImage = sharpImage.resize(maxDimension, maxDimension, {
            fit: 'inside',
            withoutEnlargement: true,
          });
        }
      }

      if (metadata.format === 'png' || file.type === 'image/png') {
        buffer = await sharpImage
          .png({
            compressionLevel: 9,
            adaptiveFiltering: true,
            palette: metadata.channels === 4 || metadata.channels === 3,
          })
          .toBuffer() as Buffer;
        optimizedMimeType = 'image/png';
        fileExtension = 'png';
      } else {
        buffer = await sharpImage
          .jpeg({
            quality: 92,
            progressive: true,
            mozjpeg: true,
          })
          .toBuffer() as Buffer;
        optimizedMimeType = 'image/jpeg';
        fileExtension = 'jpg';
      }
    } catch (optimizationError) {
      console.error('CPA ID image optimization error:', optimizationError);
      buffer = Buffer.from(bytes);
      optimizedMimeType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
      fileExtension = optimizedMimeType === 'image/png' ? 'png' : 'jpg';
    }

    const timestamp = Date.now();
    const randomSuffix = Math.random().toString(36).substring(2, 9);
    const filename = `cpa-id-${timestamp}-${randomSuffix}.${fileExtension}`;

    const { error: uploadError } = await withTimeout(
      supabase.storage
        .from(CPA_ID_BUCKET)
        .upload(filename, buffer, {
          contentType: optimizedMimeType,
          cacheControl: '3600',
        }),
      timeoutPromise
    ) as { data: { path: string } | null; error: any };

    if (uploadError) {
      console.error('CPA ID storage error:', uploadError);
      clearTimeout(timeoutId);

      if (uploadError.message?.includes('Bucket not found') || uploadError.message?.includes('not found')) {
        return NextResponse.json(
          { error: 'Storage bucket "cpa" is not configured. Please run sql/setup_cpa_id_storage.sql.' },
          { status: 500 }
        );
      }

      if (uploadError.message?.includes('row-level security') || uploadError.message?.includes('RLS') || uploadError.message?.includes('policy')) {
        return NextResponse.json(
          { error: 'Storage RLS policy error. Please run sql/setup_cpa_id_storage.sql.' },
          { status: 500 }
        );
      }

      return NextResponse.json(
        { error: 'Failed to upload PRC ID image: ' + uploadError.message },
        { status: 500 }
      );
    }

    const { data: urlData } = supabase.storage
      .from(CPA_ID_BUCKET)
      .getPublicUrl(filename);

    const fileUrl = urlData.publicUrl;
    if (!fileUrl || fileUrl.includes('undefined')) {
      try {
        await supabase.storage.from(CPA_ID_BUCKET).remove([filename]);
      } catch (deleteError) {
        console.error('Failed to delete uploaded CPA ID:', deleteError);
      }
      clearTimeout(timeoutId);
      return NextResponse.json(
        { error: 'Failed to generate PRC ID image URL. Please ensure the cpa storage bucket exists.' },
        { status: 500 }
      );
    }

    clearTimeout(timeoutId);
    return NextResponse.json({
      success: true,
      url: fileUrl,
      path: filename,
    });
  } catch (error: any) {
    clearTimeout(timeoutId);

    if (error.name === 'AbortError') {
      return NextResponse.json(
        { error: 'Request timeout. Please try again.' },
        { status: 408 }
      );
    }

    console.error('CPA ID upload error:', error);
    return NextResponse.json(
      { error: 'Failed to upload PRC ID image: ' + (error?.message || 'Unknown error') },
      { status: 500 }
    );
  }
}
