import { useEffect, useState } from 'react';
import { Download, ExternalLink, FileText, X } from 'lucide-react';
import { apiFetch } from '../../utils/authSession';

interface ProtectedAttachmentImageProps {
  attachmentId: number;
  alt: string;
  className?: string;
}

export function ProtectedAttachmentImage({
  attachmentId,
  alt,
  className = '',
}: ProtectedAttachmentImageProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let createdUrl: string | null = null;
    setFailed(false);
    setObjectUrl(null);

    async function loadImage() {
      try {
        const res = await apiFetch(`/api/attachments/${attachmentId}`, {
          credentials: 'include',
        });
        if (!res.ok) {
          if (!cancelled) setFailed(true);
          return;
        }
        const blob = await res.blob();
        createdUrl = URL.createObjectURL(blob);
        if (!cancelled) {
          setObjectUrl(createdUrl);
        } else {
          URL.revokeObjectURL(createdUrl);
        }
      } catch {
        if (!cancelled) setFailed(true);
      }
    }

    void loadImage();

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [attachmentId]);

  if (failed) {
    return (
      <div
        className={`flex items-center justify-center bg-slate-100 text-xs text-slate-500 ${className}`}
      >
        Preview unavailable
      </div>
    );
  }

  if (!objectUrl) {
    return <div className={`animate-pulse bg-slate-200 ${className}`} aria-busy="true" />;
  }

  return <img src={objectUrl} alt={alt} className={className} />;
}

interface ProtectedAttachmentLinkProps {
  attachmentId: number;
  fileName: string;
  fileType?: string;
  className?: string;
  label?: string;
  children?: React.ReactNode;
}

export function ProtectedAttachmentLink({
  attachmentId,
  fileName,
  fileType = '',
  className = '',
  label = 'Open',
  children,
}: ProtectedAttachmentLinkProps) {
  const [loading, setLoading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewMime, setPreviewMime] = useState<string>(fileType);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  async function handleOpen() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch(`/api/attachments/${attachmentId}`, {
        credentials: 'include',
      });
      if (!res.ok) {
        setErrorMsg('Unable to open attachment (authorization or file error).');
        return;
      }
      const blob = await res.blob();
      const mime = blob.type || fileType || 'application/octet-stream';
      const url = URL.createObjectURL(blob);

      if (mime.startsWith('image/') || mime === 'application/pdf' || mime.startsWith('text/')) {
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        setPreviewMime(mime);
        setPreviewUrl(url);
      } else {
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = fileName;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
      }
    } catch {
      setErrorMsg('Network error loading attachment.');
    } finally {
      setLoading(false);
    }
  }

  function handleCloseModal() {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setPreviewUrl(null);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void handleOpen()}
        disabled={loading}
        className={`${className} cursor-pointer disabled:opacity-60`}
        title={errorMsg || fileName}
      >
        {children ?? (
          <>
            <span>{loading ? 'Loading...' : label}</span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </>
        )}
      </button>

      {errorMsg && <span className="sr-only">{errorMsg}</span>}

      {previewUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Attachment preview: ${fileName}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4"
        >
          <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
              <div className="flex min-w-0 items-center gap-2">
                <FileText className="h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
                <span className="truncate text-sm font-semibold text-slate-900">{fileName}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewUrl}
                  download={fileName}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Download</span>
                </a>
                <button
                  type="button"
                  onClick={handleCloseModal}
                  aria-label="Close attachment preview"
                  className="rounded-lg border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto bg-slate-100 p-4 flex items-center justify-center">
              {previewMime.startsWith('image/') ? (
                <img
                  src={previewUrl}
                  alt={fileName}
                  className="max-h-[75vh] max-w-full rounded border border-slate-200 bg-white object-contain"
                />
              ) : (
                <iframe
                  src={previewUrl}
                  title={fileName}
                  className="h-[75vh] w-full rounded border border-slate-200 bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
