import { NextResponse } from 'next/server';
import { supabase } from '@/lib/db';
import { getRegistrationLimitByConference } from '@/lib/config';
import { getConferenceByDomain, getConferenceByConfcode, getConferenceCode } from '@/lib/conference';
import { sendRegistrationConfirmation } from '@/lib/email';
import {
  validateRequestSize,
  validateContentType,
  createTimeout,
  withTimeout,
} from '@/lib/security';
import { isCpaIdPublicUrl } from '@/lib/cpa-id';

// Disable caching for this route to ensure fresh data
export const dynamic = 'force-dynamic';
export const revalidate = 0;

interface RegistrationData {
  CONFERENCE: string;
  PROVINCE: string;
  LGU: string;
  CONTACTPERSON: string;
  CONTACTNUMBER: string;
  EMAILADDRESS: string;
  DETAILCOUNT: string;
  [key: string]: string; // For dynamic participant fields
}

export async function POST(request: Request) {
  // Create timeout for request (30 seconds)
  const { abortController, timeoutId, timeoutPromise } = createTimeout(30000);

  try {
    // Validate Content-Type
    const contentTypeCheck = validateContentType(request, ['application/json']);
    if (!contentTypeCheck.isValid) {
      clearTimeout(timeoutId);
      return NextResponse.json(
        { error: contentTypeCheck.error },
        { status: 400 }
      );
    }

    // Validate request size (max 100KB for JSON payload)
    const sizeCheck = validateRequestSize(request, 100 * 1024); // 100KB
    if (!sizeCheck.isValid) {
      clearTimeout(timeoutId);
      return NextResponse.json(
        { error: sizeCheck.error },
        { status: 413 }
      );
    }

    const hostname = request.headers.get('host') || request.headers.get('x-forwarded-host');
    const { searchParams } = new URL(request.url);
    const confcodeParam = searchParams.get('confcode')?.trim();

    let conference = null;
    if (confcodeParam) {
      conference = await getConferenceByConfcode(confcodeParam);
    } else {
      conference = await getConferenceByDomain(hostname || undefined);
    }

    if (!conference) {
      clearTimeout(timeoutId);
      return NextResponse.json(
        { error: 'Conference not found for this domain or confcode. Please check your configuration.' },
        { status: 400 }
      );
    }

    const confcode = conference.confcode;
    const isAnc = (conference as { is_anc?: string | null }).is_anc?.toString().trim().toUpperCase() === 'Y';
    const haveTshirt = (conference as { have_tshirt?: string | null }).have_tshirt?.toString().trim().toUpperCase() !== 'N';
    const haveBarangay = (conference as { have_barangay?: string | null }).have_barangay?.toString().trim().toUpperCase() !== 'N';
    const hasCpd = (conference as { has_cpd?: string | null }).has_cpd?.toString().trim().toUpperCase() === 'Y';
    const closedConference = (conference as { closed_conference?: string | null }).closed_conference;
    if (closedConference && String(closedConference).toUpperCase().trim() === 'Y') {
      clearTimeout(timeoutId);
      return NextResponse.json(
        { error: 'Registration is now closed. Thank you for your interest.' },
        { status: 400 }
      );
    }
    // console.log(`=== Submitting Registration for Conference: ${confcode} (${conference.name}) ===`);

    // Parse request body
    const formData: RegistrationData = await request.json();
    
    // Check registration count - filter by conference (paginate to count ALL records, not just first 1000)
    // Note: regd table now uses regid (not regnum) as foreign key to regh
    const regdPageSize = 1000;
    let regdData: any[] = [];
    let regdPage = 0;
    let hasMoreRegd = true;

    while (hasMoreRegd) {
      const { data: regdPageData, error: regdError } = await withTimeout(
        supabase
          .from('regd')
          .select(`
            regid,
            confcode,
            province,
            lgu,
            regh!left(regid, status, confcode)
          `)
          .eq('confcode', confcode)
          .range(regdPage * regdPageSize, (regdPage + 1) * regdPageSize - 1),
        timeoutPromise
      ) as { data: any[] | null; error: any };

      if (regdError) {
        console.error('Database error:', regdError);
        clearTimeout(timeoutId);
        return NextResponse.json(
          { error: 'Failed to check registration status' },
          { status: 500 }
        );
      }

      if (regdPageData && regdPageData.length > 0) {
        regdData = regdData.concat(regdPageData);
        hasMoreRegd = regdPageData.length === regdPageSize;
        regdPage++;
      } else {
        hasMoreRegd = false;
      }
    }

    // Filter records where status is PENDING or APPROVED and same conference
    const validRecords = regdData.filter((record: any) => {
      if (record.confcode !== confcode) {
        return false;
      }
      const regh = Array.isArray(record.regh) ? record.regh[0] : record.regh;
      // Only count records that have a regh record with status
      if (!regh) {
        return false;
      }
      if (regh.confcode && regh.confcode !== confcode) {
        return false;
      }
      const status = (regh.status || '').toString().toUpperCase().trim();
      return status === 'PENDING' || status === 'APPROVED';
    });

    const regcount = validRecords.length;
    const limit = await getRegistrationLimitByConference(confcode);

    // console.log(`Total regd records: ${regdData?.length || 0}`);
    // console.log(`Valid records (PENDING/APPROVED only): ${regcount}`);
    // console.log(`Registration Count: ${regcount}`);
    // console.log(`Registration Limit: ${limit}`);
    // console.log('==========================================');

    // Check if registration is open (registration closes when count >= limit)
    if (regcount >= limit) {
      // console.log(
      //   `Registration closed: current count=${regcount}, limit=${limit}`
      // );
      clearTimeout(timeoutId);
      return NextResponse.json(
        { 
          error: 'Registration is already closed',
          currentCount: regcount,
          limit: limit
        },
        { status: 400 }
      );
    }

    const province = (formData.PROVINCE || '').toString().trim().toUpperCase();
    const lgu = (formData.LGU || '').toString().trim().toUpperCase();
    const detailcount = parseInt(String(formData.DETAILCOUNT || '0'), 10) || 0;

    // Note: Conference and LGU/province limit checks are now done inside submit_registration_atomic RPC
    // under advisory lock to ensure accurate counts for concurrent submissions. The pre-check above
    // (conference limit) is kept as a quick filter, but the RPC is authoritative.

    const contactperson = (formData.CONTACTPERSON || '').toString().trim().toUpperCase();
    const contactnum = (formData.CONTACTNUMBER || '').toString().trim().toUpperCase();
    const email = (formData.EMAILADDRESS || '').toString().trim().toLowerCase();

    // Confcodes to check for duplicate participants: current + linked_conference (comma-separated)
    const linkedRaw = (conference as { linked_conference?: string | null }).linked_conference || '';
    const linkedConfcodes = linkedRaw
      .split(',')
      .map((c: string) => c.trim())
      .filter((c: string) => c.length > 0 && c !== confcode);
    // Build Manila time for regdate (UTC+8)
    const getManilaTime = (): string => {
      const now = new Date();
      const manilaOffset = 8 * 60;
      const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
      const manilaTime = new Date(utc + (manilaOffset * 60000));
      const y = manilaTime.getFullYear();
      const m = String(manilaTime.getMonth() + 1).padStart(2, '0');
      const d = String(manilaTime.getDate()).padStart(2, '0');
      const h = String(manilaTime.getHours()).padStart(2, '0');
      const min = String(manilaTime.getMinutes()).padStart(2, '0');
      const s = String(manilaTime.getSeconds()).padStart(2, '0');
      return `${y}-${m}-${d} ${h}:${min}:${s}`;
    };
    const regdate = getManilaTime();

    let barangayPositionNames = new Set<string>();
    if (!isAnc && !haveBarangay) {
      const { data: barangayPositions, error: barangayPositionsError } = await withTimeout(
        supabase
          .from('positions')
          .select('name, lvl')
          .eq('lvl', 'BGY'),
        timeoutPromise
      ) as { data: { name: string; lvl: string | null }[] | null; error: any };

      if (barangayPositionsError) {
        console.error('Error fetching barangay positions:', barangayPositionsError);
        clearTimeout(timeoutId);
        return NextResponse.json(
          { error: 'Failed to validate participant positions. Please try again.' },
          { status: 500 }
        );
      }

      barangayPositionNames = new Set(
        (barangayPositions || []).map((row) => (row.name || '').toString().trim().toUpperCase())
      );
    }

    // Build participants array for atomic RPC (duplicate check + insert under advisory lock)
    const participants: Record<string, string | null>[] = [];
    for (let i = 0; i < detailcount; i++) {
      const expirydateStr = (formData[`EXPIRYDATE|${i}`] || '').toString().trim();
      let expirydate: string | null = null;
      if (expirydateStr) {
        const dateObj = new Date(expirydateStr);
        if (!isNaN(dateObj.getTime())) expirydate = dateObj.toISOString().split('T')[0];
      }
      const birthdateStr = (formData[`BIRTHDATE|${i}`] || '').toString().trim();
      let dateofbirth: string | null = null;
      if (birthdateStr) {
        const dateObj = new Date(birthdateStr);
        if (!isNaN(dateObj.getTime())) dateofbirth = dateObj.toISOString().split('T')[0];
      }
      const prcnum = (formData[`PRCNUM|${i}`] || '').toString().trim().toUpperCase();
      const participantEmail = (formData[`EMAIL|${i}`] || '').toString().trim().toLowerCase();
      const participantContact = (formData[`CONTACTNUMBER|${i}`] || '').toString().trim();
      const isCpa = hasCpd && (
        (formData[`CPA|${i}`] || '').toString().trim().toUpperCase() === 'Y' ||
        (!!prcnum && !!dateofbirth)
      );
      if (isCpa) {
        if (!prcnum) {
          clearTimeout(timeoutId);
          return NextResponse.json(
            { error: `Participant ${i + 1}: PRC ID No. is required for CPA.` },
            { status: 400 }
          );
        }
        if (!dateofbirth) {
          clearTimeout(timeoutId);
          return NextResponse.json(
            { error: `Participant ${i + 1}: Birth Date is required for CPA.` },
            { status: 400 }
          );
        }
        if (!expirydate) {
          clearTimeout(timeoutId);
          return NextResponse.json(
            { error: `Participant ${i + 1}: Expiry Date is required for CPA.` },
            { status: 400 }
          );
        }
        if (!participantEmail) {
          clearTimeout(timeoutId);
          return NextResponse.json(
            { error: `Participant ${i + 1}: Email Address is required for CPA.` },
            { status: 400 }
          );
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(participantEmail)) {
          clearTimeout(timeoutId);
          return NextResponse.json(
            { error: `Participant ${i + 1}: A valid Email Address is required for CPA.` },
            { status: 400 }
          );
        }
        if (!/^09\d{9}$/.test(participantContact)) {
          clearTimeout(timeoutId);
          return NextResponse.json(
            { error: `Participant ${i + 1}: Contact No. must start with 09 and be exactly 11 digits.` },
            { status: 400 }
          );
        }
      }
      const cpaIdUrl = (formData[`CPAIDURL|${i}`] || '').toString().trim();
      if (isCpa && !cpaIdUrl) {
        clearTimeout(timeoutId);
        return NextResponse.json(
          { error: `Participant ${i + 1}: PRC ID image is required for CPA.` },
          { status: 400 }
        );
      }
      if (cpaIdUrl && !isCpa) {
        clearTimeout(timeoutId);
        return NextResponse.json(
          { error: `Participant ${i + 1}: PRC ID image is only allowed for CPA participants.` },
          { status: 400 }
        );
      }
      if (cpaIdUrl && !isCpaIdPublicUrl(cpaIdUrl)) {
        clearTimeout(timeoutId);
        return NextResponse.json(
          { error: `Participant ${i + 1}: PRC ID image URL is invalid.` },
          { status: 400 }
        );
      }
      const provincialleague = (formData[`PROVINCIALLEAGUE|${i}`] || '').toString().trim().toUpperCase() || null;
      const phalgamember = (formData[`MEMBER|${i}`] || '').toString().trim().toUpperCase() === 'Y' ? 'Y' : null;
      const food_preference = (formData[`FOOD_PREFERENCE|${i}`] || '').toString().trim().toUpperCase();
      if (food_preference !== 'ANY DISH' && food_preference !== 'NON PORK') {
        clearTimeout(timeoutId);
        return NextResponse.json(
          { error: `Participant ${i + 1}: Food Preference is required and must be ANY DISH or NON PORK.` },
          { status: 400 }
        );
      }
      const tshirtsizeRaw = (formData[`TSHIRTSIZE|${i}`] || '').toString().trim().toUpperCase();
      if (haveTshirt && !tshirtsizeRaw) {
        clearTimeout(timeoutId);
        return NextResponse.json(
          { error: `Participant ${i + 1}: T-Shirt Size is required.` },
          { status: 400 }
        );
      }
      const designation = (formData[`DESIGNATION|${i}`] || '').toString().trim().toUpperCase();
      if (!isAnc && !haveBarangay && barangayPositionNames.has(designation)) {
        clearTimeout(timeoutId);
        return NextResponse.json(
          { error: `Participant ${i + 1}: This position is not available for this conference.` },
          { status: 400 }
        );
      }
      const participantProvince = (formData[`PROVINCE|${i}`] || province).toString().trim().toUpperCase();
      participants.push({
        lastname: (formData[`LASTNAME|${i}`] || '').toString().trim().toUpperCase(),
        firstname: (formData[`FIRSTNAME|${i}`] || '').toString().trim().toUpperCase(),
        middleinit: (formData[`MI|${i}`] || '').toString().trim().toUpperCase(),
        suffix: (formData[`SUFFIX|${i}`] || '').toString().trim().toUpperCase() || null,
        designation,
        brgy: haveBarangay ? (formData[`BRGY|${i}`] || '').toString().trim().toUpperCase() : '',
        lgu: (formData[`LGU|${i}`] || lgu).toString().trim().toUpperCase(),
        province: participantProvince,
        tshirtsize: haveTshirt ? tshirtsizeRaw : null,
        contactnum: participantContact,
        prcnum,
        expirydate,
        dateofbirth,
        provincialleague,
        phalgamember,
        food_preference,
        email: participantEmail,
        cpa_id_url: isCpa ? (cpaIdUrl || null) : null
      });
    }

    // ANC rule: block registration if any submitted participant matches an existing (Province + LGU) pair
    // among PENDING/APPROVED registrations for this conference.
    if (isAnc) {
      const existingPairs = new Set(
        validRecords
          .map(r => ({
            province: (r.province || '').toString().trim().toUpperCase(),
            lgu: (r.lgu || '').toString().trim().toUpperCase(),
          }))
          .filter(x => x.province && x.lgu)
          .map(x => `${x.province}|${x.lgu}`)
      );

      for (const p of participants) {
        const prov = (p.province || '').toString().trim().toUpperCase();
        const lg = (p.lgu || '').toString().trim().toUpperCase();
        if (!prov || !lg) continue;
        const key = `${prov}|${lg}`;
        if (existingPairs.has(key)) {
          clearTimeout(timeoutId);
          return NextResponse.json(
            { error: `Cannot register. Existing participant already registered for Province "${prov}" and LGU "${lg}".` },
            { status: 400 }
          );
        }
      }
    }

    // Resolve province PSGC for RPC (for PROV limit check under lock)
    let provincePsgcForRpc: string | null = null;
    if (province) {
      const { data: provRow } = await withTimeout(
        supabase
          .from('lgus')
          .select('psgc')
          .eq('geolevel', 'PROV')
          .ilike('lguname', province)
          .limit(1)
          .maybeSingle(),
        timeoutPromise
      ) as { data: { psgc?: string } | null };
      if (provRow?.psgc) provincePsgcForRpc = String(provRow.psgc).trim();
    }

    const payload = {
      confcode,
      linked_confcodes: linkedConfcodes.join(','),
      province,
      lgu,
      contactperson,
      contactnum,
      email,
      regdate,
      prefix: (conference as { prefix?: string | null }).prefix ?? null,
      province_psgc: provincePsgcForRpc,
      lgu_psgc: String(formData.LGU_PSGC || formData.PSGC || '').trim() || null,
      participants
    };

    const { data: rpcData, error: rpcError } = await withTimeout(
      supabase.rpc('submit_registration_atomic', { payload }),
      timeoutPromise
    ) as { data: { regid: string } | null; error: { message?: string } | null };

    if (rpcError) {
      clearTimeout(timeoutId);
      const msg = (rpcError as { message?: string }).message ?? '';
      const isDuplicate = /already exists|Duplicate participant|only register once/i.test(msg);
      const isLimitReached = /Registration limit.*has been reached|Not enough slots|All slots are fully taken|All slots are full/i.test(msg);
      if (isDuplicate) {
        return NextResponse.json({ error: msg }, { status: 400 });
      }
      if (isLimitReached) {
        // Extract available slots from message if present (format: "Available slots: X.")
        const availableSlotsMatch = msg.match(/Available slots:\s*(\d+)/i);
        const availableSlots = availableSlotsMatch ? parseInt(availableSlotsMatch[1], 10) : undefined;
        return NextResponse.json(
          availableSlots !== undefined ? { error: msg, availableSlots } : { error: msg },
          { status: 400 }
        );
      }
      return NextResponse.json(
        { error: 'Failed to submit registration' },
        { status: 500 }
      );
    }
    if (!rpcData?.regid) {
      clearTimeout(timeoutId);
      return NextResponse.json(
        { error: 'Failed to submit registration' },
        { status: 500 }
      );
    }

    const regId = rpcData.regid;

    // Ensure ANC-specific fields are saved to regd even if the RPC doesn't map them yet
    // (PRC/expiry may already be handled by the RPC; we only backfill the new columns.)
    try {
      const { data: insertedDetails, error: insertedDetailsError } = await withTimeout(
        supabase
          .from('regd')
          .select('linenum')
          .eq('regid', regId)
          .eq('confcode', confcode)
          .order('linenum', { ascending: true }),
        timeoutPromise
      ) as { data: Array<{ linenum: number }> | null; error: any };

      if (insertedDetailsError) {
        console.error('Failed to read inserted regd rows:', insertedDetailsError);
        throw new Error('Failed to save additional registration details.');
      }

      const linenums = (insertedDetails || []).map(r => r.linenum);
      for (let i = 0; i < Math.min(linenums.length, participants.length); i++) {
        const linenum = linenums[i];
        const row = participants[i] as any;
        const { error: updateErr } = await withTimeout(
          supabase
            .from('regd')
            .update({
              provincialleague: row.provincialleague ?? null,
              phalgamember: row.phalgamember ?? null,
              food_preference: row.food_preference ?? null,
              dateofbirth: row.dateofbirth ?? null,
              prcnum: row.prcnum || null,
              expirydate: row.expirydate ?? null,
              email: row.email || null,
              contactnum: row.contactnum || null,
              cpa_id_url: row.cpa_id_url || null,
            })
            .eq('regid', regId)
            .eq('confcode', confcode)
            .eq('linenum', linenum),
          timeoutPromise
        ) as { error: any };

        if (updateErr) {
          console.error('Failed to update regd ANC fields:', updateErr);
          const missingCpaIdColumn = /cpa_id_url/i.test(updateErr.message || '') || /cpa_id_url/i.test(updateErr.details || '');
          throw new Error(
            missingCpaIdColumn
              ? 'CPA ID column is not configured. Please run sql/setup_cpa_id_storage.sql.'
              : 'Failed to save additional registration details.'
          );
        }
      }
    } catch (e) {
      clearTimeout(timeoutId);
      const message = e instanceof Error ? e.message : 'Failed to save additional registration details.';
      return NextResponse.json({ error: message }, { status: 500 });
    }

    // Send confirmation email (non-blocking - registration succeeds even if email fails)
    try {
      const emailResult = await sendRegistrationConfirmation({
        transId: regId, // Use regId but keep parameter name as transId for backward compatibility
        email: email,
        contactPerson: contactperson,
        province: province,
        lgu: lgu,
        contactNumber: contactnum,
        regdate: regdate,
        participantCount: detailcount,
        viewUrl: process.env.NEXT_PUBLIC_APP_URL 
          ? `${process.env.NEXT_PUBLIC_APP_URL}/view/${regId}${confcode ? `?confcode=${encodeURIComponent(confcode)}` : ''}`
          : undefined,
        conferenceName: conference.name || undefined,
        confcode: confcode
      });

      if (emailResult.success) {
        // console.log('Confirmation email sent successfully to:', email);
      } else {
        console.warn('Failed to send confirmation email:', emailResult.error);
        // Don't fail registration if email fails
      }
    } catch (emailError) {
      console.error('Error sending confirmation email:', emailError);
      // Don't fail registration if email fails
    }

    clearTimeout(timeoutId);
    return NextResponse.json({
      success: true,
      message: `Your registration was successful. Your Registration ID is ${regId}.`,
      transId: regId, // Keep as transId for backward compatibility with frontend
      regId: regId, // Also include as regId for new code
      conference: {
        confcode: confcode,
        name: conference.name
      }
    });
  } catch (error: any) {
    clearTimeout(timeoutId);
    
    // Handle timeout/abort errors
    if (error.name === 'AbortError' || abortController.signal.aborted) {
      console.error('Request timeout:', error);
      return NextResponse.json(
        { error: 'Request timeout. Please try again.' },
        { status: 408 }
      );
    }

    console.error('Registration error:', error);
    return NextResponse.json(
      { error: 'Failed to submit registration' },
      { status: 500 }
    );
  }
}

