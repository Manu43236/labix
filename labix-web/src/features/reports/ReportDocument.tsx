import type { ReportData } from '../../domain/types';
import { date, dateTime, titleCase } from '../../lib/fmt';
import './report.css';

const FLAG_LABEL: Record<string, string> = { H: 'High', L: 'Low', N: '' };

// Instant, print-ready A4 report rendered straight from DB data (no stored PDF).
export function ReportDocument({ data }: { data: ReportData }) {
  const { lab, patient, invoice, items } = data;
  const verifiedItems = items.filter((i) => i.status === 'VERIFIED');
  const grouped = groupByCategory(verifiedItems);
  const anyVerifier = verifiedItems.find((i) => i.verifiedBy)?.verifiedBy ?? null;

  return (
    <div className="lx-report-page">
      <header className="lx-report-head">
        <div>
          <img src="/labix_logo.png" alt="LABIX" style={{ height: 34 }} />
          <h1 className="lx-report-lab">{lab.name}</h1>
          <div className="lx-report-labmeta">
            {[lab.address, lab.city].filter(Boolean).join(', ')}
            {lab.phone && <> · {lab.phone}</>}
          </div>
        </div>
        <div className="lx-report-meta">
          <div><span>Report No.</span><strong>{invoice.reportNumber ?? invoice.visitNumber ?? '—'}</strong></div>
          {invoice.number && <div><span>Invoice No.</span><strong>{invoice.number}</strong></div>}
          <div><span>Date</span><strong>{date(invoice.date)}</strong></div>
        </div>
      </header>

      <section className="lx-report-patient">
        <div><span>Patient</span><strong>{patient.name}</strong></div>
        <div><span>Age / Sex</span><strong>{patient.age} yrs / {titleCase(patient.gender)}</strong></div>
        <div><span>Mobile</span><strong>{patient.mobile}</strong></div>
      </section>

      {grouped.length === 0 ? (
        <div className="lx-report-empty">No verified results are available yet.</div>
      ) : (
        grouped.map(([category, rows]) => (
          <div key={category} className="lx-report-section">
            <h2 className="lx-report-cat">{category}</h2>
            <table className="lx-report-table">
              <thead>
                <tr>
                  <th>Investigation</th>
                  <th>Result</th>
                  <th>Unit</th>
                  <th>Reference</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const abnormal = r.resultFlag === 'H' || r.resultFlag === 'L';
                  return (
                    <tr key={r.id}>
                      <td>
                        {r.testName}
                        {r.method && <div className="lx-report-method">{r.method}</div>}
                        {r.specimens && r.specimens.length > 0 && (
                          <div className="lx-report-method">
                            Specimens: {r.specimens.map((s) => `${titleCase(s.sampleType)}${(s.number ?? s.serial) ? ` ${s.number ?? s.serial}` : ''}`).join(', ')}
                          </div>
                        )}
                      </td>
                      <td className={abnormal ? 'lx-report-abnormal' : ''}>
                        {r.resultValue}
                        {abnormal && <span className="lx-report-flag"> {FLAG_LABEL[r.resultFlag!]}</span>}
                      </td>
                      <td>{r.resultUnit ?? '—'}</td>
                      <td>{r.refRange ?? '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {rows.some((r) => r.resultNote) && (
              <div className="lx-report-notes">
                {rows.filter((r) => r.resultNote).map((r) => (
                  <div key={r.id}><strong>{r.testName}:</strong> {r.resultNote}</div>
                ))}
              </div>
            )}
          </div>
        ))
      )}

      <footer className="lx-report-foot">
        <div className="lx-report-sign">
          <div className="lx-report-signline" />
          <strong>{anyVerifier ?? 'Authorised Signatory'}</strong>
          <span>Verified & Approved</span>
        </div>
        <div className="lx-report-genline">
          Generated {dateTime(new Date().toISOString())} · This is a computer-generated report.
        </div>
      </footer>
    </div>
  );
}

function groupByCategory(items: ReportData['items']): Array<[string, ReportData['items']]> {
  const map = new Map<string, ReportData['items']>();
  for (const it of items) {
    if (!map.has(it.category)) map.set(it.category, []);
    map.get(it.category)!.push(it);
  }
  return [...map.entries()];
}
