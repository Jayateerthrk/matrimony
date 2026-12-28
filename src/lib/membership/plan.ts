export const MEMBERSHIP_PLAN = {
  amountPaise: 10000,
  durationMonths: 12,
  currency: 'INR',
} as const;

export function formatMembershipPrice() {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: MEMBERSHIP_PLAN.currency,
    maximumFractionDigits: 0,
  }).format(MEMBERSHIP_PLAN.amountPaise / 100);
}

export function formatMembershipDuration() {
  const months = MEMBERSHIP_PLAN.durationMonths;
  if (months === 12) return '1 year';
  if (months === 1) return '1 month';
  return `${months} months`;
}

export function formatMembershipPlan() {
  return `${formatMembershipPrice()} for ${formatMembershipDuration()}`;
}
