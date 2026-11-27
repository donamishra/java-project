import { useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Mail, MapPin, Phone, Send } from 'lucide-react';
import { apiFetch } from '../utils/authSession';

interface ContactFormState {
  fullName: string;
  email: string;
  subject: string;
  message: string;
}

const INITIAL_FORM: ContactFormState = {
  fullName: '',
  email: '',
  subject: '',
  message: '',
};

export function ContactSection() {
  const [form, setForm] = useState<ContactFormState>(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receiptCode, setReceiptCode] = useState<string | null>(null);

  async function submitInquiry() {
    setError(null);
    setReceiptCode(null);

    if (form.fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (form.subject.trim().length < 4) {
      setError('Please enter a subject of at least 4 characters.');
      return;
    }
    if (form.message.trim().length < 10) {
      setError('Please describe your question or request (minimum 10 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const response = await apiFetch('/api/public/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error || 'Could not submit inquiry. Please review your input.');
        return;
      }

      setReceiptCode(payload.referenceCode);
      setForm(INITIAL_FORM);
    } catch {
      setError('Failed to reach the server while saving your inquiry. Please retry.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void submitInquiry();
  }

  return (
    <section id="contact" className="bg-slate-50 py-16 lg:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <p className="text-xs font-semibold tracking-wide text-teal-700">
              Municipal Helpdesk
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Contact Civic Administration
            </h2>
            <p className="mt-3 text-base leading-relaxed text-slate-600">
              Need assistance with department routing, accessibility support, or general civic inquiries? Messages submitted here are saved directly to the Admin Communication Center.
            </p>

            <dl className="mt-8 space-y-5 border-t border-slate-200 pt-6 text-sm">
              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
                <div>
                  <dt className="font-semibold text-slate-900">Municipal Secretariat</dt>
                  <dd className="text-slate-600">Civic Plaza Building, Ward 1, Pune 411001</dd>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Phone className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
                <div>
                  <dt className="font-semibold text-slate-900">Citizen Helpline</dt>
                  <dd className="font-mono text-slate-600 tabular-nums">+91 (020) 2550-1100 · Mon–Sat 08:00–20:00</dd>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
                <div>
                  <dt className="font-semibold text-slate-900">Grievance Desk Email</dt>
                  <dd className="text-slate-600">helpdesk@civicshield.gov.example</dd>
                </div>
              </div>
            </dl>
          </div>

          <div className="lg:col-span-7">
            <form
              onSubmit={handleSubmit}
              noValidate
              className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8"
            >
              <h3 className="text-lg font-semibold text-slate-900">Send a General Inquiry</h3>
              <p className="mt-1 text-sm text-slate-600">
                All fields are validated and stored in the platform communication queue.
              </p>

              {error && (
                <div
                  role="alert"
                  className="mt-5 flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-800"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
                    <span>{error}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void submitInquiry()}
                    className="text-xs font-semibold text-red-900 underline shrink-0 cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              )}

              {receiptCode && (
                <div
                  role="status"
                  className="mt-5 flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                  <div>
                    <p className="font-semibold">Inquiry saved to database</p>
                    <p className="mt-0.5 text-emerald-800">
                      Reference ID:{' '}
                      <span className="font-mono font-semibold">{receiptCode}</span>. An administrator can review and respond to this query in the Communication Center.
                    </p>
                  </div>
                </div>
              )}

              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="contact-name" className="block text-sm font-medium text-slate-700">
                    Full Name
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    required
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    placeholder="Enter your full name"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                  />
                </div>

                <div>
                  <label htmlFor="contact-email" className="block text-sm font-medium text-slate-700">
                    Email Address
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="you@example.com"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                  />
                </div>
              </div>

              <div className="mt-4">
                <label htmlFor="contact-subject" className="block text-sm font-medium text-slate-700">
                  Subject
                </label>
                <input
                  id="contact-subject"
                  type="text"
                  required
                  value={form.subject}
                  onChange={(e) => setForm({ ...form, subject: e.target.value })}
                  placeholder="Ward inquiry, documentation help, or service question"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                />
              </div>

              <div className="mt-4">
                <label htmlFor="contact-message" className="block text-sm font-medium text-slate-700">
                  Message
                </label>
                <textarea
                  id="contact-message"
                  rows={4}
                  required
                  value={form.message}
                  onChange={(e) => setForm({ ...form, message: e.target.value })}
                  placeholder="Share details of your civic inquiry..."
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                />
              </div>

              <div className="mt-6 flex items-center justify-end">
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B1E3B] px-5 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  <span>{submitting ? 'Submitting...' : 'Submit Inquiry'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
