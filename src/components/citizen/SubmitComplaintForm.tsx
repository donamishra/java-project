import { useState, type ChangeEvent, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, FileUp, MapPin, Send } from 'lucide-react';
import type { AuthUser, ComplaintPriority } from '../../types/civic';
import { LocationPickerMap } from './LocationPickerMap';
import { apiFetch } from '../../utils/authSession';

interface SubmitComplaintFormProps {
  user: AuthUser;
  onSubmitted: (complaintId: number, complaintNumber: string) => void;
}

const CATEGORIES = [
  'Damaged roads and potholes',
  'Streetlights not working',
  'Garbage collection problems',
  'Water supply issues',
  'Water leakage',
  'Drainage and sewer problems',
  'Public property damage',
  'Pollution and cleanliness issues',
  'Other civic problems',
];

export function SubmitComplaintForm({ user, onSubmitted }: SubmitComplaintFormProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [priority, setPriority] = useState<ComplaintPriority>('MEDIUM');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [city, setCity] = useState(user.city || '');
  const [area, setArea] = useState('');
  const [pincode, setPincode] = useState(user.pincode || '');
  const [contactInfo, setContactInfo] = useState(user.mobile || '');
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [images, setImages] = useState<File[]>([]);
  const [documents, setDocuments] = useState<File[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdBanner, setCreatedBanner] = useState<{
    id: number;
    number: string;
  } | null>(null);

  function handleImagesChange(e: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(e.target.files || []).slice(0, 4);
    setImages(selected);
  }

  function handleDocsChange(e: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(e.target.files || []).slice(0, 2);
    setDocuments(selected);
  }

  function useBrowserGeolocation() {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported in this browser. Click on the map to pin coordinates.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(Number(pos.coords.latitude.toFixed(6)));
        setLongitude(Number(pos.coords.longitude.toFixed(6)));
      },
      () => {
        setError('Unable to read GPS location. Click directly on the map to select coordinates.');
      }
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setCreatedBanner(null);

    if (title.trim().length < 5) {
      setError('Complaint title must be at least 5 characters.');
      return;
    }
    if (description.trim().length < 15) {
      setError('Please provide a detailed description (minimum 15 characters).');
      return;
    }
    if (location.trim().length < 4 || area.trim().length < 2 || city.trim().length < 2) {
      setError('Please enter the street location, area/locality, and city.');
      return;
    }
    if (!/^\d{6}$/.test(pincode.trim())) {
      setError('PIN code must be a valid 6-digit number.');
      return;
    }

    const formData = new FormData();
    formData.append('title', title.trim());
    formData.append('category', category);
    formData.append('priority', priority);
    formData.append('description', description.trim());
    formData.append('location', location.trim());
    formData.append('city', city.trim());
    formData.append('area', area.trim());
    formData.append('pincode', pincode.trim());
    formData.append('contactInfo', contactInfo.trim());
    if (latitude !== null) formData.append('latitude', String(latitude));
    if (longitude !== null) formData.append('longitude', String(longitude));
    images.forEach((f) => formData.append('images', f));
    documents.forEach((f) => formData.append('documents', f));

    setSubmitting(true);
    try {
      const res = await apiFetch('/api/citizen/complaints', {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error || 'Could not submit complaint. Please verify your inputs.');
        return;
      }

      setCreatedBanner({ id: payload.complaintId, number: payload.complaintNumber });
      setTitle('');
      setDescription('');
      setLocation('');
      setArea('');
      setImages([]);
      setDocuments([]);
      setLatitude(null);
      setLongitude(null);
    } catch {
      setError('Network error while submitting complaint. Your form text has been preserved—please retry.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
      <div className="border-b border-slate-200 pb-4">
        <h2 className="text-lg font-bold text-slate-900">Submit New Civic Complaint</h2>
        <p className="mt-1 text-sm text-slate-600">
          Your complaint will receive a unique tracking number and become immediately visible to municipal administrators.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {createdBanner && (
        <div
          role="status"
          className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
            <div>
              <p className="font-semibold">
                Complaint registered with ID{' '}
                <span className="font-mono">{createdBanner.number}</span>
              </p>
              <p className="mt-0.5 text-emerald-800">
                Status set to SUBMITTED. Administration has been notified.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onSubmitted(createdBanner.id, createdBanner.number)}
            className="rounded-lg bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-900 transition-colors cursor-pointer"
          >
            View &amp; Track Complaint
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="c-title" className="block text-sm font-medium text-slate-700">
              Complaint Title
            </label>
            <input
              id="c-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Broken streetlight pole outside Sector 4 primary school"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>

          <div>
            <label htmlFor="c-category" className="block text-sm font-medium text-slate-700">
              Category
            </label>
            <select
              id="c-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="c-priority" className="block text-sm font-medium text-slate-700">
              Priority Suggestion
            </label>
            <select
              id="c-priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as ComplaintPriority)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            >
              <option value="LOW">LOW — Minor inconvenience</option>
              <option value="MEDIUM">MEDIUM — Standard civic issue</option>
              <option value="HIGH">HIGH — Disrupts daily public access</option>
              <option value="URGENT">URGENT — Immediate safety / utility hazard</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="c-desc" className="block text-sm font-medium text-slate-700">
            Detailed Description
          </label>
          <textarea
            id="c-desc"
            rows={4}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe the exact nature of the issue, how long it has persisted, and any safety hazards..."
            className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="c-location" className="block text-sm font-medium text-slate-700">
              Location / Street Address / Landmark
            </label>
            <input
              id="c-location"
              type="text"
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Opposite Municipal Library, Main Boulevard"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>

          <div>
            <label htmlFor="c-area" className="block text-sm font-medium text-slate-700">
              Area / Locality
            </label>
            <input
              id="c-area"
              type="text"
              required
              value={area}
              onChange={(e) => setArea(e.target.value)}
              placeholder="Shivajinagar"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>

          <div>
            <label htmlFor="c-city" className="block text-sm font-medium text-slate-700">
              City
            </label>
            <input
              id="c-city"
              type="text"
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Pune"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>

          <div>
            <label htmlFor="c-pincode" className="block text-sm font-medium text-slate-700">
              PIN Code
            </label>
            <input
              id="c-pincode"
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              value={pincode}
              onChange={(e) => setPincode(e.target.value)}
              placeholder="411005"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>

          <div>
            <label htmlFor="c-contact" className="block text-sm font-medium text-slate-700">
              Contact Information
            </label>
            <input
              id="c-contact"
              type="text"
              value={contactInfo}
              onChange={(e) => setContactInfo(e.target.value)}
              placeholder="Phone number for field verification"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>
        </div>

        {/* Optional Map Pin Picker */}
        <div className="space-y-2.5 border-t border-slate-200 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-medium text-slate-700">
                Pin Exact Map Coordinates (Optional)
              </p>
              <p className="text-xs text-slate-500">
                Click on the OpenStreetMap view or detect current GPS coordinates.
              </p>
            </div>
            <button
              type="button"
              onClick={useBrowserGeolocation}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <MapPin className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
              <span>Use Current Location</span>
            </button>
          </div>
          <LocationPickerMap
            latitude={latitude}
            longitude={longitude}
            onSelectLocation={(lat, lng) => {
              setLatitude(lat);
              setLongitude(lng);
            }}
          />
          {latitude !== null && longitude !== null && (
            <p className="font-mono text-xs text-teal-800 tabular-nums">
              Selected Coordinates: {latitude}, {longitude}
            </p>
          )}
        </div>

        {/* File Uploads */}
        <div className="grid gap-4 border-t border-slate-200 pt-5 sm:grid-cols-2">
          <div>
            <label htmlFor="c-images" className="block text-sm font-medium text-slate-700">
              Upload Complaint Images (up to 4)
            </label>
            <input
              id="c-images"
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              multiple
              onChange={handleImagesChange}
              className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-[#0B1E3B] file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-white"
            />
            {images.length > 0 && (
              <p className="mt-1 text-xs text-slate-600">
                {images.length} image(s) ready: {images.map((f) => f.name).join(', ')}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="c-docs" className="block text-sm font-medium text-slate-700">
              Supporting Documents (optional, up to 2)
            </label>
            <input
              id="c-docs"
              type="file"
              accept=".pdf,.doc,.docx,.txt,application/pdf,text/plain"
              multiple
              onChange={handleDocsChange}
              className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-slate-700 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-white"
            />
            {documents.length > 0 && (
              <p className="mt-1 text-xs text-slate-600">
                {documents.length} doc(s) ready: {documents.map((f) => f.name).join(', ')}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-5">
          <div className="mr-auto flex items-center gap-1.5 text-xs text-slate-500">
            <FileUp className="h-4 w-4" aria-hidden="true" />
            <span>Max 5 MB per file (JPG, PNG, WEBP, PDF, DOC, DOCX, TXT)</span>
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B1E3B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>{submitting ? 'Submitting Complaint...' : 'Submit Complaint'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
