import { useCallback, useEffect, useState } from 'react';
import { AlertBanner } from '../components/AlertBanner.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { apiRequest } from '../lib/api.js';

export const WorkspacesPage = ({
  workspaces = [],
  onRefreshShell,
}) => {
  const [selectedWsId, setSelectedWsId] = useState('');
  const activeWsId = selectedWsId || workspaces[0]?.workspace?.id || '';
  const [members, setMembers] = useState([]);
  const [wsAccounts, setWsAccounts] = useState([]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [wsName, setWsName] = useState('');
  const [wsCategory, setWsCategory] = useState('merchant');
  const [wsDescription, setWsDescription] = useState('');

  const [memberEmail, setMemberEmail] = useState('');
  const [memberRole, setMemberRole] = useState('cashier');

  const [newAccName, setNewAccName] = useState('');

  const loadWorkspaceDetails = useCallback(async (targetWsId = activeWsId) => {
    if (!targetWsId) {
      setMembers([]);
      setWsAccounts([]);
      return;
    }

    try {
      const [mRes, aRes] = await Promise.all([
        apiRequest(`/workspaces/${targetWsId}/members`),
        apiRequest(`/workspaces/${targetWsId}/accounts`),
      ]);
      setMembers(mRes.members || []);
      setWsAccounts(aRes.accounts || []);
    } catch (err) {
      setError(err.message || 'Failed to load workspace details');
    }
  }, [activeWsId]);

  useEffect(() => {
    if (!activeWsId) {
      return undefined;
    }

    let active = true;
    Promise.all([
      apiRequest(`/workspaces/${activeWsId}/members`),
      apiRequest(`/workspaces/${activeWsId}/accounts`),
    ])
      .then(([mRes, aRes]) => {
        if (!active) return;
        setMembers(mRes.members || []);
        setWsAccounts(aRes.accounts || []);
      })
      .catch((err) => {
        if (active) {
          setError(err.message || 'Failed to load workspace details');
        }
      });

    return () => {
      active = false;
    };
  }, [activeWsId]);

  const handleCreateWorkspace = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      const data = await apiRequest('/workspaces', {
        method: 'POST',
        body: {
          name: wsName,
          category: wsCategory,
          description: wsDescription,
        },
      });
      setWsName('');
      setWsDescription('');
      setSelectedWsId(data.workspace.id);
      setSuccess(`Workspace "${data.workspace.name}" created with default ETB account.`);
      await onRefreshShell();
    } catch (err) {
      setError(err.message || 'Could not create workspace');
    }
  };

  const handleAddMember = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      await apiRequest(`/workspaces/${activeWsId}/members`, {
        method: 'POST',
        body: { email: memberEmail, role: memberRole },
      });
      setMemberEmail('');
      setSuccess('Member added to workspace.');
      await loadWorkspaceDetails();
    } catch (err) {
      setError(err.message || 'Could not add member');
    }
  };

  const handleRoleChange = async (membershipId, role) => {
    setError('');
    setSuccess('');
    try {
      await apiRequest(`/workspaces/${activeWsId}/members/${membershipId}`, {
        method: 'PATCH',
        body: { role },
      });
      setSuccess('Member role updated.');
      await loadWorkspaceDetails();
    } catch (err) {
      setError(err.message || 'Could not update role');
    }
  };

  const handleRemoveMember = async (membershipId) => {
    setError('');
    setSuccess('');
    try {
      await apiRequest(`/workspaces/${activeWsId}/members/${membershipId}`, {
        method: 'DELETE',
      });
      setSuccess('Member removed.');
      await loadWorkspaceDetails();
      await onRefreshShell();
    } catch (err) {
      setError(err.message || 'Could not remove member');
    }
  };

  const handleCreateAccount = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      await apiRequest(`/workspaces/${activeWsId}/accounts`, {
        method: 'POST',
        body: { name: newAccName, defaultCurrency: 'ETB' },
      });
      setNewAccName('');
      setSuccess('Business account added.');
      await loadWorkspaceDetails();
      await onRefreshShell();
    } catch (err) {
      setError(err.message || 'Could not create business account');
    }
  };

  const activeEntry = workspaces.find(
    (entry) => entry.workspace.id === activeWsId
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Workspaces & Team Management
        </h1>
        <p className="text-sm text-slate-500">
          Create merchant, Care Fund, or Iqub workspaces and assign role-based permissions.
        </p>
      </div>

      <AlertBanner message={error} onDismiss={() => setError('')} />
      <AlertBanner
        type="success"
        message={success}
        onDismiss={() => setSuccess('')}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Create Workspace */}
        <form
          onSubmit={handleCreateWorkspace}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-900">
            Create Business Workspace
          </h2>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Workspace Name
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={wsName}
              onChange={(e) => setWsName(e.target.value)}
              placeholder="Jimma Coffee Roasters"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Category
            </label>
            <select
              value={wsCategory}
              onChange={(e) => setWsCategory(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-500"
            >
              <option value="merchant">Merchant / Shop</option>
              <option value="organization">Organization</option>
              <option value="care_fund">Care Fund</option>
              <option value="iqub">Iqub Pot</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Description (optional)
            </label>
            <textarea
              rows={2}
              value={wsDescription}
              onChange={(e) => setWsDescription(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-500"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Create Workspace
          </button>
        </form>

        {/* Active Workspace Details */}
        <div className="space-y-6 lg:col-span-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-500">
                  Selected Workspace
                </label>
                <select
                  value={activeWsId}
                  onChange={(e) => setSelectedWsId(e.target.value)}
                  className="mt-1 rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900 outline-none focus:border-emerald-500"
                >
                  {workspaces.length === 0 && (
                    <option value="">No workspaces yet</option>
                  )}
                  {workspaces.map((entry) => (
                    <option key={entry.workspace.id} value={entry.workspace.id}>
                      {entry.workspace.name} ({entry.workspace.category})
                    </option>
                  ))}
                </select>
              </div>

              {activeEntry && (
                <div className="flex items-center gap-2">
                  <StatusBadge value={activeEntry.membership.role} />
                  <StatusBadge value={activeEntry.workspace.status} />
                </div>
              )}
            </div>

            {activeEntry && (
              <div className="mt-5 grid gap-6 md:grid-cols-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Business Collection Accounts
                  </h3>
                  <div className="mt-3 space-y-2">
                    {wsAccounts.map((acc) => (
                      <div
                        key={acc.id}
                        className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-slate-900">
                            {acc.name}
                          </p>
                          <p className="text-slate-500">
                            {acc.defaultCurrency}
                          </p>
                        </div>
                        <StatusBadge value={acc.status} />
                      </div>
                    ))}
                  </div>

                  <form
                    onSubmit={handleCreateAccount}
                    className="mt-3 flex gap-2"
                  >
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={newAccName}
                      onChange={(e) => setNewAccName(e.target.value)}
                      placeholder="New counter / till name"
                      className="flex-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs outline-none focus:border-emerald-500"
                    />
                    <button
                      type="submit"
                      className="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      Add Account
                    </button>
                  </form>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Members & Roles
                  </h3>
                  <div className="mt-3 space-y-2">
                    {members.map((member) => (
                      <div
                        key={member.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-900">
                            {member.user?.fullName || member.userId}
                          </p>
                          <p className="truncate text-slate-500">
                            {member.user?.email}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <select
                            value={member.role}
                            onChange={(e) =>
                              void handleRoleChange(member.id, e.target.value)
                            }
                            className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                          >
                            <option value="owner">owner</option>
                            <option value="admin">admin</option>
                            <option value="cashier">cashier</option>
                            <option value="viewer">viewer</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => void handleRemoveMember(member.id)}
                            className="rounded-lg border border-rose-200 px-2 py-1 text-rose-700 hover:bg-rose-50"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <form
                    onSubmit={handleAddMember}
                    className="mt-3 flex flex-wrap gap-2"
                  >
                    <input
                      type="email"
                      required
                      value={memberEmail}
                      onChange={(e) => setMemberEmail(e.target.value)}
                      placeholder="Registered user email"
                      className="min-w-[160px] flex-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs outline-none focus:border-emerald-500"
                    />
                    <select
                      value={memberRole}
                      onChange={(e) => setMemberRole(e.target.value)}
                      className="rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs"
                    >
                      <option value="cashier">cashier</option>
                      <option value="admin">admin</option>
                      <option value="viewer">viewer</option>
                      <option value="owner">owner</option>
                    </select>
                    <button
                      type="submit"
                      className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      Add
                    </button>
                  </form>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
