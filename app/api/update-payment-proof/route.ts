import { NextResponse } from 'next/server';
import { supabase } from '@/lib/db';
// @ts-ignore - sharp has built-in types but TypeScript may not recognize them in some environments
import sharp from 'sharp';
import { getConferenceByConfcode } from '@/lib/conference';
import {
  validateRequestSize,
  validateContentType,
  createTimeout,
  withTimeout,
} from '@/lib/security';
import {
  isMissingDepositSplitColumn,
  legacyDepositWrite,
  parseDepositDate,
  parseDepositTime,
  splitDepositWrite,
} from '@/lib/deposit-fields';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function extractStorageFilename(url?: string | null): string | null {
  if (!url) return null;
  try {
    if (url.includes('payment-proofs/')) {
      const pathAfterBucket = url.substring(url.indexOf('payment-proofs/') + 'payment-proofs/'.length);
      return pathAfterBucket.split('?')[0] || null;
    }
    const urlParts = url.split('/');
    return urlParts[urlParts.length - 1]?.split('?')[0] || null;
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  const { abortController, timeoutId, timeoutPromise } = createTimeout(30000);

  try {
    const contentTypeCheck = validateContentType(request, ['multipart/form-data']);
    if (!contentTypeCheck.isValid) {
      clearTimeout(timeoutId);
      return NextResponse.json(
        { error: contentTypeCheck.error },
        { status: 400 }
      );
    }

    const sizeCheck = validateRequestSize(request, 11 * 1024 * 1024);
    if (!sizeCheck.isValid) {
      clearTimeout(timeoutId);
      return NextResponse.json(
        { error: sizeCheck.error },
        { status: 413 }
      );
    }

    // @ts-ignore - formData now takes no arguments as of standard fetch
    const formData = await request.formData();
    const fileValue = formData.get('file');
    const file = fileValue instanceof File && fileValue.size > 0 ? fileValue : null;
    const transIdValue = formData.get('transId');
    const regIdValue = formData.get('regId');
    const confcodeValue = formData.get('confcode');
    const linenumValue = formData.get('linenum');
    const referenceNoValue = formData.get('referenceNo');
    const depositDateValue = formData.get('depositDate') || formData.get('depositDateTime');
    const depositTimeValue = formData.get('depositTime');
    const regId = (typeof transIdValue === 'string' ? transIdValue : null) ||
                  (typeof regIdValue === 'string' ? regIdValue : null);

    if (!regId) {
      clearTimeout(timeoutId);
      return NextResponse.json(
        { error: 'Registration ID is required' },
        { status: 400 }
      );
    }

    const confcode = typeof confcodeValue === 'string' ? confcodeValue.trim() : '';
    if (!confcode) {
      clearTimeout(timeoutId);
      return NextResponse.json(
        { error: 'Conference code is required' },
        { status: 400 }
      );
    }

    const linenum = linenumValue ? parseInt(String(linenumValue), 10) : NaN;
    if (isNaN(linenum) || linenum < 1) {
      clearTimeout(timeoutId);
      return NextResponse.json(
        { error: 'Line number is required' },
        { status: 400 }
      );
    }

    const referenceNo = typeof referenceNoValue === 'string' ? referenceNoValue.trim() : '';
    if (!referenceNo) {
      clearTimeout(timeoutId);
      return NextResponse.json(
        { error: 'Reference No. is required' },
        { status: 400 }
      );
    }
    if (referenceNo.length > 100) {
      clearTimeout(timeoutId);
      return NextResponse.json(
        { error: 'Reference No. must be 100 characters or less' },
        { status: 400 }
      );
    }

    const depositDateRaw = typeof depositDateValue === 'string' ? depositDateValue.trim() : '';
    if (!depositDateRaw) {
      clearTimeout(timeoutId);
      return NextResponse.json(
        { error: 'Date of Deposit is required' },
        { status: 400 }
      );
    }
    const depositDate = parseDepositDate(depositDateRaw);
    if (!depositDate) {
      clearTimeout(timeoutId);
      return NextResponse.json(
        { error: 'Date of Deposit is invalid' },
        { status: 400 }
      );
    }

    const depositTimeRaw = typeof depositTimeValue === 'string' ? depositTimeValue.trim() : '';
    if (!depositTimeRaw) {
      clearTimeout(timeoutId);
      return NextResponse.json(
        { error: 'Time of Deposit is required' },
        { status: 400 }
      );
    }
    const depositTime = parseDepositTime(depositTimeRaw);
    if (!depositTime) {
      clearTimeout(timeoutId);
      return NextResponse.json(
        { error: 'Time of Deposit must be in hh:mm:ss format' },
        { status: 400 }
      );
    }

    const conference = await getConferenceByConfcode(confcode);
    if ((conference?.payment_close || '').toString().trim().toUpperCase() === 'Y') {
      clearTimeout(timeoutId);
      return NextResponse.json(
        { error: 'Payment submission is now closed. Upload of proof of payment is no longer accepted.' },
        { status: 403 }
      );
    }

    const regIdString = regId.toUpperCase().trim();
    const { data: existingProof, error: verifyError } = await withTimeout(
      supabase
        .from('regdep')
        .select('*')
        .eq('regid', regIdString)
        .eq('confcode', confcode)
        .eq('linenum', linenum)
        .single(),
      timeoutPromise
    ) as { data: { payment_proof_url: string } | null; error: any };

    if (verifyError || !existingProof) {
      clearTimeout(timeoutId);
      return NextResponse.json(
        { error: 'Payment proof not found or does not belong to this registration' },
        { status: 404 }
      );
    }

    let fileUrl = existingProof.payment_proof_url;
    let newFilename: string | null = null;

    if (file) {
      const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'application/pdf'];
      if (!allowedTypes.includes(file.type)) {
        clearTimeout(timeoutId);
        return NextResponse.json(
          { error: 'Invalid file type. Please upload an image (JPEG, PNG, GIF) or PDF file.' },
          { status: 400 }
        );
      }

      const maxSize = 10 * 1024 * 1024;
      if (file.size > maxSize) {
        clearTimeout(timeoutId);
        return NextResponse.json(
          { error: 'File size must be less than 10MB.' },
          { status: 400 }
        );
      }

      const bytes = await file.arrayBuffer();
      let buffer: Buffer = Buffer.from(bytes);
      let optimizedMimeType = file.type;
      let fileExtension = file.name.split('.').pop() || (file.type === 'application/pdf' ? 'pdf' : 'jpg');

      const isImage = file.type.startsWith('image/');
      if (isImage) {
        try {
          let sharpImage = sharp(buffer);
          const metadata = await sharpImage.metadata();
          const maxDimension = 2048;

          if (metadata.width && metadata.height) {
            if (metadata.width > maxDimension || metadata.height > maxDimension) {
              sharpImage = sharpImage.resize(maxDimension, maxDimension, {
                fit: 'inside',
                withoutEnlargement: true
              });
            }
          }

          if (file.type === 'image/jpeg' || file.type === 'image/jpg') {
            buffer = await sharpImage
              .jpeg({
                quality: 92,
                progressive: true,
                mozjpeg: true
              })
              .toBuffer() as Buffer;
            optimizedMimeType = 'image/jpeg';
            fileExtension = 'jpg';
          } else if (file.type === 'image/png') {
            buffer = await sharpImage
              .png({
                compressionLevel: 9,
                adaptiveFiltering: true,
                palette: metadata.channels === 4 || metadata.channels === 3
              })
              .toBuffer() as Buffer;
            optimizedMimeType = 'image/png';
            fileExtension = 'png';
          } else if (file.type === 'image/gif') {
            if (!metadata.pages || metadata.pages === 1) {
              buffer = await sharpImage
                .png({
                  compressionLevel: 9,
                  adaptiveFiltering: true
                })
                .toBuffer() as Buffer;
              optimizedMimeType = 'image/png';
              fileExtension = 'png';
            }
          }
        } catch (optimizationError) {
          console.error('Image optimization error:', optimizationError);
          buffer = Buffer.from(bytes);
          optimizedMimeType = file.type;
          fileExtension = file.name.split('.').pop() || (file.type === 'application/pdf' ? 'pdf' : 'jpg');
        }
      }

      const timestamp = Date.now();
      const randomSuffix = Math.random().toString(36).substring(2, 9);
      newFilename = `payment-proof-${regIdString}-${timestamp}-${randomSuffix}.${fileExtension}`;

      const { error: uploadError } = await withTimeout(
        supabase.storage
          .from('payment-proofs')
          .upload(newFilename, buffer, {
            contentType: optimizedMimeType,
            cacheControl: '3600'
          }),
        timeoutPromise
      ) as { data: { path: string } | null; error: any };

      if (uploadError) {
        console.error('Supabase storage error:', uploadError);
        clearTimeout(timeoutId);
        return NextResponse.json(
          { error: 'Failed to upload file to storage: ' + uploadError.message },
          { status: 500 }
        );
      }

      const { data: urlData } = supabase.storage
        .from('payment-proofs')
        .getPublicUrl(newFilename);

      fileUrl = urlData.publicUrl;
      if (!fileUrl || fileUrl.includes('undefined')) {
        try {
          await supabase.storage.from('payment-proofs').remove([newFilename]);
        } catch (deleteError) {
          console.error('Failed to delete uploaded file:', deleteError);
        }
        clearTimeout(timeoutId);
        return NextResponse.json(
          { error: 'Failed to generate file URL. Please ensure the storage bucket exists.' },
          { status: 500 }
        );
      }
    }

    let updateResult = await withTimeout(
      supabase
        .from('regdep')
        .update({
          reference_no: referenceNo,
          ...splitDepositWrite(depositDate, depositTime),
          payment_proof_url: fileUrl
        })
        .eq('regid', regIdString)
        .eq('confcode', confcode)
        .eq('linenum', linenum),
      timeoutPromise
    ) as { error: any };
    if (updateResult.error && isMissingDepositSplitColumn(updateResult.error)) {
      updateResult = await withTimeout(
        supabase
          .from('regdep')
          .update({
            reference_no: referenceNo,
            ...legacyDepositWrite(depositDate, depositTime),
            payment_proof_url: fileUrl
          })
          .eq('regid', regIdString)
          .eq('confcode', confcode)
          .eq('linenum', linenum),
        timeoutPromise
      ) as { error: any };
    }
    const { error: updateError } = updateResult;

    if (updateError) {
      console.error('Database update error:', updateError);
      if (newFilename) {
        try {
          await supabase.storage.from('payment-proofs').remove([newFilename]);
        } catch (deleteError) {
          console.error('Failed to delete uploaded file:', deleteError);
        }
      }
      clearTimeout(timeoutId);
      return NextResponse.json(
        { error: 'Failed to update payment proof: ' + (updateError.message || 'Unknown error') },
        { status: 500 }
      );
    }

    if (newFilename) {
      const oldFilename = extractStorageFilename(existingProof.payment_proof_url);
      if (oldFilename && oldFilename !== newFilename) {
        try {
          await supabase.storage.from('payment-proofs').remove([oldFilename]);
        } catch (deleteError) {
          console.error('Failed to delete previous payment proof file:', deleteError);
        }
      }
    }

    clearTimeout(timeoutId);
    return NextResponse.json({
      success: true,
      url: fileUrl,
      message: 'Payment proof updated successfully'
    });
  } catch (error: any) {
    clearTimeout(timeoutId);

    if (error.name === 'AbortError' || abortController.signal.aborted) {
      console.error('Request timeout:', error);
      return NextResponse.json(
        { error: 'Request timeout. Please try again.' },
        { status: 408 }
      );
    }

    console.error('Update error:', error);
    return NextResponse.json(
      { error: 'Failed to update payment proof: ' + (error?.message || 'Unknown error') },
      { status: 500 }
    );
  }
}
