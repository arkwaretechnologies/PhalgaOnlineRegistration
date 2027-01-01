'use client';

import { useEffect, useState, useRef } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { toast } from 'sonner';

interface RegistrationHeader {
  regid: string;
  confcode: string;
  province: string;
  lgu: string;
  contactperson: string;
  contactnum: string;
  email: string;
  regdate: string;
  status?: string;
  payment_proof_url?: string;
  remarks?: string;
  batchnum?: number | null;
}

interface RegistrationDetail {
  confcode: string;
  regid: string;
  linenum: number;
  lastname: string;
  firstname: string;
  middleinit: string;
  suffix: string | null;
  designation: string;
  brgy: string;
  lgu: string;
  province: string;
  tshirtsize: string;
  contactnum: string;
  prcnum: string;
  expirydate: string | null;
  dateofbirth?: string | null;
  provincialleague?: string | null;
  phalgamember?: string | null;
  food_preference?: string | null;
  email: string;
  cpa_id_url?: string | null;
}

interface PaymentProof {
  regid: string;
  confcode: string; // NOT NULL - part of composite primary key
  linenum: number; // NOT NULL - part of composite primary key
  payment_proof_url: string;
  reference_no?: string | null;
  dateofdeposit?: string | null;
  timeofdeposit?: string | null;
  deposit_datetime?: string | null;
}

function formatDepositDate(value?: string | null): string {
  if (!value) return '';
  const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return value;
  const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const monthIdx = parseInt(match[2], 10) - 1;
  return `${monthNames[monthIdx] ?? match[2]} ${parseInt(match[3], 10)}, ${match[1]}`;
}

function toDateInputValue(value?: string | null): string {
  if (!value) return '';
  const match = value.trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : '';
}

