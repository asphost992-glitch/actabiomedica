const mongoose = require('mongoose');

const journalInfoSchema = new mongoose.Schema({
  editorInChief: { type: String, default: 'Maurizio Vanelli' },
  language: { type: String, default: 'English' },
  frequency: { type: String, default: '6 issues/year' },
  issn: { type: String, default: '0392-4203' },
  eIssn: { type: String, default: '2531-6745' },
  citeScore: { type: String, default: '2.8 (68th centile)' },
  snip: { type: String, default: '0.679' },
  sjr: { type: String, default: '0.427' },
  indexedIn: { type: String, default: 'Scopus, SJR, Portico, EMBASE, Elsevier BioBASE, Bibliovigilance, Biosis, Europe PMC, Google Scholar' },
  metricsPeriod: { type: String, default: 'In the last 6 months (From January to June 2026):' },
  submissionToDecisionDays: { type: String, default: '3' },
  submissionToAcceptanceDays: { type: String, default: '31' },
  rejectionRate: { type: String, default: '72%' },
  acceptanceRate: { type: String, default: '28%' },
  heroCiteScore: { type: String, default: 'CiteScore 2025: 2.8' },
  heroDescription: {
    type: String,
    default: 'Acta Biomedica (ActaBioMed) is an international Journal on Clinical and Surgical Aspects of Medicine, peer-reviewed, open access, bi-monthly. The Journal publishes international scientific activities from Mediterranean, Middle Eastern and Asian countries, but contributions from other countries are also welcome.'
  }
}, { timestamps: true });

module.exports = mongoose.model('JournalInfo', journalInfoSchema);
