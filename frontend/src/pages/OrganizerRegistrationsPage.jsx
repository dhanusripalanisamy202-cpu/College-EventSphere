import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ShieldCheck, Users } from 'lucide-react';
import Layout from '../components/Layout';
import { apiRequest } from '../api/client';

export default function OrganizerRegistrationsPage() {
  const [searchParams] = useSearchParams();
  const initialId = searchParams.get('eventId') || '';

  const [myEvents, setMyEvents] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState(initialId);
  const [registrations, setRegistrations] = useState([]);
  const [eventInfo, setEventInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadEvents = async () => {
      try {
        const res = await apiRequest('/api/organizer/events');
        const list = res.events || [];
        setMyEvents(list);
        if (!selectedEventId && list.length > 0) {
          setSelectedEventId(String(list[0].id));
        }
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    loadEvents();
  }, [selectedEventId]);

  useEffect(() => {
    if (!selectedEventId) return;
    const loadRegs = async () => {
      setError('');
      try {
        const res = await apiRequest(`/api/events/${selectedEventId}/registrations`);
        setEventInfo(res.event);
        setRegistrations(res.registrations || []);
      } catch (err) {
        setError(err.message);
        setRegistrations([]);
      }
    };
    loadRegs();
  }, [selectedEventId]);

  return (
    <Layout title="Registered Students">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase text-brand-600 mb-1">
            <ShieldCheck className="w-4 h-4" />
            Organizer Private View
          </div>
          <h1 className="text-2xl font-bold text-slate-900">Student Registrations</h1>
          <p className="text-sm text-slate-500">
            Only the organizer of an event can view registered student details.
          </p>
        </div>

        <Link
          to="/add-event"
          className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold"
        >
          + Add New Event
        </Link>
      </div>

      {error && (
        <div className="mb-4 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
          {error}
        </div>
      )}

      {loading ? (
        <div className="h-48 bg-slate-200 rounded-2xl animate-pulse" />
      ) : myEvents.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center">
          <Users className="w-10 h-10 text-slate-400 mx-auto mb-3" />
          <h3 className="font-semibold text-slate-800">No events hosted by you yet</h3>
          <p className="text-sm text-slate-500 mt-1">
            Once you post an event, you can securely view all student registrations for your event here.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                Select Your Event
              </label>
              <select
                value={selectedEventId}
                onChange={(e) => setSelectedEventId(e.target.value)}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white min-w-[260px]"
              >
                {myEvents.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.name} ({ev.registration_count || 0} students)
                  </option>
                ))}
              </select>
            </div>
            {eventInfo && (
              <div className="text-sm text-slate-600">
                Category: <strong>{eventInfo.category}</strong> • Mode:{' '}
                <strong className="capitalize">{eventInfo.participation_mode}</strong>
              </div>
            )}
          </div>

          {registrations.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-slate-500">
              No student registrations for this event yet.
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-sm">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Student Name</th>
                    <th className="px-4 py-3">College &amp; Dept</th>
                    <th className="px-4 py-3">Contact &amp; Email</th>
                    <th className="px-4 py-3">Participating Events</th>
                    <th className="px-4 py-3">Team Details</th>
                    <th className="px-4 py-3">Payment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {registrations.map((reg) => (
                    <tr key={reg.id} className="align-top">
                      <td className="px-4 py-3 font-semibold text-slate-900">{reg.name}</td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        <div className="font-semibold">{reg.college_name}</div>
                        <div>
                          {reg.department} • {reg.year}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        <div>{reg.email}</div>
                        <div className="text-slate-500">{reg.contact}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        {reg.participating_events}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {reg.is_team ? (
                          <div className="space-y-1">
                            <span className="font-bold text-brand-700">
                              Team: {reg.team_name}
                            </span>
                            {(reg.team_members || []).map((m, i) => (
                              <div key={i} className="text-slate-600">
                                • {m.name} ({m.email}, {m.contact}, {m.college_name})
                              </div>
                            ))}
                          </div>
                        ) : (
                          <span className="text-slate-400">Individual</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 font-semibold capitalize">
                          {reg.pay_status || reg.payment_status}
                        </span>
                        {reg.transaction_ref && (
                          <div className="font-mono text-[11px] text-slate-500 mt-1">
                            Ref: {reg.transaction_ref}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </Layout>
  );
}
