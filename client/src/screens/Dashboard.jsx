// src/screens/Dashboard.jsx
import { useState, useEffect, useCallback } from 'react';
import { v4 as uuidv4 } from 'uuid';
import api from '../api';

// npm install uuid  ← run this in client/
export default function Dashboard() {
  const [wallet, setWallet]     = useState(null);
  const [form, setForm]         = useState({ receiver_email: '', amount: '' });
  const [status, setStatus]     = useState(null); // { type: 'success'|'error'|'pending', msg }
  const [loading, setLoading]   = useState(false);
  const [ledger, setLedger]     = useState(null);

  const fetchWallet = useCallback(async () => {
    const { data } = await api.get('/wallet/me');
    setWallet(data);
  }, []);

  const fetchLedger = useCallback(async () => {
    const { data } = await api.get('/wallet/ledger-check');
    setLedger(data);
  }, []);

  useEffect(() => {
    fetchWallet();
    fetchLedger();
  }, []);

  const handle = e => setForm(f => ({ ...f, [e.target.name]: e.target.value }));

  const submit = async () => {
    if (!form.receiver_email || !form.amount) return;
    setLoading(true);
    setStatus(null);
    try {
      const { data } = await api.post('/transactions/transfer', {
        receiver_email: form.receiver_email,
        amount: parseFloat(form.amount),
        idempotency_key: uuidv4(), // fresh UUID every intentional transfer
      });
      setStatus({ type: 'pending', msg: `Payment initiated — ${data.transaction_id.slice(0, 8)}... pending bank confirmation` });
      setForm({ receiver_email: '', amount: '' });

      // Poll for settlement — check every 1s for up to 5s
      let attempts = 0;
      const poll = setInterval(async () => {
        attempts++;
        await fetchWallet();
        await fetchLedger();
        if (attempts >= 5) clearInterval(poll);
      }, 1000);

    } catch (err) {
      setStatus({ type: 'error', msg: err.response?.data?.error || 'Transfer failed' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>

      {/* Wallet Balance */}
      <div style={{
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: 16,
        padding: 32,
      }}>
        <p style={{ color: 'var(--muted)', fontSize: 13, marginBottom: 8 }}>Wallet Balance</p>
        <p style={{ fontSize: 48, fontWeight: 700, letterSpacing: -1 }}>
          ₹{wallet ? parseFloat(wallet.balance).toLocaleString('en-IN', { minimumFractionDigits: 2 }) : '—'}
        </p>
        <p style={{ color: 'var(--muted)', fontSize: 12, marginTop: 8 }}>
          {wallet?.currency} · {wallet?.status}
        </p>
      </div>

      {/* Ledger Health */}
      {ledger && (
        <div style={{
          background: ledger.balanced ? 'rgba(34,197,94,0.08)' : 'rgba(239,68,68,0.08)',
          border: `1px solid ${ledger.balanced ? 'rgba(34,197,94,0.3)' : 'rgba(239,68,68,0.3)'}`,
          borderRadius: 12,
          padding: '12px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 16 }}>{ledger.balanced ? '✓' : '⚠'}</span>
            <span style={{
              fontSize: 13,
              color: ledger.balanced ? 'var(--success)' : 'var(--danger)'
            }}>
              {ledger.message}
            </span>
          </div>
          <span style={{ fontSize: 12, color: 'var(--muted)' }}>
            {ledger.entry_count} ledger entries
          </span>
        </div>
      )}

      {/* Transfer Form */}
      <div style={{
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: 16,
        padding: 28,
      }}>
        <h2 style={{ fontSize: 16, fontWeight: 600, marginBottom: 20 }}>Send Money</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <input
            name="receiver_email"
            placeholder="Recipient email"
            value={form.receiver_email}
            onChange={handle}
          />
          <input
            name="amount"
            type="number"
            placeholder="Amount (₹)"
            value={form.amount}
            onChange={handle}
            min="1"
          />

          {status && (
            <div style={{
              padding: '10px 14px',
              borderRadius: 8,
              fontSize: 13,
              background: status.type === 'pending'
                ? 'rgba(245,158,11,0.1)'
                : status.type === 'error'
                ? 'rgba(239,68,68,0.1)'
                : 'rgba(34,197,94,0.1)',
              color: status.type === 'pending'
                ? 'var(--warning)'
                : status.type === 'error'
                ? 'var(--danger)'
                : 'var(--success)',
              border: `1px solid ${status.type === 'pending'
                ? 'rgba(245,158,11,0.3)'
                : status.type === 'error'
                ? 'rgba(239,68,68,0.3)'
                : 'rgba(34,197,94,0.3)'}`,
            }}>
              {status.msg}
            </div>
          )}

          <button
            onClick={submit}
            disabled={loading || !form.receiver_email || !form.amount}
            style={{
              background: 'var(--primary)',
              color: '#fff',
              padding: '11px 0',
              marginTop: 4,
              fontSize: 15,
            }}
          >
            {loading ? 'Initiating...' : 'Send Payment'}
          </button>
        </div>
      </div>
    </div>
  );
}