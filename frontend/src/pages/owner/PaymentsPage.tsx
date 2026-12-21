import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CreditCard, ExternalLink, Copy, AlertCircle } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { formatCurrency, formatDateTime } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { StatusBadge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { Modal } from '../../components/ui/Modal';
import { PageTransition, TableSkeleton } from '../../components/ui/Motion';
import type { PaymentRecord } from '../../types';

export function PaymentsPage() {
  const { settings } = useAuth();
  const { notify } = useToast();
  const currency = settings?.currency || 'INR';

  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [previewImg, setPreviewImg] = useState<string | null>(null);

  const load = async (st = statusFilter) => {
    setLoading(true);
    setError('');
    try {
      const qs = st && st !== 'all' ? `?status=${st}` : '';
      const res = await apiRequest<{ payments: PaymentRecord[] }>(`/api/payments${qs}`);
      setPayments(res.payments);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load payments.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(statusFilter);
  }, [statusFilter]);

  return (
    <PageTransition className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#17251D]">Payments</h1>
          <p className="mt-0.5 text-sm text-[#68756B]">Complete transaction and verification history</p>
        </div>
        <Link to="/pending-verification" className="btn-primary">
          Open Verification Queue
        </Link>
      </div>

      <div className="card flex flex-wrap gap-1.5 p-3">
        {[
          { value: 'all', label: 'All' },
          { value: 'paid', label: 'Paid' },
          { value: 'pending_verification', label: 'Pending Verification' },
          { value: 'pending', label: 'Pending' },
          { value: 'rejected', label: 'Rejected' },
        ].map((tab) => (
          <button
            key={tab.value}
            type="button"
            onClick={() => setStatusFilter(tab.value)}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
              statusFilter === tab.value
                ? 'bg-[#17251D] text-white'
                : 'bg-[#F4F7F2] text-[#68756B] hover:text-[#17251D]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-[#DC2626]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <TableSkeleton rows={6} />
      ) : payments.length === 0 ? (
        <EmptyState
          icon={CreditCard}
          title="No payments found"
          description="Payment transactions will appear here as members register and submit UPI references."
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F4F7F2] text-[11px] font-bold uppercase tracking-wider text-[#68756B]">
                <tr>
                  <th className="px-4 py-3.5">Date</th>
                  <th className="px-4 py-3.5">Member</th>
                  <th className="px-4 py-3.5">Plan</th>
                  <th className="px-4 py-3.5">Amount</th>
                  <th className="px-4 py-3.5">Method</th>
                  <th className="px-4 py-3.5">UTR / Ref</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EBE3]">
                {payments.map((p) => (
                  <tr key={p.id} className="transition hover:bg-[#F4F7F2]/60">
                    <td className="px-4 py-3.5 text-xs text-[#68756B]">
                      {formatDateTime(p.verified_at || p.submitted_at || p.created_at)}
                    </td>
                    <td className="px-4 py-3.5">
                      {p.members ? (
                        <Link
                          to={`/members/${p.members.id}`}
                          className="font-semibold text-[#17251D] hover:underline"
                        >
                          {p.members.full_name}
                        </Link>
                      ) : (
                        '—'
                      )}
                      <p className="font-mono text-xs text-[#68756B]">{p.members?.member_code}</p>
                    </td>
                    <td className="px-4 py-3.5 text-[#17251D]">{p.membership_plans?.name || '—'}</td>
                    <td className="px-4 py-3.5 font-semibold text-[#17251D] tabular-nums">
                      {formatCurrency(p.amount, currency)}
                    </td>
                    <td className="px-4 py-3.5 text-xs uppercase text-[#68756B]">
                      {p.payment_method.replace('_', ' ')}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="font-mono text-xs text-[#17251D]">{p.utr_number || '—'}</span>
                      {p.rejection_reason && (
                        <p className="mt-0.5 text-xs text-[#DC2626]">{p.rejection_reason}</p>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2.5">
                        {p.screenshot_url && (
                          <button
                            type="button"
                            onClick={() => setPreviewImg(p.screenshot_url!)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#17251D] underline decoration-[#A6D957] decoration-2 underline-offset-4"
                          >
                            <ExternalLink className="h-3.5 w-3.5" /> Proof
                          </button>
                        )}
                        {p.submission_token && (p.status === 'pending' || p.status === 'rejected') && (
                          <button
                            type="button"
                            onClick={() => {
                              const link = `${window.location.origin}/pay/${p.submission_token}`;
                              void navigator.clipboard.writeText(link);
                              notify('Payment link copied to clipboard.');
                            }}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#68756B] hover:text-[#17251D]"
                          >
                            <Copy className="h-3.5 w-3.5" /> Link
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={Boolean(previewImg)}
        onClose={() => setPreviewImg(null)}
        title="Payment Screenshot"
        maxWidthClass="max-w-xl"
      >
        {previewImg && (
          <img
            src={previewImg}
            alt="Payment proof"
            className="mx-auto max-h-[70vh] rounded-xl object-contain"
          />
        )}
      </Modal>
    </PageTransition>
  );
}
