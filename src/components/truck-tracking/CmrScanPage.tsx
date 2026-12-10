import React from 'react';
import { Camera, CheckCircle2, ImageUp, Loader2, RotateCcw, Truck } from 'lucide-react';
import { cmrArrivalPlan, cmrPlates, findCmrTruck, type CmrScan } from '../../../shared/cmr-scan';
import { plateCountry } from '../../../shared/plate-country';
import { formatTrackingDate, sortStages, stageLabel, todayIso } from '../../../shared/truck-tracking';
import { useAuth } from '../../contexts/AuthContext';
import { useTruckTracking, useTruckTrackingStages } from '../../hooks/useTruckTracking';
import { recognizeCmr, shortError, shrinkPhoto } from '../../utils/cmr-recognize';
import { cn } from '../../lib/utils';
import { CountryFlag } from './CountryFlag';
import { useTrackingText } from './useTrackingText';

type Phase = 'pick' | 'reading' | 'form' | 'saved';
interface Form { invoice: string; productName: string; truckNumber: string; date: string }
const EMPTY: Form = { invoice: '', productName: '', truckNumber: '', date: '' };

/**
 * Opened on a phone from the QR code of "Слежка авто": photograph the CMR, Gemini reads it,
 * the person checks the fields and saves the truck's arrival (today by default).
 */
