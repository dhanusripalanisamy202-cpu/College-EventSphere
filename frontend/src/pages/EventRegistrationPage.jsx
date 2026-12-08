import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Plus, Trash2, Users } from 'lucide-react';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../api/client';

export default function EventRegistrationPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [event, setEvent] = useState(null);
  const [allEvents, setAllEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [name, setName] = useState(user?.username || '');
  const [department, setDepartment] = useState(user?.department || '');
  const [year, setYear] = useState(user?.year || '1st Year');
  const [email, setEmail] = useState(user?.email || '');
  const [contact, setContact] = useState(user?.contact || '');
  const [collegeName, setCollegeName] = useState(user?.college || '');
  const [selectedEvents, setSelectedEvents] = useState([]);
  const [teamName, setTeamName] = useState('');
  const [teamMembers, setTeamMembers] = useState([
    { name: '', email: '', contact: '', college_name: user?.college || '' },
  ]);

  useEffect(() => {
    const load = async () => {
      try {
        const [evRes, listRes] = await Promise.all([
          apiRequest(`/api/events/${id}`),
          apiRequest('/api/events'),
        ]);
        setEvent(evRes.event);
        setAllEvents(listRes.events || []);
        setSelectedEvents([evRes.event.name]);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [id]);

  const toggleParticipatingEvent = (evName) => {
    setSelectedEvents((prev) =>
      prev.includes(evName) ? prev.filter((x) => x !== evName) : [...prev, evName]
    );
  };

  const addTeamMember = () => {
    setTeamMembers((prev) => [
      ...prev,
      { name: '', email: '', contact: '', college_name: collegeName || '' },
    ]);
  };

  const removeTeamMember = (idx) => {
    setTeamMembers((prev) => prev.filter((_, i) => i !== idx));
  };

  const updateTeamMember = (idx, field, val) => {
    setTeamMembers((prev) =>
      prev.map((m, i) => (i === idx ? { ...m, [field]: val } : m))
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const payload = {
        name,
        department,
        year,
        participating_events: selectedEvents.length ? selectedEvents : [event.name],
        email,
        contact,
        college_name: collegeName,
        team_name: teamName,
        team_members: event.participation_mode === 'team' ? teamMembers : [],
      };
      const res = await apiRequest(`/api/events/${id}/register`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (res.needs_payment) {
        navigate(`/payments?highlight=${res.payment_id}`);
      } else {
        navigate(`/events/${id}`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <Layout title="Event Registration">
        <div className="max-w-2xl mx-auto h-80 bg-slate-200 rounded-2xl animate-pulse" />
      </Layout>
    );
  }

  if (!event) {
    return (
      <Layout title="Event Registration">
        <div className="max-w-2xl mx-auto bg-white p-8 rounded-2xl border text-center text-rose-600">
          {error || 'Event not found'}
        </div>
      </Layout>
    );
  }

  const subEventList = (event.sub_events || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const participatingChoices = Array.from(
    new Set([event.name, ...subEventList, ...allEvents.filter((e) => !e.is_registration_ended).map((e) => e.name)])
  );

  return (
    <Layout title="Event Registration">
      <div className="max-w-2xl mx-auto bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
        <div className="mb-6 pb-4 border-b border-slate-200">
          <span className="text-xs font-bold uppercase tracking-wider text-brand-600">
            Event Registration
          </span>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-1">{event.name}</h1>
          <p className="text-sm text-slate-500 mt-1">
            {event.participation_mode === 'team'
              ? 'Team Event — please provide team details, email, contact, college name, and proceed to payment.'
              : 'Individual Event — complete your details below to register.'}
          </p>
        </div>

        {event.is_registration_ended ? (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-600 font-bold text-center">
            Registration Ended
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Department</label>
                <input
                  type="text"
                  required
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="e.g., CSE, ECE, MBA"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Year</label>
                <select
                  required
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="1st Year">1st Year</option>
                  <option value="2nd Year">2nd Year</option>
                  <option value="3rd Year">3rd Year</option>
                  <option value="4th Year">4th Year</option>
                  <option value="Postgraduate">Postgraduate</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Contact</label>
                <input
                  type="text"
                  required
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="Phone number"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">College Name</label>
                <input
                  type="text"
                  required
                  value={collegeName}
                  onChange={(e) => setCollegeName(e.target.value)}
                  placeholder="Your college name"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>

            {/* Choose Participating Events */}
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-2">
                Choose Participating Events
              </label>
              <div className="flex flex-wrap gap-2">
                {participatingChoices.map((choice) => {
                  const checked = selectedEvents.includes(choice);
                  return (
                    <button
                      type="button"
                      key={choice}
                      onClick={() => toggleParticipatingEvent(choice)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                        checked
                          ? 'bg-brand-600 text-white border-brand-600'
                          : 'bg-slate-50 text-slate-700 border-slate-300 hover:border-brand-400'
                      }`}
                    >
                      {choice}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Team Event Details */}
            {event.participation_mode === 'team' && (
              <div className="rounded-xl bg-indigo-50/70 border border-indigo-200 p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-bold text-slate-900 flex items-center gap-2 text-sm">
                    <Users className="w-4 h-4 text-brand-600" />
                    Team Details
                  </h2>
                  <button
                    type="button"
                    onClick={addTeamMember}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand-600 text-white text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Member
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Team Name</label>
                  <input
                    type="text"
                    required
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder="Enter your team name"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  />
                </div>

                {teamMembers.map((member, idx) => (
                  <div key={idx} className="p-3 rounded-xl bg-white border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-600">Team Member {idx + 1}</span>
                      {teamMembers.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeTeamMember(idx)}
                          className="text-rose-600 hover:text-rose-700"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        required
                        placeholder="Member Name"
                        value={member.name}
                        onChange={(e) => updateTeamMember(idx, 'name', e.target.value)}
                        className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
                      />
                      <input
                        type="email"
                        required
                        placeholder="Member Email"
                        value={member.email}
                        onChange={(e) => updateTeamMember(idx, 'email', e.target.value)}
                        className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Member Contact"
                        value={member.contact}
                        onChange={(e) => updateTeamMember(idx, 'contact', e.target.value)}
                        className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Member College Name"
                        value={member.college_name}
                        onChange={(e) => updateTeamMember(idx, 'college_name', e.target.value)}
                        className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-sm shadow transition disabled:opacity-60"
            >
              {submitting
                ? 'Submitting Registration...'
                : Number(event.fee) > 0 || event.scanner_url || event.upi_id
                ? 'Register & Proceed to Payment'
                : 'Complete Event Registration'}
            </button>
          </form>
        )}
      </div>
    </Layout>
  );
}
