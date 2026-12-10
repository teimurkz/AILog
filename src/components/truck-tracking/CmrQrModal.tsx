import React from 'react';
import QRCode from 'qrcode';
import { Copy, Smartphone, X } from 'lucide-react';
import { CMR_SCAN_PATH } from '../../../shared/cmr-scan';
import { useTrackingText } from './useTrackingText';

/** QR code that opens the CMR scanner of this CRM on a phone. */
export const CmrQrModal = ({ onClose }: { onClose: () => void }) => {
  const { text } = useTrackingText();
  const t = text.cmr;
  const link = window.location.origin + CMR_SCAN_PATH;
  const [svg, setSvg] = React.useState('');
  const [copied, setCopied] = React.useState(false);

  React.useEffect(() => {
    QRCode.toString(link, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }).then(setSvg).catch(() => setSvg(''));
  }, [link]);

  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true); } catch { /* the link is shown below */ }
  };

  return (
    <div className="crm-dialog-overlay fixed inset-0 z-50 flex items-start justify-center bg-slate-950/50 p-3 backdrop-blur-sm sm:items-center" onMouseDown={onClose}>
      <div className="w-full max-w-sm rounded-2xl bg-white shadow-2xl" onMouseDown={event => event.stopPropagation()} role="dialog" aria-modal="true" aria-label={t.qrTitle}>
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 p-4">
          <h3 className="flex items-center gap-2 font-semibold text-slate-900"><Smartphone className="h-5 w-5 text-blue-600" />{t.qrTitle}</h3>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label={t.close}><X className="h-5 w-5" /></button>
        </div>
        <div className="space-y-3 p-5 text-center">
          <div className="mx-auto aspect-square w-60 rounded-xl border border-slate-200 bg-white p-2 [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
          <p className="text-sm text-slate-600">{t.qrHint}</p>
          <p className="text-xs text-slate-400">{t.qrLogin}</p>
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5">
            <span dir="ltr" className="min-w-0 flex-1 truncate text-start text-xs text-slate-500">{link}</span>
            <button onClick={copy} className="flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-50">
              <Copy className="h-3.5 w-3.5" />{copied ? t.linkCopied : t.copyLink}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