export const CmrScanPage = () => {
  const { canEdit } = useAuth();
  const { text, language, isRTL } = useTrackingText();
  const t = text.cmr;
  const { stages } = useTruckTrackingStages();
  const { entries, loading, confirmed, create, update } = useTruckTracking(stages);
  const [phase, setPhase] = React.useState<Phase>('pick');
  const [photo, setPhoto] = React.useState('');
  const [scan, setScan] = React.useState<CmrScan | null>(null);
  const [form, setForm] = React.useState<Form>(EMPTY);
  const [error, setError] = React.useState('');
  const [errorDetail, setErrorDetail] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [savedName, setSavedName] = React.useState('');
  const cameraRef = React.useRef<HTMLInputElement>(null);
  const galleryRef = React.useRef<HTMLInputElement>(null);

  const firstStage = sortStages(stages)[0];
  const match = React.useMemo(() => (form.invoice.trim() ? findCmrTruck(entries, [form.invoice.trim()]) : null), [entries, form.invoice]);
  const plan = cmrArrivalPlan(match?.entry || null, form, stages);
  const nothingToChange = plan.kind === 'update' && !Object.keys(plan.patch).length;
  const statusName = (id: string) => { const stage = stages.find(item => item.id === id); return stage ? stageLabel(stage, language) : ''; };
  const country = plateCountry(form.truckNumber);

  const read = async (file: File | undefined) => {
    if (!file) return;
    setError(''); setErrorDetail(''); setScan(null); setPhase('reading');
    let shrunk = '';
    try {
      shrunk = await shrinkPhoto(file);
      setPhoto(shrunk);
      const result = await recognizeCmr(shrunk);
      const found = findCmrTruck(entries, result.invoices);
      setScan(result);
      setForm({ invoice: found?.invoice || result.invoices[0] || '', productName: result.productName, truckNumber: cmrPlates(result), date: todayIso() });
    } catch (failure) {
      setError(t.failed);
      setErrorDetail(shortError(failure));
      setForm({ ...EMPTY, date: todayIso() });
    }
    setPhase('form');
  };

  const save = async () => {
    if (!form.invoice.trim()) { setError(t.needInvoice); return; }
    setSaving(true); setError('');
    try {
      if (plan.kind === 'create') await create(plan.row);
      else if (!nothingToChange) await update(match!.entry.id, plan.patch);
      setSavedName([form.invoice.trim(), form.truckNumber.trim()].filter(Boolean).join(' · '));
      setPhase('saved');
    } catch {
      setError(t.saveFailed);
    } finally {
      setSaving(false);
    }
  };

  const restart = () => {
    setPhase('pick'); setPhoto(''); setScan(null); setForm(EMPTY); setError(''); setErrorDetail(''); setSavedName('');
    if (cameraRef.current) cameraRef.current.value = '';
    if (galleryRef.current) galleryRef.current.value = '';
  };

  const field = (key: keyof Form, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-slate-500">{label}</span>
      <span className="relative flex items-center">
        {key === 'truckNumber' && country && <span className="pointer-events-none absolute start-3"><CountryFlag country={country} language={language} /></span>}
        <input
          {...props}
          value={form[key]}
          onChange={event => setForm(current => ({ ...current, [key]: event.target.value }))}
          className={cn('w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-base text-slate-900 outline-none focus:border-blue-500', key === 'truckNumber' && country && 'ps-10')}
        />
      </span>
    </label>
  );

  const body = () => {
    if (!canEdit('truck-tracking')) return <p className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{t.noAccess}</p>;

    if (phase === 'pick') return (
      <div className="space-y-3">
        <p className="text-sm text-slate-500">{t.photoHint}</p>
        <button onClick={() => cameraRef.current?.click()} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 px-4 py-5 text-lg font-semibold text-white shadow-sm active:bg-blue-700">
          <Camera className="h-6 w-6" />{t.takePhoto}
        </button>
        <button onClick={() => galleryRef.current?.click()} className="flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700">
          <ImageUp className="h-5 w-5" />{t.fromGallery}
        </button>
      </div>
    );

    if (phase === 'reading') return (
      <div className="space-y-4 text-center">
        {photo && <img src={photo} alt="" className="mx-auto max-h-64 rounded-xl border border-slate-200 object-contain" />}
        <p className="flex items-center justify-center gap-2 text-sm font-semibold text-slate-600"><Loader2 className="h-5 w-5 animate-spin" />{t.recognizing}</p>
      </div>
    );

    if (phase === 'saved') return (
      <div className="space-y-4 text-center">
        <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-500" />
        <p className="text-base font-semibold text-slate-800">{t.saved(savedName)}</p>
        <button onClick={restart} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 px-4 py-4 text-base font-semibold text-white"><Camera className="h-5 w-5" />{t.next}</button>
      </div>
    );

    return (
      <div className="space-y-4">
        {photo && <img src={photo} alt="" className="max-h-48 w-full rounded-xl border border-slate-200 object-contain" />}
        {error && (
          <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
            {error}
            {errorDetail && <p dir="ltr" className="mt-1 break-words text-start font-mono text-[11px] text-amber-700/80">{errorDetail}</p>}
          </div>
        )}
        {scan && scan.invoices.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
            {t.invoicesOnCmr}
            {scan.invoices.map(invoice => (
              <button key={invoice} onClick={() => setForm(current => ({ ...current, invoice }))}
                className={cn('rounded-full border px-2.5 py-1 font-semibold', form.invoice === invoice ? 'border-blue-500 bg-blue-50 text-blue-700' : 'border-slate-300 text-slate-600')}>
                {invoice}
              </button>
            ))}
          </div>
        )}
        {field('invoice', text.invoice, { inputMode: 'text', autoComplete: 'off' })}
        {loading && !confirmed
          ? <p className="flex items-center gap-2 text-xs text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />{t.loading}</p>
          : form.invoice.trim() && (match
            ? <p className="flex items-start gap-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800"><Truck className="mt-0.5 h-4 w-4 shrink-0" />{t.found([match.entry.invoice, match.entry.productName].filter(Boolean).join(' · '), statusName(match.entry.status))}</p>
            : <p className="rounded-xl bg-blue-50 p-3 text-sm text-blue-800">{t.notFound(firstStage ? stageLabel(firstStage, language) : '')}</p>)}
        {field('productName', text.productName)}
        {field('truckNumber', text.truckNumber, { autoCapitalize: 'characters', autoComplete: 'off', dir: 'ltr' })}
        {field('date', t.arrivalDate, { type: 'date' })}
        {plan.kind === 'update' && plan.replacesDate && <p className="text-xs text-amber-700">{t.replacesDate(formatTrackingDate(plan.replacesDate))}</p>}
        {scan && (scan.cmrNumber || scan.sender || scan.consignee) && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-xl bg-slate-50 p-3 text-xs">
            {scan.cmrNumber && <><dt className="text-slate-400">{t.cmrNumber}</dt><dd className="text-slate-700">{scan.cmrNumber}</dd></>}
            {scan.sender && <><dt className="text-slate-400">{t.sender}</dt><dd className="text-slate-700">{scan.sender}</dd></>}
            {scan.consignee && <><dt className="text-slate-400">{t.consignee}</dt><dd className="text-slate-700">{scan.consignee}</dd></>}
          </dl>
        )}
        {nothingToChange && <p className="text-xs text-slate-500">{t.nothingToChange}</p>}
        <button onClick={save} disabled={saving || (loading && !confirmed)}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-4 text-base font-semibold text-white disabled:opacity-60">
          {saving ? <><Loader2 className="h-5 w-5 animate-spin" />{t.saving}</> : <><CheckCircle2 className="h-5 w-5" />{t.save}</>}
        </button>
        <button onClick={restart} className="flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700">
          <RotateCcw className="h-4 w-4" />{t.retake}
        </button>
      </div>
    );
  };

  return (
    <div dir={isRTL ? 'rtl' : 'ltr'} className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3">
        <h1 className="text-base font-bold text-slate-900">{t.pageTitle}</h1>
        <a href="/" className="text-xs font-semibold text-blue-600">{t.openCrm}</a>
      </header>
      <main className="mx-auto max-w-md p-4">{body()}</main>
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={event => read(event.target.files?.[0])} />
      <input ref={galleryRef} type="file" accept="image/*" className="hidden" onChange={event => read(event.target.files?.[0])} />
    </div>
  );
};
