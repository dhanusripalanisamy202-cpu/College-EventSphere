import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Calendar, PlusCircle, Tag, Users } from 'lucide-react';
import Layout from '../components/Layout';
import { apiRequest } from '../api/client';

const CATEGORIES = [
  { id: 'All', label: 'All Events' },
  { id: 'Technology', label: 'Technology' },
  { id: 'Education', label: 'Education' },
  { id: 'Sports', label: 'Sports' },
  { id: 'Business', label: 'Business' },
  { id: 'ECA', label: 'ECA (Extra Curricular Activities)' },
];

export default function EventsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [category, setCategory] = useState(searchParams.get('category') || 'All');
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = searchParams.get('search') || '';
    setSearch(q);
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (category && category !== 'All') params.set('category', category);
        if (search.trim()) params.set('search', search.trim());
        const data = await apiRequest(`/api/events?${params.toString()}`);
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
  }, [category, search]);

  const handleCategoryChange = (cat) => {
    setCategory(cat);
    const next = new URLSearchParams(searchParams);
    if (cat === 'All') next.delete('category');
    else next.set('category', cat);
    setSearchParams(next);
  };

  return (
    <Layout title="Events" onSearchSubmit={(val) => setSearch(val)}>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Browse Events</h1>
          <p className="text-sm text-slate-500">
            Choose a category below to filter and discover events
          </p>
        </div>

        <Link
          to="/add-event"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold shadow-sm transition self-start"
        >
          <PlusCircle className="w-4 h-4" />
          Add Event
        </Link>
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap gap-2 mb-6">
        {CATEGORIES.map((cat) => {
          const active = category === cat.id;
          return (
            <button
              key={cat.id}
              onClick={() => handleCategoryChange(cat.id)}
              className={`px-4 py-2 rounded-full text-sm font-semibold border transition ${
                active
                  ? 'bg-brand-600 text-white border-brand-600 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-brand-400 hover:text-brand-700'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {search && (
        <div className="mb-4 flex items-center justify-between bg-indigo-50 border border-indigo-200 rounded-xl px-4 py-2 text-sm text-indigo-900">
          <span>
            Showing results for: <strong>&ldquo;{search}&rdquo;</strong>
          </span>
          <button
            onClick={() => {
              setSearch('');
              setSearchParams(category !== 'All' ? { category } : {});
            }}
            className="text-xs font-bold text-brand-700 hover:underline"
          >
            Clear Search
          </button>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-72 rounded-2xl bg-slate-200 animate-pulse" />
          ))}
        </div>
      ) : events.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Calendar className="w-10 h-10 text-slate-400 mx-auto mb-3" />
          <h3 className="font-semibold text-slate-800 text-lg">No matching events</h3>
          <p className="text-sm text-slate-500 mt-1">
            Try switching categories or add a new event in {category === 'All' ? 'any category' : category}.
          </p>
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
                  <p className="text-xs text-slate-500 mb-2">Organizer: {ev.organizer_name}</p>
                  <p className="text-sm text-slate-600 line-clamp-2 mb-3">{ev.description}</p>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1 text-slate-600">
                    <Users className="w-3.5 h-3.5 text-slate-400" />
                    {ev.participation_mode === 'team' ? 'Team Event' : 'Individual'}
                  </span>
                  {ev.is_registration_ended ? (
                    <span className="font-bold text-red-600">Registration Ended</span>
                  ) : (
                    <span className="font-semibold text-emerald-600">
                      Ends {ev.reg_end_date}
                    </span>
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
