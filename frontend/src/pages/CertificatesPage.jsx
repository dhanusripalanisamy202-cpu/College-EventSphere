import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Award, Printer, Sparkles } from 'lucide-react';
import Layout from '../components/Layout';
import { apiRequest } from '../api/client';

export default function CertificatesPage() {
  const [searchParams] = useSearchParams();
  const initialEventId = searchParams.get('eventId') || '';

  const [tab, setTab] = useState(initialEventId ? 'generate' : 'my');
  const [myCerts, setMyCerts] = useState([]);
  const [activeCert, setActiveCert] = useState(null);

  // Organizer certificate generation state
  const [orgEvents, setOrgEvents] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState(initialEventId);
  const [registrations, setRegistrations] = useState([]);
  const [issuedCerts, setIssuedCerts] = useState([]);
  const [awardMap, setAwardMap] = useState({});
  const [remarksMap, setRemarksMap] = useState({});
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadMyCerts = useCallback(async () => {
    const data = await apiRequest('/api/certificates/my');
    const list = data.certificates || [];
    setMyCerts(list);
    if (!activeCert && list.length > 0) setActiveCert(list[0]);
  }, [activeCert]);

  const loadOrganizerEvents = useCallback(async () => {
    const data = await apiRequest('/api/organizer/events');
    const list = data.events || [];
    setOrgEvents(list);
    if (!selectedEventId && list.length > 0) {
      setSelectedEventId(String(list[0].id));
    }
  }, [selectedEventId]);

  useEffect(() => {
    loadMyCerts();
    loadOrganizerEvents();
  }, [loadMyCerts, loadOrganizerEvents]);

  const loadEventRegistrationsAndCerts = useCallback(async () => {
    if (!selectedEventId) return;
    try {
      const [regRes, certRes] = await Promise.all([
        apiRequest(`/api/events/${selectedEventId}/registrations`),
        apiRequest(`/api/events/${selectedEventId}/certificates`),
      ]);
      setRegistrations(regRes.registrations || []);
      setIssuedCerts(certRes.certificates || []);
    } catch {
      setRegistrations([]);
      setIssuedCerts([]);
    }
  }, [selectedEventId]);

  useEffect(() => {
    loadEventRegistrationsAndCerts();
  }, [loadEventRegistrationsAndCerts]);

  const handleIssueCertificate = async (regId) => {
    setMessage('');
    setError('');
    try {
      const award_type = awardMap[regId] || 'Participant';
      const remarks = remarksMap[regId] || '';
      const res = await apiRequest(`/api/events/${selectedEventId}/certificates`, {
        method: 'POST',
        body: JSON.stringify({ registration_id: regId, award_type, remarks }),
      });
      setMessage(res.message);
      await loadEventRegistrationsAndCerts();
      await loadMyCerts();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Layout title="E-Certificate">
      <div className="no-print flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">E-Certificates</h1>
          <p className="text-sm text-slate-500">
            View &amp; download your earned e-certificates, or generate certificates as an organizer.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() => setTab('my')}
            className={`px-4 py-2 rounded-xl text-sm font-semibold transition ${
              tab === 'my'
                ? 'bg-brand-600 text-white shadow-xs'
                : 'bg-white text-slate-700 border border-slate-200'
            }`}
          >
            My E-Certificates ({myCerts.length})
          </button>
          <button
            onClick={() => setTab('generate')}
            className={`px-4 py-2 rounded-xl text-sm font-semibold transition ${
              tab === 'generate'
                ? 'bg-brand-600 text-white shadow-xs'
                : 'bg-white text-slate-700 border border-slate-200'
            }`}
          >
            Generate E-Certificate (Organizer)
          </button>
        </div>
      </div>

      {message && (
        <div className="no-print mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
          {message}
        </div>
      )}
      {error && (
        <div className="no-print mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
          {error}
        </div>
      )}

      {tab === 'my' ? (
        myCerts.length === 0 ? (
          <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center">
            <Award className="w-10 h-10 text-slate-400 mx-auto mb-3" />
            <h3 className="font-semibold text-slate-800">No e-certificates issued yet</h3>
            <p className="text-sm text-slate-500 mt-1">
              When an event organizer uploads your participant or prize winner certificate, it will appear here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="no-print space-y-3">
              {myCerts.map((cert) => (
                <button
                  key={cert.id}
                  onClick={() => setActiveCert(cert)}
                  className={`w-full text-left p-4 rounded-2xl border transition ${
                    activeCert?.id === cert.id
                      ? 'bg-brand-50 border-brand-500'
                      : 'bg-white border-slate-200 hover:border-brand-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-bold text-brand-700 uppercase">
                      {cert.award_type}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">
                      {cert.certificate_code}
                    </span>
                  </div>
                  <h3 className="font-bold text-slate-900">{cert.event_name}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Issued by {cert.organizer_name}
                  </p>
                </button>
              ))}
            </div>

            {activeCert && (
              <div className="lg:col-span-2 space-y-4">
                <div className="no-print flex justify-end">
                  <button
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold shadow"
                  >
                    <Printer className="w-4 h-4" />
                    Print / Save as PDF
                  </button>
                </div>

                {/* Printable Certificate Preview */}
                <div className="print-certificate bg-white rounded-2xl border-4 border-double border-brand-900 p-8 sm:p-12 text-center shadow-lg relative overflow-hidden">
                  <div className="inline-flex items-center gap-2 px-4 py-1 rounded-full bg-brand-50 text-brand-800 text-xs font-bold uppercase tracking-widest mb-4">
                    <Sparkles className="w-4 h-4" />
                    Certificate of Achievement
                  </div>

                  <h2 className="text-3xl sm:text-4xl font-serif font-extrabold text-slate-900 tracking-tight mb-2">
                    {activeCert.award_type === 'Participant'
                      ? 'Certificate of Participation'
                      : `Certificate of Excellence — ${activeCert.award_type}`}
                  </h2>

                  <p className="text-sm text-slate-500 mt-4">This e-certificate is proudly presented to</p>
                  <p className="text-2xl sm:text-3xl font-bold text-brand-700 mt-2 mb-2 underline decoration-brand-200 underline-offset-8">
                    {activeCert.recipient_name}
                  </p>
                  <p className="text-sm text-slate-600">
                    {activeCert.department} • {activeCert.college_name}
                  </p>

                  <p className="text-sm sm:text-base text-slate-700 max-w-xl mx-auto mt-6 leading-relaxed">
                    in recognition of their active role as <strong>{activeCert.award_type}</strong> in{' '}
                    <strong>{activeCert.event_name}</strong> ({activeCert.category}) held on{' '}
                    <strong>{activeCert.event_date}</strong>.
                  </p>

                  {activeCert.remarks && (
                    <p className="text-xs italic text-slate-500 mt-3">&ldquo;{activeCert.remarks}&rdquo;</p>
                  )}

                  <div className="mt-10 pt-6 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600">
                    <div className="text-left">
                      <p className="font-mono font-bold text-slate-800">{activeCert.certificate_code}</p>
                      <p>Issued: {new Date(activeCert.issued_at).toLocaleDateString()}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-serif italic text-base font-bold text-slate-900">
                        {activeCert.organizer_name}
                      </p>
                      <p className="uppercase tracking-wider text-[11px] text-slate-500">
                        Event Organizer Signature
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )
      ) : orgEvents.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center text-slate-500">
          Only event organizers can generate e-certificates. Add an event first to issue certificates to participants and prize winners.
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
                {orgEvents.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.name} ({ev.registration_count || 0} registered)
                  </option>
                ))}
              </select>
            </div>
            <div className="text-xs text-slate-500">
              Issued Certificates: <strong className="text-slate-900">{issuedCerts.length}</strong>
            </div>
          </div>

          {registrations.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-slate-500">
              No students have registered for this event yet.
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-sm">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Participant</th>
                    <th className="px-4 py-3">College / Dept</th>
                    <th className="px-4 py-3">Award / Role</th>
                    <th className="px-4 py-3">Remarks</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Generate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {registrations.map((reg) => (
                    <tr key={reg.id}>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{reg.name}</div>
                        <div className="text-xs text-slate-500">{reg.email}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <div>{reg.college_name}</div>
                        <div>
                          {reg.department} ({reg.year})
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={awardMap[reg.id] || reg.award_type || 'Participant'}
                          onChange={(e) =>
                            setAwardMap((prev) => ({ ...prev, [reg.id]: e.target.value }))
                          }
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                        >
                          <option value="Participant">Participant</option>
                          <option value="1st Prize Winner">1st Prize Winner</option>
                          <option value="2nd Prize Winner">2nd Prize Winner</option>
                          <option value="3rd Prize Winner">3rd Prize Winner</option>
                          <option value="Special Mention">Special Mention</option>
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="text"
                          placeholder="Optional remarks"
                          value={remarksMap[reg.id] || ''}
                          onChange={(e) =>
                            setRemarksMap((prev) => ({ ...prev, [reg.id]: e.target.value }))
                          }
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs w-40"
                        />
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {reg.certificate_code ? (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                            {reg.award_type} ({reg.certificate_code})
                          </span>
                        ) : (
                          <span className="text-slate-400">Not Issued</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          onClick={() => handleIssueCertificate(reg.id)}
                          className="px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold"
                        >
                          {reg.certificate_code ? 'Update & Notify' : 'Generate & Upload'}
                        </button>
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
