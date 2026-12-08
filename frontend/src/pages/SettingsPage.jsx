import React, { useState } from 'react';
import { Bell, Lock, Save } from 'lucide-react';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../api/client';

export default function SettingsPage() {
  const { user, setUser } = useAuth();
  const [notifyReminders, setNotifyReminders] = useState(
    user?.notify_reminders !== undefined ? Boolean(user.notify_reminders) : true
  );
  const [notifyUpdates, setNotifyUpdates] = useState(
    user?.notify_updates !== undefined ? Boolean(user.notify_updates) : true
  );
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSave = async (e) => {
    e.preventDefault();
    setMessage('');
    setError('');
    setSaving(true);
    try {
      const payload = {
        notify_reminders: notifyReminders,
        notify_updates: notifyUpdates,
      };
      if (newPassword) {
        payload.current_password = currentPassword;
        payload.new_password = newPassword;
      }
      const res = await apiRequest('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      setUser(res.user);
      setCurrentPassword('');
      setNewPassword('');
      setMessage('Settings updated successfully.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Layout title="Settings">
      <div className="max-w-2xl mx-auto bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
        <h1 className="text-2xl font-bold text-slate-900 mb-6">Settings</h1>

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

        <form onSubmit={handleSave} className="space-y-6">
          <div className="space-y-3 pb-6 border-b border-slate-200">
            <h2 className="font-bold text-slate-900 flex items-center gap-2 text-sm">
              <Bell className="w-4 h-4 text-brand-600" />
              Notification Preferences
            </h2>
            <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-slate-800">Event Reminders (2 Days &amp; 1 Day Before)</p>
                <p className="text-xs text-slate-500">Get automatic countdown alerts for registered events</p>
              </div>
              <input
                type="checkbox"
                checked={notifyReminders}
                onChange={(e) => setNotifyReminders(e.target.checked)}
                className="w-4 h-4 accent-brand-600"
              />
            </label>

            <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-slate-800">Event Status &amp; Certificate Alerts</p>
                <p className="text-xs text-slate-500">Alerts for postponed, cancelled, and e-certificate uploads</p>
              </div>
              <input
                type="checkbox"
                checked={notifyUpdates}
                onChange={(e) => setNotifyUpdates(e.target.checked)}
                className="w-4 h-4 accent-brand-600"
              />
            </label>
          </div>

          <div className="space-y-3">
            <h2 className="font-bold text-slate-900 flex items-center gap-2 text-sm">
              <Lock className="w-4 h-4 text-brand-600" />
              Change Password (optional)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <input
                type="password"
                placeholder="Current password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="password"
                placeholder="New password (min 6 chars)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm shadow transition"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </form>
      </div>
    </Layout>
  );
}
