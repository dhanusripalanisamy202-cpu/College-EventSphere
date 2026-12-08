import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Award,
  Calendar,
  CheckCircle2,
  CreditCard,
  ShieldCheck,
  Tag,
  Users, Clock3, Pencil, Trash2, X,
} from 'lucide-react';
import Layout from '../components/Layout';
import { apiRequest } from '../api/client';

export default function EventDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusUpdate, setStatusUpdate] = useState('active');
  const [newEventDate, setNewEventDate] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [editSeconds, setEditSeconds] = useState(0);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deletingPoster, setDeletingPoster] = useState(false);

  const loadEvent = useCallback(async () => {
    try {
      const data = await apiRequest(`/api/events/${id}`);
      setEvent(data.event);
      setEditSeconds(data.event.edit_seconds_remaining || 0);
      setStatusUpdate(data.event.status || 'active');
      setNewEventDate(data.event.event_date || '');
      setStatusNote(data.event.status_note || '');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { loadEvent(); }, [loadEvent]);
  useEffect(() => {
    if (!event?.is_organizer || editSeconds <= 0) return undefined;
    const timer = window.setInterval(() => setEditSeconds((v) => Math.max(0, v - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [event?.is_organizer, editSeconds > 0]);
  const countdown = `${String(Math.floor(editSeconds / 60)).padStart(2, '0')}:${String(editSeconds % 60).padStart(2, '0')}`;
  const handleDeletePoster = async () => {
    if (!window.confirm('Delete this event poster? This cannot be undone.')) return;
    setDeletingPoster(true);
    try { await apiRequest(`/api/events/${id}/poster`, { method: 'DELETE' }); setEvent(v => ({ ...v, poster_url: '' })); }
    catch (err) { setError(err.message); } finally { setDeletingPoster(false); }
  };
  const handleDeleteEvent = async () => {
    setDeleting(true);
    try { await apiRequest(`/api/events/${id}`, { method: 'DELETE' }); navigate('/dashboard', { replace: true }); }
    catch (err) { setError(err.message); setDeleteModalOpen(false); } finally { setDeleting(false); }
  };

  const handleStatusUpdate = async (e) => {
    e.preventDefault();
    setUpdatingStatus(true);
    setStatusMsg('');
    try {
      const data = await apiRequest(`/api/events/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: statusUpdate,
          event_date: newEventDate,
          status_note: statusNote,
        }),
      });
      setEvent(data.event);
      setStatusMsg(data.message);
    } catch (err) {
      setStatusMsg(err.message);
    } finally {
      setUpdatingStatus(false);
    }
  };

  if (loading) {
    return (
      <Layout title="Event Details">
        <div className="max-w-4xl mx-auto h-96 bg-slate-200 rounded-2xl animate-pulse" />
      </Layout>
    );
  }

  if (error || !event) {
    return (
      <Layout title="Event Details">
        <div className="max-w-2xl mx-auto bg-white rounded-2xl border border-slate-200 p-8 text-center">
          <p className="text-rose-600 font-semibold">{error || 'Event not found'}</p>
          <Link to="/events" className="inline-block mt-4 text-sm font-semibold text-brand-600">
            &larr; Back to Events
          </Link>
        </div>
      </Layout>
    );
  }

  return (
    <Layout title="Event Details">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          {/* Event Poster */}
          <div className="relative h-64 sm:h-80 bg-slate-100">
            {event.poster_url ? (
              <img
                src={event.poster_url}
                alt={event.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-brand-100 to-indigo-200 flex items-center justify-center text-brand-600">
                <Calendar className="w-16 h-16" />
              </div>
            )}

            <div className="absolute top-4 left-4 flex flex-wrap gap-2">
              <span className="px-3 py-1 rounded-full bg-white/95 text-xs font-bold text-slate-800 shadow flex items-center gap-1">
                <Tag className="w-3.5 h-3.5 text-brand-600" />
                {event.category}
              </span>
              <span className="px-3 py-1 rounded-full bg-slate-900/85 text-xs font-bold text-white shadow flex items-center gap-1">
                <Users className="w-3.5 h-3.5" />
                {event.participation_mode === 'team' ? 'Team Event' : 'Individual Event'}
              </span>
            </div>

            {event.status !== 'active' && (
              <div
                className={`absolute top-4 right-4 px-3.5 py-1.5 rounded-full text-xs font-extrabold uppercase shadow ${
                  event.status === 'cancelled'
                    ? 'bg-red-600 text-white'
                    : 'bg-amber-500 text-white'
                }`}
              >
                {event.status}
              </div>
            )}
          </div>

          {/* Content */}
          <div className="p-6 sm:p-8 space-y-6">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mb-2">
                {event.name}
              </h1>
              <p className="text-sm text-slate-500">
                Hosted by <strong className="text-slate-700">{event.organizer_name}</strong>
                {Number(event.fee) > 0 && (
                  <span className="ml-3 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold text-xs">
                    <CreditCard className="w-3.5 h-3.5" />
                    Fee: ₹{Number(event.fee).toFixed(2)}
                  </span>
                )}
              </p>
            </div>

            {event.status !== 'active' && (
              <div
                className={`p-4 rounded-xl border flex items-start gap-3 ${
                  event.status === 'cancelled'
                    ? 'bg-red-50 border-red-200 text-red-800'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                <div className="text-sm">
                  <p className="font-bold uppercase">Event {event.status}</p>
                  {event.status_note && <p className="mt-0.5">{event.status_note}</p>}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-slate-50 rounded-xl p-4 border border-slate-200 text-sm">
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase">Registration Starts</p>
                <p className="font-bold text-slate-900 mt-0.5">{event.reg_start_date}</p>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase">Registration Ends</p>
                <p
                  className={`font-bold mt-0.5 ${
                    event.is_registration_ended ? 'text-red-600' : 'text-slate-900'
                  }`}
                >
                  {event.reg_end_date}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase">Event Date</p>
                <p className="font-bold text-slate-900 mt-0.5">{event.event_date}</p>
              </div>
            </div>

            <div>
              <h2 className="text-lg font-bold text-slate-900 mb-2">About This Event</h2>
              <p className="text-slate-700 text-sm leading-relaxed whitespace-pre-line">
                {event.description}
              </p>
            </div>

            {/* Rules and Regulations */}
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-5">
              <h2 className="text-lg font-bold text-slate-900 mb-2">Rules and Regulations</h2>
              <p className="text-slate-700 text-sm leading-relaxed whitespace-pre-line">
                {event.rules}
              </p>
            </div>

            {/* Registration Button / Registration Ended in Red */}
            <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
              {event.my_registration ? (
                <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  <span>You are registered!</span>
                  {event.my_registration.payment_status === 'pending' && (
                    <Link
                      to="/payments"
                      className="ml-2 underline font-bold text-brand-700"
                    >
                      Complete Payment &rarr;
                    </Link>
                  )}
                </div>
              ) : event.is_registration_ended ? (
                <div className="px-5 py-3 rounded-xl bg-red-50 border border-red-200">
                  <span className="text-red-600 font-extrabold text-base uppercase tracking-wide">
                    Registration Ended
                  </span>
                </div>
              ) : event.status === 'cancelled' ? (
                <span className="text-red-600 font-extrabold text-base">
                  Event Cancelled — Registration Closed
                </span>
              ) : event.is_registration_not_started ? (
                <span className="text-amber-700 font-bold text-sm">
                  Registration opens on {event.reg_start_date}
                </span>
              ) : (
                <button
                  onClick={() => navigate(`/events/${event.id}/register`)}
                  className="px-7 py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-sm shadow transition"
                >
                  Register for Event
                </button>
              )}

              <Link to="/events" className="text-sm font-semibold text-slate-600 hover:text-slate-900">
                &larr; Back to Events
              </Link>
            </div>
          </div>
        </div>

        {/* Organizer Management Panel (Only visible to event creator) */}
        {event.is_organizer && (
          <div className="bg-white rounded-2xl border border-indigo-200 shadow-sm p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-brand-600" />
                <h2 className="text-lg font-bold text-slate-900">Organizer Controls</h2>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  to={`/organizer/registrations?eventId=${event.id}`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
                >
                  <Users className="w-4 h-4" />
                  View Registered Students ({event.registration_count || 0})
                </Link>
                <Link
                  to={`/certificates?eventId=${event.id}`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-600 text-white text-xs font-semibold hover:bg-brand-700"
                >
                  <Award className="w-4 h-4" />
                  Generate E-Certificates
                </Link>
              </div>
            </div>

            <div className="rounded-2xl border border-indigo-100 bg-gradient-to-r from-indigo-50 via-white to-violet-50 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-4"><div><p className="text-sm font-extrabold text-slate-900">Event editing</p><p className="mt-1 text-xs text-slate-500">Edit your event during the first 10 minutes after publishing.</p><p className={`mt-2 inline-flex items-center gap-1.5 text-xs font-bold ${editSeconds > 0 ? 'text-emerald-700' : 'text-rose-600'}`}><Clock3 className="h-4 w-4"/>{editSeconds > 0 ? `Time remaining: ${countdown}` : 'Edit window expired'}</p></div>
                {editSeconds > 0 ? <Link to={`/events/${event.id}/edit`} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white shadow-md transition hover:-translate-y-0.5 hover:bg-indigo-700"><Pencil className="h-4 w-4"/>Edit Event</Link> : <span className="rounded-xl bg-slate-100 px-4 py-2.5 text-xs font-bold text-slate-500">Editing closed</span>}</div>
              <div className="mt-4 flex flex-wrap gap-2 border-t border-indigo-100 pt-4">{event.poster_url && <button type="button" onClick={handleDeletePoster} disabled={deletingPoster} className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"><Trash2 className="h-4 w-4"/>{deletingPoster ? 'Deleting poster…' : 'Delete Poster'}</button>}<button type="button" onClick={() => setDeleteModalOpen(true)} className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-700"><Trash2 className="h-4 w-4"/>Delete Event</button></div>
            </div>

            <form onSubmit={handleStatusUpdate} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Event Status (Notify Participants)
                </label>
                <select
                  value={statusUpdate}
                  onChange={(e) => setStatusUpdate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="active">Active</option>
                  <option value="postponed">Postponed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Event Date
                </label>
                <input
                  type="date"
                  value={newEventDate}
                  onChange={(e) => setNewEventDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Note for Students
                </label>
                <input
                  type="text"
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  placeholder="Reason / new venue..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="sm:col-span-3 flex items-center gap-3">
                <button
                  type="submit"
                  disabled={updatingStatus}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold"
                >
                  {updatingStatus ? 'Updating...' : 'Update Status & Send Notification'}
                </button>
                {statusMsg && <span className="text-sm text-emerald-700 font-medium">{statusMsg}</span>}
              </div>
            </form>
          </div>
        )}
      </div>
      {deleteModalOpen && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm" onMouseDown={e => { if (e.target === e.currentTarget) setDeleteModalOpen(false); }}>
        <section role="dialog" aria-modal="true" aria-labelledby="delete-event-title" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"><div className="mb-4 flex items-start justify-between"><div className="rounded-xl bg-rose-100 p-3 text-rose-600"><Trash2 className="h-6 w-6"/></div><button type="button" aria-label="Close confirmation" onClick={() => setDeleteModalOpen(false)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X className="h-5 w-5"/></button></div>
          <h2 id="delete-event-title" className="text-xl font-black text-slate-900">Delete this event?</h2><p className="mt-2 text-sm leading-relaxed text-slate-600">This permanently removes <strong>{event.name}</strong>, including its registrations, payments, certificates and notifications.</p>
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"><strong>{event.registration_count || 0} student registration(s)</strong> are associated with this event. Their event-related records will also be deleted.</div>
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" onClick={() => setDeleteModalOpen(false)} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700">Keep Event</button><button type="button" onClick={handleDeleteEvent} disabled={deleting} className="rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-60">{deleting ? 'Deleting…' : 'Yes, delete event'}</button></div>
        </section></div>}
    </Layout>
  );
}