function toTimeInputValue(value?: string | null): string {
  if (!value) return '';
  const raw = value.trim();
  const timeOnly = raw.match(/^(\d{2}):(\d{2})(?::(\d{2}))?/);
  if (timeOnly && !raw.includes('-')) {
    return `${timeOnly[1]}:${timeOnly[2]}:${timeOnly[3] ?? '00'}`;
  }
  const dateTime = raw.match(/(?:T|\s)(\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!dateTime) return '';
  return `${dateTime[1]}:${dateTime[2]}:${dateTime[3] ?? '00'}`;
}

function proofDepositDate(proof: PaymentProof): string {
  return proof.dateofdeposit || proof.deposit_datetime || '';
}

function proofDepositTime(proof: PaymentProof): string {
  return toTimeInputValue(proof.timeofdeposit) || toTimeInputValue(proof.deposit_datetime);
}

interface Bank {
  bank_name: string;
  acct_no: string;
  payee: string;
}

interface Contact {
  contact_no: string;
}

export default function ViewRegistration() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const transId = params.transId as string;
  const confcodeFromUrl = searchParams.get('confcode')?.trim() || undefined;
  const [header, setHeader] = useState<RegistrationHeader | null>(null);
  const [details, setDetails] = useState<RegistrationDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [referenceNo, setReferenceNo] = useState('');
  const [depositDate, setDepositDate] = useState('');
  const [depositTime, setDepositTime] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [showDepositModal, setShowDepositModal] = useState(false);
  const [editingProof, setEditingProof] = useState<PaymentProof | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [paymentProofs, setPaymentProofs] = useState<PaymentProof[]>([]);
  const [currentViewingProof, setCurrentViewingProof] = useState<string | null>(null);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [currentViewingCpaId, setCurrentViewingCpaId] = useState<string | null>(null);
  const [cpaIdViewerError, setCpaIdViewerError] = useState('');
  const [deletingProof, setDeletingProof] = useState<{ regid: string; confcode: string; linenum: number } | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [banks, setBanks] = useState<Bank[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [conference, setConference] = useState<{
    confcode: string;
    name: string | null;
    date_from: string | null;
    date_to: string | null;
    venue: string | null;
    is_anc?: string | null;
    have_tshirt?: string | null;
    have_barangay?: string | null;
    has_cpd?: string | null;
    payment_close?: string | null;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const fetchRegistration = async () => {
      try {
        // Add cache-busting timestamp to ensure fresh data
        const timestamp = new Date().getTime();
        const url = new URL('/api/get-registration', window.location.origin);
        url.searchParams.set('transId', transId);
        url.searchParams.set('_t', String(timestamp));
        if (confcodeFromUrl) {
          url.searchParams.set('confcode', confcodeFromUrl);
        }
        const response = await fetch(url.toString(), {
          cache: 'no-store',
          headers: {
            'Cache-Control': 'no-cache'
          }
        });
        const data = await response.json();

        // console.log('=== View Registration Fetch ===');
        // console.log('Response data:', JSON.stringify(data, null, 2));
        // console.log('Header status:', data.header?.status);

        if (response.ok && data) {
          setHeader(data.header);
          setDetails(data.details);
        } else {
          setError(data.error || 'Registration not found');
        }
      } catch (err) {
        console.error('Fetch error:', err);
        setError('Failed to load registration');
      } finally {
        setLoading(false);
      }
    };

    const fetchPaymentProofs = async () => {
      try {
        const timestamp = new Date().getTime();
        const response = await fetch(
          `/api/get-payment-proofs?transId=${encodeURIComponent(transId)}&_t=${timestamp}`,
          {
            cache: 'no-store',
            headers: {
              'Cache-Control': 'no-cache'
            }
          }
        );
        const data = await response.json();

        if (response.ok && data.paymentProofs) {
          setPaymentProofs(data.paymentProofs || []);
        } else {
          console.error('Failed to fetch payment proofs:', data.error);
        }
      } catch (err) {
        console.error('Error fetching payment proofs:', err);
      }
    };

    if (transId) {
      fetchRegistration();
      fetchPaymentProofs();
    }
  }, [transId, confcodeFromUrl]);

  // Fetch banks when header (and confcode) is available
  useEffect(() => {
    const fetchBanks = async () => {
      if (!header?.confcode) return;

      try {
        const timestamp = new Date().getTime();
        const response = await fetch(
          `/api/get-banks?confcode=${encodeURIComponent(header.confcode)}&_t=${timestamp}`,
          {
            cache: 'no-store',
            headers: {
              'Cache-Control': 'no-cache'
            }
          }
        );
        const data = await response.json();

        if (response.ok && Array.isArray(data)) {
          setBanks(data);
        } else {
          console.error('Failed to fetch banks:', data.error);
        }
      } catch (err) {
        console.error('Error fetching banks:', err);
      }
    };

    fetchBanks();
  }, [header?.confcode]);

  // Fetch contacts when header (and confcode) is available
  useEffect(() => {
    const fetchContacts = async () => {
      if (!header?.confcode) return;

      try {
        const timestamp = new Date().getTime();
        const response = await fetch(
          `/api/get-contacts?confcode=${encodeURIComponent(header.confcode)}&_t=${timestamp}`,
          {
            cache: 'no-store',
            headers: {
              'Cache-Control': 'no-cache'
            }
          }
        );
        const data = await response.json();

        if (response.ok && Array.isArray(data)) {
          setContacts(data);
        } else {
          console.error('Failed to fetch contacts:', data.error);
        }
      } catch (err) {
        console.error('Error fetching contacts:', err);
      }
    };

    fetchContacts();
  }, [header?.confcode]);

  useEffect(() => {
    if (!currentViewingCpaId) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeCpaIdViewer();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentViewingCpaId]);

  // Fetch conference information by confcode so we show the exact venue and dates for this registration
  useEffect(() => {
    const confcode = header?.confcode;
    if (!confcode) return;

    const fetchConference = async () => {
      try {
        const timestamp = new Date().getTime();
        const response = await fetch(
          `/api/get-conference?confcode=${encodeURIComponent(confcode)}&_t=${timestamp}`,
          {
            cache: 'no-store',
            headers: {
              'Cache-Control': 'no-cache'
            }
          }
        );
        const data = await response.json();
        if (response.ok && data && !data.error) {
          setConference(data);
        } else {
          setConference({
            confcode,
            name: '18th Mindanao Geographic Conference',
            date_from: null,
            date_to: null,
            venue: null,
            is_anc: null
          });
        }
      } catch (err) {
        console.error('Failed to fetch conference:', err);
        setConference({
          confcode,
          name: '18th Mindanao Geographic Conference',
          date_from: null,
          date_to: null,
          venue: null,
          is_anc: null
        });
      }
    };

    fetchConference();
  }, [header?.confcode]);

  const isAnc = (conference?.is_anc || '').toString().trim().toUpperCase() === 'Y';
  const haveTshirt = (conference?.have_tshirt || '').toString().trim().toUpperCase() !== 'N';
  const haveBarangay = (conference?.have_barangay || '').toString().trim().toUpperCase() !== 'N';
  const hasCpd = (conference?.has_cpd || '').toString().trim().toUpperCase() === 'Y';
  const paymentClosed = (conference?.payment_close || '').toString().trim().toUpperCase() === 'Y';
  const PAYMENT_CLOSED_MESSAGE = 'Payment submission is now closed. Upload of proof of payment is no longer accepted.';
  const maxPaymentProofUploads = details.length;
  const uploadsLimitReached = paymentProofs.length >= maxPaymentProofUploads;

  const validateDepositFields = (): boolean => {
    if (!referenceNo.trim()) {
      toast.error('Reference No. is required.');
      return false;
    }
    if (referenceNo.trim().length > 100) {
      toast.error('Reference No. must be 100 characters or less.');
      return false;
    }
    if (!depositDate.trim()) {
      toast.error('Date of Deposit is required.');
      return false;
    }
    if (!depositTime.trim()) {
      toast.error('Time of Deposit is required.');
      return false;
    }
    if (!/^\d{2}:\d{2}(?::\d{2})?$/.test(depositTime.trim())) {
      toast.error('Time of Deposit must be in hh:mm:ss format.');
      return false;
    }
    return true;
  };

  const resetDepositForm = () => {
    setReferenceNo('');
    setDepositDate('');
    setDepositTime('');
    setSelectedFile(null);
    setEditingProof(null);
    setIsDraggingFile(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const closeDepositModal = () => {
    if (uploading) return;
    setShowDepositModal(false);
    resetDepositForm();
  };

  const openDepositModal = () => {
    if (paymentClosed) {
      toast.error(PAYMENT_CLOSED_MESSAGE);
      return;
    }
    if (uploadsLimitReached) {
      toast.error(`Maximum upload limit reached. This registration allows ${maxPaymentProofUploads} payment proof(s).`);
      return;
    }
    resetDepositForm();
    setShowDepositModal(true);
  };

  const openEditDepositModal = (proof: PaymentProof) => {
    if (paymentClosed) {
      toast.error(PAYMENT_CLOSED_MESSAGE);
      return;
    }
    setEditingProof(proof);
    setReferenceNo(proof.reference_no || '');
    setDepositDate(toDateInputValue(proofDepositDate(proof)));
    setDepositTime(proofDepositTime(proof));
    setSelectedFile(null);
    setIsDraggingFile(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setShowDepositModal(true);
  };

  const viewPaymentProof = (url?: string | null) => {
    if (!url || url.includes('undefined')) {
      toast.error('Invalid file URL. Please re-upload the file.');
      return;
    }
    setCurrentViewingProof(url);
    setShowPaymentModal(true);
  };

  const closeCpaIdViewer = () => {
    setCurrentViewingCpaId(null);
    setCpaIdViewerError('');
  };

  const viewCpaId = (url?: string | null) => {
    if (!url || url.includes('undefined')) {
      toast.error('Invalid PRC ID image URL.');
      return;
    }
    setCpaIdViewerError('');
    setCurrentViewingCpaId(url);
  };

  const applySelectedFile = (file: File | undefined) => {
    if (!file) return;

    if (paymentClosed) {
      toast.error(PAYMENT_CLOSED_MESSAGE);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (!editingProof && uploadsLimitReached) {
      toast.error(`Maximum upload limit reached. This registration allows ${maxPaymentProofUploads} payment proof(s).`);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'application/pdf'];
    if (!allowedTypes.includes(file.type)) {
      toast.error('Please upload an image (JPEG, PNG, GIF) or PDF file.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    const maxSize = 10 * 1024 * 1024; // 10MB
    if (file.size > maxSize) {
      toast.error('File size must be less than 10MB.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setSelectedFile(file);
  };

  const handleAttachFileClick = () => {
    if (uploading) return;
    fileInputRef.current?.click();
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    applySelectedFile(event.target.files?.[0]);
  };

  const handleFileDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDraggingFile(false);
    if (uploading) return;
    applySelectedFile(event.dataTransfer.files?.[0]);
  };

  const handleSavePaymentProof = async () => {
    if (paymentClosed) {
      toast.error(PAYMENT_CLOSED_MESSAGE);
      return;
    }

    if (!editingProof && uploadsLimitReached) {
      toast.error(`Maximum upload limit reached. This registration allows ${maxPaymentProofUploads} payment proof(s).`);
      return;
    }

    if (!validateDepositFields()) return;

    if (!editingProof && !selectedFile) {
      toast.error('Please attach a deposit slip file.');
      return;
    }

    setUploading(true);

    try {
      const formData = new FormData();
      if (selectedFile) {
        formData.append('file', selectedFile);
      }
      formData.append('transId', transId);
      formData.append('referenceNo', referenceNo.trim());
      formData.append('depositDate', depositDate.trim());
      formData.append('depositTime', depositTime.trim().length === 5 ? `${depositTime.trim()}:00` : depositTime.trim());
      if (editingProof) {
        formData.append('confcode', editingProof.confcode);
        formData.append('linenum', String(editingProof.linenum));
      }

      const response = await fetch(editingProof ? '/api/update-payment-proof' : '/api/upload-payment-proof', {
        method: 'POST',
        body: formData,
      });

      const data = await response.json();

      if (response.ok && data.success) {
        toast.success(editingProof
          ? 'Deposit details updated successfully.'
          : 'Proof of payment successfully uploaded. Registration will be on review.');
        const timestamp = new Date().getTime();
        const refreshResponse = await fetch(
          `/api/get-payment-proofs?transId=${encodeURIComponent(transId)}&_t=${timestamp}`,
          {
            cache: 'no-store',
            headers: { 'Cache-Control': 'no-cache' }
          }
        );
        const refreshData = await refreshResponse.json();
        if (refreshResponse.ok && refreshData.paymentProofs) {
          setPaymentProofs(refreshData.paymentProofs || []);
        }
        setShowDepositModal(false);
        resetDepositForm();
      } else {
        toast.error(data.error || (editingProof ? 'Failed to update deposit. Please try again.' : 'Failed to upload file. Please try again.'));
      }
    } catch (error) {
      console.error('Upload error:', error);
      toast.error(editingProof ? 'An error occurred while updating. Please try again.' : 'An error occurred while uploading. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  const handleDeletePaymentProof = async (proof: { regid: string; confcode: string; linenum: number }) => {
    if (!proof || !transId || isDeleting) return;

    if (paymentClosed) {
      toast.error(PAYMENT_CLOSED_MESSAGE);
      setShowDeleteConfirm(false);
      setDeletingProof(null);
      return;
    }

    setIsDeleting(true);
    
    try {
      const response = await fetch(
        `/api/delete-payment-proof?regId=${encodeURIComponent(proof.regid)}&confcode=${encodeURIComponent(proof.confcode)}&linenum=${encodeURIComponent(proof.linenum)}`,
        {
          method: 'DELETE',
          cache: 'no-store'
        }
      );

      const data = await response.json();

      if (response.ok && data.success) {
        // Refresh payment proofs list
        const timestamp = new Date().getTime();
        const refreshResponse = await fetch(
          `/api/get-payment-proofs?transId=${encodeURIComponent(transId)}&_t=${timestamp}`,
          {
            cache: 'no-store',
            headers: { 'Cache-Control': 'no-cache' }
          }
        );
        const refreshData = await refreshResponse.json();
        if (refreshResponse.ok && refreshData.paymentProofs) {
          setPaymentProofs(refreshData.paymentProofs || []);
        }
        toast.success('Payment proof deleted successfully.');
        // If we deleted the proof currently being viewed, close the modal
        const proofToDelete = paymentProofs.find(p => 
          p.regid === proof.regid && 
          p.confcode === proof.confcode && 
          p.linenum === proof.linenum
        );
        if (proofToDelete && currentViewingProof === proofToDelete.payment_proof_url) {
          setShowPaymentModal(false);
          setCurrentViewingProof(null);
        }
        setShowDeleteConfirm(false);
        setDeletingProof(null);
      } else {
        toast.error(data.error || 'Failed to delete payment proof. Please try again.');
        setShowDeleteConfirm(false);
        setDeletingProof(null);
      }
    } catch (error) {
      console.error('Delete error:', error);
      toast.error('An error occurred while deleting. Please try again.');
      setShowDeleteConfirm(false);
      setDeletingProof(null);
    } finally {
      setIsDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading registration...</p>
        </div>
      </div>
    );
  }

  if (error || !header) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-lg shadow-lg p-8 max-w-md w-full text-center">
          <div className="text-red-600 text-xl mb-4">⚠️</div>
          <h2 className="text-2xl font-bold text-gray-800 mb-2">Registration Not Found</h2>
          <p className="text-gray-600 mb-6">{error || 'The transaction ID you entered does not exist.'}</p>
          <Link
            href="/"
            className="inline-block bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2 px-6 rounded-lg transition-colors"
          >
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  const headerStatus = (header.status || (header as any).STATUS || 'PENDING').toString().toUpperCase().trim();
  const isRejectedOrUnsuccessful = headerStatus === 'REJECTED';
  const canUploadPaymentProof = !paymentClosed && !uploadsLimitReached && !isRejectedOrUnsuccessful;

  return (
    <div className="min-h-screen bg-gray-50 py-4 sm:py-6 md:py-8 px-3 sm:px-4">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="bg-white rounded-lg shadow-lg p-4 sm:p-5 md:p-6 mb-4 sm:mb-6">
          <div className="flex flex-col sm:flex-row justify-between items-start gap-3 sm:gap-0 mb-4">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-gray-800 mb-1 sm:mb-2">
                Registration Details
              </h1>
              <p className="text-sm sm:text-base text-gray-600">{conference?.name || '18th Mindanao Geographic Conference'}</p>
              {conference?.date_from && conference?.date_to && (() => {
                // Parse stored dates (YYYY-MM-DD) as literal calendar dates, no timezone conversion
                const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
                const parseDateParts = (dateStr: string) => {
                  const [y, m, d] = (dateStr || '').trim().split('-').map(s => parseInt(s, 10));
                  const monthIdx = (m || 1) - 1;
                  return { year: y || 0, monthIdx, day: d || 1, monthName: monthNames[monthIdx] ?? '' };
                };
                const from = parseDateParts(conference.date_from);
                const to = parseDateParts(conference.date_to);
                const sameMonth = from.monthIdx === to.monthIdx && from.year === to.year;
                const dateFromStr = `${from.monthName} ${from.day}`;
                const dateToDay = String(to.day);
                const dateToMonth = to.monthName;
                const dateToYear = String(to.year);
                return (
                  <p className="text-xs sm:text-sm text-gray-500 mt-1">
                    {sameMonth
                      ? `${dateFromStr} - ${dateToDay}, ${dateToYear}`
                      : `${dateFromStr} - ${dateToMonth} ${dateToDay}, ${dateToYear}`
                    }
                  </p>
                );
              })()}
              {conference?.venue && (
                <p className="text-xs sm:text-sm text-gray-500 mt-1">
                  {conference.venue}
                </p>
              )}
            </div>
            <Link
              href="/"
              className="text-blue-600 hover:text-blue-700 font-medium touch-target text-sm sm:text-base flex items-center gap-1 self-start sm:self-auto"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
              </svg>
              <span>Back</span>
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4 mt-4 sm:mt-6">
            <div>
              <span className="text-xs sm:text-sm font-medium text-gray-500">Registration ID</span>
              <p className="text-base sm:text-lg font-semibold text-gray-800 break-all">{header.regid}</p>
            </div>
            <div>
              <span className="text-xs sm:text-sm font-medium text-gray-500">Status</span>
              <p className="text-gray-800">
                {(() => {
                  // Handle both lowercase and uppercase field names from Supabase
                  const statusValue = (header.status || (header as any).STATUS || 'PENDING').toString().toUpperCase().trim();
                  
                  // Use template literals to ensure Tailwind classes are properly recognized
                  const baseClasses = 'inline-block px-2 sm:px-3 py-1 rounded-full text-xs sm:text-sm font-semibold';
                  
                  if (statusValue === 'PENDING') {
                    return (
                      <span className={`${baseClasses} bg-orange-100 text-orange-800 inline-flex items-center gap-1.5`}>
                        <span className="inline-flex items-center justify-center w-4 h-4 sm:w-5 sm:h-5 flex-shrink-0 rounded-full bg-orange-600">
                          <svg className="w-2.5 h-2.5 sm:w-3 sm:h-3" fill="none" viewBox="0 0 24 24" stroke="white" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                            <circle cx="12" cy="12" r="9" stroke="white" fill="none" />
                            <path d="M12 12 L12 8" />
                            <path d="M12 12 L16 12" />
                          </svg>
                        </span>
                        {statusValue}
                      </span>
                    );
                  } else if (statusValue === 'APPROVED') {
                    return (
                      <span className={`${baseClasses} bg-green-100 text-green-800 inline-flex items-center gap-1.5`}>
                        <span className="inline-flex items-center justify-center w-4 h-4 sm:w-5 sm:h-5 flex-shrink-0 rounded-full bg-green-600">
                          <svg className="w-2.5 h-2.5 sm:w-3 sm:h-3" fill="none" viewBox="0 0 24 24" stroke="white" strokeWidth={3}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                          </svg>
                        </span>
                        CONFIRMED
                        {header.batchnum != null && (
                          <span className="text-green-800 font-semibold">Batch {header.batchnum}</span>
                        )}
                      </span>
                    );
                  } else if (statusValue === 'REJECTED') {
                    return (
                      <span className={`${baseClasses} bg-red-100 text-red-800 inline-flex items-center gap-1.5`}>
                        <span className="inline-flex items-center justify-center w-4 h-4 sm:w-5 sm:h-5 flex-shrink-0 rounded-full bg-red-600">
                          <svg className="w-2.5 h-2.5 sm:w-3 sm:h-3" fill="none" viewBox="0 0 24 24" stroke="white" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
                            <path d="M18 6L6 18M6 6l12 12" />
                          </svg>
                        </span>
                        UNSUCCESSFUL
                      </span>
                    );
                  } else {
                    return (
                      <span className={`${baseClasses} bg-gray-100 text-gray-800`}>
                        {statusValue}
                      </span>
                    );
                  }
                })()}
              </p>
            </div>
            {!isAnc && (
              <div>
                <span className="text-xs sm:text-sm font-medium text-gray-500">Province</span>
                <p className="text-sm sm:text-base text-gray-800 break-words">{header.province}</p>
              </div>
            )}
            {!isAnc && (
              <div>
                <span className="text-xs sm:text-sm font-medium text-gray-500">LGU</span>
                <p className="text-sm sm:text-base text-gray-800 break-words">{header.lgu}</p>
              </div>
            )}
            <div>
              <span className="text-xs sm:text-sm font-medium text-gray-500">Contact Person</span>
              <p className="text-sm sm:text-base text-gray-800 break-words">{header.contactperson}</p>
            </div>
            <div>
              <span className="text-xs sm:text-sm font-medium text-gray-500">Contact Number</span>
              <p className="text-sm sm:text-base text-gray-800">{header.contactnum}</p>
            </div>
            <div>
              <span className="text-xs sm:text-sm font-medium text-gray-500">Email</span>
              <p className="text-sm sm:text-base text-gray-800 break-words break-all">{header.email}</p>
            </div>
            <div>
              <span className="text-xs sm:text-sm font-medium text-gray-500">Registration Date</span>
              <p className="text-sm sm:text-base text-gray-800">
                {header.regdate && header.regdate.includes(' ') 
                  ? new Date(header.regdate).toLocaleString('en-US', {
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                      timeZone: 'Asia/Manila'
                    })
                  : new Date(header.regdate).toLocaleDateString('en-US', {
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric'
                    })
                }
              </p>
            </div>
          </div>

          {/* Payment Proof Upload Section */}
          <div className="col-span-1 md:col-span-2 mt-4 pt-4 border-t border-gray-200">
            <div className="flex flex-col gap-3 sm:gap-4">
              <div className="flex-1">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs sm:text-sm font-medium text-gray-500">
                    Proof of Payment ({paymentProofs.length} {paymentProofs.length === 1 ? 'file' : 'files'})
                  </span>
                </div>
                {paymentClosed && (
                  <p className="text-xs sm:text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-3">
                    {PAYMENT_CLOSED_MESSAGE}
                  </p>
                )}
                {uploadsLimitReached && !paymentClosed && paymentProofs.length > 0 && (
                  <p className="text-xs sm:text-sm text-gray-600 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 mb-3">
                    Maximum upload limit reached. This registration allows {maxPaymentProofUploads} payment proof{maxPaymentProofUploads === 1 ? '' : 's'}, one for each participant.
                  </p>
                )}
                {paymentProofs.length > 0 ? (
                  <div className="space-y-2 mb-3">
                    {paymentProofs.map((proof, index) => {
                      const isImage = !proof.payment_proof_url.toLowerCase().endsWith('.pdf') && 
                                     !proof.payment_proof_url.includes('application/pdf');
                      const fileName = proof.payment_proof_url.split('/').pop() || `Payment Proof ${index + 1}`;
                      
                      const proofKey = `${proof.regid}-${proof.confcode}-${proof.linenum}`;
                      return (
                        <div key={proofKey} className="border border-gray-300 rounded-lg p-3 bg-gray-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4">
                          <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
                            {isImage ? (
                              <div className="flex-shrink-0 w-10 h-10 sm:w-12 sm:h-12 bg-blue-100 rounded flex items-center justify-center">
                                <svg className="w-5 h-5 sm:w-6 sm:h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                                </svg>
                              </div>
                            ) : (
                              <div className="flex-shrink-0 w-10 h-10 sm:w-12 sm:h-12 bg-red-100 rounded flex items-center justify-center">
                                <svg className="w-5 h-5 sm:w-6 sm:h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                                </svg>
                              </div>
                            )}
                            <div className="flex-1 min-w-0">
                              <p className="text-xs sm:text-sm font-medium text-gray-800 truncate">{fileName}</p>
                              <p className="text-xs text-gray-500">{isImage ? 'Image' : 'PDF'}</p>
                              {proof.reference_no && (
                                <p className="text-xs text-gray-600 mt-0.5">Reference No.: {proof.reference_no}</p>
                              )}
                              {proofDepositDate(proof) && (
                                <p className="text-xs text-gray-600">Date of Deposit: {formatDepositDate(proofDepositDate(proof))}</p>
                              )}
                              {proofDepositTime(proof) && (
                                <p className="text-xs text-gray-600">Time of Deposit: {proofDepositTime(proof)}</p>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center justify-end gap-1 sm:gap-2 flex-shrink-0">
                            <button
                              type="button"
                              onClick={() => viewPaymentProof(proof.payment_proof_url)}
                              className="text-blue-600 hover:text-blue-700 text-xs sm:text-sm font-medium px-2 sm:px-3 py-1.5 sm:py-2 rounded hover:bg-blue-50 transition-colors touch-target"
                            >
                              View
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditDepositModal(proof)}
                              disabled={uploading || paymentClosed}
                              className="text-gray-700 hover:text-gray-900 disabled:text-gray-400 disabled:cursor-not-allowed text-xs sm:text-sm font-medium px-2 sm:px-3 py-1.5 sm:py-2 rounded hover:bg-gray-100 transition-colors touch-target"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeletingProof({ regid: proof.regid, confcode: proof.confcode, linenum: proof.linenum });
                                setShowDeleteConfirm(true);
                              }}
                              disabled={isDeleting || paymentClosed}
                              className="text-red-600 hover:text-red-700 disabled:text-gray-400 disabled:cursor-not-allowed text-xs sm:text-sm font-medium px-2 sm:px-3 py-1.5 sm:py-2 rounded hover:bg-red-50 transition-colors touch-target"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  !paymentClosed && (
                  <p className="text-xs sm:text-sm text-gray-600 mb-3">
                    Upload a scanned copy or photo of your validated bank deposit slip
                  </p>
                  )
                )}
              </div>
              {canUploadPaymentProof && (
                <button
                  type="button"
                  onClick={openDepositModal}
                  disabled={uploading || isRejectedOrUnsuccessful || uploadsLimitReached || paymentClosed}
                  className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed text-white font-semibold py-3 sm:py-2 px-4 rounded-lg transition-colors text-sm sm:text-base flex items-center justify-center gap-2 touch-target"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                  Add Payment Proof
                </button>
              )}
            </div>
          </div>

          {/* Remarks Section */}
          {header.remarks && (
            <div className="col-span-1 md:col-span-2 mt-4 pt-4 border-t border-gray-200">
              <span className="text-xs sm:text-sm font-medium text-gray-500 block mb-2">
                Remarks
              </span>
              <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 sm:p-4">
                <p className="text-xs sm:text-sm text-gray-800 whitespace-pre-wrap break-words">{header.remarks}</p>
              </div>
            </div>
          )}
        </div>

        {/* Participants */}
        <div className="bg-white rounded-lg shadow-lg p-4 sm:p-5 md:p-6 mb-4 sm:mb-6">
          <h2 className="text-lg sm:text-xl font-bold text-gray-800 mb-3 sm:mb-4">
            Participants ({details.length})
          </h2>
          {/* Mobile Card Layout */}
          <div className="block sm:hidden space-y-3">
            {details.map((detail, index) => (
              <div key={detail.linenum} className="border border-gray-300 rounded-lg p-3 bg-gray-50">
                <div className="font-bold text-xs text-gray-900 mb-2">Participant #{index + 1}</div>
                <div className="space-y-1.5 text-xs">
                  <div><span className="font-semibold text-gray-700">Name:</span> <span className="text-gray-900">{detail.lastname}{detail.suffix ? ' ' + detail.suffix : ''}, {detail.firstname} {detail.middleinit}</span></div>
                  <div><span className="font-semibold text-gray-700">Designation:</span> <span className="text-gray-900">{detail.designation || '-'}</span></div>
                  {isAnc && (
                    <>
                      <div><span className="font-semibold text-gray-700">Province:</span> <span className="text-gray-900">{detail.province || '-'}</span></div>
                      <div><span className="font-semibold text-gray-700">LGU:</span> <span className="text-gray-900">{detail.lgu || '-'}</span></div>
                      <div><span className="font-semibold text-gray-700">PRC No:</span> <span className="text-gray-900">{detail.prcnum || '-'}</span></div>
                      <div><span className="font-semibold text-gray-700">Expiry Date:</span> <span className="text-gray-900">{detail.expirydate || '-'}</span></div>
                      <div><span className="font-semibold text-gray-700">Contact No:</span> <span className="text-gray-900">{detail.contactnum || '-'}</span></div>
                      <div><span className="font-semibold text-gray-700">Email:</span> <span className="text-gray-900 break-words">{detail.email || '-'}</span></div>
                      <div><span className="font-semibold text-gray-700">Provincial League:</span> <span className="text-gray-900">{detail.provincialleague || '-'}</span></div>
                    </>
                  )}
                  {!isAnc && haveBarangay && (
                    <div><span className="font-semibold text-gray-700">Barangay:</span> <span className="text-gray-900">{detail.brgy || '-'}</span></div>
                  )}
                  {(hasCpd || detail.dateofbirth || (!isAnc && detail.prcnum)) && (
                    <>
                      <div><span className="font-semibold text-gray-700">PRC No:</span> <span className="text-gray-900">{detail.prcnum || '-'}</span></div>
                      <div><span className="font-semibold text-gray-700">Birth Date:</span> <span className="text-gray-900">{detail.dateofbirth || '-'}</span></div>
                      <div><span className="font-semibold text-gray-700">Expiry Date:</span> <span className="text-gray-900">{detail.expirydate || '-'}</span></div>
                      {!isAnc && (
                        <>
                          <div><span className="font-semibold text-gray-700">Contact No:</span> <span className="text-gray-900">{detail.contactnum || '-'}</span></div>
                          <div><span className="font-semibold text-gray-700">Email:</span> <span className="text-gray-900 break-words">{detail.email || '-'}</span></div>
                        </>
                      )}
                      {detail.cpa_id_url && (
                        <div>
                          <span className="font-semibold text-gray-700">PRC ID:</span>{' '}
                          <button
                            type="button"
                            onClick={() => viewCpaId(detail.cpa_id_url)}
                            className="text-blue-600 hover:text-blue-700 font-medium"
                          >
                            View ID
                          </button>
                        </div>
                      )}
                    </>
                  )}
                  {haveTshirt && (
                  <div><span className="font-semibold text-gray-700">T-Shirt Size:</span> <span className="text-gray-900">{detail.tshirtsize || '-'}</span></div>
                  )}
                  {isAnc && (
                    <div><span className="font-semibold text-gray-700">Member:</span> <span className="text-gray-900">{(detail.phalgamember || '').toString().trim().toUpperCase() === 'Y' ? 'Y' : 'N'}</span></div>
                  )}
                  <div><span className="font-semibold text-gray-700">FOOD PREFERENCE:</span> <span className="text-gray-900">{detail.food_preference || '—'}</span></div>
                </div>
              </div>
            ))}
          </div>
          {/* Desktop Table Layout */}
          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full border-collapse min-w-[600px]">
              <thead>
                <tr className="bg-gray-100">
                  <th className="border border-gray-300 px-3 sm:px-4 py-2 text-left text-xs sm:text-sm font-semibold text-gray-700">#</th>
                  <th className="border border-gray-300 px-3 sm:px-4 py-2 text-left text-xs sm:text-sm font-semibold text-gray-700">Name</th>
                  <th className="border border-gray-300 px-3 sm:px-4 py-2 text-left text-xs sm:text-sm font-semibold text-gray-700">Designation</th>
                  {isAnc && (
                    <>
                      <th className="border border-gray-300 px-3 sm:px-4 py-2 text-left text-xs sm:text-sm font-semibold text-gray-700">Province</th>
                      <th className="border border-gray-300 px-3 sm:px-4 py-2 text-left text-xs sm:text-sm font-semibold text-gray-700">LGU</th>
                      <th className="border border-gray-300 px-3 sm:px-4 py-2 text-left text-xs sm:text-sm font-semibold text-gray-700">PRC No</th>
                      <th className="border border-gray-300 px-3 sm:px-4 py-2 text-left text-xs sm:text-sm font-semibold text-gray-700">Expiry Date</th>
                      <th className="border border-gray-300 px-3 sm:px-4 py-2 text-left text-xs sm:text-sm font-semibold text-gray-700">Contact No</th>
                      <th className="border border-gray-300 px-3 sm:px-4 py-2 text-left text-xs sm:text-sm font-semibold text-gray-700">Email</th>
                      <th className="border border-gray-300 px-3 sm:px-4 py-2 text-left text-xs sm:text-sm font-semibold text-gray-700">Provincial League</th>
                    </>
                  )}
                  {!isAnc && haveBarangay && (
                    <th className="border border-gray-300 px-3 sm:px-4 py-2 text-left text-xs sm:text-sm font-semibold text-gray-700">Barangay</th>
                  )}
                  {(hasCpd || details.some((d) => d.dateofbirth || (!isAnc && d.prcnum))) && (
                    <>
                      <th className="border border-gray-300 px-3 sm:px-4 py-2 text-left text-xs sm:text-sm font-semibold text-gray-700">PRC No</th>
                      <th className="border border-gray-300 px-3 sm:px-4 py-2 text-left text-xs sm:text-sm font-semibold text-gray-700">Birth Date</th>
                      <th className="border border-gray-300 px-3 sm:px-4 py-2 text-left text-xs sm:text-sm font-semibold text-gray-700">Expiry Date</th>
                      {!isAnc && (
                        <>
                          <th className="border border-gray-300 px-3 sm:px-4 py-2 text-left text-xs sm:text-sm font-semibold text-gray-700">Contact No</th>
                          <th className="border border-gray-300 px-3 sm:px-4 py-2 text-left text-xs sm:text-sm font-semibold text-gray-700">Email</th>
                        </>
                      )}
                      <th className="border border-gray-300 px-3 sm:px-4 py-2 text-left text-xs sm:text-sm font-semibold text-gray-700">PRC ID</th>
                    </>
                  )}
                  {haveTshirt && (
                  <th className="border border-gray-300 px-3 sm:px-4 py-2 text-left text-xs sm:text-sm font-semibold text-gray-700">T-Shirt Size</th>
                  )}
                  {isAnc && (
                    <th className="border border-gray-300 px-3 sm:px-4 py-2 text-left text-xs sm:text-sm font-semibold text-gray-700">Member</th>
                  )}
                  <th className="border border-gray-300 px-3 sm:px-4 py-2 text-left text-xs sm:text-sm font-semibold text-gray-700">FOOD PREFERENCE</th>
                </tr>
              </thead>
              <tbody>
                {details.map((detail, index) => (
                  <tr key={detail.linenum} className="hover:bg-gray-50">
                    <td className="border border-gray-300 px-3 sm:px-4 py-2 text-xs sm:text-sm text-gray-700">{index + 1}</td>
                    <td className="border border-gray-300 px-3 sm:px-4 py-2 text-xs sm:text-sm text-gray-800">
                      {detail.lastname}{detail.suffix ? ' ' + detail.suffix : ''}, {detail.firstname} {detail.middleinit}
                    </td>
                    <td className="border border-gray-300 px-3 sm:px-4 py-2 text-xs sm:text-sm text-gray-700">{detail.designation || '-'}</td>
                    {isAnc && (
                      <>
                        <td className="border border-gray-300 px-3 sm:px-4 py-2 text-xs sm:text-sm text-gray-700">{detail.province || '-'}</td>
                        <td className="border border-gray-300 px-3 sm:px-4 py-2 text-xs sm:text-sm text-gray-700">{detail.lgu || '-'}</td>
                        <td className="border border-gray-300 px-3 sm:px-4 py-2 text-xs sm:text-sm text-gray-700">{detail.prcnum || '-'}</td>
                        <td className="border border-gray-300 px-3 sm:px-4 py-2 text-xs sm:text-sm text-gray-700">{detail.expirydate || '-'}</td>
                        <td className="border border-gray-300 px-3 sm:px-4 py-2 text-xs sm:text-sm text-gray-700">{detail.contactnum || '-'}</td>
                        <td className="border border-gray-300 px-3 sm:px-4 py-2 text-xs sm:text-sm text-gray-700 break-words">{detail.email || '-'}</td>
                        <td className="border border-gray-300 px-3 sm:px-4 py-2 text-xs sm:text-sm text-gray-700">{detail.provincialleague || '-'}</td>
                      </>
                    )}
                    {!isAnc && haveBarangay && (
                      <td className="border border-gray-300 px-3 sm:px-4 py-2 text-xs sm:text-sm text-gray-700">{detail.brgy || '-'}</td>
                    )}
                    {(hasCpd || details.some((d) => d.dateofbirth || (!isAnc && d.prcnum))) && (
                      <>
                        <td className="border border-gray-300 px-3 sm:px-4 py-2 text-xs sm:text-sm text-gray-700">{detail.prcnum || '-'}</td>
                        <td className="border border-gray-300 px-3 sm:px-4 py-2 text-xs sm:text-sm text-gray-700">{detail.dateofbirth || '-'}</td>
                        <td className="border border-gray-300 px-3 sm:px-4 py-2 text-xs sm:text-sm text-gray-700">{detail.expirydate || '-'}</td>
                        {!isAnc && (
                          <>
                            <td className="border border-gray-300 px-3 sm:px-4 py-2 text-xs sm:text-sm text-gray-700">{detail.contactnum || '-'}</td>
                            <td className="border border-gray-300 px-3 sm:px-4 py-2 text-xs sm:text-sm text-gray-700 break-words">{detail.email || '-'}</td>
                          </>
                        )}
                        <td className="border border-gray-300 px-3 sm:px-4 py-2 text-xs sm:text-sm text-gray-700">
                          {detail.cpa_id_url ? (
                            <button
                              type="button"
                              onClick={() => viewCpaId(detail.cpa_id_url)}
                              className="text-blue-600 hover:text-blue-700 font-medium"
                            >
                              View ID
                            </button>
                          ) : '-'}
                        </td>
                      </>
                    )}
                    {haveTshirt && (
                    <td className="border border-gray-300 px-3 sm:px-4 py-2 text-xs sm:text-sm text-gray-700">{detail.tshirtsize || '-'}</td>
                    )}
                    {isAnc && (
                      <td className="border border-gray-300 px-3 sm:px-4 py-2 text-xs sm:text-sm text-gray-700">{(detail.phalgamember || '').toString().trim().toUpperCase() === 'Y' ? 'Y' : 'N'}</td>
                    )}
                    <td className="border border-gray-300 px-3 sm:px-4 py-2 text-xs sm:text-sm text-gray-700">
                      {detail.food_preference || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Notes Section */}
        <div className="mt-4 sm:mt-6 md:mt-8 bg-white rounded-lg shadow-lg p-4 sm:p-6 md:p-8 mb-4 sm:mb-6">
          <h2 className="text-lg sm:text-xl font-bold mb-3 sm:mb-4 text-gray-900">NOTES</h2>
          <div className="space-y-2 sm:space-y-3 text-xs sm:text-sm text-gray-900">
            <p><strong>REGISTRATION PROCEDURE:</strong></p>
            
            <p><strong>1.</strong> Deposit your Registration Fee/s to either of the following bank account:</p>
            {/* Mobile Stacked Layout */}
            {banks.length > 0 ? (
              <>
                <div className="block sm:hidden space-y-3 my-3">
                  {banks.map((bank, index) => (
                    <div key={index} className="border border-gray-300 rounded p-3">
                      <div className="font-bold text-xs mb-1">PAYEE:</div>
                      <div className="text-xs mb-2">{bank.payee || '-'}</div>
                      <div className="font-semibold text-xs">({index + 1}) {bank.bank_name || '-'}</div>
                      <div className="text-xs">Account No. {bank.acct_no || '-'}</div>
                    </div>
                  ))}
                </div>
                {/* Desktop Table Layout */}
                <table className="hidden sm:table w-full sm:w-3/4 border-collapse border border-gray-300 my-4">
                  <tbody>
                    {/* First row: Payees */}
                    <tr>
                      {banks.map((bank, index) => (
                        <td key={`payee-${index}`} className="border border-gray-300 p-2 text-gray-900 text-xs sm:text-sm">
                          <strong>PAYEE:</strong> {bank.payee || '-'}
                        </td>
                      ))}
                    </tr>
                    {/* Second row: Bank names and account numbers */}
                    <tr>
                      {banks.map((bank, index) => (
                        <td key={`bank-${index}`} className="border border-gray-300 p-2 text-gray-900 text-xs sm:text-sm">
                          <strong>({index + 1}) {bank.bank_name || '-'}</strong><br />
                          Account No. {bank.acct_no || '-'}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </>
            ) : (
              <p className="text-xs sm:text-sm text-gray-600 my-3 italic">Bank information is being loaded...</p>
            )}

            <p>
            <strong>2.</strong> Upload the scanned/photographed Validated Bank Deposit Slip to the system.
            </p>
            
            <p>
            <strong>3.</strong> An e-mail reply-confirmation will be received for successful registration.
            </p>
            
            <p>
              For concerns, please contact registration team at mobile number{contacts.length > 1 ? 's' : ''}{' '}
              {contacts.length > 0 ? (
                <strong>
                  {contacts.map((contact, index) => (
                    <span key={index}>
                      {contact.contact_no || '-'}
                      {index < contacts.length - 1 && (
                        index === contacts.length - 2 ? ' and ' : ', '
                      )}
                    </span>
                  ))}
                </strong>
              ) : (
                <strong>Loading...</strong>
              )}
              .
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="mt-4 sm:mt-6 flex flex-col sm:flex-row gap-3 sm:gap-4 justify-center">
          <Link
            href="/"
            className="w-full sm:w-auto bg-gray-600 hover:bg-gray-700 text-white font-semibold py-3 sm:py-2 px-6 rounded-lg transition-colors text-center touch-target text-sm sm:text-base"
          >
            Back to Home
          </Link>
          <Link
            href="/register"
            className="w-full sm:w-auto bg-green-600 hover:bg-green-700 text-white font-semibold py-3 sm:py-2 px-6 rounded-lg transition-colors text-center touch-target text-sm sm:text-base"
          >
            Add New Registration
          </Link>
        </div>
      </div>

      {/* Deposit Details Modal */}
      {showDepositModal && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4"
          onClick={closeDepositModal}
        >
          <div
            className="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 px-5 sm:px-6 py-4 border-b border-gray-200 flex-shrink-0">
              <svg className="w-5 h-5 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6M7 4h10a2 2 0 012 2v14l-3-2-3 2-3-2-3 2V6a2 2 0 012-2z" />
              </svg>
              <h3 className="text-lg font-semibold text-gray-900">
                {editingProof ? 'Edit Deposit Details' : 'Deposit Details'}
              </h3>
            </div>

            <div className="px-5 sm:px-6 py-5 space-y-4 overflow-y-auto">
              <div>
                <label htmlFor="deposit-reference-no" className="block text-sm font-medium text-gray-800 mb-1.5">
                  Reference No. <span className="text-red-600">*</span>
                </label>
                <input
                  id="deposit-reference-no"
                  type="text"
                  value={referenceNo}
                  onChange={(e) => setReferenceNo(e.target.value)}
                  maxLength={100}
                  disabled={uploading}
                  placeholder="Enter reference number"
                  className="w-full h-11 px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white disabled:bg-gray-100 disabled:cursor-not-allowed"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="deposit-date" className="block text-sm font-medium text-gray-800 mb-1.5">
                    Date of Deposit <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="deposit-date"
                    type="date"
                    value={depositDate}
                    onChange={(e) => setDepositDate(e.target.value)}
                    disabled={uploading}
                    className="w-full h-11 px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white disabled:bg-gray-100 disabled:cursor-not-allowed"
                  />
                </div>
                <div>
                  <label htmlFor="deposit-time" className="block text-sm font-medium text-gray-800 mb-1.5">
                    Time of Deposit <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="deposit-time"
                    type="time"
                    step="1"
                    value={depositTime}
                    onChange={(e) => setDepositTime(e.target.value)}
                    disabled={uploading}
                    className="w-full h-11 px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white disabled:bg-gray-100 disabled:cursor-not-allowed"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-3 mb-1.5">
                  <label className="block text-sm font-medium text-gray-800">
                    Deposit Slip {!editingProof && <span className="text-red-600">*</span>}
                  </label>
                  {editingProof?.payment_proof_url && (
                    <button
                      type="button"
                      onClick={() => viewPaymentProof(editingProof.payment_proof_url)}
                      className="text-blue-600 hover:text-blue-700 text-sm font-medium"
                    >
                      View uploaded file
                    </button>
                  )}
                </div>
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileSelect}
                  accept="image/*,.pdf"
                  className="hidden"
                  disabled={uploading}
                />
                <div
                  role="button"
                  tabIndex={0}
                  onClick={handleAttachFileClick}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleAttachFileClick();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (!uploading) setIsDraggingFile(true);
                  }}
                  onDragLeave={() => setIsDraggingFile(false)}
                  onDrop={handleFileDrop}
                  className={`border-2 border-dashed rounded-xl px-4 py-8 text-center cursor-pointer transition-colors ${
                    isDraggingFile ? 'border-blue-500 bg-blue-50' : 'border-gray-300 bg-gray-50 hover:border-blue-400'
                  } ${uploading ? 'opacity-60 cursor-not-allowed' : ''}`}
                >
                  <svg className="w-8 h-8 mx-auto text-gray-500 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                  </svg>
                  <p className="text-sm font-semibold text-gray-800">
                    {selectedFile
                      ? selectedFile.name
                      : editingProof
                        ? 'Choose a file to replace the current slip'
                        : 'Choose a file to upload'}
                  </p>
                  <p className="text-sm text-gray-500 mt-1">
                    {selectedFile
                      ? 'Click to change the attached deposit slip'
                      : editingProof
                        ? 'Leave blank to keep the uploaded file'
                        : 'Attach your deposit slip'}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 px-5 sm:px-6 py-4 border-t border-gray-200 flex-shrink-0">
              <button
                type="button"
                onClick={closeDepositModal}
                disabled={uploading}
                className="px-4 py-2.5 rounded-lg bg-gray-100 hover:bg-gray-200 disabled:opacity-60 text-gray-800 font-medium text-sm sm:text-base touch-target"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSavePaymentProof}
                disabled={uploading}
                className="px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white font-semibold text-sm sm:text-base inline-flex items-center gap-2 touch-target"
              >
                {uploading ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                    Saving...
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                    </svg>
                    {editingProof ? 'Update Deposit' : 'Save Deposit'}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Payment Proof Modal */}
      {showPaymentModal && currentViewingProof && (
        <div 
          className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-[70] p-0 sm:p-4"
          onClick={() => {
            setShowPaymentModal(false);
            setCurrentViewingProof(null);
          }}
        >
          <div 
            className="bg-white rounded-none sm:rounded-lg shadow-xl w-full h-full sm:max-w-4xl sm:w-full sm:max-h-[90vh] overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex justify-between items-center p-3 sm:p-4 border-b border-gray-200">
              <h3 className="text-base sm:text-lg font-semibold text-gray-800">Proof of Payment</h3>
              <button
                type="button"
                onClick={() => {
                  setShowPaymentModal(false);
                  setCurrentViewingProof(null);
                }}
                className="text-gray-500 hover:text-gray-700 transition-colors touch-target no-touch-target p-1"
                aria-label="Close modal"
              >
                <svg className="w-5 h-5 sm:w-6 sm:h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Modal Content */}
            <div className="flex-1 overflow-auto p-2 sm:p-4 bg-gray-100">
              {currentViewingProof.toLowerCase().endsWith('.pdf') || currentViewingProof.includes('application/pdf') ? (
                // PDF Viewer
                <div className="w-full h-full min-h-[400px] sm:min-h-[500px]">
                  <iframe
                    src={currentViewingProof}
                    className="w-full h-full border-0 rounded"
                    title="Proof of Payment PDF"
                  />
                </div>
              ) : (
                // Image Viewer
                <div className="flex items-center justify-center min-h-[400px] sm:min-h-[500px]">
                  <img
                    src={currentViewingProof}
                    alt="Proof of Payment"
                    className="max-w-full max-h-[75vh] sm:max-h-[70vh] object-contain rounded"
                    onError={(e) => {
                      console.error('Failed to load image:', currentViewingProof);
                      toast.error('Failed to load payment proof image. The file may have been deleted or the URL is invalid.');
                      setShowPaymentModal(false);
                      setCurrentViewingProof(null);
                    }}
                  />
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex flex-col sm:flex-row justify-end gap-2 sm:gap-3 p-3 sm:p-4 border-t border-gray-200 bg-gray-50">
              <a
                href={currentViewingProof}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 hover:text-blue-700 text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1 touch-target no-touch-target py-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                </svg>
                Open in New Tab
              </a>
              <button
                type="button"
                onClick={() => {
                  setShowPaymentModal(false);
                  setCurrentViewingProof(null);
                }}
                className="w-full sm:w-auto bg-gray-600 hover:bg-gray-700 text-white font-semibold py-3 sm:py-2 px-4 rounded-lg transition-colors text-sm sm:text-base touch-target"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {currentViewingCpaId && (
        <div
          className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-[70] p-0 sm:p-4"
          onClick={closeCpaIdViewer}
        >
          <div
            className="bg-white rounded-none sm:rounded-lg shadow-xl w-full h-full sm:max-w-4xl sm:w-full sm:max-h-[90vh] overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center p-3 sm:p-4 border-b border-gray-200">
              <h3 className="text-base sm:text-lg font-semibold text-gray-800">PRC ID Image</h3>
              <button
                type="button"
                onClick={closeCpaIdViewer}
                className="text-gray-500 hover:text-gray-700 transition-colors touch-target no-touch-target p-1"
                aria-label="Close image viewer"
              >
                <svg className="w-5 h-5 sm:w-6 sm:h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="flex-1 overflow-auto p-2 sm:p-4 bg-gray-100">
              {cpaIdViewerError ? (
                <p className="text-sm text-red-600 text-center py-10">{cpaIdViewerError}</p>
              ) : (
                <div className="flex items-center justify-center min-h-[400px] sm:min-h-[500px]">
                  <img
                    src={currentViewingCpaId}
                    alt="PRC ID"
                    className="max-w-full max-h-[75vh] sm:max-h-[70vh] object-contain rounded"
                    onError={() => {
                      setCpaIdViewerError('Failed to load PRC ID image. The file may have been deleted or the URL is invalid.');
                    }}
                  />
                </div>
              )}
            </div>
            <div className="flex justify-end p-3 sm:p-4 border-t border-gray-200 bg-gray-50">
              <button
                type="button"
                onClick={closeCpaIdViewer}
                className="w-full sm:w-auto bg-gray-600 hover:bg-gray-700 text-white font-semibold py-3 sm:py-2 px-4 rounded-lg transition-colors text-sm sm:text-base touch-target"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && deletingProof && (
        <div 
          className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[60] p-4"
          onClick={() => {
            setShowDeleteConfirm(false);
            setDeletingProof(null);
          }}
        >
          <div 
            className="bg-white rounded-lg shadow-xl max-w-md w-full p-6 sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center mb-4">
              <div className="flex-shrink-0 w-10 h-10 bg-red-100 rounded-full flex items-center justify-center">
                <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              <h2 className="text-xl font-bold text-gray-900 ml-3">Confirm Delete</h2>
            </div>
            <div className="mb-6">
              <p className="text-gray-700">
                Are you sure you want to delete this payment proof? This action cannot be undone.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
              <button
                type="button"
                onClick={() => {
                  setShowDeleteConfirm(false);
                  setDeletingProof(null);
                }}
                className="flex-1 px-4 py-2.5 sm:py-3 bg-gray-200 hover:bg-gray-300 text-gray-800 font-semibold rounded-lg transition-colors duration-200 touch-target text-sm sm:text-base"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => deletingProof && handleDeletePaymentProof(deletingProof)}
                disabled={isDeleting || !deletingProof}
                className="flex-1 px-4 py-2.5 sm:py-3 bg-red-600 hover:bg-red-700 disabled:bg-gray-400 disabled:cursor-not-allowed text-white font-semibold rounded-lg transition-colors duration-200 touch-target text-sm sm:text-base"
              >
                {isDeleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
