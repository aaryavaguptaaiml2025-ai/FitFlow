import { Link } from 'react-router-dom';
import { ArrowLeft, Shield } from 'lucide-react';
import { FitFlowLogo } from '../../components/brand/FitFlowLogo';

export type LegalDocType = 'privacy' | 'terms' | 'refund';

interface LegalPageProps {
  doc: LegalDocType;
}

const OPERATOR_NAME = 'Aaryava Gupta';
const CONTACT_EMAIL = 'aaryavagupta@gmail.com';
const CONTACT_PHONE = '+91 7991836860';
const EFFECTIVE_DATE = '19 Dec 2026';

const DOC_META: Record<LegalDocType, { title: string; subtitle: string }> = {
  privacy: {
    title: 'Privacy Policy',
    subtitle: 'How fitflow handles gym owner and member data.',
  },
  terms: {
    title: 'Terms & Conditions',
    subtitle: 'Rules and responsibilities for using the fitflow platform.',
  },
  refund: {
    title: 'Refund & Cancellation Policy',
    subtitle: 'How subscription cancellations and gym membership refunds work.',
  },
};

export function LegalPage({ doc }: LegalPageProps) {
  const meta = DOC_META[doc];

  return (
    <div className="min-h-dvh bg-[#F4F7F2] px-4 py-8 sm:py-12 pb-safe">
      <div className="mx-auto w-full max-w-3xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[#68756B] transition hover:text-[#17251D]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to fitflow.
          </Link>
          <FitFlowLogo variant="wordmark" size="sm" />
        </div>

        <article className="card p-6 sm:p-8">
          <div className="mb-6 border-b border-[#E5EBE3] pb-5">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F4F7F2] px-3 py-1 text-xs font-semibold text-[#17251D] ring-1 ring-[#E5EBE3]">
              <Shield className="h-3.5 w-3.5 text-[#65A30D]" aria-hidden="true" />
              Legal Notice
            </div>
            <h1 className="mt-3 font-display text-2xl font-extrabold text-[#17251D] sm:text-3xl">
              {meta.title}
            </h1>
            <p className="mt-1.5 text-sm text-[#68756B]">{meta.subtitle}</p>
            <p className="mt-2 text-xs leading-relaxed text-[#68756B]">
              Operator: <strong>{OPERATOR_NAME}</strong> &middot; Address:{' '}
              <strong>[TODO: Registered Business Address]</strong> &middot; Email:{' '}
              <a
                href={`mailto:${CONTACT_EMAIL}`}
                className="font-semibold text-[#17251D] underline underline-offset-2"
              >
                {CONTACT_EMAIL}
              </a>{' '}
              &middot; Phone:{' '}
              <a
                href="tel:+917991836860"
                className="font-semibold text-[#17251D] underline underline-offset-2"
              >
                {CONTACT_PHONE}
              </a>{' '}
              &middot; Effective Date: <strong>{EFFECTIVE_DATE}</strong>
            </p>
          </div>

          {doc === 'privacy' && (
            <div className="space-y-5 text-sm leading-relaxed text-[#17251D]">
              <section>
                <h2 className="font-display text-base font-bold">1. Data We Collect</h2>
                <p className="mt-1.5 text-[#46544B]">
                  We collect only the information necessary to operate gym memberships, fee
                  verification, and Smart QR entry: gym owner email and business profile; member
                  name, mobile number, optional email, optional profile photo, membership plan
                  dates, payment reference (UTR) details, optional payment screenshots, and QR
                  check-in timestamps.
                </p>
              </section>
              <section>
                <h2 className="font-display text-base font-bold">
                  2. Essential Session &amp; Storage Notice
                </h2>
                <p className="mt-1.5 text-[#46544B]">
                  fitflow uses essential browser storage strictly for authentication sessions
                  (Supabase Auth tokens for gym owners and short-lived HMAC-signed session tokens
                  for members) and reception terminal pairing credentials. No third-party
                  advertising cookies are set by fitflow.
                </p>
              </section>
              <section>
                <h2 className="font-display text-base font-bold">3. Tenant Isolation &amp; Security</h2>
                <p className="mt-1.5 text-[#46544B]">
                  Each gym&apos;s data is isolated by a strict gym identifier (<code>gym_id</code>).
                  Dynamic entry QR codes contain opaque, single-use tokens that expire quickly and
                  carry no personal information.
                </p>
              </section>
              <section>
                <h2 className="font-display text-base font-bold">4. Data Retention &amp; Deletion</h2>
                <p className="mt-1.5 text-[#46544B]">
                  Gym owners can permanently delete their gym account and associated media from
                  Settings. Members can request deletion or delete their profile from their Member
                  Access Pass (financial ledger rows required for accounting may be anonymized
                  rather than erased). For privacy requests, contact{' '}
                  <a
                    href={`mailto:${CONTACT_EMAIL}`}
                    className="font-semibold text-[#17251D] underline underline-offset-2"
                  >
                    {CONTACT_EMAIL}
                  </a>{' '}
                  or call {CONTACT_PHONE}.
                </p>
              </section>
              <section>
                <h2 className="font-display text-base font-bold">5. Grievance Officer</h2>
                <p className="mt-1.5 text-[#46544B]">
                  {OPERATOR_NAME} &middot; Email:{' '}
                  <a
                    href={`mailto:${CONTACT_EMAIL}`}
                    className="font-semibold text-[#17251D] underline underline-offset-2"
                  >
                    {CONTACT_EMAIL}
                  </a>{' '}
                  &middot; Phone: {CONTACT_PHONE}
                </p>
              </section>
            </div>
          )}

          {doc === 'terms' && (
            <div className="space-y-5 text-sm leading-relaxed text-[#17251D]">
              <section>
                <h2 className="font-display text-base font-bold">1. Service Scope</h2>
                <p className="mt-1.5 text-[#46544B]">
                  fitflow provides software tools for gym owners to manage memberships, track manual
                  UPI payment proofs, and verify member entry via Smart QR passes. fitflow is not a
                  bank, payment processor, or escrow service — UPI payments flow directly between
                  members and the gym owner.
                </p>
              </section>
              <section>
                <h2 className="font-display text-base font-bold">2. Account Responsibilities</h2>
                <p className="mt-1.5 text-[#46544B]">
                  Gym owners are responsible for safeguarding their login credentials, verifying
                  incoming UPI payments before approving memberships, and obtaining member consent
                  when collecting personal data.
                </p>
              </section>
              <section>
                <h2 className="font-display text-base font-bold">3. Acceptable Use</h2>
                <p className="mt-1.5 text-[#46544B]">
                  Users may not attempt to bypass authentication, access another gym&apos;s records,
                  abuse rate limits, or upload unlawful content.
                </p>
              </section>
              <section>
                <h2 className="font-display text-base font-bold">
                  4. Fees &amp; Contact
                </h2>
                <p className="mt-1.5 text-[#46544B]">
                  Platform fees are non-refundable once activated. For cancellation discussions or
                  account questions, contact {OPERATOR_NAME} at{' '}
                  <a
                    href={`mailto:${CONTACT_EMAIL}`}
                    className="font-semibold text-[#17251D] underline underline-offset-2"
                  >
                    {CONTACT_EMAIL}
                  </a>{' '}
                  or {CONTACT_PHONE}.{' '}
                  <span className="text-[#68756B]">
                    [TODO: Confirm governing law, jurisdiction, and limitation-of-liability terms
                    with legal counsel when ready.]
                  </span>
                </p>
              </section>
            </div>
          )}

          {doc === 'refund' && (
            <div className="space-y-5 text-sm leading-relaxed text-[#17251D]">
              <section>
                <h2 className="font-display text-base font-bold">
                  1. Gym Member Fee Refunds (Between Member &amp; Gym)
                </h2>
                <p className="mt-1.5 text-[#46544B]">
                  All gym membership fees are paid directly to the gym via UPI. Because fitflow does
                  not collect or hold member fees, any refund, transfer, or cancellation request for
                  a gym membership must be settled directly with the gym owner.
                </p>
              </section>
              <section>
                <h2 className="font-display text-base font-bold">
                  2. fitflow SaaS Fees &amp; Cancellations
                </h2>
                <p className="mt-1.5 text-[#46544B]">
                  All fitflow platform fees are <strong>non-refundable</strong>. If you need to
                  cancel your subscription or discuss a special case, please reach out directly to{' '}
                  {OPERATOR_NAME} to discuss cancellation terms.
                </p>
              </section>
              <section>
                <h2 className="font-display text-base font-bold">3. How to Request Help</h2>
                <p className="mt-1.5 text-[#46544B]">
                  Email{' '}
                  <a
                    href={`mailto:${CONTACT_EMAIL}`}
                    className="font-semibold text-[#17251D] underline underline-offset-2"
                  >
                    {CONTACT_EMAIL}
                  </a>{' '}
                  or call {CONTACT_PHONE} with your registered gym name and email address.
                </p>
              </section>
            </div>
          )}

          <div className="mt-8 flex flex-wrap gap-4 border-t border-[#E5EBE3] pt-4 text-xs font-semibold text-[#68756B]">
            <Link to="/privacy" className="hover:text-[#17251D] underline-offset-4 hover:underline">
              Privacy Policy
            </Link>
            <Link to="/terms" className="hover:text-[#17251D] underline-offset-4 hover:underline">
              Terms &amp; Conditions
            </Link>
            <Link to="/refund" className="hover:text-[#17251D] underline-offset-4 hover:underline">
              Refund Policy
            </Link>
          </div>
        </article>
      </div>
    </div>
  );
}
