'use client';

import { useEffect, useRef, useState } from 'react';
import { isAllowedCpaIdFile } from '@/lib/cpa-id';

const FOOD_PREFERENCE_OPTIONS = ['ANY DISH', 'NON PORK'];

export interface CpaDraft {
  lastName: string;
  firstName: string;
  middleInit: string;
  middleNameNotApplicable?: boolean;
  suffix: string;
  position: string;
  barangay: string;
  prcNo?: string;
  expiryDate?: string;
  birthDate?: string;
  tshirt: string;
  foodPreference?: string;
  email?: string;
  contactNo?: string;
  cpaIdFile?: File | null;
  cpaIdUrl?: string;
  cpaIdFileName?: string;
}

const isValidCpaEmail = (email: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const isValidCpaContactNo = (value: string): boolean => /^09\d{9}$/.test(value);

interface CpaDetailsModalProps {
  mode: 'edit' | 'view';
  draft: CpaDraft;
  error: string;
  haveTshirt: boolean;
  showBarangay: boolean;
  tshirtSizes: string[];
  positions: Array<{ name: string }>;
  barangayOptions: string[];
  onChange: (field: keyof CpaDraft, value: string | boolean) => void;
  onFileChange: (file: File | null) => void;
  onPositionChange: (position: string) => void;
  onSave: () => void;
  onCancel: () => void;
}

export default function CpaDetailsModal({
  mode,
  draft,
  error,
  haveTshirt,
  showBarangay,
  tshirtSizes,
  positions,
  barangayOptions,
  onChange,
  onFileChange,
  onPositionChange,
  onSave,
  onCancel,
}: CpaDetailsModalProps) {
  const readOnly = mode === 'view';
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileError, setFileError] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [showImageViewer, setShowImageViewer] = useState(false);
  const [imageViewerError, setImageViewerError] = useState('');
  const inputClass = `w-full h-9 px-3 py-1 border border-gray-300 rounded text-gray-900 text-sm ${
    readOnly ? 'bg-gray-100 uppercase' : 'bg-white'
  }`;
  const selectedFileName = draft.cpaIdFile?.name || draft.cpaIdFileName || '';
  const storedUrl = (draft.cpaIdUrl || '').trim();

  useEffect(() => {
    if (draft.cpaIdFile) {
      const objectUrl = URL.createObjectURL(draft.cpaIdFile);
      setPreviewUrl(objectUrl);
      return () => URL.revokeObjectURL(objectUrl);
    }
    setPreviewUrl(storedUrl);
    return undefined;
  }, [draft.cpaIdFile, storedUrl]);

  useEffect(() => {
    if (!previewUrl) {
      setShowImageViewer(false);
      setImageViewerError('');
    }
  }, [previewUrl]);

  useEffect(() => {
    if (!showImageViewer) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowImageViewer(false);
        setImageViewerError('');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showImageViewer]);

  const closeImageViewer = () => {
    setShowImageViewer(false);
    setImageViewerError('');
  };

  const openImageViewer = () => {
    if (!previewUrl) return;
    setImageViewerError('');
    setShowImageViewer(true);
  };

  const handleFileSelect = (file: File | null) => {
    setFileError('');
    if (!file) {
      onFileChange(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    const check = isAllowedCpaIdFile(file);
    if (!check.ok) {
      setFileError(check.error);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    onFileChange(file);
  };

  const openFilePicker = () => {
    if (readOnly) return;
    fileInputRef.current?.click();
  };

  const handleFileDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDraggingFile(false);
    if (readOnly) return;
    handleFileSelect(event.dataTransfer.files?.[0] || null);
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[70] p-3 sm:p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[95vh] overflow-y-auto">
        <div className="p-4 sm:p-6">
          <h2 className="text-lg sm:text-xl font-bold text-gray-900 mb-1">
            {readOnly ? 'CPA Details' : 'Enter CPA Details'}
          </h2>
          <p className="text-xs sm:text-sm text-gray-600 mb-4">
            CPA&apos;s details (e.g., full name, date of birth, etc.) shall be inputted exactly as they appear on PRC ID
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">PRC ID No. *</label>
              <input
                type="text"
                inputMode="numeric"
                value={draft.prcNo || ''}
                onChange={(e) => onChange('prcNo', e.target.value)}
                className={inputClass}
                disabled={readOnly}
                required
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">Expiry Date *</label>
              <input
                type="date"
                value={draft.expiryDate || ''}
                onChange={(e) => onChange('expiryDate', e.target.value)}
                className={inputClass}
                disabled={readOnly}
                required
              />
            </div>
            <div className="sm:col-span-2">
              <div className="flex items-center justify-between gap-3 mb-1.5">
                <label className="block text-sm font-semibold text-gray-700">PRC ID Image *</label>
                {previewUrl && (
                  <button
                    type="button"
                    onClick={openImageViewer}
                    className="text-blue-600 hover:text-blue-700 text-sm font-medium"
                  >
                    View uploaded file
                  </button>
                )}
              </div>
              {!readOnly && (
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                  onChange={(e) => handleFileSelect(e.target.files?.[0] || null)}
                  className="hidden"
                />
              )}
              <div
                role={readOnly ? undefined : 'button'}
                tabIndex={readOnly ? undefined : 0}
                onClick={openFilePicker}
                onKeyDown={(e) => {
                  if (readOnly) return;
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openFilePicker();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (!readOnly) setIsDraggingFile(true);
                }}
                onDragLeave={() => setIsDraggingFile(false)}
                onDrop={handleFileDrop}
                className={`border-2 border-dashed rounded-xl px-4 py-8 text-center transition-colors ${
                  readOnly ? 'border-gray-300 bg-gray-50' : 'cursor-pointer'
                } ${
                  !readOnly && (isDraggingFile ? 'border-blue-500 bg-blue-50' : 'border-gray-300 bg-gray-50 hover:border-blue-400')
                }`}
              >
                <svg className="w-8 h-8 mx-auto text-gray-500 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                </svg>
                <p className="text-sm font-semibold text-gray-800 break-all">
                  {selectedFileName
                    ? selectedFileName
                    : readOnly
                      ? 'No PRC ID image uploaded'
                      : 'Choose a file to upload'}
                </p>
                <p className="text-sm text-gray-500 mt-1">
                  {readOnly
                    ? 'JPEG, JPG, or PNG'
                    : selectedFileName
                      ? 'Click to change the attached PRC ID'
                      : 'JPEG, JPG, or PNG up to 20MB'}
                </p>
              </div>
              {!readOnly && (draft.cpaIdFile || storedUrl) && (
                <button
                  type="button"
                  onClick={() => handleFileSelect(null)}
                  className="mt-2 text-sm text-red-600 hover:text-red-700 font-medium"
                >
                  Remove image
                </button>
              )}
              {fileError && (
                <p className="text-xs text-red-600 mt-1">{fileError}</p>
              )}
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">Last Name *</label>
              <input
                type="text"
                value={draft.lastName}
                onChange={(e) => onChange('lastName', e.target.value.toUpperCase())}
                className={`${inputClass} uppercase`}
                disabled={readOnly}
                required
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">First Name *</label>
              <input
                type="text"
                value={draft.firstName}
                onChange={(e) => onChange('firstName', e.target.value.toUpperCase())}
                className={`${inputClass} uppercase`}
                disabled={readOnly}
                required
              />
            </div>
            <div>
              <div className="flex items-start gap-2 mb-1 min-h-[44px]">
                <span className="inline-flex items-center h-5 text-sm font-semibold text-gray-700 leading-5">
                  {draft.middleNameNotApplicable ? 'M.I.' : 'M.I. *'}
                </span>
                <label className="inline-flex items-center gap-1.5 h-5 min-h-0 min-w-0 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!!draft.middleNameNotApplicable}
                    onChange={(e) => onChange('middleNameNotApplicable', e.target.checked)}
                    className="h-3.5 w-3.5 shrink-0 rounded border-gray-300"
                    disabled={readOnly}
                  />
                  <span className="text-xs leading-none text-gray-600">N/A</span>
                </label>
              </div>
              <input
                type="text"
                value={draft.middleInit}
                onChange={(e) => onChange('middleInit', e.target.value.toUpperCase())}
                className={`${inputClass} uppercase`}
                maxLength={2}
                disabled={readOnly || !!draft.middleNameNotApplicable}
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">Suffix</label>
              <input
                type="text"
                value={draft.suffix}
                onChange={(e) => onChange('suffix', e.target.value.toUpperCase())}
                className={`${inputClass} uppercase`}
                maxLength={12}
                disabled={readOnly}
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">Birth Date *</label>
              <input
                type="date"
                value={draft.birthDate || ''}
                onChange={(e) => onChange('birthDate', e.target.value)}
                className={inputClass}
                disabled={readOnly}
                required
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">Contact No. *</label>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={11}
                pattern="09[0-9]{9}"
                placeholder="09XXXXXXXXX"
                title="Contact number must start with 09 and be exactly 11 digits"
                value={draft.contactNo || ''}
                onChange={(e) => onChange('contactNo', e.target.value)}
                className={`${inputClass} ${
                  !readOnly && draft.contactNo && !isValidCpaContactNo(draft.contactNo) ? 'border-red-500' : ''
                }`}
                disabled={readOnly}
                required
              />
              {!readOnly && draft.contactNo && !isValidCpaContactNo(draft.contactNo) && (
                <p className="text-xs text-red-600 mt-1">Contact number must start with 09 and be exactly 11 digits</p>
              )}
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">Email Address *</label>
              <input
                type="email"
                value={draft.email || ''}
                onChange={(e) => onChange('email', e.target.value)}
                className={`${inputClass} ${
                  !readOnly && draft.email && !isValidCpaEmail(draft.email.trim()) ? 'border-red-500' : ''
                }`}
                disabled={readOnly}
                required
              />
              {!readOnly && draft.email && !isValidCpaEmail(draft.email.trim()) && (
                <p className="text-xs text-red-600 mt-1">Please enter a valid email address</p>
              )}
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-semibold text-gray-700 mb-1">Position *</label>
              <select
                value={draft.position}
                onChange={(e) => onPositionChange(e.target.value)}
                className={`${inputClass} uppercase`}
                disabled={readOnly}
                required
              >
                <option value="">Select Position</option>
                {positions.map((position) => (
                  <option key={position.name} value={position.name}>{position.name}</option>
                ))}
              </select>
            </div>
            {showBarangay && (
              <div className="sm:col-span-2">
                <label className="block text-sm font-semibold text-gray-700 mb-1">Barangay *</label>
                <select
                  value={draft.barangay}
                  onChange={(e) => onChange('barangay', e.target.value)}
                  className={`${inputClass} uppercase`}
                  disabled={readOnly}
                  required
                >
                  <option value="">Select Barangay</option>
                  {barangayOptions.map((b) => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
              </div>
            )}
            {haveTshirt && (
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">T-Shirt *</label>
                <select
                  value={draft.tshirt}
                  onChange={(e) => onChange('tshirt', e.target.value)}
                  className={`${inputClass} uppercase`}
                  disabled={readOnly}
                  required
                >
                  <option value="">Select Size</option>
                  {tshirtSizes.map((size) => (
                    <option key={size} value={size}>{size}</option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">Food Preference *</label>
              <select
                value={draft.foodPreference || ''}
                onChange={(e) => onChange('foodPreference', e.target.value)}
                className={`${inputClass} uppercase`}
                disabled={readOnly}
                required
              >
                <option value="">Select...</option>
                {FOOD_PREFERENCE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </div>
          </div>

          {error && (
            <p className="mt-3 text-sm text-red-600">{error}</p>
          )}

          <div className="flex flex-col sm:flex-row gap-3 justify-end mt-5">
            <button
              type="button"
              onClick={onCancel}
              className="px-5 py-2 bg-gray-500 text-white rounded-lg hover:bg-gray-600"
            >
              {readOnly ? 'Close' : 'Cancel'}
            </button>
            {!readOnly && (
              <button
                type="button"
                onClick={onSave}
                className="px-5 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600"
              >
                Save
              </button>
            )}
          </div>
        </div>
      </div>

      {showImageViewer && previewUrl && (
        <div
          className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-[80] p-0 sm:p-4"
          onClick={closeImageViewer}
        >
          <div
            className="bg-white rounded-none sm:rounded-lg shadow-xl w-full h-full sm:max-w-4xl sm:w-full sm:max-h-[90vh] overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center p-3 sm:p-4 border-b border-gray-200">
              <h3 className="text-base sm:text-lg font-semibold text-gray-800">PRC ID Image</h3>
              <button
                type="button"
                onClick={closeImageViewer}
                className="text-gray-500 hover:text-gray-700 transition-colors p-1"
                aria-label="Close image viewer"
              >
                <svg className="w-5 h-5 sm:w-6 sm:h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="flex-1 overflow-auto p-2 sm:p-4 bg-gray-100">
              {imageViewerError ? (
                <p className="text-sm text-red-600 text-center py-10">{imageViewerError}</p>
              ) : (
                <div className="flex items-center justify-center min-h-[400px] sm:min-h-[500px]">
                  <img
                    src={previewUrl}
                    alt="PRC ID"
                    className="max-w-full max-h-[75vh] sm:max-h-[70vh] object-contain rounded"
                    onError={() => {
                      setImageViewerError('Failed to load PRC ID image. The file may have been deleted or the URL is invalid.');
                    }}
                  />
                </div>
              )}
            </div>
            <div className="flex justify-end p-3 sm:p-4 border-t border-gray-200 bg-gray-50">
              <button
                type="button"
                onClick={closeImageViewer}
                className="w-full sm:w-auto bg-gray-600 hover:bg-gray-700 text-white font-semibold py-3 sm:py-2 px-4 rounded-lg transition-colors text-sm sm:text-base"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
