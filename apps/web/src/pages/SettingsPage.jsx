import { useState } from 'react';
import { AlertBanner } from '../components/AlertBanner.jsx';
import { useAuth } from '../context/useAuth.js';
import { apiRequest } from '../lib/api.js';

export const SettingsPage = () => {
  const { user, refreshUser, logoutAll } = useAuth();
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      await apiRequest('/users/me', {
        method: 'PATCH',
        body: {
          fullName,
          phone: phone.trim() ? phone.trim() : null,
        },
      });
      await refreshUser();
      setSuccess('Profile updated.');
    } catch (err) {
      setError(err.message || 'Could not update profile');
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      await apiRequest('/auth/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword },
      });
      setCurrentPassword('');
      setNewPassword('');
      setSuccess('Password changed and active refresh sessions revoked.');
    } catch (err) {
      setError(err.message || 'Could not change password');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Profile & Security Settings
        </h1>
        <p className="text-sm text-slate-500">
          Manage your profile details, password, and active authentication sessions.
        </p>
      </div>

      <AlertBanner message={error} onDismiss={() => setError('')} />
      <AlertBanner
        type="success"
        message={success}
        onDismiss={() => setSuccess('')}
      />

      <div className="grid gap-6 md:grid-cols-2">
        <form
          onSubmit={handleProfileSave}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
        >
          <h2 className="text-base font-semibold text-slate-900">
            Account Profile
          </h2>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Full Name
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Phone (optional)
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+251911223344"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Save Profile
          </button>
        </form>

        <div className="space-y-6">
          <form
            onSubmit={handlePasswordChange}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <h2 className="text-base font-semibold text-slate-900">
              Change Password
            </h2>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Current Password
              </label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                New Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Update Password
            </button>
          </form>

          <div className="rounded-2xl border border-rose-200 bg-white p-5 shadow-xs">
            <h2 className="text-base font-semibold text-slate-900">
              Session Revocation
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Revoke all refresh tokens across every device signed into this account.
            </p>
            <button
              type="button"
              onClick={() => void logoutAll()}
              className="mt-3 rounded-xl border border-rose-300 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
            >
              Sign Out All Sessions
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
