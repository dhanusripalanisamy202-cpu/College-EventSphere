import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  Bell,
  Calendar,
  CreditCard,
  PlusCircle,
  Tag,
  Users,
} from 'lucide-react';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../api/client';

export default function DashboardPage() {
  const { user, unreadCount } = useAuth();
  const [events, setEvents] = useState([]);
  const [myPayments, setMyPayments] = useState([]);
  const [myCerts, setMyCerts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const [evRes, payRes, certRes] = await Promise.all([
          apiRequest('/api/events'),
          apiRequest('/api/payments/my'),
          apiRequest('/api/certificates/my'),
        ]);
        setEvents(evRes.events || []);
        setMyPayments(payRes.payments || []);
        setMyCerts(certRes.certificates || []);
      } catch {
        // handled gracefully
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  return (
    <Layout title="Dashboard">
      {/* Welcome / Home-like overview */}
      <section className="rounded-2xl bg-gradient-to-br from-slate-900 via-brand-900 to-brand-700 text-white p-6 sm:p-8 shadow-lg mb-8">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div>
            <p className="text-indigo-200 text-sm font-medium mb-1">Welcome back, {user?.username}</p>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mb-2">
              Your Event Dashboard
            </h1>
            <p className="text-indigo-100 text-sm max-w-2xl">
              You have full access to browse events, register solo or with a team, complete payments via organizer scanners, track notifications, and download your e-certificates.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/add-event"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-brand-700 font-bold text-sm hover:bg-indigo-50 transition"
            >
              <PlusCircle className="w-4 h-4" />
              Add Event
            </Link>
            <Link
              to="/events"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/15 border border-white/25 text-white font-semibold text-sm hover:bg-white/25 transition"
            >
              <Calendar className="w-4 h-4" />
              Explore Events
            </Link>
          </div>
        </div>
      </section>

      {/* Quick Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <Link to="/events" className="rounded-2xl bg-white p-5 border border-slate-200 hover:border-brand-300 transition">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 uppercase">Total Events</span>
            <Calendar className="w-5 h-5 text-brand-600" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900">{events.length}</p>
        </Link>

        <Link to="/payments" className="rounded-2xl bg-white p-5 border border-slate-200 hover:border-brand-300 transition">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 uppercase">My Payments</span>
            <CreditCard className="w-5 h-5 text-emerald-600" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900">{myPayments.length}</p>
        </Link>

        <Link to="/notifications" className="rounded-2xl bg-white p-5 border border-slate-200 hover:border-brand-300 transition">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 uppercase">Unread Alerts</span>
            <Bell className="w-5 h-5 text-amber-600" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900">{unreadCount}</p>
        </Link>

        <Link to="/certificates" className="rounded-2xl bg-white p-5 border border-slate-200 hover:border-brand-300 transition">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 uppercase">E-Certificates</span>
            <Award className="w-5 h-5 text-indigo-600" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900">{myCerts.length}</p>
        </Link>
      </div>

      {/* Added Events List (same details as Home page with full access) */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xl font-bold text-slate-900">Added Events</h2>
        <div className="flex gap-3 text-sm font-semibold">
          <Link to="/organizer/registrations" className="text-slate-600 hover:text-brand-600">
            View My Event Students
          </Link>
          <Link to="/events" className="text-brand-600 hover:text-brand-700">
            All Events &rarr;
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-72 rounded-2xl bg-slate-200 animate-pulse" />
          ))}
        </div>
      ) : events.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-slate-600 mb-3">No events have been added yet.</p>
          <Link
            to="/add-event"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-600 text-white text-sm font-semibold"
          >
            <PlusCircle className="w-4 h-4" />
            Add First Event
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {events.map((ev) => (
            <Link
              key={ev.id}
              to={`/events/${ev.id}`}
              className="group rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-xs hover:shadow-md transition flex flex-col"
            >
              <div className="relative h-44 bg-slate-100 overflow-hidden">
                {ev.poster_url ? (
                  <img
                    src={ev.poster_url}
                    alt={ev.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-indigo-100 to-slate-200 flex items-center justify-center text-indigo-500">
                    <Calendar className="w-12 h-12" />
                  </div>
                )}
                <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-white/90 text-xs font-bold text-slate-800 flex items-center gap-1">
                  <Tag className="w-3 h-3 text-brand-600" />
                  {ev.category}
                </span>
                {ev.status !== 'active' && (
                  <span
                    className={`absolute top-3 right-3 px-2.5 py-1 rounded-full text-xs font-bold uppercase ${
                      ev.status === 'cancelled'
                        ? 'bg-red-600 text-white'
                        : 'bg-amber-500 text-white'
                    }`}
                  >
                    {ev.status}
                  </span>
                )}
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between">
                <div>
                  <h3 className="font-bold text-slate-900 text-lg line-clamp-1 mb-1">{ev.name}</h3>
                  <p className="text-xs text-slate-500 mb-2 line-clamp-2">{ev.description}</p>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1 text-slate-600">
                    <Users className="w-3.5 h-3.5 text-slate-400" />
                    {ev.participation_mode === 'team' ? 'Team' : 'Individual'}
                  </span>
                  {ev.is_registration_ended ? (
                    <span className="font-bold text-red-600">Registration Ended</span>
                  ) : (
                    <span className="font-semibold text-emerald-600">Reg Ends: {ev.reg_end_date}</span>
                  )}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </Layout>
  );
}
