import { NextResponse } from 'next/server';
import { supabase } from '@/lib/db';
import { getConferenceByDomain, getConferenceByConfcode } from '@/lib/conference';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function parseExcludePsgcSet(excludePsgcRaw: string | null | undefined): Set<string> {
  if (!excludePsgcRaw || excludePsgcRaw.trim() === '') return new Set();
  return new Set(
    excludePsgcRaw
      .split(',')
      .map(p => p.trim())
      .filter(p => p !== '')
  );
}

function isExcludedPsgc(psgc: string | null | undefined, excludeSet: Set<string>): boolean {
  if (!psgc || excludeSet.size === 0) return false;
  const code = psgc.toString().trim();
  if (excludeSet.has(code)) return true;

  // Province-level exclude codes typically end with 00000 (e.g. 0630200000).
  // Match those against this province's first 5 digits so padding differences still work.
  // Municipality/city exclude codes (not ending in 00000) must not hide whole provinces.
  if (code.length >= 5) {
    const provinceKey = code.substring(0, 5);
    for (const excluded of Array.from(excludeSet)) {
      if (excluded.length >= 5 && /0{5}$/.test(excluded) && excluded.substring(0, 5) === provinceKey) {
        return true;
      }
    }
  }
  return false;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const confcodeParam = searchParams.get('confcode')?.trim();
    const hostname = request.headers.get('host') || request.headers.get('x-forwarded-host');

    const conference = confcodeParam
      ? await getConferenceByConfcode(confcodeParam)
      : await getConferenceByDomain(hostname || undefined);

    if (!conference) {
      console.error('=== Fetch Provinces Error: Conference not found ===');
      return NextResponse.json(
        { error: 'Conference not found for this domain' },
        { status: 404 }
      );
    }

    const excludePsgcSet = parseExcludePsgcSet(conference.exclude_psgc);

    // include_psgc filters LGUs only (see get-lgus); provinces use psgc + exclude_psgc.

    // No psgc filter: return all provinces (or empty)
    if (!conference.psgc || conference.psgc.trim() === '') {
      const { data: allProvincesData, error: allError } = await supabase
        .from('lgus')
        .select('lguname, psgc')
        .eq('geolevel', 'PROV')
        .order('lguname', { ascending: true });

      if (allError) {
        console.error('Database error fetching all provinces:', allError);
        return NextResponse.json(
          { error: 'Failed to fetch provinces' },
          { status: 500 }
        );
      }

      const provinces =
        allProvincesData
          ?.filter((row) => row.lguname && !isExcludedPsgc(row.psgc, excludePsgcSet))
          .map((row) => row.lguname) ?? [];

      // Add fixed city class provinces at the top
      const fixedCityClasses = ['HIGHLY URBANIZED CITY'];

      // Sort provinces alphabetically
      provinces.sort((a, b) => a.localeCompare(b));

      // Combine fixed provinces at the top with fetched provinces
      const finalProvinces = [...fixedCityClasses, ...provinces];

      return NextResponse.json(finalProvinces, {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
          'Pragma': 'no-cache',
          'Expires': '0'
        }
      });
    }

    // Parse comma-separated PSGC prefixes
    const psgcPrefixes = conference.psgc
      .split(',')
      .map(p => p.trim())
      .filter(p => p !== '');

    if (psgcPrefixes.length === 0) {
      return NextResponse.json([], {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
          'Pragma': 'no-cache',
          'Expires': '0'
        }
      });
    }

    // Build query to filter provinces by PSGC prefixes
    // PSGC in lgus table should start with one of the prefixes, and geolevel = 'PROV'
    const allProvinces: string[] = [];
    const seenProvinces = new Set<string>();

    // Query for each PSGC prefix
    for (const prefix of psgcPrefixes) {
      const { data, error } = await supabase
        .from('lgus')
        .select('lguname, psgc')
        .eq('geolevel', 'PROV')
        .ilike('psgc', `${prefix}%`)
        .order('lguname', { ascending: true });

      if (error) {
        console.error(`Database error fetching provinces for PSGC prefix ${prefix}:`, error);
        continue; // Skip this prefix if there's an error
      }

      if (data) {
        for (const row of data) {
          if (
            row.psgc &&
            row.psgc.startsWith(prefix) &&
            row.lguname &&
            !isExcludedPsgc(row.psgc, excludePsgcSet)
          ) {
            if (!seenProvinces.has(row.lguname)) {
              seenProvinces.add(row.lguname);
              allProvinces.push(row.lguname);
            }
          }
        }
      }
    }

    // Sort provinces alphabetically
    allProvinces.sort((a, b) => a.localeCompare(b));

    // Add fixed city class provinces at the top
    const fixedCityClasses = ['HIGHLY URBANIZED CITY'];

    // Combine fixed provinces at the top with fetched provinces
    const finalProvinces = [...fixedCityClasses, ...allProvinces];

    return NextResponse.json(finalProvinces, {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        'Pragma': 'no-cache',
        'Expires': '0'
      }
    });
  } catch (error: any) {
    console.error('=== API Error Fetching Provinces ===');
    console.error('Error:', error);
    console.error('Error message:', error?.message);
    console.error('Error stack:', error?.stack);
    console.error('====================================');
    return NextResponse.json(
      { error: 'Failed to fetch provinces', details: error?.message },
      { status: 500 }
    );
  }
}
