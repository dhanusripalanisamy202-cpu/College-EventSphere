import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ImagePlus, QrCode, UploadCloud, Sparkles, Clock3, X } from 'lucide-react';
import Layout from '../components/Layout';
import { apiRequest } from '../api/client';

const remainingLabel = (seconds) => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

export default function AddEventPage() {
  const navigate = useNavigate();
  const { id } = useParams();
  const editMode = Boolean(id);
  const [loading, setLoading] = useState(editMode);
  const [remaining, setRemaining] = useState(600);
  const [canEdit, setCanEdit] = useState(true);
  const [removePoster, setRemovePoster] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [rules, setRules] = useState('');
  const [category, setCategory] = useState('Technology');
  const [participationMode, setParticipationMode] = useState('individual');
  const [subEvents, setSubEvents] = useState('');
  const [regStartDate, setRegStartDate] = useState('');
  const [regEndDate, setRegEndDate] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [fee, setFee] = useState('0');
  const [upiId, setUpiId] = useState('');
  const [posterFile, setPosterFile] = useState(null);
  const [posterPreview, setPosterPreview] = useState('');
  const [scannerFile, setScannerFile] = useState(null);
  const [scannerPreview, setScannerPreview] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!editMode) return;
    let active = true;
    apiRequest(`/api/events/${id}`).then(({ event }) => {
      if (!active) return;
      if (!event.is_organizer) throw new Error('Only the event organizer can edit this event.');
      setName(event.name || ''); setDescription(event.description || ''); setRules(event.rules || '');
      setCategory(event.category || 'Technology'); setParticipationMode(event.participation_mode || 'individual');
      setSubEvents(event.sub_events || ''); setRegStartDate(String(event.reg_start_date || '').slice(0, 10));
      setRegEndDate(String(event.reg_end_date || '').slice(0, 10)); setEventDate(String(event.event_date || '').slice(0, 10));
      setFee(String(event.fee ?? 0)); setUpiId(event.upi_id || '');
      setPosterPreview(event.poster_url || ''); setScannerPreview(event.scanner_url || '');
      setRemaining(event.edit_seconds_remaining ?? 0); setCanEdit(Boolean(event.can_edit));
      setLoading(false);
    }).catch((err) => { if (active) { setError(err.message); setLoading(false); } });
    return () => { active = false; };
  }, [editMode, id]);

  useEffect(() => {
    if (!editMode || !canEdit) return undefined;
    const timer = window.setInterval(() => setRemaining((value) => {
      if (value <= 1) { setCanEdit(false); return 0; }
      return value - 1;
    }), 1000);
    return () => window.clearInterval(timer);
  }, [editMode, canEdit]);

  const handleSubmit = async (e) => {
    e.preventDefault(); setError(''); setSubmitting(true);
    try {
      const formData = new FormData();
      Object.entries({ name, description, rules, category, participation_mode: participationMode, sub_events: subEvents,
        reg_start_date: regStartDate, reg_end_date: regEndDate, event_date: eventDate || regEndDate, fee: fee || '0', upi_id: upiId,
        remove_poster: removePoster ? 'true' : 'false' }).forEach(([key, value]) => formData.append(key, value));
      if (posterFile) formData.append('poster', posterFile);
      if (scannerFile) formData.append('scanner', scannerFile);
      const data = await apiRequest(editMode ? `/api/events/${id}` : '/api/events', { method: editMode ? 'PUT' : 'POST', body: formData });
      navigate(`/events/${editMode ? id : data.event.id}`);
    } catch (err) { setError(err.message); }
    finally { setSubmitting(false); }
  };

  const uploadCard = (title, preview, setFile, setPreview, Icon, fit = 'object-cover') => (
    <div className="group rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl">
      <label className="mb-3 block text-sm font-bold text-slate-700">{title}</label>
      <label className="relative flex h-40 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-indigo-200 bg-indigo-50/60 transition hover:border-indigo-500 hover:bg-indigo-50">
        {preview ? <img src={preview} alt={`${title} preview`} className={`h-full w-full ${fit}`} /> : <><Icon className="mb-2 h-8 w-8 text-indigo-500"/><span className="text-xs font-semibold text-slate-500">Click to upload</span></>}
        <input type="file" accept="image/*" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; if (file) { setFile(file); setPreview(URL.createObjectURL(file)); } }} />
      </label>
      {preview && <button type="button" onClick={() => { setFile(null); setPreview(''); if (title === 'Event Poster') setRemovePoster(true); }} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-700"><X className="h-3.5 w-3.5"/>Remove current preview</button>}
    </div>
  );

  if (loading) return <Layout title="Edit Event"><div className="mx-auto max-w-3xl animate-pulse rounded-3xl bg-white p-10 shadow">Loading event details…</div></Layout>;
  return (
    <Layout title={editMode ? 'Edit Event' : 'Add Event'}>
      <div className="mx-auto max-w-4xl">
        <div className="relative mb-6 overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-700 via-violet-700 to-fuchsia-700 p-7 text-white shadow-xl sm:p-9">
          <div className="absolute -right-12 -top-16 h-56 w-56 animate-pulse rounded-full bg-white/10 blur-2xl" />
          <div className="relative flex items-start gap-4"><div className="rounded-2xl bg-white/15 p-3"><Sparkles className="h-7 w-7"/></div><div><p className="text-xs font-bold uppercase tracking-[0.22em] text-indigo-100">Campus Event Portal</p><h1 className="mt-1 text-2xl font-black sm:text-3xl">{editMode ? 'Polish your event' : 'Bring your event to life'}</h1><p className="mt-2 max-w-xl text-sm text-indigo-100">{editMode ? 'Update your event details while your editing window is active.' : 'Share the details, invite participants, and make it memorable.'}</p></div></div>
        </div>
        {editMode && <div className={`mb-5 flex items-center justify-between rounded-2xl border p-4 ${canEdit ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-rose-200 bg-rose-50 text-rose-800'}`}><div className="flex items-center gap-2 text-sm font-semibold"><Clock3 className="h-5 w-5"/>{canEdit ? 'Time left to edit this event' : 'Your 10-minute edit window has expired'}</div><span className="font-mono text-xl font-black tabular-nums">{remainingLabel(remaining)}</span></div>}
        {error && <div role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-700">{error}</div>}
        {!canEdit && editMode ? <button onClick={() => navigate(`/events/${id}`)} className="rounded-xl bg-slate-900 px-5 py-3 text-sm font-bold text-white">Back to event</button> : (
          <form onSubmit={handleSubmit} className="space-y-6 rounded-3xl border border-slate-200 bg-white p-5 shadow-lg shadow-slate-200/60 sm:p-8">
            <section className="space-y-4"><h2 className="text-lg font-extrabold text-slate-900">Event information</h2>
              <div><label className="mb-1.5 block text-sm font-bold text-slate-700">Event name</label><input required value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. National Tech Symposium" className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"/></div>
              <div className="grid gap-4 sm:grid-cols-2"><div><label className="mb-1.5 block text-sm font-bold text-slate-700">Category</label><select value={category} onChange={e=>setCategory(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm focus:border-indigo-500">{['Technology','Education','Sports','Business','ECA'].map(x=><option key={x}>{x}</option>)}</select></div><div><label className="mb-1.5 block text-sm font-bold text-slate-700">Participation mode</label><select value={participationMode} onChange={e=>setParticipationMode(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm"><option value="individual">Individual Event</option><option value="team">Team Event</option></select></div></div>
              <div><label className="mb-1.5 block text-sm font-bold text-slate-700">Sub-events / tracks</label><input value={subEvents} onChange={e=>setSubEvents(e.target.value)} placeholder="Coding, Paper Presentation, UI/UX" className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm focus:border-indigo-500"/></div>
              <div><label className="mb-1.5 block text-sm font-bold text-slate-700">Description</label><textarea required rows={4} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Tell participants what your event is about…" className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm focus:border-indigo-500"/></div>
              <div><label className="mb-1.5 block text-sm font-bold text-slate-700">Rules / Terms & Conditions</label><textarea rows={4} value={rules} onChange={e=>setRules(e.target.value)} placeholder="Add eligibility, instructions and event rules…" className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm focus:border-indigo-500"/></div>
            </section>
            <section className="space-y-4 border-t border-slate-100 pt-6"><h2 className="text-lg font-extrabold text-slate-900">Dates & registration</h2><div className="grid gap-4 sm:grid-cols-3">{[['Registration starts',regStartDate,setRegStartDate],['Registration ends',regEndDate,setRegEndDate],['Event date',eventDate,setEventDate]].map(([label,value,setter])=><div key={label}><label className="mb-1.5 block text-sm font-bold text-slate-700">{label}</label><input required type="date" value={value} onChange={e=>setter(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-3 text-sm"/></div>)}</div></section>
            <section className="space-y-4 border-t border-slate-100 pt-6"><h2 className="text-lg font-extrabold text-slate-900">Media & payment</h2><div className="grid gap-4 sm:grid-cols-2">{uploadCard('Event Poster', posterPreview, setPosterFile, setPosterPreview, ImagePlus)}{uploadCard('Payment QR Scanner', scannerPreview, setScannerFile, setScannerPreview, QrCode, 'object-contain p-2')}</div><div className="grid gap-4 sm:grid-cols-2"><div><label className="mb-1.5 block text-sm font-bold text-slate-700">Registration fee (₹)</label><input type="number" min="0" step="0.01" value={fee} onChange={e=>setFee(e.target.value)} className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm"/></div><div><label className="mb-1.5 block text-sm font-bold text-slate-700">UPI ID</label><input value={upiId} onChange={e=>setUpiId(e.target.value)} placeholder="organizer@upi" className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm"/></div></div></section>
            <button disabled={submitting || (editMode && !canEdit)} className="group flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-4 text-sm font-extrabold text-white shadow-lg shadow-indigo-200 transition duration-300 hover:-translate-y-0.5 hover:from-indigo-700 hover:to-violet-700 hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-60"><UploadCloud className="h-5 w-5 transition group-hover:-translate-y-0.5"/>{submitting ? 'Saving…' : editMode ? 'Save Event Changes' : 'Publish Event'}</button>
          </form>
        )}
      </div>
    </Layout>
  );
}
