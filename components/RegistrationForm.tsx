'use client';

import { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { toast } from 'sonner';
import CpaDetailsModal, { type CpaDraft } from '@/components/CpaDetailsModal';

interface Participant {
  id: number;
  lastName: string;
  firstName: string;
  middleInit: string;
  middleNameNotApplicable?: boolean;
  suffix: string;
  position: string;
  province?: string;
  lgu: string;
  barangay: string;
  prcNo?: string;
  expiryDate?: string;
  birthDate?: string;
  isCpa?: boolean;
  prcNotAvailable?: boolean;
  provincialLeague?: string;
  tshirt: string;
  member?: boolean;
  nonMember?: boolean;
  foodPreference?: string;
  contactNo?: string;
  email?: string;
  cpaIdFile?: File | null;
  cpaIdUrl?: string;
  cpaIdFileName?: string;
}

// Default provinces list as fallback if API fails
const DEFAULT_PROVINCES = [
  'ABRA', 'AGUSAN DEL NORTE', 'AGUSAN DEL SUR', 'AKLAN', 'ALBAY', 'ANTIQUE',
  'APAYAO', 'AURORA', 'BASILAN', 'BATAAN', 'BATANES', 'BATANGAS', 'BENGUET',
  'BILIRAN', 'BOHOL', 'BUKIDNON', 'BULACAN', 'CAGAYAN', 'CAMARINES NORTE',
  'CAMARINES SUR', 'CAMIGUIN', 'CAPIZ', 'CATANDUANES', 'CAVITE', 'CEBU',
  'COTABATO', 'DAVAO OCCIDENTAL', 'DAVAO ORIENTAL', 'DAVAO DE ORO',
  'DAVAO DEL NORTE', 'DAVAO DEL SUR', 'DINAGAT ISLANDS', 'EASTERN SAMAR',
  'GUIMARAS', 'IFUGAO', 'ILOCOS NORTE', 'ILOCOS SUR', 'ILOILO', 'ISABELA',
  'KALINGA', 'LA UNION', 'LAGUNA', 'LANAO DEL NORTE', 'LANAO DEL SUR', 'LEYTE',
  'MAGUINDANAO DEL NORTE', 'MAGUINDANAO DEL SUR', 'MARINDUQUE', 'MASBATE',
  'MISAMIS OCCIDENTAL', 'MISAMIS ORIENTAL', 'MOUNTAIN PROVINCE',
  'NEGROS OCCIDENTAL', 'NEGROS ORIENTAL', 'NORTHERN SAMAR', 'NUEVA ECIJA',
  'NUEVA VIZCAYA', 'OCCIDENTAL MINDORO', 'ORIENTAL MINDORO', 'PALAWAN',
  'PAMPANGA', 'PANGASINAN', 'QUEZON', 'QUIRINO', 'RIZAL', 'ROMBLON', 'SAMAR',
  'SARANGANI', 'SIQUIJOR', 'SORSOGON', 'SOUTH COTABATO', 'SOUTHERN LEYTE',
  'SULTAN KUDARAT', 'SULU', 'SURIGAO DEL NORTE', 'SURIGAO DEL SUR', 'TARLAC',
  'TAWI-TAWI', 'ZAMBALES', 'ZAMBOANGA SIBUGAY', 'ZAMBOANGA DEL NORTE',
  'ZAMBOANGA DEL SUR'
];

const TSHIRT_SIZES = ['S', 'M', 'L', 'XL', 'XXL','XXXL'];
const ANC_TSHIRT_SIZES = ['S', 'M', 'L', 'XL', 'XXL','XXXL'];
const FOOD_PREFERENCE_OPTIONS = ['ANY DISH', 'NON PORK'];

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** After this idle period with no interaction on the registration form, the 30-minute session countdown begins. Each interaction resets this idle timer. */
const IDLE_MS_BEFORE_REGISTRATION_COUNTDOWN = 60 * 1000;

function formatConferenceDateRange(dateFrom: string | null, dateTo: string | null): string {
  if (!dateFrom || !dateTo) return '';
  const [y1, m1, d1] = (dateFrom || '').trim().split('-').map(s => parseInt(s, 10));
  const [y2, m2, d2] = (dateTo || '').trim().split('-').map(s => parseInt(s, 10));
  const month1 = MONTH_NAMES[(m1 || 1) - 1] ?? '';
  const month2 = MONTH_NAMES[(m2 || 1) - 1] ?? '';
  const sameMonth = m1 === m2 && y1 === y2;
  if (sameMonth) return `${month1} ${d1} - ${d2}, ${y2}`;
  return `${month1} ${d1} - ${month2} ${d2}, ${y2}`;
}

function formatConferenceDisplayName(name: string | null | undefined): string {
  const formatted = (name || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  return formatted ? formatted.toUpperCase() : '18TH MINDANAO GEOGRAPHIC CONFERENCE';
}

function appendConfcode(url: string, confcode: string | null | undefined): string {
  if (!confcode || !confcode.trim()) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}confcode=${encodeURIComponent(confcode.trim())}`;
}

function ActionIcon({ d }: { d: string }) {
  return (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={d} />
    </svg>
  );
}

function ViewIcon() {
  return (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
    </svg>
  );
}

const ACTION_ICON_BTN = 'inline-flex items-center justify-center rounded text-white';

export default function RegistrationForm({ confcode }: { confcode?: string | null }) {
  const router = useRouter();
  const [province, setProvince] = useState('');
  const [lgu, setLgu] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [contactPersonError, setContactPersonError] = useState<string>('');
  const [contactNo, setContactNo] = useState('');
  const [emailAddress, setEmailAddress] = useState('');
  const [lguOptions, setLguOptions] = useState<Array<{ name: string; psgc: string }>>([]);
  const [selectedLguPsgc, setSelectedLguPsgc] = useState<string>('');
  const [barangayOptions, setBarangayOptions] = useState<string[]>([]);
  const [positionOptions, setPositionOptions] = useState<Array<{ name: string; lvl: string | null }>>([]);
  const [participants, setParticipants] = useState<Participant[]>([{
    id: 1,
    lastName: '',
    firstName: '',
    middleInit: '',
    middleNameNotApplicable: false,
    suffix: '',
    position: '',
    province: '',
    lgu: '',
    barangay: '',
    prcNo: '',
    expiryDate: '',
    birthDate: '',
    isCpa: false,
    prcNotAvailable: false,
    provincialLeague: '',
    tshirt: '',
    member: false,
    nonMember: false,
    foodPreference: '',
    contactNo: '',
    email: ''
  }]);
  const [ancLguCache, setAncLguCache] = useState<Record<string, Array<{ name: string; psgc: string }>>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitMessage, setSubmitMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);
  const [isRegistrationOpen, setIsRegistrationOpen] = useState(true);
  const [closedByConference, setClosedByConference] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [pendingFormData, setPendingFormData] = useState<any>(null);
  const [showErrorModal, setShowErrorModal] = useState(false);
  const [errorModalMessage, setErrorModalMessage] = useState('');
  const [conference, setConference] = useState<{
    confcode: string;
    name: string | null;
    date_from: string | null;
    date_to: string | null;
    venue: string | null;
    psgc: string | null;
    is_anc?: string | null;
    have_tshirt?: string | null;
    have_barangay?: string | null;
    has_cpd?: string | null;
    include_psgc?: string | null;
  } | null>(null);
  const [provinces, setProvinces] = useState<string[]>([]); // Start with empty array - only show fetched provinces
  const [provincialLeagues, setProvincialLeagues] = useState<Array<{ acronym: string; name: string; label: string }>>([]);
  const [venues, setVenues] = useState<Array<{ confcode: string; name: string | null; venue: string | null }>>([]);
  const [venuesLoading, setVenuesLoading] = useState(true);

  const isAnc = (conference?.is_anc || '').toString().trim().toUpperCase() === 'Y';
  const haveTshirt = (conference?.have_tshirt || '').toString().trim().toUpperCase() !== 'N';
  const haveBarangay = (conference?.have_barangay || '').toString().trim().toUpperCase() !== 'N';
  const hasCpd = (conference?.has_cpd || '').toString().trim().toUpperCase() === 'Y';
  const [cpaModal, setCpaModal] = useState<{
    participantId: number;
    mode: 'edit' | 'view';
    isNew: boolean;
    draft: Participant;
    snapshot: Participant;
  } | null>(null);
  const [cpaModalError, setCpaModalError] = useState('');
  const ANC_POSITION_CHOICES = [
    'MUNICIPAL ACCOUNTANT',
    'CITY ACCOUNTANT',
    'PROVINCIAL ACCOUNTANT',
    'OIC-MUNICIPAL ACCOUNTANT',
    'OIC-CITY ACCOUNTANT',
    'OIC-PROVINCIAL ACCOUNTANT',
  ].map(s => s.toUpperCase());

  const fetchAncLgus = useCallback((prov: string) => {
    const key = prov.toUpperCase().trim();
    if (!key || ancLguCache[key]) return;
    fetch(appendConfcode(`/api/get-lgus?province=${encodeURIComponent(key)}`, confcode))
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data)) {
          const formatted = data.map((item: any) =>
            typeof item === 'string'
              ? { name: item, psgc: '' }
              : { name: item.name || item.lguname || '', psgc: item.psgc || '' }
          );
          setAncLguCache(prev => ({ ...prev, [key]: formatted }));
        }
      })
      .catch(() => {});
  }, [ancLguCache, confcode]);

  const getAncLguOptions = (prov: string | undefined) => {
    if (!prov) return [];
    return ancLguCache[prov.toUpperCase().trim()] || [];
  };

  // Session timer (only when a slot is open)
  const [registrationChecked, setRegistrationChecked] = useState(false);
  const [sessionEndTime, setSessionEndTime] = useState<number | null>(null);
  const [timerSecondsLeft, setTimerSecondsLeft] = useState<number | null>(null);
  const [extensionUsed, setExtensionUsed] = useState(false);
  const [showExtensionModal, setShowExtensionModal] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);
  const sessionEndTimeRef = useRef<number | null>(null);
  const notified5Ref = useRef(false);
  const hasStartedTimerRef = useRef(false);
  const registrationFormRef = useRef<HTMLFormElement | null>(null);
  const idleBeforeRegistrationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    // Fetch conference information (by confcode when multi-venue)
    fetch(appendConfcode('/api/get-conference', confcode))
      .then(res => res.json())
      .then(data => {
        if (data && !data.error) {
          setConference(data);
        } else {
          console.warn('Conference not found, using defaults');
          // Set default conference info if not found
          setConference({
            confcode: '2026-GCMIN',
            name: '18th Mindanao Geographic Conference',
            date_from: null,
            date_to: null,
            venue: null,
            psgc: null,
            is_anc: null
          });
        }
      })
      .catch(err => {
        console.error('Error fetching conference:', err);
        // Set default on error
        setConference({
          confcode: '2026-GCMIN',
          name: '18th Mindanao Geographic Conference',
          date_from: null,
          date_to: null,
          venue: null,
          psgc: null,
          is_anc: null
        });
      });

    // Fetch provinces filtered by conference PSGC
    // console.log('=== Fetching Provinces from API ===');
    fetch(appendConfcode('/api/get-provinces', confcode))
      .then(res => res.json())
      .then(data => {
        // console.log('API Response:', data);
        if (data && !data.error && Array.isArray(data)) {
          // console.log(`✓ Successfully fetched ${data.length} provinces from API`);
          // console.log('Provinces list:', data);
          setProvinces(data);
        } else {
          console.warn('✗ Failed to fetch provinces from API:', data);
          // Keep empty array - only show fetched provinces, no fallback
          setProvinces([]);
        }
      })
      .catch(err => {
        console.error('✗ Error fetching provinces:', err);
        // Keep empty array - only show fetched provinces, no fallback
        setProvinces([]);
      });

    // Fetch positions from database
    // console.log('=== Fetching Positions from API ===');
    fetch(appendConfcode('/api/get-positions', confcode))
      .then(res => res.json())
      .then(data => {
        // console.log('Positions API Response:', data);
        if (data && !data.error && Array.isArray(data)) {
          // console.log(`✓ Successfully fetched ${data.length} positions from API`);
          // console.log('Positions list:', data);
          setPositionOptions(data);
        } else {
          console.warn('✗ Failed to fetch positions from API:', data);
          setPositionOptions([]);
        }
      })
      .catch(err => {
        console.error('✗ Error fetching positions:', err);
        setPositionOptions([]);
      });

    // Check if registration is open
    fetch(appendConfcode('/api/check-registration', confcode))
      .then(res => {
        if (res.status === 503) {
          router.replace('/maintenance');
          return null;
        }
        return res.json();
      })
      .then(data => {
        if (data) {
          setIsRegistrationOpen(data.isOpen);
          setClosedByConference(!!data.closedByConference);
        }
        setRegistrationChecked(true);
      })
      .catch(err => {
        console.error('Error checking registration:', err);
        setRegistrationChecked(true);
      });
  }, [router, confcode]);

  // Fetch venues to detect multi-venue; when on /register with no confcode and multiple venues, show "select a venue"
  useEffect(() => {
    let cancelled = false;
    setVenuesLoading(true);
    fetch('/api/get-venues', { cache: 'no-store' })
      .then(res => res.json())
      .then(data => {
        if (!cancelled && Array.isArray(data)) {
          setVenues(data);
        } else if (!cancelled) {
          setVenues([]);
        }
      })
      .catch(() => {
        if (!cancelled) setVenues([]);
      })
      .finally(() => {
        if (!cancelled) setVenuesLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    // Fetch provincial leagues (for ANC Provincial League dropdown)
    let cancelled = false;
    fetch(appendConfcode('/api/get-provincial-leagues', confcode))
      .then(res => res.json())
      .then(data => {
        if (!cancelled && Array.isArray(data)) {
          setProvincialLeagues(data);
        }
      })
      .catch((err) => {
        console.error('Failed to fetch provincial leagues', err);
      });
    return () => {
      cancelled = true;
    };
  }, [confcode]);

  // Start 30-minute registration session countdown only after idle (no interaction) on this form for IDLE_MS_BEFORE_REGISTRATION_COUNTDOWN
  useLayoutEffect(() => {
    if (!registrationChecked || !isRegistrationOpen) return;

    const formEl = registrationFormRef.current;
    if (!formEl) return;

    const clearIdleTimer = () => {
      if (idleBeforeRegistrationTimerRef.current !== null) {
        clearTimeout(idleBeforeRegistrationTimerRef.current);
        idleBeforeRegistrationTimerRef.current = null;
      }
    };

    const startRegistrationSessionCountdown = () => {
      if (hasStartedTimerRef.current) return;
      hasStartedTimerRef.current = true;
      clearIdleTimer();
      const endTime = Date.now() + 30 * 60 * 1000;
      sessionEndTimeRef.current = endTime;
      setSessionEndTime(endTime);
    };

    const scheduleIdleUntilCountdown = () => {
      if (hasStartedTimerRef.current) {
        clearIdleTimer();
        return;
      }
      clearIdleTimer();
      idleBeforeRegistrationTimerRef.current = setTimeout(startRegistrationSessionCountdown, IDLE_MS_BEFORE_REGISTRATION_COUNTDOWN);
    };

    const activityEvents = [
      'keydown', 'pointerdown', 'touchstart', 'scroll', 'input', 'change', 'paste', 'cut', 'focusin', 'mousedown',
    ] as const;

    const onFormActivity = () => scheduleIdleUntilCountdown();

    activityEvents.forEach((ev) => formEl.addEventListener(ev, onFormActivity, true));
    scheduleIdleUntilCountdown();

    return () => {
      activityEvents.forEach((ev) => formEl.removeEventListener(ev, onFormActivity, true));
      clearIdleTimer();
    };
  }, [registrationChecked, isRegistrationOpen]);

  // Timer tick: update display, trigger 10/5 min notifications, handle expiry
  useEffect(() => {
    if (sessionEndTime === null || sessionEndTimeRef.current === null) return;

    const tick = async () => {
      const end = sessionEndTimeRef.current;
      if (end === null) return;
      const remaining = Math.max(0, Math.floor((end - Date.now()) / 1000));
      setTimerSecondsLeft(remaining);

      if (remaining <= 0) {
        setSessionEndTime(null);
        sessionEndTimeRef.current = null;
        setTimerSecondsLeft(null);
        setSessionExpired(true);
        router.replace('/?sessionExpired=1');
        return;
      }

      // 5 minutes left: re-check slot, show extension modal only if still open
      if (remaining <= 300 && !notified5Ref.current) {
        notified5Ref.current = true;
        try {
          const res = await fetch(appendConfcode('/api/check-registration', confcode));
          const data = await res.json();
          if (data?.isOpen) {
            setShowExtensionModal(true);
          }
        } catch {
          setShowExtensionModal(true);
        }
      }
    };

    tick();
    const intervalId = setInterval(tick, 1000);
    return () => clearInterval(intervalId);
  }, [sessionEndTime, confcode]);

  useEffect(() => {
    if (province) {
      fetch(appendConfcode(`/api/get-lgus?province=${encodeURIComponent(province)}`, confcode))
        .then(res => res.json())
        .then(data => {
          // Handle both old format (array of strings) and new format (array of objects)
          if (Array.isArray(data)) {
            const formattedData = data.map(item => {
              if (typeof item === 'string') {
                // Old format: just return the string as name, PSGC will be looked up
                return { name: item, psgc: '' };
              } else {
                // New format: object with name and psgc
                return { name: item.name || item.lguname || '', psgc: item.psgc || '' };
              }
            });
            setLguOptions(formattedData);
          } else {
            setLguOptions([]);
          }
          setLgu(''); // Reset LGU when province changes
          setSelectedLguPsgc(''); // Reset PSGC
        })
        .catch(err => {
          console.error('Error fetching LGUs:', err);
          setLguOptions([]);
        });
    } else {
      setLguOptions([]);
      setLgu('');
      setSelectedLguPsgc('');
    }
  }, [province, confcode]);

  // Fetch barangays when LGU changes
  useEffect(() => {
    if (isAnc) {
      setBarangayOptions([]);
      return;
    }
    if (lgu && selectedLguPsgc) {
      // console.log('=== Fetching Barangays for LGU ===');
      // console.log('LGU selected:', lgu);
      // console.log('PSGC code:', selectedLguPsgc);
      // Use PSGC code for accurate lookup
      fetch(`/api/get-barangays?lgu=${encodeURIComponent(lgu)}&psgc=${encodeURIComponent(selectedLguPsgc)}`)
        .then(res => res.json())
        .then(data => {
          // console.log('Barangays API Response:', data);
          if (data && !data.error && Array.isArray(data)) {
            // console.log(`✓ Successfully fetched ${data.length} barangays for LGU: ${lgu} (PSGC: ${selectedLguPsgc})`);
            // console.log('Barangays list:', data);
            setBarangayOptions(data);
          } else {
            console.warn('✗ Failed to fetch barangays from API:', data);
            setBarangayOptions([]);
          }
        })
        .catch(err => {
          console.error('✗ Error fetching barangays:', err);
          setBarangayOptions([]);
        });
    } else if (lgu) {
      // Fallback: try without PSGC if it's not available
      // console.log('=== Fetching Barangays for LGU (fallback) ===');
      // console.log('LGU selected:', lgu);
      fetch(`/api/get-barangays?lgu=${encodeURIComponent(lgu)}`)
        .then(res => res.json())
        .then(data => {
          // console.log('Barangays API Response:', data);
          if (data && !data.error && Array.isArray(data)) {
            // console.log(`✓ Successfully fetched ${data.length} barangays for LGU: ${lgu}`);
            // console.log('Barangays list:', data);
            setBarangayOptions(data);
          } else {
            console.warn('✗ Failed to fetch barangays from API:', data);
            setBarangayOptions([]);
          }
        })
        .catch(err => {
          console.error('✗ Error fetching barangays:', err);
          setBarangayOptions([]);
        });
    } else {
      setBarangayOptions([]);
    }
  }, [lgu, selectedLguPsgc, isAnc]);

  useEffect(() => {
    if (lgu) {
      setParticipants(prevParticipants =>
        prevParticipants.map(p => ({
          ...p,
          lgu: lgu,
          barangay: p.lgu !== lgu ? '' : p.barangay
        }))
      );
    }
  }, [lgu]);

  const MAX_PARTICIPANTS = isAnc ? 50 : 20;

  const addParticipant = () => {
    if (participants.length >= MAX_PARTICIPANTS) {
      setErrorModalMessage(`Maximum ${MAX_PARTICIPANTS} participants allowed per registration.`);
      setShowErrorModal(true);
      return;
    }
    setParticipants([...participants, {
      id: participants.length + 1,
      lastName: '',
      firstName: '',
      middleInit: '',
      middleNameNotApplicable: false,
      suffix: '',
      position: '',
      province: '',
      lgu: isAnc ? '' : lgu,
      barangay: '',
      prcNo: '',
      expiryDate: '',
      birthDate: '',
      isCpa: false,
      prcNotAvailable: false,
      provincialLeague: '',
      tshirt: '',
      member: false,
      nonMember: false,
      foodPreference: '',
      contactNo: '',
      email: ''
    }]);
  };

  const deleteStoredCpaId = async (url?: string) => {
    const storedUrl = (url || '').trim();
    if (!storedUrl) return;
    try {
      await fetch(appendConfcode(`/api/delete-cpa-id?url=${encodeURIComponent(storedUrl)}`, confcode), {
        method: 'DELETE',
      });
    } catch (error) {
      console.error('Failed to delete stored CPA ID image:', error);
    }
  };

  const deleteParticipant = async (id: number) => {
    if (participants.length > 1) {
      const removed = participants.find(p => p.id === id);
      await deleteStoredCpaId(removed?.cpaIdUrl);
      setParticipants(participants.filter(p => p.id !== id));
    }
  };

  const insertParticipant = (id: number) => {
    // Check if limit is reached
    if (participants.length >= MAX_PARTICIPANTS) {
      setErrorModalMessage(`Maximum ${MAX_PARTICIPANTS} participants allowed per registration.`);
      setShowErrorModal(true);
      return;
    }
    // Insert new participant at the bottom of the list
    const newParticipant: Participant = {
      id: Math.max(...participants.map(p => p.id)) + 1,
      lastName: '',
      firstName: '',
      middleInit: '',
      middleNameNotApplicable: false,
      suffix: '',
      position: '',
      province: '',
      lgu: isAnc ? '' : lgu,
      barangay: '',
      prcNo: '',
      expiryDate: '',
      birthDate: '',
      isCpa: false,
      prcNotAvailable: false,
      provincialLeague: '',
      tshirt: '',
      member: false,
      nonMember: false,
      foodPreference: '',
      contactNo: '',
      email: ''
    };
    setParticipants([...participants, newParticipant]);
  };

  // Validation helper functions
  const validateEmail = (email: string): boolean => {
    if (!email) return true; // Allow empty (optional field)
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  };

  const validateContactPerson = (value: string): boolean => {
    if (!value || value.trim() === '') return true; // Allow empty (will be caught by required validation)
    // Check if the value contains only digits
    return !/^\d+$/.test(value.trim());
  };

  const validateContactNumber = (value: string): boolean => {
    // Required format: 09 + 9 digits (11 digits total)
    return /^09\d{9}$/.test(value);
  };

  const formatContactNumber = (value: string): string => {
    // Remove all non-numeric characters
    const numbersOnly = value.replace(/\D/g, '');
    // Limit to 11 digits
    return numbersOnly.slice(0, 11);
  };

  const formatPRCNumber = (value: string): string => {
    // Remove all non-numeric characters
    return value.replace(/\D/g, '');
  };

  const isCpaRowLocked = (participant: Participant) => hasCpd && !!participant.isCpa;

  const cpaDetailsComplete = (participant: Participant) =>
    !!(participant.prcNo || '').toString().trim() && !!(participant.birthDate || '').toString().trim();

  const updateParticipant = (id: number, field: keyof Participant, value: string | boolean) => {
    const current = participants.find(p => p.id === id);
    if (current && isCpaRowLocked(current) && field !== 'isCpa') {
      return;
    }
    // Field-specific sanitization
    if (field === 'middleNameNotApplicable') {
      const checked = value === true;
      setParticipants(participants.map(p =>
        p.id === id
          ? { ...p, middleNameNotApplicable: checked, middleInit: checked ? '' : p.middleInit }
          : p
      ));
      return;
    }
    if (field === 'member' || field === 'nonMember') {
      const checked = value === true;
      setParticipants(participants.map(p => {
        if (p.id !== id) return p;
        if (field === 'member') {
          return {
            ...p,
            member: checked,
            nonMember: checked ? false : p.nonMember ?? false,
          };
        }
        return {
          ...p,
          nonMember: checked,
          member: checked ? false : p.member ?? false,
        };
      }));
      return;
    }
    if (field === 'prcNotAvailable') {
      const checked = value === true;
      setParticipants(participants.map(p => {
        if (p.id !== id) return p;
        return {
          ...p,
          prcNotAvailable: checked,
          prcNo: checked ? '' : (p.prcNo ?? ''),
          expiryDate: checked ? '' : (p.expiryDate ?? ''),
        };
      }));
      return;
    }
    const strValue = typeof value === 'string' ? value : '';
    // M.I. should allow letters only (no special chars / digits), up to 2 chars
    let finalValue = strValue;
    if (field === 'middleInit') {
      const upperTrim = strValue.trim().toUpperCase();
      if (upperTrim === 'N/A' || upperTrim === 'NA') {
        finalValue = '';
      } else {
      finalValue = strValue
        .toUpperCase()
        .replace(/[^A-Z]/g, '')
        .slice(0, 2);
      }
    }
    if (field === 'suffix') {
      const upperTrim = strValue.trim().toUpperCase();
      if (upperTrim === 'N/A' || upperTrim === 'NA') {
        finalValue = '';
      }
    }
    if (field === 'prcNo') {
      const numericOnly = formatPRCNumber(strValue);
      if (numericOnly !== strValue) {
        toast.warning('PRC No must be numbers only.');
      }
      finalValue = numericOnly;
    }

    setParticipants(participants.map(p => {
      if (p.id !== id) return p;
      const pos = (p.position || '').toString().trim().toUpperCase();
      const prcNaAllowed = isPrcNaAllowedForParticipant(pos);
      if (isAnc && !prcNaAllowed && (field === 'prcNo' || field === 'expiryDate')) {
        return { ...p, [field]: finalValue, prcNotAvailable: false };
      }
      return { ...p, [field]: finalValue };
    }));
  };

  // Helper function to get the lvl for a position name
  const getPositionLvl = (positionName: string): string | null => {
    if (isAnc) return null;
    const position = positionOptions.find(p => p.name.toUpperCase() === positionName.toUpperCase());
    return position?.lvl || null;
  };

  // Helper function to check if Barangay should be enabled for a participant
  const isBarangayEnabled = (participant: Participant): boolean => {
    if (isAnc || !haveBarangay) return false;
    if (!participant.position) return false;
    const lvl = getPositionLvl(participant.position);
    return lvl === 'BGY';
  };

  const getEffectivePositions = (effectiveLgu: string): Array<{ name: string; lvl: string | null }> => {
    if (isAnc) {
      const lguUpper = (effectiveLgu || '').toString().trim().toUpperCase();
      const mode: 'PROVINCIAL' | 'CITY' | 'MUNICIPAL' =
        lguUpper === 'PROVINCE' ? 'PROVINCIAL' : (/\bCITY\b/.test(lguUpper) ? 'CITY' : 'MUNICIPAL');

      return ANC_POSITION_CHOICES
        .filter(name => name.includes(mode))
        .map(name => ({ name, lvl: null }));
    }
    return getFilteredPositions(effectiveLgu);
  };

  // Helper function to get filtered positions based on LGU and conference have_barangay
  // If LGU is "PROVINCE" or have_barangay is N, exclude positions with lvl = 'BGY'
  const getFilteredPositions = (effectiveLgu: string): Array<{ name: string; lvl: string | null }> => {
    const excludeBarangayPositions = !haveBarangay || effectiveLgu.toUpperCase().trim() === 'PROVINCE';
    if (excludeBarangayPositions) {
      return positionOptions.filter(p => (p.lvl || '').toString().trim().toUpperCase() !== 'BGY');
    }
    return positionOptions;
  };

  const ANC_PRC_NA_POSITIONS = new Set([
    'OIC-MUNICIPAL ACCOUNTANT',
    'OIC-CITY ACCOUNTANT',
    'OIC-PROVINCIAL ACCOUNTANT',
  ]);

  const isPrcNaAllowedForParticipant = (position: string) => {
    if (!isAnc) return false;
    const posU = (position || '').toString().trim().toUpperCase();
    return ANC_PRC_NA_POSITIONS.has(posU);
  };

  // Helper function to handle position change and clear barangay if needed
  const handlePositionChange = (participantId: number, newPosition: string) => {
    const newPositionUpper = newPosition.toUpperCase();
    const lvl = getPositionLvl(newPositionUpper);
    const prcNaAllowed = isPrcNaAllowedForParticipant(newPositionUpper);
    
    setParticipants(participants.map(p => {
      if (p.id === participantId) {
        // If the new position doesn't have lvl === 'BGY', clear the barangay field
        const shouldClearBarangay = isAnc ? true : lvl !== 'BGY';
        return {
          ...p,
          position: newPositionUpper,
          barangay: shouldClearBarangay ? '' : p.barangay,
          // PRC "N/A" is only for OIC ANC designations; reset when position no longer has OIC
          prcNotAvailable: isAnc && !prcNaAllowed ? false : p.prcNotAvailable,
        };
      }
      return p;
    }));
  };

  const openCpaModal = (participant: Participant, mode: 'edit' | 'view', isNew: boolean) => {
    setCpaModal({
      participantId: participant.id,
      mode,
      isNew,
      draft: { ...participant },
      snapshot: { ...participant },
    });
    setCpaModalError('');
  };

  const handleCpaToggle = async (participant: Participant, checked: boolean) => {
    if (!hasCpd) return;
    if (checked) {
      setParticipants(prev => prev.map(p => p.id === participant.id ? { ...p, isCpa: true } : p));
      openCpaModal({ ...participant, isCpa: true }, 'edit', !cpaDetailsComplete(participant));
      return;
    }
    await deleteStoredCpaId(participant.cpaIdUrl);
    setParticipants(prev => prev.map(p => p.id === participant.id ? {
      ...p,
      isCpa: false,
      prcNo: '',
      birthDate: '',
      expiryDate: '',
      email: '',
      contactNo: '',
      cpaIdFile: null,
      cpaIdUrl: '',
      cpaIdFileName: '',
    } : p));
  };

  const updateCpaDraft = (field: keyof CpaDraft, value: string | boolean) => {
    setCpaModal(prev => {
      if (!prev) return prev;
      if (field === 'middleNameNotApplicable') {
        const checked = value === true;
        return {
          ...prev,
          draft: {
            ...prev.draft,
            middleNameNotApplicable: checked,
            middleInit: checked ? '' : prev.draft.middleInit,
          },
        };
      }
      let nextValue = typeof value === 'string' ? value : '';
      if (field === 'middleInit') {
        nextValue = nextValue.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2);
      }
      if (field === 'prcNo') {
        const numericOnly = formatPRCNumber(nextValue);
        if (numericOnly !== nextValue) {
          toast.warning('PRC No must be numbers only.');
        }
        nextValue = numericOnly;
      }
      if (field === 'contactNo') {
        const numericOnly = formatContactNumber(nextValue);
        if (/\D/.test(nextValue)) {
          toast.warning('Contact No must be numbers only.');
        }
        nextValue = numericOnly;
      }
      return { ...prev, draft: { ...prev.draft, [field]: nextValue } };
    });
  };

  const updateCpaDraftFile = (file: File | null) => {
    setCpaModal(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        draft: {
          ...prev.draft,
          cpaIdFile: file,
          cpaIdFileName: file ? file.name : '',
          cpaIdUrl: file ? prev.draft.cpaIdUrl : '',
        },
      };
    });
  };

  const handleCpaDraftPositionChange = (newPosition: string) => {
    const newPositionUpper = newPosition.toUpperCase();
    const lvl = getPositionLvl(newPositionUpper);
    setCpaModal(prev => {
      if (!prev) return prev;
      const shouldClearBarangay = isAnc ? true : lvl !== 'BGY';
      return {
        ...prev,
        draft: {
          ...prev.draft,
          position: newPositionUpper,
          barangay: shouldClearBarangay ? '' : prev.draft.barangay,
        },
      };
    });
  };

  const closeCpaModal = () => {
    if (!cpaModal) return;
    if (cpaModal.mode === 'view') {
      setCpaModal(null);
      setCpaModalError('');
      return;
    }
    if (cpaModal.isNew) {
      setParticipants(prev => prev.map(p => p.id === cpaModal.participantId ? { ...cpaModal.snapshot, isCpa: false } : p));
    } else {
      setParticipants(prev => prev.map(p => p.id === cpaModal.participantId ? { ...cpaModal.snapshot } : p));
    }
    setCpaModal(null);
    setCpaModalError('');
  };

  const saveCpaModal = () => {
    if (!cpaModal) return;
    const draft = cpaModal.draft;
    if (!(draft.prcNo || '').toString().trim()) {
      setCpaModalError('PRC ID No. is required.');
      return;
    }
    if (!(draft.lastName || '').trim()) {
      setCpaModalError('Last Name is required.');
      return;
    }
    if (!(draft.firstName || '').trim()) {
      setCpaModalError('First Name is required.');
      return;
    }
    if (!draft.middleNameNotApplicable && !(draft.middleInit || '').trim()) {
      setCpaModalError('M.I. is required, or check N/A.');
      return;
    }
    if (!(draft.birthDate || '').toString().trim()) {
      setCpaModalError('Birth Date is required.');
      return;
    }
    if (!(draft.expiryDate || '').toString().trim()) {
      setCpaModalError('Expiry Date is required.');
      return;
    }
    const contact = (draft.contactNo || '').toString().trim();
    if (!contact || !validateContactNumber(contact)) {
      setCpaModalError('Contact No. must start with 09 and be exactly 11 digits.');
      return;
    }
    const email = (draft.email || '').toString().trim();
    if (!email || !validateEmail(email)) {
      setCpaModalError('A valid Email Address is required.');
      return;
    }
    if (!(draft.position || '').trim()) {
      setCpaModalError('Position is required.');
      return;
    }
    if (!isAnc && getPositionLvl(draft.position) === 'BGY' && !(draft.barangay || '').trim()) {
      setCpaModalError('Barangay is required for this position.');
      return;
    }
    if (haveTshirt && !(draft.tshirt || '').trim()) {
      setCpaModalError('T-Shirt is required.');
      return;
    }
    if (!(draft.foodPreference || '').trim()) {
      setCpaModalError('Food Preference is required.');
      return;
    }
    if (!draft.cpaIdFile && !(draft.cpaIdUrl || '').toString().trim()) {
      setCpaModalError('PRC ID image is required.');
      return;
    }
    const previousUrl = (cpaModal.snapshot.cpaIdUrl || '').trim();
    const nextUrl = (draft.cpaIdUrl || '').trim();
    if (previousUrl && previousUrl !== nextUrl && !draft.cpaIdFile) {
      void deleteStoredCpaId(previousUrl);
    }
    setParticipants(prev => prev.map(p => p.id === cpaModal.participantId ? {
      ...p,
      ...draft,
      isCpa: true,
      lastName: (draft.lastName || '').toUpperCase(),
      firstName: (draft.firstName || '').toUpperCase(),
      middleInit: draft.middleNameNotApplicable ? '' : (draft.middleInit || '').toUpperCase(),
      suffix: (draft.suffix || '').toUpperCase(),
      email: email.toLowerCase(),
      contactNo: contact,
      cpaIdFile: draft.cpaIdFile || null,
      cpaIdUrl: draft.cpaIdFile ? (draft.cpaIdUrl || '') : nextUrl,
      cpaIdFileName: draft.cpaIdFile?.name || draft.cpaIdFileName || '',
    } : p));
    setCpaModal(null);
    setCpaModalError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitMessage(null);
    setShowErrorModal(false);

    // Validate main contact number (must start with 09 and be exactly 11 digits)
    if (!contactNo || !validateContactNumber(contactNo)) {
      setErrorModalMessage('Contact number must start with 09 and be exactly 11 digits.');
      setShowErrorModal(true);
      return;
    }

    // Validate main email address
    if (!validateEmail(emailAddress)) {
      setErrorModalMessage('Please enter a valid email address.');
      setShowErrorModal(true);
      return;
    }

    // Validate that all participants have all required fields filled
    for (let i = 0; i < participants.length; i++) {
      const p = participants[i];
      if (!p.lastName || p.lastName.trim() === '') {
        setErrorModalMessage(`Participant ${i + 1}: Last Name is required.`);
        setShowErrorModal(true);
        return;
      }
      if (!p.firstName || p.firstName.trim() === '') {
        setErrorModalMessage(`Participant ${i + 1}: First Name is required.`);
        setShowErrorModal(true);
        return;
      }
      if (!p.middleNameNotApplicable && (!p.middleInit || p.middleInit.trim() === '')) {
        setErrorModalMessage(`Participant ${i + 1}: Middle Initial is required (or check "Middle name not applicable").`);
        setShowErrorModal(true);
        return;
      }
      if (!p.position || p.position.trim() === '') {
        setErrorModalMessage(`Participant ${i + 1}: Position is required.`);
        setShowErrorModal(true);
        return;
      }
      if (!haveBarangay && getPositionLvl(p.position) === 'BGY') {
        setErrorModalMessage(`Participant ${i + 1}: This position is not available for this conference.`);
        setShowErrorModal(true);
        return;
      }
      if (isAnc && (!p.province || p.province.trim() === '')) {
        setErrorModalMessage(`Participant ${i + 1}: Province is required.`);
        setShowErrorModal(true);
        return;
      }
      const effectiveLgu = isAnc
        ? (p.lgu || '')
        : (p.lgu && p.lgu.trim() !== '' ? p.lgu : lgu);
      if (!effectiveLgu || effectiveLgu.trim() === '') {
        setErrorModalMessage(`Participant ${i + 1}: LGU is required.`);
        setShowErrorModal(true);
        return;
      }
      // Barangay validation: required if position LVL is 'BGY'
      const positionLvl = getPositionLvl(p.position);
      if (!isAnc && positionLvl === 'BGY' && (!p.barangay || p.barangay.trim() === '')) {
        setErrorModalMessage(`Participant ${i + 1}: Barangay is required for this position.`);
        setShowErrorModal(true);
        return;
      }
      if (isAnc && !p.member && !p.nonMember) {
        setErrorModalMessage(`Participant ${i + 1}: Please select either Member or Non-Member.`);
        setShowErrorModal(true);
        return;
      }
      if (haveTshirt && (!p.tshirt || p.tshirt.trim() === '')) {
        setErrorModalMessage(`Participant ${i + 1}: T-Shirt Size is required.`);
        setShowErrorModal(true);
        return;
      }
      if (!p.foodPreference || p.foodPreference.trim() === '') {
        setErrorModalMessage(`Participant ${i + 1}: FOOD PREFERENCE is required.`);
        setShowErrorModal(true);
        return;
      }

      if (hasCpd && p.isCpa) {
        if (!(p.prcNo || '').toString().trim()) {
          setErrorModalMessage(`Participant ${i + 1}: PRC ID No. is required for CPA.`);
          setShowErrorModal(true);
          return;
        }
        if (!(p.birthDate || '').toString().trim()) {
          setErrorModalMessage(`Participant ${i + 1}: Birth Date is required for CPA.`);
          setShowErrorModal(true);
          return;
        }
        if (!(p.expiryDate || '').toString().trim()) {
          setErrorModalMessage(`Participant ${i + 1}: Expiry Date is required for CPA.`);
          setShowErrorModal(true);
          return;
        }
        const cpaContact = (p.contactNo || '').toString().trim();
        if (!cpaContact || !validateContactNumber(cpaContact)) {
          setErrorModalMessage(`Participant ${i + 1}: Contact No. must start with 09 and be exactly 11 digits.`);
          setShowErrorModal(true);
          return;
        }
        const cpaEmail = (p.email || '').toString().trim();
        if (!cpaEmail || !validateEmail(cpaEmail)) {
          setErrorModalMessage(`Participant ${i + 1}: A valid Email Address is required for CPA.`);
          setShowErrorModal(true);
          return;
        }
        if (!p.cpaIdFile && !(p.cpaIdUrl || '').toString().trim()) {
          setErrorModalMessage(`Participant ${i + 1}: PRC ID image is required for CPA.`);
          setShowErrorModal(true);
          return;
        }
      }

      if (isAnc) {
        const posU = (p.position || '').toString().trim().toUpperCase();
        const prcNaAllowed = isPrcNaAllowedForParticipant(posU);
        const prc = (p.prcNo || '').toString().trim();
        const exp = (p.expiryDate || '').toString().trim();
        const prcNA = !!p.prcNotAvailable;

        if (prcNaAllowed) {
          if (!prcNA && prc === '') {
            setErrorModalMessage(`Participant ${i + 1}: PRC No is required (or check N/A if not available).`);
            setShowErrorModal(true);
            return;
          }
          if (!prcNA && exp === '') {
            setErrorModalMessage(`Participant ${i + 1}: Expiry Date is required (or check N/A if not available).`);
            setShowErrorModal(true);
            return;
          }
        } else {
          if (prc === '') {
            setErrorModalMessage(`Participant ${i + 1}: PRC No is required.`);
            setShowErrorModal(true);
            return;
          }
          if (exp === '') {
            setErrorModalMessage(`Participant ${i + 1}: Expiry Date is required.`);
            setShowErrorModal(true);
            return;
          }
        }
      }

      if (isAnc && (p.contactNo || '').toString().trim() !== '') {
        const contact = (p.contactNo || '').toString().trim();
        if (!validateContactNumber(contact)) {
          setErrorModalMessage(`Participant ${i + 1}: Contact No must start with 09 and be exactly 11 digits.`);
          setShowErrorModal(true);
          return;
        }
      }

      if (isAnc && (p.email || '').toString().trim() !== '') {
        const email = (p.email || '').toString().trim();
        if (!validateEmail(email)) {
          setErrorModalMessage(`Participant ${i + 1}: Please enter a valid email address.`);
          setShowErrorModal(true);
          return;
        }
      }
    }

    // Validate header fields
    if (!isAnc && (!province || province.trim() === '')) {
      setErrorModalMessage('Province is required.');
      setShowErrorModal(true);
      return;
    }
    if (!isAnc && (!lgu || lgu.trim() === '')) {
      setErrorModalMessage('LGU is required.');
      setShowErrorModal(true);
      return;
    }
    if (!contactPerson || contactPerson.trim() === '') {
      setErrorModalMessage('Contact Person is required.');
      setShowErrorModal(true);
      return;
    }

    // Validate that Contact Person does not contain only numbers
    if (!validateContactPerson(contactPerson)) {
      setErrorModalMessage('Contact Person cannot contain only numbers. Please enter a name.');
      setShowErrorModal(true);
      return;
    }

    // Check for duplicate participants (same info)
    const normalize = (s: string) => (s ?? '').toString().trim().toUpperCase();
    const participantKeys = participants.map((p, index) => {
      const effectiveLgu = p.lgu && p.lgu.trim() !== '' ? p.lgu : lgu;
      const miNorm = normalize(p.middleInit);
      const keyParts = [
        normalize(p.lastName),
        normalize(p.firstName),
        ...(miNorm !== '' ? [miNorm] : []),
        normalize(p.suffix),
        normalize(p.position),
        normalize(effectiveLgu),
        ...(isAnc ? [] : [normalize(p.barangay)])
      ];
      return { index: index + 1, key: keyParts.join('|') };
    });
    const keyToFirstIndex = new Map<string, number>();
    const duplicateIndices: number[] = [];
    for (const { index, key } of participantKeys) {
      if (keyToFirstIndex.has(key)) {
        if (!duplicateIndices.includes(keyToFirstIndex.get(key)!)) {
          duplicateIndices.push(keyToFirstIndex.get(key)!);
        }
        duplicateIndices.push(index);
      } else {
        keyToFirstIndex.set(key, index);
      }
    }
    if (duplicateIndices.length > 0) {
      const sorted = Array.from(new Set(duplicateIndices)).sort((a, b) => a - b);
      setErrorModalMessage(
        `Duplicate participant(s) detected. The following participants have the same information: ${sorted.join(', ')}. Please remove or update duplicate entries.`
      );
      setShowErrorModal(true);
      return;
    }

    // Build form data (trim all string fields so confirmation and payload are clean)
    const formData: any = {
      CONFERENCE: conference?.confcode || '2026-GCMIN', // Use conference code from database
      PROVINCE: (province ?? '').toString().trim(),
      LGU: (lgu ?? '').toString().trim(),
      LGU_PSGC: (selectedLguPsgc ?? '').toString().trim(),
      CONTACTPERSON: (contactPerson ?? '').toString().trim().toUpperCase(),
      CONTACTNUMBER: (contactNo ?? '').toString().trim(),
      EMAILADDRESS: (emailAddress ?? '').toString().trim(),
      DETAILCOUNT: participants.length.toString()
    };

    participants.forEach((p, index) => {
      formData[`LASTNAME|${index}`] = (p.lastName ?? '').toString().trim();
      formData[`FIRSTNAME|${index}`] = (p.firstName ?? '').toString().trim();
      formData[`MI|${index}`] = p.middleNameNotApplicable ? '' : (p.middleInit ?? '').toString().trim();
      formData[`SUFFIX|${index}`] = (p.suffix ?? '').toString().trim();
      formData[`DESIGNATION|${index}`] = (p.position ?? '').toString().trim();
      formData[`PROVINCE|${index}`] = isAnc ? (p.province ?? '').toString().trim() : (province ?? '').toString().trim();
      formData[`LGU|${index}`] = (isAnc ? p.lgu : (p.lgu || lgu) ?? '').toString().trim();
      formData[`BRGY|${index}`] = isAnc ? '' : (p.barangay ?? '').toString().trim();
      formData[`TSHIRTSIZE|${index}`] = (p.tshirt ?? '').toString().trim();
      formData[`PRCNUM|${index}`] = (isAnc || (hasCpd && p.isCpa)) ? (p.prcNo ?? '').toString().trim() : '';
      formData[`EXPIRYDATE|${index}`] = (isAnc || (hasCpd && p.isCpa)) ? (p.expiryDate ?? '').toString().trim() : '';
      formData[`BIRTHDATE|${index}`] = (hasCpd && p.isCpa) ? (p.birthDate ?? '').toString().trim() : '';
      formData[`CPA|${index}`] = (hasCpd && p.isCpa) ? 'Y' : '';
      formData[`PROVINCIALLEAGUE|${index}`] = isAnc ? (p.provincialLeague ?? '').toString().trim() : '';
      formData[`MEMBER|${index}`] = isAnc && p.member ? 'Y' : '';
      formData[`FOOD_PREFERENCE|${index}`] = (p.foodPreference ?? '').toString().trim().toUpperCase();
      formData[`CONTACTNUMBER|${index}`] = (isAnc || (hasCpd && p.isCpa))
        ? (p.contactNo ?? '').toString().trim()
        : (contactNo ?? '').toString().trim();
      formData[`EMAIL|${index}`] = (isAnc || (hasCpd && p.isCpa))
        ? (p.email ?? '').toString().trim()
        : (emailAddress ?? '').toString().trim();
      formData[`CPAIDURL|${index}`] = (hasCpd && p.isCpa) ? (p.cpaIdUrl ?? '').toString().trim() : '';
    });

    // Store form data and show confirmation
    setPendingFormData(formData);
    setShowConfirmation(true);
  };

  const handleConfirmSubmit = async () => {
    if (!pendingFormData) return;

    setIsSubmitting(true);
    setSubmitMessage(null);
    const uploadedCpaUrls: string[] = [];

    try {
      // Check registration count before submitting
      const checkResponse = await fetch(appendConfcode('/api/check-registration', confcode));
      const checkData = await checkResponse.json();

      if (!checkResponse.ok) {
        setIsSubmitting(false);
        setShowConfirmation(false);
        // 503 = maintenance mode - redirect to maintenance page
        if (checkResponse.status === 503) {
          router.replace('/maintenance');
          return;
        }
        setTimeout(() => {
          setErrorModalMessage('Failed to check registration status. Please try again.');
          setShowErrorModal(true);
        }, 100);
        return;
      }

      // Check if registration is already closed (server enforces limits on submit)
      if (!checkData.isOpen) {
        setIsSubmitting(false);
        setShowConfirmation(false); // Close confirmation modal first
        setTimeout(() => {
          setErrorModalMessage(
            checkData.closedByConference
              ? 'Registration is now closed. Thank you for your interest.'
              : 'Thank you for your interest. All slots are full.'
          );
          setShowErrorModal(true);
        }, 100);
        return;
      }

      // Proceed with submission (server will enforce limits)
      setShowConfirmation(false);

      const formDataWithCpaIds = { ...pendingFormData };

      try {
        for (let index = 0; index < participants.length; index++) {
          const participant = participants[index];
          if (!(hasCpd && participant.isCpa && participant.cpaIdFile)) {
            continue;
          }
          const uploadBody = new FormData();
          uploadBody.append('file', participant.cpaIdFile);
          const uploadResponse = await fetch(appendConfcode('/api/upload-cpa-id', confcode), {
            method: 'POST',
            body: uploadBody,
          });
          const uploadData = await uploadResponse.json();
          if (!uploadResponse.ok || !uploadData.url) {
            throw new Error(uploadData.error || `Failed to upload PRC ID image for participant ${index + 1}.`);
          }
          uploadedCpaUrls.push(uploadData.url);
          formDataWithCpaIds[`CPAIDURL|${index}`] = uploadData.url;
        }
      } catch (uploadError) {
        await Promise.all(uploadedCpaUrls.map(url => deleteStoredCpaId(url)));
        setIsSubmitting(false);
        setTimeout(() => {
          setErrorModalMessage(uploadError instanceof Error ? uploadError.message : 'Failed to upload PRC ID image. Please try again.');
          setShowErrorModal(true);
        }, 100);
        return;
      }

      const submitUrl = appendConfcode('/api/submit-registration', confcode);
      const response = await fetch(submitUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(formDataWithCpaIds),
      });

      const data = await response.json();

      if (!(response.ok && data.transId) && uploadedCpaUrls.length > 0) {
        await Promise.all(uploadedCpaUrls.map(url => deleteStoredCpaId(url)));
      }

      if (response.ok && data.transId) {
        // Redirect to landing page with registration ID
        router.push(`/?success=true&transId=${encodeURIComponent(data.transId)}`);
      } else {
        setIsSubmitting(false);
        // 503 = maintenance mode - redirect to maintenance page
        if (response.status === 503) {
          router.replace('/maintenance');
          return;
        }
        // Registration limit reached (province or LGU) - do not show notification
        if (
          data.error &&
          (data.error === 'Registration limit for this province has been reached.' ||
            data.error === 'Registration limit for this LGU has been reached.')
        ) {
          setIsSubmitting(false);
          setShowConfirmation(false);
          return;
        }
        // Conference limit: submitted count exceeds remaining slots
        if (data.error && data.error.includes('Registration limit for this conference has been reached')) {
          setTimeout(() => {
            const availableSlots = typeof data.availableSlots === 'number' && data.availableSlots >= 0
              ? data.availableSlots
              : null;
            setErrorModalMessage(
              availableSlots != null
                ? `Not enough slots are available. Only ${availableSlots} slot(s) available.`
                : 'Not enough slots are available.'
            );
            setShowErrorModal(true);
          }, 100);
          return;
        }
        // Check if the error is about registration being closed
        if (data.error && data.error.includes('Registration is now closed')) {
          setTimeout(() => {
            setErrorModalMessage('Registration is now closed. Thank you for your interest.');
            setShowErrorModal(true);
          }, 100);
        } else if (data.error && data.error.includes('closed')) {
          setTimeout(() => {
            setErrorModalMessage('Thank you for your interest. All slots are full.');
            setShowErrorModal(true);
          }, 100);
        } else {
          // Use setTimeout to ensure any modals close before error modal shows
          setTimeout(() => {
            setErrorModalMessage(data.error || 'Registration failed. Please try again.');
            setShowErrorModal(true);
          }, 100);
        }
      }
    } catch (error) {
      if (uploadedCpaUrls.length > 0) {
        await Promise.all(uploadedCpaUrls.map(url => deleteStoredCpaId(url)));
      }
      setIsSubmitting(false);
      setShowConfirmation(false); // Close confirmation modal if open
      // Use setTimeout to ensure confirmation modal closes before error modal shows
      setTimeout(() => {
        setErrorModalMessage('An error occurred while submitting the form. Please try again.');
        setShowErrorModal(true);
      }, 100);
    }
  };

  const handleCancelSubmit = () => {
    setShowConfirmation(false);
    setPendingFormData(null);
  };

  const handleExtensionYes = async () => {
    try {
      const res = await fetch(appendConfcode('/api/check-registration', confcode));
      const data = await res.json();
      if (!res.ok || !data?.isOpen) {
        setShowExtensionModal(false);
        router.replace('/?slotsFull=1');
        return;
      }
      if (sessionEndTimeRef.current !== null && !extensionUsed) {
        sessionEndTimeRef.current += 10 * 60 * 1000;
        setExtensionUsed(true);
      }
      setShowExtensionModal(false);
    } catch {
      setShowExtensionModal(false);
      router.replace('/?slotsFull=1');
    }
  };

  // While checking if multi-venue (no confcode), show loading to avoid flashing form then "select venue"
  if (!confcode && venuesLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
        <p className="text-gray-600">Loading...</p>
      </div>
    );
  }

  // On /register with no confcode and multiple venues, require user to select a venue from the homepage
  if (!confcode && !venuesLoading && venues.length > 1) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
        <div className="bg-white p-8 sm:p-10 rounded-lg shadow-lg max-w-2xl w-full text-center">
          <div className="mb-6">
            <svg className="mx-auto h-16 w-16 text-amber-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <p className="text-lg sm:text-xl text-gray-700 leading-relaxed mb-6">
            Please select a venue from the homepage to register.
          </p>
          <Link
            href="/"
            className="inline-flex items-center gap-2 px-6 py-3 font-semibold text-white rounded-xl transition-opacity hover:opacity-95"
            style={{ backgroundColor: '#367C46' }}
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            Go to homepage
          </Link>
        </div>
      </div>
    );
  }

  if (!isRegistrationOpen) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
        <div className="bg-white p-8 sm:p-10 rounded-lg shadow-lg max-w-2xl w-full text-center">
          <div className="mb-6">
            <svg className="mx-auto h-16 w-16 text-orange-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <p className="text-lg sm:text-xl text-gray-700 leading-relaxed">
            {closedByConference
              ? 'Registration is now closed. Thank you for your interest.'
              : 'Thank you for your interest. All slots are full.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-4 sm:py-6 md:py-8 px-3 sm:px-4">
      <div className={`${isAnc ? 'max-w-5xl' : 'max-w-screen-2xl'} mx-auto`}>
        <form ref={registrationFormRef} onSubmit={handleSubmit} className="bg-white rounded-lg shadow-lg p-4 sm:p-6 md:p-8">
          {/* Centered PhALGA logo above title */}
          <div className="flex flex-col items-center mb-6 sm:mb-8">
            <img
              src="/Phalga logo.png"
              alt="PHALGA"
              className="h-16 sm:h-20 md:h-24 w-auto object-contain mb-2"
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = 'none';
              }}
            />
            <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-gray-900 text-center leading-tight">
              PhALGA Registration Form
            </h1>
          </div>

          {/* Session expired notice */}
          {sessionExpired && (
            <div className="mb-4 p-4 bg-amber-50 border border-amber-200 rounded-lg text-amber-800 text-sm sm:text-base">
              Your session time has expired. Please refresh the page to check if slots are still available.
            </div>
          )}

          {/* Header Section - Mobile Card Layout, Desktop Table Layout */}
          <div className="block sm:hidden mb-6 space-y-3">
            {/* Mobile Card Layout */}
            <div className="border border-gray-300 rounded-lg p-3 bg-gray-50">
              <div className="font-semibold text-sm text-gray-900 mb-1">CONFERENCE</div>
              <div className="text-sm text-gray-900 whitespace-pre-wrap break-words">{formatConferenceDisplayName(conference?.name)}</div>
              {formatConferenceDateRange(conference?.date_from ?? null, conference?.date_to ?? null) && (
                <div className="mt-1.5 text-sm text-gray-600">{formatConferenceDateRange(conference?.date_from ?? null, conference?.date_to ?? null)}</div>
              )}
              {conference?.venue && (
                <div className="mt-1.5 text-sm text-gray-600">{conference.venue}</div>
              )}
            </div>
            {!isAnc && (
              <div className="border border-gray-300 rounded-lg p-3 bg-blue-50">
                <label className="block font-semibold text-sm text-gray-900 mb-2">PROVINCE *</label>
                <select
                  value={province}
                  onChange={(e) => setProvince(e.target.value)}
                  className="w-full px-3 py-2.5 border border-gray-300 rounded uppercase text-gray-900 bg-white text-base"
                  required
                >
                  <option value="">Select Province</option>
                  {provinces.map(p => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
            )}
            {!isAnc && (
              <div className="border border-gray-300 rounded-lg p-3 bg-blue-50">
                <label className="block font-semibold text-sm text-gray-900 mb-2">LGU *</label>
                <div className="flex items-center gap-2 sm:gap-3">
                  <select
                    value={lgu}
                    onChange={(e) => {
                      const selectedName = e.target.value;
                      setLgu(selectedName);
                          if (selectedName.toUpperCase().trim() === 'PROVINCE') {
                            setSelectedLguPsgc('');
                            return;
                          }
                          const matchedLgu = lguOptions.find(l => l.name.toUpperCase() === selectedName.toUpperCase());
                          setSelectedLguPsgc(matchedLgu?.psgc || '');
                    }}
                    className="flex-1 px-3 py-2.5 border border-gray-300 rounded uppercase text-gray-900 bg-white text-base"
                    required
                  >
                    <option value="">Select LGU</option>
                    {lguOptions.map((l, idx) => <option key={l.psgc || idx} value={l.name}>{l.name}</option>)}
                  </select>
                </div>
              </div>
            )}
            <div className="border border-gray-300 rounded-lg p-3 bg-blue-50">
              <label className="block font-semibold text-sm text-gray-900 mb-2">CONTACT PERSON *</label>
              <input
                type="text"
                value={contactPerson}
                onChange={(e) => {
                  setContactPerson(e.target.value.toUpperCase());
                  // Clear error message when user types
                  if (contactPersonError) {
                    setContactPersonError('');
                  }
                }}
                onBlur={(e) => {
                  const value = e.target.value.trim();
                  if (value && !validateContactPerson(value)) {
                    setContactPersonError('Contact Person cannot contain only numbers.');
                  } else {
                    setContactPersonError('');
                  }
                }}
                className={`w-full px-3 py-2.5 border border-gray-300 rounded uppercase text-gray-900 bg-white text-base ${
                  contactPersonError ? 'border-red-500' : ''
                }`}
                required
              />
              {contactPersonError && (
                <p className="text-xs text-red-600 mt-1">{contactPersonError}</p>
              )}
            </div>
            <div className="border border-gray-300 rounded-lg p-3 bg-blue-50">
              <label className="block font-semibold text-sm text-gray-900 mb-2">CONTACT NO. *</label>
              <input
                type="tel"
                value={contactNo}
                onChange={(e) => setContactNo(formatContactNumber(e.target.value))}
                className="w-full px-3 py-2.5 border border-gray-300 rounded text-gray-900 bg-white text-base"
                required
                maxLength={11}
                inputMode="numeric"
                pattern="09[0-9]{9}"
                placeholder="09XXXXXXXXX"
                title="Contact number must start with 09 and be exactly 11 digits"
              />
              {contactNo && !validateContactNumber(contactNo) && (
                <p className="text-xs text-red-600 mt-1">Contact number must start with 09 and be exactly 11 digits</p>
              )}
            </div>
            <div className="border border-gray-300 rounded-lg p-3 bg-blue-50">
              <label className="block font-semibold text-sm text-gray-900 mb-2">EMAIL ADDRESS *</label>
              <input
                type="email"
                value={emailAddress}
                onChange={(e) => setEmailAddress(e.target.value)}
                className={`w-full px-3 py-2.5 border border-gray-300 rounded text-gray-900 bg-white text-base ${
                  emailAddress && !validateEmail(emailAddress) ? 'border-red-500' : ''
                }`}
                required
              />
              {emailAddress && !validateEmail(emailAddress) && (
                <p className="text-xs text-red-600 mt-1">Please enter a valid email address</p>
              )}
            </div>
          </div>

          {/* Desktop Table Layout */}
          <table className="hidden sm:table w-full border-collapse border border-gray-300 mb-6">
            <tbody>
              <tr>
                <td className="border border-gray-300 p-2 bg-gray-100 font-semibold text-gray-900">CONFERENCE</td>
                <td className="border border-gray-300 p-2 text-gray-900 whitespace-pre-wrap break-words">{formatConferenceDisplayName(conference?.name)}</td>
              </tr>
              {formatConferenceDateRange(conference?.date_from ?? null, conference?.date_to ?? null) && (
                <tr>
                  <td className="border border-gray-300 p-2 bg-gray-100 font-semibold text-gray-900">DATE</td>
                  <td className="border border-gray-300 p-2 text-gray-900">{formatConferenceDateRange(conference?.date_from ?? null, conference?.date_to ?? null)}</td>
                </tr>
              )}
              {conference?.venue && (
                <tr>
                  <td className="border border-gray-300 p-2 bg-gray-100 font-semibold text-gray-900">VENUE</td>
                  <td className="border border-gray-300 p-2 text-gray-900">{conference.venue}</td>
                </tr>
              )}
              {!isAnc && (
                <tr>
                  <td className="border border-gray-300 p-2 bg-gray-100 font-semibold text-gray-900">PROVINCE</td>
                  <td className="border border-gray-300 p-2 bg-blue-50">
                    <select
                      value={province}
                      onChange={(e) => setProvince(e.target.value)}
                      className="w-full px-2 py-1 border border-gray-300 rounded uppercase text-gray-900 bg-white"
                      required
                    >
                      <option value="">Select Province</option>
                      {provinces.map(p => <option key={p} value={p}>{p}</option>)}
                    </select>
                  </td>
                </tr>
              )}
              {!isAnc && (
                <tr>
                  <td className="border border-gray-300 p-2 bg-gray-100 font-semibold text-gray-900">LGU</td>
                  <td className="border border-gray-300 p-2 bg-blue-50">
                    <div className="flex items-center gap-2 sm:gap-3">
                      <select
                        value={lgu}
                        onChange={(e) => {
                          const selectedName = e.target.value;
                          setLgu(selectedName);
                          if (selectedName.toUpperCase().trim() === 'PROVINCE') {
                            setSelectedLguPsgc('');
                            return;
                          }
                          const matchedLgu = lguOptions.find(l => l.name.toUpperCase() === selectedName.toUpperCase());
                          setSelectedLguPsgc(matchedLgu?.psgc || '');
                        }}
                        className="flex-1 px-2 py-1 border border-gray-300 rounded uppercase text-gray-900 bg-white"
                        required
                      >
                        <option value="">Select LGU</option>
                        {lguOptions.map((l, idx) => <option key={l.psgc || idx} value={l.name}>{l.name}</option>)}
                      </select>
                    </div>
                  </td>
                </tr>
              )}
              <tr>
                <td className="border border-gray-300 p-2 bg-gray-100 font-semibold text-gray-900">CONTACT PERSON</td>
                <td className="border border-gray-300 p-2 bg-blue-50">
                  <input
                    type="text"
                    value={contactPerson}
                    onChange={(e) => {
                      setContactPerson(e.target.value.toUpperCase());
                      // Clear error message when user types
                      if (contactPersonError) {
                        setContactPersonError('');
                      }
                    }}
                    onBlur={(e) => {
                      const value = e.target.value.trim();
                      if (value && !validateContactPerson(value)) {
                        setContactPersonError('Contact Person cannot contain only numbers.');
                      } else {
                        setContactPersonError('');
                      }
                    }}
                    className={`w-full px-2 py-1 border border-gray-300 rounded uppercase text-gray-900 bg-white ${
                      contactPersonError ? 'border-red-500' : ''
                    }`}
                    required
                  />
                  {contactPersonError && (
                    <p className="text-xs text-red-600 mt-1">{contactPersonError}</p>
                  )}
                </td>
              </tr>
              <tr>
                <td className="border border-gray-300 p-2 bg-gray-100 font-semibold text-gray-900">CONTACT NO.</td>
                <td className="border border-gray-300 p-2 bg-blue-50">
                  <input
                    type="tel"
                    value={contactNo}
                    onChange={(e) => setContactNo(formatContactNumber(e.target.value))}
                    className="w-full px-2 py-1 border border-gray-300 rounded text-gray-900 bg-white"
                    required
                    maxLength={11}
                    inputMode="numeric"
                    pattern="09[0-9]{9}"
                    placeholder="09XXXXXXXXX"
                    title="Contact number must start with 09 and be exactly 11 digits"
                  />
                  {contactNo && !validateContactNumber(contactNo) && (
                    <p className="text-xs text-red-600 mt-1">Contact number must start with 09 and be exactly 11 digits</p>
                  )}
                </td>
              </tr>
              <tr>
                <td className="border border-gray-300 p-2 bg-gray-100 font-semibold text-gray-900">EMAIL ADDRESS</td>
                <td className="border border-gray-300 p-2 bg-blue-50">
                  <input
                    type="email"
                    value={emailAddress}
                    onChange={(e) => setEmailAddress(e.target.value)}
                    className={`w-full px-2 py-1 border border-gray-300 rounded text-gray-900 bg-white ${
                      emailAddress && !validateEmail(emailAddress) ? 'border-red-500' : ''
                    }`}
                    required
                  />
                  {emailAddress && !validateEmail(emailAddress) && (
                    <p className="text-xs text-red-600 mt-1">Please enter a valid email address</p>
                  )}
                </td>
              </tr>
            </tbody>
          </table>

          {haveTshirt && (
            <p className="mb-2 text-xs sm:text-sm text-gray-600">
              <strong>NOTE:</strong> T-shirt size is limited to S, M, L, XL, XXL, XXXL
            </p>
          )}
          {hasCpd && (
            <p className="mb-4 text-xs sm:text-sm text-gray-600">
              <strong>*</strong> CPA&apos;s details (e.g., full name, date of birth, etc.) shall be inputted exactly as they appear on PRC ID
            </p>
          )}

          {/* Participants Section - Card Layout (mobile always, desktop when ANC) */}
          <div className={`${isAnc ? 'block' : 'block md:hidden'} mb-6`}>
            <div className="bg-gray-200 border border-gray-300 rounded-t-lg p-3 text-center mb-2">
              <span className="text-base font-bold text-gray-900">LIST OF PARTICIPANTS</span>
              <span className="block text-sm font-normal text-gray-700 mt-1">
                (Total: {participants.length} {participants.length === 1 ? 'participant' : 'participants'})
              </span>
            </div>
            <div className="space-y-4">
              {participants.map((participant, index) => {
                const oicPrc = isPrcNaAllowedForParticipant((participant.position || '').toString());
                const cpaLocked = isCpaRowLocked(participant);
                return (
                <div key={participant.id} className="border border-gray-300 rounded-lg p-4 bg-blue-50 space-y-3">
                  <div className="flex items-center justify-between mb-2 gap-2">
                    <div className="flex items-center gap-3">
                      <span className="font-bold text-sm text-gray-900">Participant #{index + 1}</span>
                      {hasCpd && (
                        <label className="flex items-start gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={!!participant.isCpa}
                            onChange={(e) => handleCpaToggle(participant, e.target.checked)}
                            className="mt-0.5 rounded border-gray-300"
                          />
                          <span className="leading-tight">
                            <span className="block text-xs font-semibold text-gray-700">CPA</span>
                            <span className="block text-[10px] font-normal text-gray-600">Check if participant is CPA</span>
                          </span>
                        </label>
                      )}
                    </div>
                    <div className="flex flex-nowrap gap-2 justify-end">
                      {hasCpd && participant.isCpa && cpaDetailsComplete(participant) && (
                        <>
                          <button
                            type="button"
                            onClick={() => openCpaModal(participant, 'view', false)}
                            className={`${ACTION_ICON_BTN} w-9 h-9 bg-gray-600 hover:bg-gray-700 touch-target`}
                            title="View CPA details"
                            aria-label="View CPA details"
                          >
                            <ViewIcon />
                          </button>
                          <button
                            type="button"
                            onClick={() => openCpaModal(participant, 'edit', false)}
                            className={`${ACTION_ICON_BTN} w-9 h-9 bg-amber-500 hover:bg-amber-600 touch-target`}
                            title="Edit CPA details"
                            aria-label="Edit CPA details"
                          >
                            <ActionIcon d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => deleteParticipant(participant.id)}
                        className={`${ACTION_ICON_BTN} w-9 h-9 bg-red-500 hover:bg-red-600 disabled:bg-gray-400 disabled:cursor-not-allowed touch-target`}
                        disabled={participants.length === 1}
                        title="Delete participant"
                        aria-label="Delete participant"
                      >
                        <ActionIcon d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </button>
                      <button
                        type="button"
                        onClick={() => insertParticipant(participant.id)}
                        disabled={participants.length >= MAX_PARTICIPANTS}
                        className={`${ACTION_ICON_BTN} w-9 h-9 bg-blue-500 hover:bg-blue-600 disabled:bg-gray-400 disabled:cursor-not-allowed touch-target`}
                        title="Insert participant"
                        aria-label="Insert participant"
                      >
                        <ActionIcon d="M12 4v16m8-8H4" />
                      </button>
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-1 gap-2">
                    <div className="grid grid-cols-1 sm:grid-cols-[2.4fr_2.4fr_auto_auto] gap-1.5">
                      <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-[-1px]">Last Name *</label>
                        <input
                          type="text"
                          value={participant.lastName}
                          onChange={(e) => updateParticipant(participant.id, 'lastName', e.target.value.toUpperCase())}
                          className="w-full h-8 px-3 py-1 border border-gray-300 rounded uppercase text-gray-900 bg-white text-sm disabled:bg-gray-100 disabled:cursor-not-allowed"
                          disabled={cpaLocked}
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-[-1px]">First Name *</label>
                        <input
                          type="text"
                          value={participant.firstName}
                          onChange={(e) => updateParticipant(participant.id, 'firstName', e.target.value.toUpperCase())}
                          className="w-full h-8 px-3 py-1 border border-gray-300 rounded uppercase text-gray-900 bg-white text-sm disabled:bg-gray-100 disabled:cursor-not-allowed"
                          disabled={cpaLocked}
                          required
                        />
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5 mb-[-1px]">
                          <span className="text-sm font-semibold text-gray-700">
                            {participant.middleNameNotApplicable ? 'M.I.' : 'M.I. *'}
                          </span>
                          <label className="flex items-center gap-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={!!participant.middleNameNotApplicable}
                              onChange={(e) => updateParticipant(participant.id, 'middleNameNotApplicable', e.target.checked)}
                              className="rounded border-gray-300"
                              disabled={cpaLocked}
                            />
                            <span className="text-xs text-gray-600">N/A</span>
                          </label>
                        </div>
                        <input
                          type="text"
                          value={participant.middleInit}
                          onChange={(e) => updateParticipant(participant.id, 'middleInit', e.target.value.toUpperCase())}
                          className="w-full h-8 px-2 py-1 border border-gray-300 rounded uppercase text-gray-900 bg-white text-sm disabled:bg-gray-100 disabled:cursor-not-allowed"
                          maxLength={2}
                          disabled={cpaLocked || !!participant.middleNameNotApplicable}
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-[-1px]">Suffix</label>
                        <input
                          type="text"
                          value={participant.suffix}
                          onChange={(e) => updateParticipant(participant.id, 'suffix', e.target.value.toUpperCase())}
                          className="w-full h-8 px-3 py-1 border border-gray-300 rounded uppercase text-gray-900 bg-white text-sm disabled:bg-gray-100 disabled:cursor-not-allowed"
                          disabled={cpaLocked}
                          maxLength={12}
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-[-1px]">Position *</label>
                      <select
                        value={participant.position}
                        onChange={(e) => handlePositionChange(participant.id, e.target.value)}
                        className="w-full h-8 px-3 py-1 border border-gray-300 rounded uppercase text-gray-900 bg-white text-sm disabled:bg-gray-100 disabled:cursor-not-allowed"
                        disabled={cpaLocked}
                        required
                      >
                        <option value="">Select Position</option>
                        {getEffectivePositions(participant.lgu || lgu).map(position => (
                          <option key={position.name} value={position.name}>{position.name}</option>
                        ))}
                      </select>
                    </div>
                    {isAnc ? (
                      <>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-[-1px]">Province *</label>
                            <select
                              value={participant.province || ''}
                              onChange={(e) => {
                                const val = e.target.value.toUpperCase();
                                setParticipants(prev => prev.map(p =>
                                  p.id === participant.id ? { ...p, province: val, lgu: '' } : p
                                ));
                                if (val) fetchAncLgus(val);
                              }}
                              className="w-full h-8 px-3 py-1 border border-gray-300 rounded uppercase text-gray-900 bg-white text-sm disabled:bg-gray-100"
                              disabled={cpaLocked}
                              required
                            >
                              <option value="">Select Province</option>
                              {provinces.map(p => (
                                <option key={p} value={p.toUpperCase()}>{p}</option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-[-1px]">LGU *</label>
                            <select
                              value={participant.lgu || ''}
                              onChange={(e) => updateParticipant(participant.id, 'lgu', e.target.value.toUpperCase())}
                              className="w-full h-8 px-3 py-1 border border-gray-300 rounded uppercase text-gray-900 bg-white text-sm disabled:bg-gray-100"
                              required
                              disabled={cpaLocked || !participant.province}
                            >
                              <option value="">Select LGU</option>
                              {getAncLguOptions(participant.province).map((l) => (
                                <option key={l.psgc} value={l.name.toUpperCase()}>
                                  {l.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <div className="flex items-center justify-between">
                              <label className="block text-sm font-semibold text-gray-700 mb-[-1px]">PRC No *</label>
                              {oicPrc && (
                                <label className="flex items-center gap-1.5 select-none text-xs text-gray-600">
                                  <input
                                    type="checkbox"
                                    checked={!!participant.prcNotAvailable}
                                    onChange={(e) => updateParticipant(participant.id, 'prcNotAvailable', e.target.checked)}
                                    className="w-3.5 h-3.5 rounded border-gray-300"
                                    disabled={cpaLocked}
                                  />
                                  N/A
                                </label>
                              )}
                            </div>
                            <input
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              value={participant.prcNo || ''}
                              onChange={(e) => updateParticipant(participant.id, 'prcNo', e.target.value)}
                              className="w-full h-8 px-3 py-1 border border-gray-300 rounded text-gray-900 bg-white text-sm disabled:bg-gray-100"
                              disabled={cpaLocked || (oicPrc && !!participant.prcNotAvailable)}
                              required
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-[-1px]">Expiry Date *</label>
                            <input
                              type="date"
                              value={participant.expiryDate || ''}
                              onChange={(e) => updateParticipant(participant.id, 'expiryDate', e.target.value)}
                              className="w-full h-8 px-3 py-1 border border-gray-300 rounded text-gray-900 bg-white text-sm disabled:bg-gray-100"
                              disabled={cpaLocked || (oicPrc && !!participant.prcNotAvailable)}
                              required
                            />
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-[-1px]">Contact No</label>
                            <input
                              type="tel"
                              inputMode="numeric"
                              pattern="09[0-9]{9}"
                              maxLength={11}
                              value={participant.contactNo || ''}
                              onChange={(e) => updateParticipant(participant.id, 'contactNo', e.target.value)}
                              className="w-full h-8 px-3 py-1 border border-gray-300 rounded text-gray-900 bg-white text-sm disabled:bg-gray-100"
                              disabled={cpaLocked}
                              placeholder="09XXXXXXXXX"
                              title="Contact number must start with 09 and be exactly 11 digits"
                            />
                            {participant.contactNo && !validateContactNumber((participant.contactNo || '').toString().trim()) && (
                              <p className="text-xs text-red-600 mt-1">Contact number must start with 09 and be exactly 11 digits</p>
                            )}
                          </div>
                          <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-[-1px]">Email</label>
                            <input
                              type="email"
                              value={participant.email || ''}
                              onChange={(e) => updateParticipant(participant.id, 'email', e.target.value)}
                              className={`w-full h-8 px-3 py-1 border border-gray-300 rounded text-gray-900 bg-white text-sm disabled:bg-gray-100 ${
                                participant.email && !validateEmail((participant.email || '').toString().trim()) ? 'border-red-500' : ''
                              }`}
                              disabled={cpaLocked}
                              placeholder="name@example.com"
                            />
                            {participant.email && !validateEmail((participant.email || '').toString().trim()) && (
                              <p className="text-xs text-red-600 mt-1">Please enter a valid email address</p>
                            )}
                          </div>
                        </div>
                        <div className={haveTshirt ? 'grid grid-cols-2 gap-2' : ''}>
                          <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-[-1px]">Provincial League *</label>
                            <select
                              value={participant.provincialLeague || ''}
                              onChange={(e) => updateParticipant(participant.id, 'provincialLeague', e.target.value)}
                              className="w-full h-8 px-3 py-1 border border-gray-300 rounded uppercase text-gray-900 bg-white text-sm disabled:bg-gray-100"
                              disabled={cpaLocked}
                              required
                            >
                              <option value="">Select League</option>
                              <option value="NO LEAGUE">NO LEAGUE</option>
                              {provincialLeagues.map(league => (
                                <option key={league.acronym || league.label} value={league.acronym}>
                                  {league.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          {haveTshirt && (
                          <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-[-1px]">T-Shirt Size *</label>
                            <select
                              value={participant.tshirt}
                              onChange={(e) => updateParticipant(participant.id, 'tshirt', e.target.value)}
                              className="w-full h-8 px-3 py-1 border border-gray-300 rounded uppercase text-gray-900 bg-white text-sm disabled:bg-gray-100"
                              disabled={cpaLocked}
                              required
                            >
                              <option value="">Select Size</option>
                              {(isAnc ? ANC_TSHIRT_SIZES : TSHIRT_SIZES).map(size => (
                                <option key={size} value={size}>{size}</option>
                              ))}
                            </select>
                          </div>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-4">
                          <label className="flex items-center gap-2 select-none">
                            <input
                              type="checkbox"
                              checked={!!participant.member}
                              onChange={(e) => updateParticipant(participant.id, 'member', e.target.checked)}
                              className="rounded border-gray-300"
                              disabled={cpaLocked}
                            />
                            <span className="text-sm font-semibold text-gray-700">
                              Member <span className="font-normal text-gray-500 text-xs">(Check if you are a member of PhALGA)</span>
                            </span>
                          </label>
                          <label className="flex items-center gap-2 select-none">
                            <input
                              type="checkbox"
                              checked={!!participant.nonMember}
                              onChange={(e) => updateParticipant(participant.id, 'nonMember', e.target.checked)}
                              className="rounded border-gray-300"
                              disabled={cpaLocked}
                            />
                            <span className="text-sm font-semibold text-gray-700">Non-Member</span>
                          </label>
                        </div>
                        <div>
                          <label className="block text-sm font-semibold text-gray-700 mb-[-1px]">FOOD PREFERENCE *</label>
                          <select
                            value={participant.foodPreference || ''}
                            onChange={(e) => updateParticipant(participant.id, 'foodPreference', e.target.value)}
                            className="w-full h-8 px-3 py-1 border border-gray-300 rounded uppercase text-gray-900 bg-white text-sm disabled:bg-gray-100"
                            disabled={cpaLocked}
                            required
                          >
                            <option value="">Select...</option>
                            {FOOD_PREFERENCE_OPTIONS.map(opt => (
                              <option key={opt} value={opt}>{opt}</option>
                            ))}
                          </select>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className={haveBarangay ? 'grid grid-cols-2 gap-2' : ''}>
                          <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-[-1px]">LGU *</label>
                            <input
                              type="text"
                              value={participant.lgu || lgu}
                              readOnly
                              disabled
                              className="w-full h-8 px-3 py-1 border border-gray-300 rounded uppercase text-gray-700 bg-gray-100 text-sm disabled:cursor-not-allowed disabled:opacity-100"
                              aria-label="LGU (from header)"
                            />
                          </div>
                          {haveBarangay && (
                          <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-[-1px]">
                              Barangay{isBarangayEnabled(participant) ? ' *' : ''}
                            </label>
                            <select
                              value={participant.barangay}
                              onChange={(e) => updateParticipant(participant.id, 'barangay', e.target.value)}
                              className="w-full h-8 px-3 py-1 border border-gray-300 rounded uppercase text-gray-900 bg-white text-sm disabled:bg-gray-100"
                              disabled={cpaLocked || !lgu || !isBarangayEnabled(participant)}
                              required={isBarangayEnabled(participant)}
                            >
                              <option value="">Select Barangay</option>
                              {barangayOptions.map(b => <option key={b} value={b}>{b}</option>)}
                            </select>
                          </div>
                          )}
                        </div>
                        {haveTshirt && (
                        <div>
                          <label className="block text-sm font-semibold text-gray-700 mb-[-1px]">T-Shirt Size *</label>
                          <select
                            value={participant.tshirt}
                            onChange={(e) => updateParticipant(participant.id, 'tshirt', e.target.value)}
                            className="w-full h-8 px-3 py-1 border border-gray-300 rounded uppercase text-gray-900 bg-white text-sm disabled:bg-gray-100"
                            disabled={cpaLocked}
                            required
                          >
                            <option value="">Select Size</option>
                            {(isAnc ? ANC_TSHIRT_SIZES : TSHIRT_SIZES).map(size => (
                              <option key={size} value={size}>{size}</option>
                            ))}
                          </select>
                        </div>
                        )}
                        <div>
                          <label className="block text-sm font-semibold text-gray-700 mb-[-1px]">FOOD PREFERENCE *</label>
                          <select
                            value={participant.foodPreference || ''}
                            onChange={(e) => updateParticipant(participant.id, 'foodPreference', e.target.value)}
                            className="w-full h-8 px-3 py-1 border border-gray-300 rounded uppercase text-gray-900 bg-white text-sm disabled:bg-gray-100"
                            disabled={cpaLocked}
                            required
                          >
                            <option value="">Select...</option>
                            {FOOD_PREFERENCE_OPTIONS.map(opt => (
                              <option key={opt} value={opt}>{opt}</option>
                            ))}
                          </select>
                        </div>
                      </>
                    )}
                  </div>
                </div>
                );
              })}
            </div>
          </div>

          {/* Participants Table - Desktop Layout (non-ANC only) */}
          {!isAnc && (
          <div className="hidden md:block overflow-x-auto mb-6">
            <div className="border border-gray-300 border-b-0 p-2 bg-gray-200 text-center">
              <span className="text-lg font-bold text-gray-900">LIST OF PARTICIPANTS</span>
              <span className="ml-4 text-base font-normal text-gray-700">
                (Total: {participants.length} {participants.length === 1 ? 'participant' : 'participants'})
              </span>
            </div>
            <table className={`w-full ${hasCpd ? 'min-w-[1028px]' : 'min-w-[948px]'} table-fixed border-collapse border border-gray-300`}>
              <colgroup>
                {hasCpd && <col style={{ width: '72px' }} />}
                <col />
                <col />
                <col style={{ width: '100px' }} />
                <col style={{ width: '58px' }} />
                <col style={{ width: hasCpd ? '120px' : '140px' }} />
                <col style={{ width: '110px' }} />
                {haveBarangay && <col style={{ width: '110px' }} />}
                {haveTshirt && <col style={{ width: hasCpd ? '56px' : '100px' }} />}
                <col style={{ width: '112px' }} />
                <col style={{ width: hasCpd ? '200px' : '108px' }} />
              </colgroup>
              <thead>
                <tr>
                  {hasCpd && (
                  <th className="border border-gray-300 p-2 bg-gray-200 font-semibold text-gray-900">
                    <span className="block">CPA</span>
                    <span className="block mt-0.5 text-[10px] font-normal leading-tight text-gray-700">Check if participant is CPA</span>
                  </th>
                  )}
                  <th className="border border-gray-300 p-2 bg-gray-200 font-semibold text-gray-900">LAST NAME</th>
                  <th className="border border-gray-300 p-2 bg-gray-200 font-semibold text-gray-900">FIRST NAME</th>
                  <th className="border border-gray-300 p-2 bg-gray-200 font-semibold text-gray-900">M.I.</th>
                  <th className="border border-gray-300 p-1 bg-gray-200 font-semibold text-gray-900">SUFFIX</th>
                  <th className="border border-gray-300 p-2 bg-gray-200 font-semibold text-gray-900">POSITION</th>
                  <th className="border border-gray-300 p-2 bg-gray-200 font-semibold text-gray-900">LGU</th>
                  {haveBarangay && (
                  <th className="border border-gray-300 p-2 bg-gray-200 font-semibold text-gray-900">BARANGAY</th>
                  )}
                  {haveTshirt && (
                  <th className={`border border-gray-300 ${hasCpd ? 'p-1' : 'p-2'} bg-gray-200 font-semibold text-gray-900 whitespace-nowrap`}>T-SHIRT</th>
                  )}
                  <th className="border border-gray-300 p-1 bg-gray-200 font-semibold text-gray-900">FOOD PREFERENCE</th>
                  <th className="border border-gray-300 p-1 bg-gray-200 text-gray-900 whitespace-nowrap">ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {participants.map((participant) => {
                  const oicPrc = isPrcNaAllowedForParticipant((participant.position || '').toString());
                  const cpaLocked = isCpaRowLocked(participant);
                  return (
                  <tr key={participant.id}>
                    {hasCpd && (
                    <td className="border border-gray-300 p-1.5 md:p-2 bg-blue-50 text-center">
                      <input
                        type="checkbox"
                        checked={!!participant.isCpa}
                        onChange={(e) => handleCpaToggle(participant, e.target.checked)}
                        className="rounded border-gray-300"
                        aria-label="CPA"
                      />
                    </td>
                    )}
                    <td className="border border-gray-300 p-1.5 md:p-2 bg-blue-50">
                      <input
                        type="text"
                        value={participant.lastName}
                        onChange={(e) => updateParticipant(participant.id, 'lastName', e.target.value.toUpperCase())}
                        className="w-full px-2 py-1.5 md:py-1 border border-gray-300 rounded bg-white uppercase text-gray-900 text-sm disabled:bg-gray-100 disabled:cursor-not-allowed"
                        disabled={cpaLocked}
                        required
                      />
                    </td>
                    <td className="border border-gray-300 p-1.5 md:p-2 bg-blue-50">
                      <input
                        type="text"
                        value={participant.firstName}
                        onChange={(e) => updateParticipant(participant.id, 'firstName', e.target.value.toUpperCase())}
                        className="w-full px-2 py-1.5 md:py-1 border border-gray-300 rounded bg-white uppercase text-gray-900 text-sm disabled:bg-gray-100 disabled:cursor-not-allowed"
                        disabled={cpaLocked}
                        required
                      />
                    </td>
                    <td className="border border-gray-300 p-1 bg-blue-50">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={participant.middleInit}
                          onChange={(e) => updateParticipant(participant.id, 'middleInit', e.target.value.toUpperCase())}
                          className="w-10 flex-shrink-0 px-2 py-1.5 md:py-1 border border-gray-300 rounded bg-white uppercase text-gray-900 text-sm disabled:bg-gray-100 disabled:cursor-not-allowed"
                          maxLength={2}
                          disabled={cpaLocked || !!participant.middleNameNotApplicable}
                        />
                        <label className="flex items-center gap-1 cursor-pointer flex-shrink-0 whitespace-nowrap">
                          <input
                            type="checkbox"
                            checked={!!participant.middleNameNotApplicable}
                            onChange={(e) => updateParticipant(participant.id, 'middleNameNotApplicable', e.target.checked)}
                            className="rounded border-gray-300"
                            disabled={cpaLocked}
                          />
                          <span className="text-xs text-gray-600">N/A</span>
                        </label>
                      </div>
                    </td>
                    <td className={`border border-gray-300 p-1.5 md:p-2 bg-blue-50 ${isAnc ? 'w-16' : 'w-14'}`}>
                      <input
                        type="text"
                        value={participant.suffix}
                        onChange={(e) => updateParticipant(participant.id, 'suffix', e.target.value.toUpperCase())}
                        className="w-full px-2 py-1.5 md:py-1 border border-gray-300 rounded bg-white uppercase text-gray-900 text-sm disabled:bg-gray-100 disabled:cursor-not-allowed"
                        disabled={cpaLocked}
                        maxLength={12}
                      />
                    </td>
                    <td className={`border border-gray-300 p-1.5 md:p-2 bg-blue-50 ${isAnc ? 'w-72' : 'w-56'}`}>
                      <select
                        value={participant.position}
                        onChange={(e) => handlePositionChange(participant.id, e.target.value)}
                        className="w-full px-2 py-1.5 md:py-1 border-0 bg-transparent uppercase text-gray-900 text-sm disabled:cursor-not-allowed"
                        disabled={cpaLocked}
                        required
                      >
                        <option value="">Select Position</option>
                        {getEffectivePositions(participant.lgu || lgu).map(position => (
                          <option key={position.name} value={position.name}>{position.name}</option>
                        ))}
                      </select>
                    </td>
                    {isAnc ? (
                      <>
                        <td className="border border-gray-300 p-1.5 md:p-2 bg-blue-50 min-w-[180px]">
                          <select
                            value={participant.lgu || ''}
                            onChange={(e) => updateParticipant(participant.id, 'lgu', e.target.value.toUpperCase())}
                            className="w-full h-8 px-2 py-1 border border-gray-300 rounded uppercase text-gray-900 bg-white text-sm"
                          >
                            <option value="">SELECT LGU</option>
                            {getAncLguOptions(participant.province).map((l, idx) => (
                              <option key={l.psgc || idx} value={l.name.toUpperCase()}>
                                {l.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="border border-gray-300 p-1.5 md:p-2 bg-blue-50 min-w-[110px]">
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              value={participant.prcNo || ''}
                              onChange={(e) => updateParticipant(participant.id, 'prcNo', e.target.value)}
                              className="flex-1 min-w-0 h-8 px-2 py-1 border border-gray-300 rounded text-gray-900 bg-white text-sm"
                              disabled={oicPrc && !!participant.prcNotAvailable}
                              required
                            />
                            {oicPrc && (
                              <label className="flex items-center gap-1 select-none text-[11px] text-gray-700 whitespace-nowrap">
                                <input
                                  type="checkbox"
                                  checked={!!participant.prcNotAvailable}
                                  onChange={(e) => updateParticipant(participant.id, 'prcNotAvailable', e.target.checked)}
                                  className="w-3 h-3 rounded border-gray-300"
                                />
                                N/A
                              </label>
                            )}
                          </div>
                        </td>
                        <td className="border border-gray-300 p-1.5 md:p-2 bg-blue-50 min-w-[90px]">
                          <input
                            type="date"
                            value={participant.expiryDate || ''}
                            onChange={(e) => updateParticipant(participant.id, 'expiryDate', e.target.value)}
                            className="w-full h-8 px-2 py-1 border border-gray-300 rounded text-gray-900 bg-white text-sm"
                            disabled={oicPrc && !!participant.prcNotAvailable}
                            required
                          />
                        </td>
                        <td className="border border-gray-300 p-1.5 md:p-2 bg-blue-50 min-w-[120px]">
                          <select
                            value={participant.provincialLeague || ''}
                            onChange={(e) => updateParticipant(participant.id, 'provincialLeague', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded uppercase text-gray-900 bg-white text-sm"
                            required
                          >
                            <option value="">Select League</option>
                            <option value="NO LEAGUE">NO LEAGUE</option>
                            {provincialLeagues.map(league => (
                              <option key={league.acronym || league.label} value={league.acronym}>
                                {league.label}
                              </option>
                            ))}
                          </select>
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="border border-gray-300 p-1.5 md:p-2 bg-blue-50">
                          <input
                            type="text"
                            value={participant.lgu || lgu}
                            readOnly
                            disabled
                            className="w-full min-w-0 px-2 py-1.5 md:py-1 border border-gray-300 rounded bg-gray-100 uppercase text-gray-700 text-sm disabled:cursor-not-allowed disabled:opacity-100"
                            aria-label="LGU (from header)"
                          />
                        </td>
                        {haveBarangay && (
                        <td className="border border-gray-300 p-1.5 md:p-2 bg-blue-50 min-w-[140px]">
                          <select
                            value={participant.barangay}
                            onChange={(e) => updateParticipant(participant.id, 'barangay', e.target.value)}
                            className="w-full min-w-0 px-2 py-1 border border-gray-300 rounded uppercase text-gray-900 bg-white text-sm disabled:bg-gray-100"
                            disabled={cpaLocked || !lgu || !isBarangayEnabled(participant)}
                            required={isBarangayEnabled(participant)}
                            title={
                              !lgu
                                ? 'Please select an LGU first'
                                : !isBarangayEnabled(participant)
                                  ? 'Barangay is only for positions with level BGY'
                                  : 'Select barangay'
                            }
                          >
                            <option value="">Select Barangay</option>
                            {barangayOptions.map(b => <option key={b} value={b}>{b}</option>)}
                          </select>
                        </td>
                        )}
                      </>
                    )}
                    {haveTshirt && (
                    <td className={`border border-gray-300 bg-blue-50 ${hasCpd ? 'p-0.5' : `p-1 ${isAnc ? 'w-40' : 'w-40'}`}`}>
                      <select
                        value={participant.tshirt}
                        onChange={(e) => updateParticipant(participant.id, 'tshirt', e.target.value)}
                        className={hasCpd
                          ? 'w-full min-w-0 px-0.5 py-0.5 border-0 bg-transparent uppercase text-gray-900 text-sm disabled:cursor-not-allowed'
                          : 'w-full px-1 py-0.5 border-0 bg-transparent uppercase text-gray-900 disabled:cursor-not-allowed'}
                        disabled={cpaLocked}
                        required
                        aria-label="T-SHIRT"
                      >
                        <option value="">{hasCpd ? 'Size' : 'Select Size'}</option>
                        {(isAnc ? ANC_TSHIRT_SIZES : TSHIRT_SIZES).map(size => (
                          <option key={size} value={size}>{size}</option>
                        ))}
                      </select>
                    </td>
                    )}
                    {isAnc && (
                      <td className="border border-gray-300 p-1 bg-blue-50 w-32 text-center">
                        <div className="flex flex-col items-center gap-1 text-[11px] leading-tight">
                          <label className="flex items-center gap-1 select-none">
                            <input
                              type="checkbox"
                              checked={!!participant.member}
                              onChange={(e) => updateParticipant(participant.id, 'member', e.target.checked)}
                              className="w-3 h-3 rounded border-gray-300"
                            />
                            <span>Member</span>
                          </label>
                          <label className="flex items-center gap-1 select-none">
                            <input
                              type="checkbox"
                              checked={!!participant.nonMember}
                              onChange={(e) => updateParticipant(participant.id, 'nonMember', e.target.checked)}
                              className="w-3 h-3 rounded border-gray-300"
                            />
                            <span>Non-Member</span>
                          </label>
                        </div>
                      </td>
                    )}
                    <td className="border border-gray-300 p-1 bg-blue-50">
                      <select
                        value={participant.foodPreference || ''}
                        onChange={(e) => updateParticipant(participant.id, 'foodPreference', e.target.value)}
                        className="w-full px-2 py-1 border border-gray-300 rounded bg-white uppercase text-gray-900 text-sm disabled:bg-gray-100"
                        disabled={cpaLocked}
                        required
                        aria-label="FOOD PREFERENCE"
                      >
                        <option value="">Select...</option>
                        {FOOD_PREFERENCE_OPTIONS.map(opt => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </select>
                    </td>
                    <td className="border border-gray-300 p-1 whitespace-nowrap">
                      <div className="flex flex-nowrap gap-1 justify-center">
                        {hasCpd && participant.isCpa && cpaDetailsComplete(participant) && (
                          <>
                            <button
                              type="button"
                              onClick={() => openCpaModal(participant, 'view', false)}
                              className={`${ACTION_ICON_BTN} w-8 h-8 bg-gray-600 hover:bg-gray-700`}
                              title="View CPA details"
                              aria-label="View CPA details"
                            >
                              <ViewIcon />
                            </button>
                            <button
                              type="button"
                              onClick={() => openCpaModal(participant, 'edit', false)}
                              className={`${ACTION_ICON_BTN} w-8 h-8 bg-amber-500 hover:bg-amber-600`}
                              title="Edit CPA details"
                              aria-label="Edit CPA details"
                            >
                              <ActionIcon d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => deleteParticipant(participant.id)}
                          className={`${ACTION_ICON_BTN} w-8 h-8 bg-red-500 hover:bg-red-600 disabled:bg-gray-400 disabled:cursor-not-allowed`}
                          disabled={participants.length === 1}
                          title="Delete participant"
                          aria-label="Delete participant"
                        >
                          <ActionIcon d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </button>
                        <button
                          type="button"
                          onClick={() => insertParticipant(participant.id)}
                          disabled={participants.length >= MAX_PARTICIPANTS}
                          className={`${ACTION_ICON_BTN} w-8 h-8 bg-blue-500 hover:bg-blue-600 disabled:bg-gray-400 disabled:cursor-not-allowed`}
                          title="Insert participant"
                          aria-label="Insert participant"
                        >
                          <ActionIcon d="M12 4v16m8-8H4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 items-stretch sm:items-center relative mt-6">
            <Link
              href="/"
              className="order-3 sm:order-1 text-blue-600 hover:text-blue-700 transition-colors flex items-center justify-center sm:justify-start gap-1 font-medium py-2 px-4 touch-target text-sm sm:text-base"
              title="Back to Home"
            >
              <svg
                className="w-5 h-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M10 19l-7-7m0 0l7-7m-7 7h18"
                />
              </svg>
              <span>Back</span>
            </Link>
            <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 justify-center flex-1 order-1 sm:order-2">
            <button
              type="button"
              onClick={addParticipant}
              disabled={participants.length >= MAX_PARTICIPANTS}
              className="w-full sm:w-auto px-6 py-3 sm:py-2.5 bg-green-500 text-white rounded-lg hover:bg-green-600 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors touch-target text-sm sm:text-base font-semibold"
            >
              Add New Row {participants.length >= MAX_PARTICIPANTS && `(Max ${MAX_PARTICIPANTS})`}
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
                className="w-full sm:w-auto px-6 py-3 sm:py-2.5 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:bg-gray-400 transition-colors touch-target text-sm sm:text-base font-semibold"
            >
              {isSubmitting ? 'Submitting...' : 'Submit'}
            </button>
            </div>
          </div>

          {/* Submit Message */}
          {submitMessage && (
            <div className={`mt-4 p-4 rounded ${submitMessage.type === 'success' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
              {submitMessage.text}
            </div>
          )}
        </form>

        {cpaModal && (
          <CpaDetailsModal
            mode={cpaModal.mode}
            draft={cpaModal.draft}
            error={cpaModalError}
            haveTshirt={haveTshirt}
            showBarangay={!isAnc && haveBarangay && getPositionLvl(cpaModal.draft.position) === 'BGY'}
            tshirtSizes={isAnc ? ANC_TSHIRT_SIZES : TSHIRT_SIZES}
            positions={getEffectivePositions(cpaModal.draft.lgu || lgu)}
            barangayOptions={barangayOptions}
            onChange={updateCpaDraft}
            onFileChange={updateCpaDraftFile}
            onPositionChange={handleCpaDraftPositionChange}
            onSave={saveCpaModal}
            onCancel={closeCpaModal}
          />
        )}

        {/* Error Modal */}
        {showErrorModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[60] p-4">
            <div className="bg-white rounded-lg shadow-xl max-w-md w-full">
              <div className="p-6">
                <div className="flex items-center mb-4">
                  <div className="flex-shrink-0 w-10 h-10 bg-red-100 rounded-full flex items-center justify-center">
                    <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                    </svg>
                  </div>
                  <h2 className="text-xl font-bold text-gray-900 ml-3">Unable to submit registration</h2>
                </div>
                <div className="mb-6">
                  <p className="text-gray-700 whitespace-pre-line">{errorModalMessage}</p>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setShowErrorModal(false);
                      setErrorModalMessage('');
                    }}
                    className="px-6 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 transition-colors"
                  >
                    OK
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Need additional time? modal (at 5 min mark) */}
        {showExtensionModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60] p-4 backdrop-blur-sm">
            <div className="bg-white rounded-xl shadow-2xl max-w-md w-full overflow-hidden border border-orange-200/80 ring-2 ring-orange-400/20">
              <div className="bg-gradient-to-r from-orange-500 to-amber-600 px-6 py-4">
                <div className="flex items-center gap-3">
                  <div className="flex-shrink-0 w-10 h-10 rounded-full bg-white/20 flex items-center justify-center">
                    <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <h2 className="text-xl font-bold text-white">Time almost up</h2>
                </div>
              </div>
              <div className="p-6">
                <p className="text-gray-700 text-base leading-relaxed mb-6">
                  5 minutes remaining. Do you need additional time?
                </p>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleExtensionYes}
                    className="px-6 py-2.5 bg-amber-500 text-white font-semibold rounded-lg hover:bg-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-400 focus:ring-offset-2 transition-colors"
                  >
                    Yes
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Confirmation Modal */}
        {showConfirmation && pendingFormData && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-2 sm:p-4">
            <div className="bg-white rounded-lg shadow-xl max-w-[95vw] sm:max-w-4xl w-full max-h-[95vh] sm:max-h-[90vh] overflow-y-auto">
              <div className="p-3 sm:p-4 md:p-6">
                <h2 className="text-lg sm:text-xl md:text-2xl font-bold text-gray-900 mb-3 sm:mb-4">Confirm Registration Details</h2>
                <p className="text-sm sm:text-base text-gray-700 mb-4 sm:mb-6">Please review all details below. Click &quot;Confirm and Submit&quot; if everything is correct.</p>
                
                {/* Header Details */}
                <div className="mb-4 sm:mb-6">
                  <h3 className="text-base sm:text-lg md:text-xl font-semibold text-gray-900 mb-2 sm:mb-3">Header Information</h3>
                  {/* Mobile Card Layout */}
                  <div className="block sm:hidden space-y-2">
                    <div className="border border-gray-300 rounded p-2 bg-gray-100">
                      <div className="text-xs font-semibold text-gray-900 mb-1">Conference</div>
                      <div className="text-xs text-gray-900 whitespace-pre-wrap break-words">{formatConferenceDisplayName(conference?.name)}</div>
                      {formatConferenceDateRange(conference?.date_from ?? null, conference?.date_to ?? null) && (
                        <div className="text-xs text-gray-600 mt-1">{formatConferenceDateRange(conference?.date_from ?? null, conference?.date_to ?? null)}</div>
                      )}
                      {conference?.venue && (
                        <div className="text-xs text-gray-600 mt-1">{conference.venue}</div>
                      )}
                    </div>
                    {!isAnc && (
                      <div className="border border-gray-300 rounded p-2">
                        <div className="text-xs font-semibold text-gray-900 mb-1">Province</div>
                        <div className="text-xs text-gray-900">{pendingFormData.PROVINCE || 'Not provided'}</div>
                      </div>
                    )}
                    {!isAnc && (
                      <div className="border border-gray-300 rounded p-2">
                        <div className="text-xs font-semibold text-gray-900 mb-1">LGU</div>
                        <div className="text-xs text-gray-900">{pendingFormData.LGU || 'Not provided'}</div>
                      </div>
                    )}
                    <div className="border border-gray-300 rounded p-2">
                      <div className="text-xs font-semibold text-gray-900 mb-1">Contact Person</div>
                      <div className="text-xs text-gray-900">{pendingFormData.CONTACTPERSON || 'Not provided'}</div>
                    </div>
                    <div className="border border-gray-300 rounded p-2">
                      <div className="text-xs font-semibold text-gray-900 mb-1">Contact Number</div>
                      <div className="text-xs text-gray-900">{pendingFormData.CONTACTNUMBER || 'Not provided'}</div>
                    </div>
                    <div className="border border-gray-300 rounded p-2">
                      <div className="text-xs font-semibold text-gray-900 mb-1">Email Address</div>
                      <div className="text-xs text-gray-900 break-words">{pendingFormData.EMAILADDRESS || 'Not provided'}</div>
                    </div>
                  </div>
                  {/* Desktop Table Layout */}
                  <table className="hidden sm:table w-full border-collapse border border-gray-300">
                    <tbody>
                      <tr>
                        <td className="border border-gray-300 p-2 bg-gray-100 font-semibold text-gray-900 w-1/3">Conference</td>
                        <td className="border border-gray-300 p-2 text-gray-900 whitespace-pre-wrap break-words">{formatConferenceDisplayName(conference?.name)}</td>
                      </tr>
                      {formatConferenceDateRange(conference?.date_from ?? null, conference?.date_to ?? null) && (
                        <tr>
                          <td className="border border-gray-300 p-2 bg-gray-100 font-semibold text-gray-900">Date</td>
                          <td className="border border-gray-300 p-2 text-gray-900">{formatConferenceDateRange(conference?.date_from ?? null, conference?.date_to ?? null)}</td>
                        </tr>
                      )}
                      {conference?.venue && (
                        <tr>
                          <td className="border border-gray-300 p-2 bg-gray-100 font-semibold text-gray-900">Venue</td>
                          <td className="border border-gray-300 p-2 text-gray-900">{conference.venue}</td>
                        </tr>
                      )}
                      {!isAnc && (
                        <tr>
                          <td className="border border-gray-300 p-2 bg-gray-100 font-semibold text-gray-900">Province</td>
                          <td className="border border-gray-300 p-2 text-gray-900">{pendingFormData.PROVINCE || 'Not provided'}</td>
                        </tr>
                      )}
                      {!isAnc && (
                        <tr>
                          <td className="border border-gray-300 p-2 bg-gray-100 font-semibold text-gray-900">LGU</td>
                          <td className="border border-gray-300 p-2 text-gray-900">{pendingFormData.LGU || 'Not provided'}</td>
                        </tr>
                      )}
                      <tr>
                        <td className="border border-gray-300 p-2 bg-gray-100 font-semibold text-gray-900">Contact Person</td>
                        <td className="border border-gray-300 p-2 text-gray-900">{pendingFormData.CONTACTPERSON || 'Not provided'}</td>
                      </tr>
                      <tr>
                        <td className="border border-gray-300 p-2 bg-gray-100 font-semibold text-gray-900">Contact Number</td>
                        <td className="border border-gray-300 p-2 text-gray-900">{pendingFormData.CONTACTNUMBER || 'Not provided'}</td>
                      </tr>
                      <tr>
                        <td className="border border-gray-300 p-2 bg-gray-100 font-semibold text-gray-900">Email Address</td>
                        <td className="border border-gray-300 p-2 text-gray-900">{pendingFormData.EMAILADDRESS || 'Not provided'}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Participants Details */}
                <div className="mb-4 sm:mb-6">
                  <h3 className="text-base sm:text-lg md:text-xl font-semibold text-gray-900 mb-2 sm:mb-3">Participants ({pendingFormData.DETAILCOUNT})</h3>
                  {/* Mobile Card Layout */}
                  <div className="block md:hidden space-y-3">
                    {Array.from({ length: parseInt(pendingFormData.DETAILCOUNT) }).map((_, index) => {
                      const formatDate = (dateStr: string) => {
                        if (!dateStr) return '';
                        const date = new Date(dateStr);
                        return isNaN(date.getTime()) ? dateStr : date.toLocaleDateString('en-US');
                      };
                      return (
                        <div key={index} className="border border-gray-300 rounded-lg p-3 bg-gray-50">
                          <div className="font-bold text-xs text-gray-900 mb-2">Participant #{index + 1}</div>
                          <div className="space-y-1.5 text-xs">
                            <div><span className="font-semibold text-gray-700">Name:</span> <span className="text-gray-900">{pendingFormData[`LASTNAME|${index}`] || '-'}, {pendingFormData[`FIRSTNAME|${index}`] || '-'} {pendingFormData[`MI|${index}`] || ''} {pendingFormData[`SUFFIX|${index}`] || ''}</span></div>
                            <div><span className="font-semibold text-gray-700">Position:</span> <span className="text-gray-900">{pendingFormData[`DESIGNATION|${index}`] || '-'}</span></div>
                            {!isAnc && (
                              <div><span className="font-semibold text-gray-700">LGU:</span> <span className="text-gray-900">{pendingFormData[`LGU|${index}`] || '-'}</span></div>
                            )}
                            {isAnc && (
                              <>
                                <div><span className="font-semibold text-gray-700">Province:</span> <span className="text-gray-900">{pendingFormData[`PROVINCE|${index}`] || '-'}</span></div>
                                <div><span className="font-semibold text-gray-700">LGU:</span> <span className="text-gray-900">{pendingFormData[`LGU|${index}`] || '-'}</span></div>
                                <div><span className="font-semibold text-gray-700">PRC No:</span> <span className="text-gray-900">{pendingFormData[`PRCNUM|${index}`] || '-'}</span></div>
                                <div><span className="font-semibold text-gray-700">Expiry Date:</span> <span className="text-gray-900">{pendingFormData[`EXPIRYDATE|${index}`] || '-'}</span></div>
                                <div><span className="font-semibold text-gray-700">Contact No:</span> <span className="text-gray-900">{pendingFormData[`CONTACTNUMBER|${index}`] || '-'}</span></div>
                                <div><span className="font-semibold text-gray-700">Email:</span> <span className="text-gray-900 break-words">{pendingFormData[`EMAIL|${index}`] || '-'}</span></div>
                                <div><span className="font-semibold text-gray-700">Provincial League:</span> <span className="text-gray-900">{pendingFormData[`PROVINCIALLEAGUE|${index}`] || '-'}</span></div>
                              </>
                            )}
                            {!isAnc && haveBarangay && (
                              <div><span className="font-semibold text-gray-700">Barangay:</span> <span className="text-gray-900">{pendingFormData[`BRGY|${index}`] || '-'}</span></div>
                            )}
                            {hasCpd && (pendingFormData[`CPA|${index}`] || '').toString().trim().toUpperCase() === 'Y' && (
                              <>
                                <div><span className="font-semibold text-gray-700">CPA:</span> <span className="text-gray-900">Y</span></div>
                                <div><span className="font-semibold text-gray-700">PRC No:</span> <span className="text-gray-900">{pendingFormData[`PRCNUM|${index}`] || '-'}</span></div>
                                <div><span className="font-semibold text-gray-700">Birth Date:</span> <span className="text-gray-900">{pendingFormData[`BIRTHDATE|${index}`] || '-'}</span></div>
                                <div><span className="font-semibold text-gray-700">Expiry Date:</span> <span className="text-gray-900">{pendingFormData[`EXPIRYDATE|${index}`] || '-'}</span></div>
                                <div><span className="font-semibold text-gray-700">Contact No:</span> <span className="text-gray-900">{pendingFormData[`CONTACTNUMBER|${index}`] || '-'}</span></div>
                                <div><span className="font-semibold text-gray-700">Email:</span> <span className="text-gray-900 break-words">{pendingFormData[`EMAIL|${index}`] || '-'}</span></div>
                              </>
                            )}
                            {haveTshirt && (
                            <div><span className="font-semibold text-gray-700">T-Shirt:</span> <span className="text-gray-900">{pendingFormData[`TSHIRTSIZE|${index}`] || '-'}</span></div>
                            )}
                            {isAnc && (
                              <div><span className="font-semibold text-gray-700">Member:</span> <span className="text-gray-900">{(pendingFormData[`MEMBER|${index}`] || '').toString().trim().toUpperCase() === 'Y' ? 'Y' : 'N'}</span></div>
                            )}
                            <div><span className="font-semibold text-gray-700">FOOD PREFERENCE:</span> <span className="text-gray-900">{pendingFormData[`FOOD_PREFERENCE|${index}`] || '-'}</span></div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  {/* Desktop/Tablet Table Layout with horizontal scroll */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full border-collapse border border-gray-300 text-sm min-w-[800px]">
                      <thead>
                        <tr>
                          <th className="border border-gray-300 p-2 bg-gray-200 font-semibold text-gray-900">#</th>
                          <th className="border border-gray-300 p-2 bg-gray-200 font-semibold text-gray-900">Last Name</th>
                          <th className="border border-gray-300 p-2 bg-gray-200 font-semibold text-gray-900">First Name</th>
                          <th className="border border-gray-300 p-2 bg-gray-200 font-semibold text-gray-900 w-12">M.I.</th>
                          <th className="border border-gray-300 p-2 bg-gray-200 font-semibold text-gray-900 w-16">Suffix</th>
                          <th className="border border-gray-300 p-2 bg-gray-200 font-semibold text-gray-900 min-w-[200px]">Position</th>
                          {!isAnc && (
                            <th className="border border-gray-300 p-2 bg-gray-200 font-semibold text-gray-900 min-w-[260px]">LGU</th>
                          )}
                          {isAnc && (
                            <>
                              <th className="border border-gray-300 p-2 bg-gray-200 font-semibold text-gray-900 min-w-[120px]">Province</th>
                              <th className="border border-gray-300 p-2 bg-gray-200 font-semibold text-gray-900 min-w-[140px]">LGU</th>
                              <th className="border border-gray-300 p-2 bg-gray-200 font-semibold text-gray-900 min-w-[84px]">PRC No</th>
                              <th className="border border-gray-300 p-2 bg-gray-200 font-semibold text-gray-900 min-w-[56px]">Expiry Date</th>
                              <th className="border border-gray-300 p-2 bg-gray-200 font-semibold text-gray-900 min-w-[120px]">Contact No</th>
                              <th className="border border-gray-300 p-2 bg-gray-200 font-semibold text-gray-900 min-w-[140px]">Email</th>
                              <th className="border border-gray-300 p-2 bg-gray-200 font-semibold text-gray-900 min-w-[120px]">Provincial League</th>
                            </>
                          )}
                          {!isAnc && haveBarangay && (
                            <th className="border border-gray-300 p-2 bg-gray-200 font-semibold text-gray-900 min-w-[240px]">Barangay</th>
                          )}
                          {hasCpd && !isAnc && (
                            <>
                              <th className="border border-gray-300 p-2 bg-gray-200 font-semibold text-gray-900">CPA</th>
                              <th className="border border-gray-300 p-2 bg-gray-200 font-semibold text-gray-900 min-w-[84px]">PRC No</th>
                              <th className="border border-gray-300 p-2 bg-gray-200 font-semibold text-gray-900 min-w-[90px]">Birth Date</th>
                              <th className="border border-gray-300 p-2 bg-gray-200 font-semibold text-gray-900 min-w-[90px]">Expiry Date</th>
                              <th className="border border-gray-300 p-2 bg-gray-200 font-semibold text-gray-900 min-w-[110px]">Contact No</th>
                              <th className="border border-gray-300 p-2 bg-gray-200 font-semibold text-gray-900 min-w-[140px]">Email</th>
                            </>
                          )}
                          {haveTshirt && !isAnc && (
                            <th className="border border-gray-300 p-2 bg-gray-200 font-semibold text-gray-900 w-48">T-Shirt</th>
                          )}
                          {haveTshirt && isAnc && (
                            <th className="border border-gray-300 p-2 bg-gray-200 font-semibold text-gray-900 w-64">T-Shirt</th>
                          )}
                          {isAnc && (
                            <th className="border border-gray-300 p-2 bg-gray-200 font-semibold text-gray-900">Member</th>
                          )}
                          <th className="border border-gray-300 p-2 bg-gray-200 font-semibold text-gray-900">FOOD PREFERENCE</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Array.from({ length: parseInt(pendingFormData.DETAILCOUNT) }).map((_, index) => {
                          const formatDate = (dateStr: string) => {
                            if (!dateStr) return '';
                            const date = new Date(dateStr);
                            return isNaN(date.getTime()) ? dateStr : date.toLocaleDateString('en-US');
                          };
                          return (
                            <tr key={index}>
                              <td className="border border-gray-300 p-2 text-gray-900">{index + 1}</td>
                              <td className="border border-gray-300 p-2 text-gray-900">{pendingFormData[`LASTNAME|${index}`] || '-'}</td>
                              <td className="border border-gray-300 p-2 text-gray-900">{pendingFormData[`FIRSTNAME|${index}`] || '-'}</td>
                              <td className="border border-gray-300 p-2 text-gray-900 w-16">{pendingFormData[`MI|${index}`] || '-'}</td>
                              <td className="border border-gray-300 p-2 text-gray-900 w-16">{pendingFormData[`SUFFIX|${index}`] || '-'}</td>
                              <td className="border border-gray-300 p-2 text-gray-900 w-48">{pendingFormData[`DESIGNATION|${index}`] || '-'}</td>
                              {!isAnc && (
                                <td className="border border-gray-300 p-2 text-gray-900 min-w-[260px]">{pendingFormData[`LGU|${index}`] || '-'}</td>
                              )}
                              {isAnc && (
                                <>
                                  <td className="border border-gray-300 p-2 text-gray-900">{pendingFormData[`PROVINCE|${index}`] || '-'}</td>
                                  <td className="border border-gray-300 p-2 text-gray-900">{pendingFormData[`LGU|${index}`] || '-'}</td>
                                  <td className="border border-gray-300 p-2 text-gray-900">{pendingFormData[`PRCNUM|${index}`] || '-'}</td>
                                  <td className="border border-gray-300 p-2 text-gray-900">{pendingFormData[`EXPIRYDATE|${index}`] || '-'}</td>
                                  <td className="border border-gray-300 p-2 text-gray-900">{pendingFormData[`CONTACTNUMBER|${index}`] || '-'}</td>
                                  <td className="border border-gray-300 p-2 text-gray-900 break-words">{pendingFormData[`EMAIL|${index}`] || '-'}</td>
                                  <td className="border border-gray-300 p-2 text-gray-900">{pendingFormData[`PROVINCIALLEAGUE|${index}`] || '-'}</td>
                                </>
                              )}
                              {!isAnc && haveBarangay && (
                                <td className="border border-gray-300 p-2 text-gray-900 min-w-[240px]">{pendingFormData[`BRGY|${index}`] || '-'}</td>
                              )}
                              {hasCpd && !isAnc && (
                                <>
                                  <td className="border border-gray-300 p-2 text-gray-900">{(pendingFormData[`CPA|${index}`] || '').toString().trim().toUpperCase() === 'Y' ? 'Y' : 'N'}</td>
                                  <td className="border border-gray-300 p-2 text-gray-900">{pendingFormData[`PRCNUM|${index}`] || '-'}</td>
                                  <td className="border border-gray-300 p-2 text-gray-900">{pendingFormData[`BIRTHDATE|${index}`] || '-'}</td>
                                  <td className="border border-gray-300 p-2 text-gray-900">{pendingFormData[`EXPIRYDATE|${index}`] || '-'}</td>
                                  <td className="border border-gray-300 p-2 text-gray-900">{(pendingFormData[`CPA|${index}`] || '').toString().trim().toUpperCase() === 'Y' ? (pendingFormData[`CONTACTNUMBER|${index}`] || '-') : '-'}</td>
                                  <td className="border border-gray-300 p-2 text-gray-900 break-words">{(pendingFormData[`CPA|${index}`] || '').toString().trim().toUpperCase() === 'Y' ? (pendingFormData[`EMAIL|${index}`] || '-') : '-'}</td>
                                </>
                              )}
                              {haveTshirt && (
                              <td className={`border border-gray-300 p-2 text-gray-900 ${isAnc ? 'w-64' : 'w-48'}`}>{pendingFormData[`TSHIRTSIZE|${index}`] || '-'}</td>
                              )}
                              {isAnc && (
                                <td className="border border-gray-300 p-2 text-gray-900">{(pendingFormData[`MEMBER|${index}`] || '').toString().trim().toUpperCase() === 'Y' ? 'Y' : 'N'}</td>
                              )}
                              <td className="border border-gray-300 p-2 text-gray-900">
                                {pendingFormData[`FOOD_PREFERENCE|${index}`] || '-'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 justify-end mt-4 sm:mt-6">
                  <button
                    type="button"
                    onClick={handleCancelSubmit}
                    className="w-full sm:w-auto px-6 py-3 sm:py-2.5 bg-gray-500 text-white rounded-lg hover:bg-gray-600 transition-colors touch-target text-sm sm:text-base font-semibold"
                    disabled={isSubmitting}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmSubmit}
                    className="w-full sm:w-auto px-6 py-3 sm:py-2.5 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:bg-gray-400 transition-colors touch-target text-sm sm:text-base font-semibold"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? 'Submitting...' : 'Confirm and Submit'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

