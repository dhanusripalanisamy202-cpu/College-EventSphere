import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Calendar, Lock, PlusCircle, Sparkles, Tag, Users } from 'lucide-react';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../api/client';

export default function HomePage() {
  const { isAuthenticated } = useAuth();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const endpoint = isAuthenticated ? '/api/events' : '/api/events/public';
        const data = await apiRequest(endpoint);
        if (active) setEvents(data.events || []);
      } catch {
        if (active) setEvents([]);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  const handleEventClick = (id) => {
    if (!isAuthenticated) {
      navigate('/register', {
        state: { message: 'Without registration you cannot access events. Please register or login.' },
      });
      return;
    }
    navigate(`/events/${id}`);
  };

  return (
    <Layout title="Home">
      {/* Hero Banner */}
      <section className="rounded-2xl bg-gradient-to-br from-brand-700 via-brand-600 to-indigo-500 text-white p-6 sm:p-10 shadow-lg mb-8">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-xs font-semibold mb-4">
            <Sparkles className="w-3.5 h-3.5" />
            Campus &amp; Inter-College Event Portal
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight mb-3">
            Discover, Host &amp; Celebrate Campus Events
          </h1>
          <p className="text-indigo-100 text-sm sm:text-base mb-6">
            Explore Technology, Education, Sports, Business, and Extra Curricular Activities.
            {!isAuthenticated && ' Register or login to unlock event details, registration, payments, and e-certificates.'}
          </p>

          <div className="flex flex-wrap gap-3">
            {!isAuthenticated ? (
              <>
                <Link
                  to="/register"
                  className="px-5 py-2.5 rounded-xl bg-white text-brand-700 font-bold text-sm hover:bg-indigo-50 shadow transition"
                >
                  Register Now
                </Link>
                <Link
                  to="/login"
                  className="px-5 py-2.5 rounded-xl bg-brand-900/40 border border-white/30 text-white font-semibold text-sm hover:bg-brand-900/60 transition"
                >
                  Login to Account
                </Link>
              </>
            ) : (
              <>
                <Link
                  to="/events"
                  className="px-5 py-2.5 rounded-xl bg-white text-brand-700 font-bold text-sm hover:bg-indigo-50 shadow transition"
                >
                  Browse All Events
                </Link>
                <Link
                  to="/add-event"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-900/40 border border-white/30 text-white font-semibold text-sm hover:bg-brand-900/60 transition"
                >
                  <PlusCircle className="w-4 h-4" />
                  Add Event
                </Link>
              </>
            )}
          </div>
        </div>
      </section>

      {!isAuthenticated && (
        <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4 flex items-center gap-3 text-amber-900">
          <Lock className="w-5 h-5 shrink-0 text-amber-600" />
          <p className="text-sm font-medium">
            Registration Required: Without registering and logging in, you cannot access event details, registration, payments, notifications, or e-certificates.
          </p>
        </div>
      )}

      {/* Added Events Section */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xl font-bold text-slate-900">Added Events</h2>
        {isAuthenticated && (
          <Link to="/events" className="text-sm font-semibold text-brand-600 hover:text-brand-700">
            Filter by Category &rarr;
          </Link>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-72 rounded-2xl bg-slate-200 animate-pulse" />
          ))}
        </div>
      ) : events.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Calendar className="w-10 h-10 text-slate-400 mx-auto mb-3" />
          <h3 className="font-semibold text-slate-800 text-lg">No events added yet</h3>
          <p className="text-slate-500 text-sm mt-1">
            {isAuthenticated
              ? 'Click "Add Event" at the top left to post the first event!'
              : 'Register and login to add or participate in events.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {events.map((ev) => (
            <div
              key={ev.id}
              onClick={() => handleEventClick(ev.id)}
              className="group cursor-pointer rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-xs hover:shadow-md transition flex flex-col"
            >
              <div className="relative h-44 bg-slate-100 overflow-hidden">
                {ev.poster_url ? (
                  <img
                    src={ev.poster_url}
                    alt={ev.name}
                    className={`w-full h-full object-cover group-hover:scale-105 transition duration-300 ${
                      !isAuthenticated ? 'blur-[2px] brightness-90' : ''
                    }`}
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-indigo-100 to-slate-200 flex items-center justify-center text-indigo-500">
                    <Calendar className="w-12 h-12" />
                  </div>
                )}

                <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-white/90 text-xs font-bold text-slate-800 shadow-xs flex items-center gap-1">
                  <Tag className="w-3 h-3 text-brand-600" />
                  {ev.category}
                </span>

                {!isAuthenticated && (
                  <div className="absolute inset-0 bg-slate-900/35 flex items-center justify-center">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white text-slate-900 text-xs font-bold shadow">
                      <Lock className="w-3.5 h-3.5 text-brand-600" />
                      Register to Access
                    </span>
                  </div>
                )}
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <h3 className="font-bold text-slate-900 text-lg line-clamp-1">{ev.name}</h3>
                    {ev.is_registration_ended && (
                      <span className="text-xs font-bold text-red-600 shrink-0">
                        Registration Ended
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mb-3">By {ev.organizer_name}</p>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-slate-400" />
                    {ev.participation_mode === 'team' ? 'Team Event' : 'Individual'}
                  </span>
                  <span>Event: {ev.event_date}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </Layout>
  );
}
