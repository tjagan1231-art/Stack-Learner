import { companyById } from './companies.mjs'

// Manually reviewed examples. A board refresh must not advance the date of this review.
export const reviewedRoles = [
  {
    key: 'amazon:10636304', title: 'Data Engineer -I', location: 'Chennai',
    url: 'https://www.amazon.jobs/en/jobs/10636304/data-engineer-i',
    track: 'Data engineering', minYears: 2, postedOn: '2026-12-23',
    skills: ['sql', 'python', 'etl', 'modeling', 'aws', 'airflow'],
  },
  {
    key: 'amazon:10601582', title: 'Data Engineer I, DSP Analytics', location: 'Hyderabad',
    url: 'https://www.amazon.jobs/en/jobs/10601582/data-engineer-i-dsp-analytics',
    track: 'Data engineering', minYears: 2, postedOn: '2026-11-10',
    skills: ['sql', 'python', 'etl', 'modeling', 'warehousing'],
  },
  {
    key: 'amazon:10597397', title: 'Data Engineer I, SPIV Data Engineering', location: 'Bengaluru',
    url: 'https://www.amazon.jobs/en/jobs/10597397/data-engineer-i-spiv-data-engineering',
    track: 'Data engineering', minYears: 1, postedOn: '2026-11-05',
    skills: ['sql', 'python', 'etl', 'modeling', 'quality'],
  },
  {
    key: 'amazon:10565538', title: 'Data Engineer I, Business Data Technologies', location: 'Hyderabad',
    url: 'https://www.amazon.jobs/en/jobs/10565538/data-engineer-i-business-data-technologies',
    track: 'Data engineering', minYears: 1, postedOn: '2026-09-30',
    skills: ['sql', 'python', 'etl', 'modeling', 'warehousing', 'aws'],
  },
  {
    key: 'tiger-analytics:2026101410061219', title: 'Junior System Engineer / System Engineer (L3 Support + Azure Databricks)',
    location: 'Chennai, Bengaluru',
    url: 'https://careers.tigeranalytics.com/#!/job-view/junior-system-engineer-system-engineer-l3-support-azure-databricks--chennai-tamil-nadu-india-bengaluru-karnataka-india-2026101410061219',
    track: 'Platform support', minYears: 2, maxYears: 3, skills: ['azure', 'databricks'],
  },
  {
    key: 'sigmoid:8936067002', title: 'DataOps Engineer I', location: 'Bengaluru',
    url: 'https://job-boards.greenhouse.io/sigmoid/jobs/8936067002',
    track: 'DataOps', minYears: 2, maxYears: 4, skills: ['python', 'linux', 'jenkins', 'gcp', 'aws', 'spark'],
  },
  {
    key: 'sigmoid:8936113002', title: 'DataOps Engineer II', location: 'Bengaluru',
    url: 'https://job-boards.greenhouse.io/sigmoid/jobs/8936113002',
    track: 'DataOps', minYears: 2, skills: ['python', 'linux', 'jenkins', 'docker', 'kafka'],
  },
  {
    key: 'bosch:744000164960269', title: 'AI Data Engineer - BPM products (Celonis, Signavio, Soroco)', location: 'Bengaluru',
    url: 'https://jobs.smartrecruiters.com/BoschGroup/744000164960269-ai-data-engineer-bpm-products-celonis-signavio-soroco-',
    track: 'Process platform operations', minYears: 2, postedOn: '2026-12-03', skills: ['python', 'javascript', 'bpm'],
  },
  {
    key: 'cred:913a6616-78c9-4ca3-8c92-67ddea8a80df', title: 'Fraud Analytics Engineer', location: 'Bengaluru',
    url: 'https://jobs.lever.co/cred/913a6616-78c9-4ca3-8c92-67ddea8a80df',
    track: 'Analytics', minYears: 1, maxYears: 2, skills: ['sql', 'python'],
  },
  {
    key: 'tiger-analytics:2026092313132374', title: 'Databricks Azure - Data Engineer & Sr. Data Engineer',
    location: 'Chennai, Hyderabad, Bengaluru, Pune, New Delhi',
    url: 'https://careers.tigeranalytics.com/#!/job-view/databricks-azure-dataengineer-sr-data-engineer-chennai-tamil-nadu-india-hyderabad-telangana-india-bengaluru-karnataka-india-pune-maharashtra-india-new-delhi-delhi-india-2026092313132374',
    track: 'Data engineering', minYears: 3, maxYears: 12, skills: ['azure', 'databricks'],
  },
  {
    key: 'blue-altair:0770DA56CD', title: 'Analyst/Consultant - Data Engineer - Azure', location: 'Pune',
    url: 'https://apply.workable.com/blue-altair/j/0770DA56CD/',
    track: 'Data engineering', minYears: 3, maxYears: 5, postedOn: '2025-08-12', skills: ['azure', 'databricks', 'modeling'],
  },
  {
    key: 'paytm:bc432411-71ae-499e-a1c1-2f96c33c93c5', title: 'Senior Data Engineer', location: 'Noida',
    url: 'https://jobs.lever.co/paytm/bc432411-71ae-499e-a1c1-2f96c33c93c5',
    track: 'Data engineering', minYears: 4, maxYears: 7, skills: ['spark', 'sql', 'airflow', 'aws', 'iceberg'],
  },
].map((role) => {
  const [companyId] = role.key.split(':')
  return { ...role, companyId, company: companyById[companyId].name, checkedOn: '2026-12-24' }
})

// Only attach manually checked requirements to the exact posting, never to a title or employer.
const boardRanges = {
  'bosch:744000162671589': { minYears: 5 },
  'bosch:744000160793778': { minYears: 4, maxYears: 6 },
  'bosch:744000160793618': { minYears: 4, maxYears: 6 },
  'bosch:744000160793478': { minYears: 4, maxYears: 6 },
  'bosch:743999962813213': { minYears: 5 },
  'nielseniq:744000168770178': { minYears: 10 },
}

export function marketRoles(snapshot) {
  const roles = [...reviewedRoles]
  for (const job of snapshot?.jobs || []) {
    if (roles.some((role) => role.key === job.key || role.url === job.url)) continue
    const range = boardRanges[job.key]
    roles.push(range ? { ...job, ...range, track: 'Data engineering', checkedOn: '2026-12-24' } : job)
  }
  return roles
}
