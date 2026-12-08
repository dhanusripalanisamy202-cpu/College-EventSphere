import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, Clock, QrCode, Radio, Upload, XCircle } from 'lucide-react';
import Layout from '../components/Layout';
import { apiRequest, getToken } from '../api/client';

export default function PaymentPage() {
  const [searchParams] = useSearchParams();
  const highlightId = Number(searchParams.get('highlight') || 0);

  const [tab, setTab] = useState('my'); // 'my' | 'organizer'
  const [myPayments, setMyPayments] = useState([]);
  const [orgPayments, setOrgPayments] = useState([]);
  const [selectedPayment, setSelectedPayment] = useState(null);
  const [txnRef, setTxnRef] = useState('');
  const [proofFile, setProofFile] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [liveConnected, setLiveConnected] = useState(false);
  const [lastSync, setLastSync] = useState('');

  const loadPayments = useCallback(async () => {
    try {
      const [myRes, orgRes] = await Promise.all([
        apiRequest('/api/payments/my'),
        apiRequest('/api/payments/organizer'),
      ]);
      const mine = myRes.payments || [];
      setMyPayments(mine);
      setOrgPayments(orgRes.payments || []);
      setLastSync(new Date().toLocaleTimeString());

      setSelectedPayment((prev) => {
        if (highlightId) {
          const found = mine.find((p) => p.id === highlightId);
          if (found) return found;
        }
        if (prev) {
          return mine.find((p) => p.id === prev.id) || mine[0] || null;
        }
        return mine[0] || null;
      });
    } catch {
      // handled gracefully
    }
  }, [highlightId]);

  useEffect(() => {
    loadPayments();

    // Real-time SSE stream for payment updates
    const token = getToken();
    let es;
    if (token && typeof EventSource !== 'undefined') {
      es = new EventSource(`/api/payments/stream?token=${encodeURIComponent(token)}`);
      es.onopen = () => setLiveConnected(true);
      es.onmessage = () => {
        setLiveConnected(true);
        loadPayments();
      };
      es.onerror = () => {
        setLiveConnected(false);
      };
    }

    // Fallback polling every 5s
    const timer = setInterval(loadPayments, 5000);
    return () => {
      clearInterval(timer);
      if (es) es.close();
    };
  }, [loadPayments]);

  const handleSubmitPayment = async (e) => {
    e.preventDefault();
    if (!selectedPayment) return;
    setError('');
    setMessage('');
    try {
      const formData = new FormData();
      formData.append('transaction_ref', txnRef);
      if (proofFile) formData.append('proof', proofFile);

      const res = await apiRequest(`/api/payments/${selectedPayment.id}/submit`, {
        method: 'POST',
        body: formData,
      });
      setMessage(res.message);
      setTxnRef('');
      setProofFile(null);
      await loadPayments();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleVerify = async (paymentId, status) => {
    try {
      await apiRequest(`/api/payments/${paymentId}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadPayments();
    } catch (err) {
      setError(err.message);
    }
  };

  const statusBadge = (status) => {
    if (status === 'verified') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
          <CheckCircle2 className="w-3.5 h-3.5" /> Verified
        </span>
      );
    }
    if (status === 'submitted') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
          <Clock className="w-3.5 h-3.5" /> Verifying
        </span>
      );
    }
    if (status === 'rejected') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 text-xs font-bold">
          <XCircle className="w-3.5 h-3.5" /> Rejected
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-bold">
        Pending
      </span>
    );
  };

  return (
    <Layout title="Payments">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Real-Time Payments &amp; Scanner</h1>
          <p className="text-sm text-slate-500">
            Scan the organizer&apos;s QR posted for the event and track verification in real time
          </p>
        </div>

        <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-slate-200 text-xs font-semibold">
          <Radio
            className={`w-4 h-4 ${liveConnected ? 'text-emerald-500 animate-pulse' : 'text-amber-500'}`}
          />
          <span>{liveConnected ? 'Real-Time Stream Active' : 'Live Syncing'}</span>
          {lastSync && <span className="text-slate-400">({lastSync})</span>}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mb-6">
        <button
          onClick={() => setTab('my')}
          className={`px-4 py-2 rounded-xl text-sm font-semibold transition ${
            tab === 'my'
              ? 'bg-brand-600 text-white shadow-xs'
              : 'bg-white text-slate-700 border border-slate-200'
          }`}
        >
          My Event Payments ({myPayments.length})
        </button>
        <button
          onClick={() => setTab('organizer')}
          className={`px-4 py-2 rounded-xl text-sm font-semibold transition ${
            tab === 'organizer'
              ? 'bg-brand-600 text-white shadow-xs'
              : 'bg-white text-slate-700 border border-slate-200'
          }`}
        >
          Incoming Organizer Payments ({orgPayments.length})
        </button>
      </div>

      {message && (
        <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
          {message}
        </div>
      )}
      {error && (
        <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
          {error}
        </div>
      )}

      {tab === 'my' ? (
        myPayments.length === 0 ? (
          <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center text-slate-500">
            You have no event registrations with payments yet. Register for an event first.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* List of registered events */}
            <div className="space-y-3">
              {myPayments.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setSelectedPayment(p)}
                  className={`w-full text-left p-4 rounded-2xl border transition ${
                    selectedPayment?.id === p.id
                      ? 'bg-brand-50 border-brand-500 shadow-xs'
                      : 'bg-white border-slate-200 hover:border-brand-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <h3 className="font-bold text-slate-900 text-sm line-clamp-1">
                      {p.event_name}
                    </h3>
                    {statusBadge(p.status)}
                  </div>
                  <p className="text-xs text-slate-500">Organizer: {p.organizer_name}</p>
                  <p className="text-xs font-semibold text-slate-700 mt-1">
                    Amount: ₹{Number(p.amount || 0).toFixed(2)}
                  </p>
                </button>
              ))}
            </div>

            {/* Real-Time Organizer Scanner Module */}
            {selectedPayment && (
              <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
                  <div>
                    <span className="text-xs font-bold uppercase text-brand-600">
                      Real-Time Organizer Scanner
                    </span>
                    <h2 className="text-xl font-extrabold text-slate-900">
                      {selectedPayment.event_name}
                    </h2>
                    <p className="text-xs text-slate-500">
                      Organizer: {selectedPayment.organizer_name} • Participant:{' '}
                      {selectedPayment.participant_name}
                    </p>
                  </div>
                  {statusBadge(selectedPayment.status)}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
                  {/* Organizer QR Scanner Display */}
                  <div className="rounded-2xl bg-slate-50 border border-slate-200 p-5 flex flex-col items-center justify-center text-center">
                    {selectedPayment.scanner_url ? (
                      <img
                        src={selectedPayment.scanner_url}
                        alt="Organizer Payment Scanner"
                        className="w-56 h-56 object-contain rounded-xl bg-white p-2 border border-slate-200 shadow-xs"
                      />
                    ) : (
                      <div className="w-48 h-48 rounded-xl bg-white border border-dashed border-slate-300 flex flex-col items-center justify-center text-slate-400 p-4">
                        <QrCode className="w-12 h-12 mb-2" />
                        <span className="text-xs">
                          No QR image uploaded by organizer
                        </span>
                      </div>
                    )}
                    {selectedPayment.upi_id && (
                      <p className="mt-3 text-xs font-mono bg-white px-3 py-1 rounded-lg border border-slate-200 text-slate-800">
                        UPI ID: {selectedPayment.upi_id}
                      </p>
                    )}
                    <p className="mt-2 text-sm font-bold text-slate-900">
                      Payable: ₹{Number(selectedPayment.amount || 0).toFixed(2)}
                    </p>
                  </div>

                  {/* Submit Transaction Ref / Proof */}
                  <div>
                    {selectedPayment.status === 'verified' ? (
                      <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
                        <p className="font-bold">Payment Verified!</p>
                        <p className="text-xs mt-1">
                          Ref: {selectedPayment.transaction_ref || 'Free / Auto-verified'}
                        </p>
                      </div>
                    ) : (
                      <form onSubmit={handleSubmitPayment} className="space-y-4">
                        <div>
                          <label className="block text-sm font-semibold text-slate-700 mb-1">
                            Transaction ID / UTR Number
                          </label>
                          <input
                            type="text"
                            required
                            value={txnRef}
                            onChange={(e) => setTxnRef(e.target.value)}
                            placeholder="Enter UPI / Bank transaction ref"
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                          />
                        </div>

                        <div>
                          <label className="block text-sm font-semibold text-slate-700 mb-1">
                            Payment Screenshot (optional)
                          </label>
                          <label className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 cursor-pointer text-xs font-medium text-slate-600 hover:border-brand-500">
                            <Upload className="w-4 h-4" />
                            <span>{proofFile ? proofFile.name : 'Upload receipt screenshot'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => setProofFile(e.target.files?.[0] || null)}
                            />
                          </label>
                        </div>

                        <button
                          type="submit"
                          className="w-full py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm shadow transition"
                        >
                          Submit Payment Confirmation
                        </button>
                      </form>
                    )}

                    {selectedPayment.transaction_ref && (
                      <p className="mt-3 text-xs text-slate-500">
                        Last submitted reference:{' '}
                        <strong className="font-mono text-slate-800">
                          {selectedPayment.transaction_ref}
                        </strong>
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )
      ) : orgPayments.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center text-slate-500">
          No incoming student payments for your events yet.
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-sm">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Event</th>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">College</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Transaction Ref</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orgPayments.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-semibold text-slate-900">{p.event_name}</td>
                  <td className="px-4 py-3">
                    <div>{p.participant_name}</div>
                    <div className="text-xs text-slate-500">{p.participant_email}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{p.college_name}</td>
                  <td className="px-4 py-3 font-semibold">₹{Number(p.amount || 0).toFixed(2)}</td>
                  <td className="px-4 py-3 font-mono text-xs">
                    {p.transaction_ref || '—'}
                    {p.proof_url && (
                      <a
                        href={p.proof_url}
                        target="_blank"
                        rel="noreferrer"
                        className="block text-brand-600 underline mt-0.5"
                      >
                        View Proof
                      </a>
                    )}
                  </td>
                  <td className="px-4 py-3">{statusBadge(p.status)}</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleVerify(p.id, 'verified')}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                      >
                        Verify
                      </button>
                      <button
                        onClick={() => handleVerify(p.id, 'rejected')}
                        className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                      >
                        Reject
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Layout>
  );
}
