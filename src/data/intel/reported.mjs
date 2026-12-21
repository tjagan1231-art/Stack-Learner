// Candidate-reported interview questions, each tied to a public source that was fetched and read.
// Empty until a research pass adds entries. Add only what a source actually says; tests reject entries without
// a source URL, a report date and an access date.
// Shape: { id, prompt, topic, difficulty, evidence: 'reported' | 'pattern' | 'verified', companies: ['visa'],
//          role, round, sources: [{ url, title, publisher, reportedDate: 'YYYY-MM[-DD]', accessedOn: 'YYYY-MM-DD' }] }
export const reported = []
