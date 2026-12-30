import { useEffect, useState } from 'react';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import Button from '../../../components/common/Button.jsx';
import FormField from '../../../components/forms/FormField.jsx';
import PageHeader from '../../../components/common/PageHeader.jsx';
import {
  changePasswordRequest,
  fetchCompanySettingsRequest,
  fetchProfileSettingsRequest,
  updateCompanySettingsRequest,
  updateProfileSettingsRequest,
} from '../services/settingsApi.js';

export default function SettingsPage() {
  const [company, setCompany] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);
  const [password, setPassword] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });

  useEffect(() => {
    Promise.all([fetchCompanySettingsRequest(), fetchProfileSettingsRequest()])
      .then(([companyData, profileData]) => {
        setCompany(companyData);
        setProfile(profileData);
      })
      .catch((caught) => setError(caught.response?.data?.message || 'Failed to load settings.'))
      .finally(() => setLoading(false));
  }, []);

  async function saveCompany(event) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      setCompany(await updateCompanySettingsRequest(company));
      setMessage('Company settings saved.');
    } catch (caught) {
      setError(caught.response?.data?.message || 'Failed to save company settings.');
    } finally {
      setSaving(false);
    }
  }

  async function saveProfile(event) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      setProfile(await updateProfileSettingsRequest(profile));
      setMessage('Profile saved.');
    } catch (caught) {
      setError(caught.response?.data?.message || 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  }

  async function savePassword(event) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    if (password.newPassword !== password.confirmPassword) {
      setError('New password and confirmation do not match.');
      setSaving(false);
      return;
    }
    try {
      await changePasswordRequest({ currentPassword: password.currentPassword, newPassword: password.newPassword });
      setPassword({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setMessage('Password changed. Please sign in again.');
    } catch (caught) {
      setError(caught.response?.data?.message || 'Failed to change password.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <div className="py-16 text-center">Loading settings...</div>;
  if (!company || !profile) return <AlertBanner variant="error" message={error || 'Settings unavailable.'} />;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Workspace Settings" subtitle="Manage company information, business preferences, and profile security." />
      {message && <AlertBanner variant="success" message={message} />}
      {error && <AlertBanner variant="error" message={error} />}

      <form onSubmit={saveCompany} className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-surface-container border border-outline rounded-md p-6">
        <h2 className="md:col-span-2 font-title text-title-lg">Company Information</h2>
        <FormField label="Company Name" htmlFor="company-name"><input id="company-name" value={company.name} onChange={(e) => setCompany({ ...company, name: e.target.value })} className="rounded border border-outline bg-surface px-3 py-2" /></FormField>
        <FormField label="Legal Name" htmlFor="legal-name"><input id="legal-name" value={company.legalName || ''} onChange={(e) => setCompany({ ...company, legalName: e.target.value || null })} className="rounded border border-outline bg-surface px-3 py-2" /></FormField>
        <FormField label="Tax ID" htmlFor="tax-id"><input id="tax-id" value={company.taxId || ''} onChange={(e) => setCompany({ ...company, taxId: e.target.value || null })} className="rounded border border-outline bg-surface px-3 py-2" /></FormField>
        <FormField label="Company Email" htmlFor="company-email"><input id="company-email" type="email" value={company.email || ''} onChange={(e) => setCompany({ ...company, email: e.target.value || null })} className="rounded border border-outline bg-surface px-3 py-2" /></FormField>
        <FormField label="Phone" htmlFor="company-phone"><input id="company-phone" value={company.phone || ''} onChange={(e) => setCompany({ ...company, phone: e.target.value || null })} className="rounded border border-outline bg-surface px-3 py-2" /></FormField>
        <FormField label="Address" htmlFor="company-address"><textarea id="company-address" value={company.address || ''} onChange={(e) => setCompany({ ...company, address: e.target.value || null })} className="rounded border border-outline bg-surface px-3 py-2 min-h-24" /></FormField>
        <h2 className="md:col-span-2 font-title text-title-lg">Business Preferences</h2>
        <FormField label="Currency" htmlFor="currency"><input id="currency" maxLength={3} value={company.currencyCode} onChange={(e) => setCompany({ ...company, currencyCode: e.target.value.toUpperCase() })} className="rounded border border-outline bg-surface px-3 py-2" /></FormField>
        <FormField label="Default Tax Rate (%)" htmlFor="tax-rate"><input id="tax-rate" type="number" min="0" max="100" step="0.01" value={company.defaultTaxRate} onChange={(e) => setCompany({ ...company, defaultTaxRate: Number(e.target.value) })} className="rounded border border-outline bg-surface px-3 py-2" /></FormField>
        <FormField label="Timezone" htmlFor="timezone"><input id="timezone" value={company.timezone} onChange={(e) => setCompany({ ...company, timezone: e.target.value })} className="rounded border border-outline bg-surface px-3 py-2" /></FormField>
        <FormField label="Fiscal Year Start Month" htmlFor="fiscal-month"><input id="fiscal-month" type="number" min="1" max="12" value={company.fiscalYearStartMonth} onChange={(e) => setCompany({ ...company, fiscalYearStartMonth: Number(e.target.value) })} className="rounded border border-outline bg-surface px-3 py-2" /></FormField>
        <div className="md:col-span-2 flex justify-end"><Button type="submit" loading={saving}>Save Company</Button></div>
      </form>

      <form onSubmit={saveProfile} className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-surface-container border border-outline rounded-md p-6">
        <h2 className="md:col-span-2 font-title text-title-lg">Profile</h2>
        <FormField label="Full Name" htmlFor="profile-name"><input id="profile-name" value={profile.fullName} onChange={(e) => setProfile({ ...profile, fullName: e.target.value })} className="rounded border border-outline bg-surface px-3 py-2" /></FormField>
        <FormField label="Phone" htmlFor="profile-phone"><input id="profile-phone" value={profile.phone || ''} onChange={(e) => setProfile({ ...profile, phone: e.target.value || null })} className="rounded border border-outline bg-surface px-3 py-2" /></FormField>
        <FormField label="Email" htmlFor="profile-email"><input id="profile-email" value={profile.email} disabled className="rounded border border-outline bg-surface-container-low px-3 py-2" /></FormField>
        <div className="md:col-span-2 flex justify-end"><Button type="submit" loading={saving}>Save Profile</Button></div>
      </form>

      <form onSubmit={savePassword} className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-surface-container border border-outline rounded-md p-6">
        <h2 className="md:col-span-3 font-title text-title-lg">Security</h2>
        <FormField label="Current Password" htmlFor="current-password"><input id="current-password" type="password" value={password.currentPassword} onChange={(e) => setPassword({ ...password, currentPassword: e.target.value })} className="rounded border border-outline bg-surface px-3 py-2" /></FormField>
        <FormField label="New Password" htmlFor="new-password"><input id="new-password" type="password" value={password.newPassword} onChange={(e) => setPassword({ ...password, newPassword: e.target.value })} className="rounded border border-outline bg-surface px-3 py-2" /></FormField>
        <FormField label="Confirm Password" htmlFor="confirm-password"><input id="confirm-password" type="password" value={password.confirmPassword} onChange={(e) => setPassword({ ...password, confirmPassword: e.target.value })} className="rounded border border-outline bg-surface px-3 py-2" /></FormField>
        <div className="md:col-span-3 flex justify-end"><Button type="submit" loading={saving}>Change Password</Button></div>
      </form>
    </div>
  );
}
