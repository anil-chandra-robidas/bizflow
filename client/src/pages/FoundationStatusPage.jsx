import { useEffect, useState } from 'react';
import { CheckCircle2, Database, Server, AlertTriangle } from 'lucide-react';
import apiClient from '../services/apiClient.js';

export default function FoundationStatusPage() {
  const [health, setHealth] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    apiClient
      .get('/health')
      .then((res) => {
        if (active) {
          setHealth(res.data?.data || null);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err.response?.data?.message || err.message || 'Unable to reach backend API');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const dbConnected = Boolean(health?.database?.connected);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-headline text-headline-lg text-on-surface">
          BizFlow ERP — Foundation Ready
        </h1>
        <p className="font-body text-body-md text-on-surface-variant mt-1">
          React + Vite + Tailwind CSS + Redux Toolkit + Express.js + PostgreSQL (native pg pool).
          Business modules and database tables await schema review.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-surface-container border border-outline rounded-md p-5 shadow-sm flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-sm text-on-surface-variant uppercase">Frontend</span>
            <CheckCircle2 className="w-5 h-5 text-success" />
          </div>
          <div className="font-title text-title-lg text-on-surface">React + Vite</div>
          <p className="font-body text-body-md text-on-surface-variant">
            Stitch tokens, Router, and Redux Toolkit initialized.
          </p>
        </div>

        <div className="bg-surface-container border border-outline rounded-md p-5 shadow-sm flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-sm text-on-surface-variant uppercase">Backend API</span>
            {loading ? (
              <Server className="w-5 h-5 text-on-surface-variant" />
            ) : health ? (
              <CheckCircle2 className="w-5 h-5 text-success" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-danger" />
            )}
          </div>
          <div className="font-title text-title-lg text-on-surface">
            {loading ? 'Checking...' : health ? 'Connected' : 'Unreachable'}
          </div>
          <p className="font-body text-body-md text-on-surface-variant">
            {error || (health ? `Environment: ${health.environment}` : 'Express /api/health probe')}
          </p>
        </div>

        <div className="bg-surface-container border border-outline rounded-md p-5 shadow-sm flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-sm text-on-surface-variant uppercase">PostgreSQL (pg)</span>
            <Database className={`w-5 h-5 ${dbConnected ? 'text-success' : 'text-warning'}`} />
          </div>
          <div className="font-title text-title-lg text-on-surface">
            {loading ? 'Checking...' : dbConnected ? 'Connected' : 'Not Configured'}
          </div>
          <p className="font-body text-body-md text-on-surface-variant">
            {health?.database?.error || (dbConnected ? 'Pool verified via SELECT NOW()' : 'Configure server/.env to connect')}
          </p>
        </div>
      </div>
    </div>
  );
}
