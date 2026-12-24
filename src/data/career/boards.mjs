// Public applicant-tracking job boards confirmed to belong to the company (board name, company field or postings
// checked) by `npm run refresh:jobs -- --probe` plus a manual identity check. Never add a guessed token.
// Rejected on 2026-12-04: uber (SmartRecruiters board held only a "Test UAT" posting) and linkedin (Lever board held
// only test requisitions); both companies run their own careers systems.
// Shape: { companyId, ats: 'greenhouse' | 'lever' | 'ashby' | 'smartrecruiters', token, confirmedOn: 'YYYY-MM-DD' }
export const boards = [
  { companyId: 'razorpay', ats: 'greenhouse', token: 'razorpaysoftwareprivatelimited', confirmedOn: '2026-12-24' },
  { companyId: 'sigmoid', ats: 'greenhouse', token: 'sigmoid', confirmedOn: '2026-12-24' },
  { companyId: 'bosch', ats: 'smartrecruiters', token: 'BoschGroup', confirmedOn: '2026-12-24' },
  { companyId: 'nielseniq', ats: 'smartrecruiters', token: 'NielsenIQ', confirmedOn: '2026-12-24' },
  { companyId: 'experian', ats: 'smartrecruiters', token: 'Experian', confirmedOn: '2026-12-24' },
  { companyId: 'paytm', ats: 'lever', token: 'paytm', confirmedOn: '2026-12-04' },
  { companyId: 'meesho', ats: 'lever', token: 'meesho', confirmedOn: '2026-12-04' },
  { companyId: 'cred', ats: 'lever', token: 'cred', confirmedOn: '2026-12-04' },
  { companyId: 'swiggy', ats: 'smartrecruiters', token: 'swiggy', confirmedOn: '2026-12-04' },
  { companyId: 'freshworks', ats: 'smartrecruiters', token: 'freshworks', confirmedOn: '2026-12-04' },
  { companyId: 'groww', ats: 'greenhouse', token: 'groww', confirmedOn: '2026-12-04' },
  { companyId: 'stripe', ats: 'greenhouse', token: 'stripe', confirmedOn: '2026-12-04' },
  { companyId: 'thoughtworks', ats: 'ashby', token: 'thoughtworks', confirmedOn: '2026-12-04' },
]
