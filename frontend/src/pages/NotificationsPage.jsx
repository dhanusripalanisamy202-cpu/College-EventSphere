import React, { useCallback, useEffect, useState } from 'react';
import { Award, Bell, CalendarClock, CheckCheck, CreditCard, XCircle } from 'lucide-react';
import Layout from '../components/Layout';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function NotificationsPage() {
  const { refreshUnread } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const data = await apiRequest('/api/notifications');
      setNotifications(data.notifications || []);
      await refreshUnread();
    } finally {
      setLoading(false);
    }
  }, [refreshUnread]);

  useEffect(() => {
    load();
  }, [load]);

  const markRead = async (id) => {
    await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' });
    await load();
  };

  const markAllRead = async () => {
    await apiRequest('/api/notifications/read-all', { method: 'POST' });
    await load();
  };

  const iconForType = (type) => {
    switch (type) {
      case 'postponed':
        return <CalendarClock className="w-5 h-5 text-amber-600" />;
      case 'cancelled':
        return <XCircle className="w-5 h-5 text-red-600" />;
      case 'reminder_2d':
      case 'reminder_1d':
        return <Bell className="w-5 h-5 text-brand-600" />;
      case 'certificate':
        return <Award className="w-5 h-5 text-emerald-600" />;
      case 'payment':
        return <CreditCard className="w-5 h-5 text-indigo-600" />;
      default:
        return <Bell className="w-5 h-5 text-slate-600" />;
    }
  };

  const badgeForType = (type) => {
    const labels = {
      postponed: 'Postponed',
      cancelled: 'Cancelled',
      reminder_2d: '2-Day Reminder',
      reminder_1d: '1-Day Reminder',
      certificate: 'E-Certificate Uploaded',
      payment: 'Payment Update',
      general: 'Notice',
    };
    return labels[type] || 'Update';
  };

  return (
    <Layout title="Notifications">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Notifications</h1>
            <p className="text-sm text-slate-500">
              Updates for registered events: postponed, 2-day &amp; 1-day reminders, e-certificates, and cancellations.
            </p>
          </div>
          {notifications.some((n) => !n.is_read) && (
            <button
              onClick={markAllRead}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
            >
              <CheckCheck className="w-4 h-4 text-brand-600" />
              Mark All Read
            </button>
          )}
        </div>

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-20 rounded-2xl bg-slate-200 animate-pulse" />
            ))}
          </div>
        ) : notifications.length === 0 ? (
          <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center">
            <Bell className="w-10 h-10 text-slate-400 mx-auto mb-3" />
            <h3 className="font-semibold text-slate-800">No notifications yet</h3>
            <p className="text-sm text-slate-500 mt-1">
              Register for events to receive reminders (2 days and 1 day before), status alerts, and e-certificate notices.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {notifications.map((n) => (
              <div
                key={n.id}
                onClick={() => !n.is_read && markRead(n.id)}
                className={`p-4 rounded-2xl border transition cursor-pointer flex items-start gap-4 ${
                  n.is_read
                    ? 'bg-white border-slate-200'
                    : 'bg-brand-50/50 border-brand-300 shadow-xs'
                }`}
              >
                <div className="p-2.5 rounded-xl bg-white border border-slate-200 shrink-0">
                  {iconForType(n.type)}
                </div>
                <div className="flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-bold uppercase tracking-wide text-brand-700">
                      {badgeForType(n.type)}
                    </span>
                    <span className="text-xs text-slate-400">
                      {new Date(n.created_at).toLocaleString()}
                    </span>
                  </div>
                  <h3 className="font-bold text-slate-900 text-sm">{n.title}</h3>
                  <p className="text-sm text-slate-600 mt-0.5">{n.message}</p>
                </div>
                {!n.is_read && (
                  <span className="w-2.5 h-2.5 rounded-full bg-brand-600 mt-2 shrink-0" />
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
}
