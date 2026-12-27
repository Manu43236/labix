import type { ReportData } from '../../domain/types';
import { date, dateTime, titleCase } from '../../lib/fmt';
import './report.css';

// Flag → short label on the result cell.
const FLAG_LABEL: Record<string, string> = { H: 'High', L: 'Low', HH: 'Critical High', LL: 'Critical Low', N: '' };
const ABNORMAL = new Set(['H', 'L', 'HH', 'LL']);
const isAbnormal = (flag?: string | null) => !!flag && ABNORMAL.has(flag);
const severityWord = (flag: string): string =>
  flag === 'HH' ? 'critically high' : flag === 'LL' ? 'critically low' : flag === 'H' ? 'high' : 'low';

// One flattened display line (a single-value test, or one parameter of a test).
interface Line {
  key: string;
  label: string; // investigation / parameter name
  isSubRow: boolean; // indented parameter under a test heading
  value?: string | null;
  unit?: string | null;
  refRange?: string | null;
  flag?: string | null;
}

interface AbnormalHit {
  label: string;
  flag: string;
  value?: string | null;
  unit?: string | null;
  refRange?: string | null;
  critical: boolean;
}

// Instant, print-ready A4 report rendered straight from DB data (no stored PDF).
export function ReportDocument({ data }: { data: ReportData }) {
  const { lab, patient, invoice, items } = data;
  const verifiedItems = items.filter((i) => i.status === 'VERIFIED');
  const grouped = groupByCategory(verifiedItems);
  const anyVerifier = verifiedItems.find((i) => i.verifiedBy)?.verifiedBy ?? null;
  const note = buildNote(verifiedItems, patient.name);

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
                {rows.flatMap((r) => linesFor(r)).map((ln) => {
                  const abn = isAbnormal(ln.flag);
                  if (ln.value == null && ln.unit == null && ln.refRange == null && ln.isSubRow === false && ln.flag == null) {
                    // Test heading row (multi-parameter test name).
                    return (
                      <tr key={ln.key}>
                        <td colSpan={4} className="lx-report-testhead">{ln.label}</td>
                      </tr>
                    );
                  }
                  return (
                    <tr key={ln.key}>
                      <td className={ln.isSubRow ? 'lx-report-param' : ''}>{ln.label}</td>
                      <td className={abn ? 'lx-report-abnormal' : ''}>
                        {ln.value}
                        {abn && <span className="lx-report-flag"> {FLAG_LABEL[ln.flag!]}</span>}
                      </td>
                      <td>{ln.unit ?? '—'}</td>
                      <td>{ln.refRange ?? '—'}</td>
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
            {rows.some((r) => r.specimens && r.specimens.length > 0) && (
              <div className="lx-report-specimens">
                {rows.filter((r) => r.specimens && r.specimens.length).map((r) => (
                  <div key={r.id}>
                    <strong>{r.testName}:</strong>{' '}
                    {r.specimens!.map((s) => `${s.container ?? titleCase(s.sampleType)}${(s.number ?? s.serial) ? ` (${s.number ?? s.serial})` : ''}`).join(', ')}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))
      )}

      {/* Compulsory friendly note, right below the results and above the signatory.
          Plain-language only — never medical advice or a doctor/specialist suggestion. */}
      {grouped.length > 0 && note && (
        <div className={`lx-report-friendly ${note.abnormal ? 'is-abnormal' : 'is-normal'}`}>
          {note.lines.map((l, i) => (
            <div key={i}>{l}</div>
          ))}
        </div>
      )}

      <footer className="lx-report-foot">
        <div className="lx-report-sign">
          <div className="lx-report-signline" />
          <strong>{anyVerifier ?? 'Authorised Signatory'}</strong>
          <span>Verified &amp; Approved</span>
        </div>
        <div className="lx-report-genline">
          Generated {dateTime(new Date().toISOString())} · This is a computer-generated report.
        </div>
      </footer>
    </div>
  );
}

// Flatten a report item into display lines: a single-value test is one line;
// a multi-parameter test is a heading line plus one indented line per parameter.
function linesFor(r: ReportData['items'][number]): Line[] {
  if (r.parameters && r.parameters.length > 0) {
    const head: Line = { key: `${r.id}-h`, label: r.testName, isSubRow: false };
    const params = r.parameters.map((p) => ({
      key: `${r.id}-${p.id}`,
      label: p.name,
      isSubRow: true,
      value: p.value,
      unit: p.unit,
      refRange: p.refRange,
      flag: p.flag,
    }));
    return [head, ...params];
  }
  return [{ key: r.id, label: r.testName, isSubRow: false, value: r.resultValue, unit: r.resultUnit, refRange: r.refRange, flag: r.resultFlag }];
}

// Collect every abnormal result (single-value + per-parameter) across the report.
function abnormalHits(items: ReportData['items']): AbnormalHit[] {
  const hits: AbnormalHit[] = [];
  for (const it of items) {
    if (it.parameters && it.parameters.length > 0) {
      for (const p of it.parameters) {
        if (isAbnormal(p.flag)) hits.push({ label: p.name, flag: p.flag!, value: p.value, unit: p.unit, refRange: p.refRange, critical: p.flag === 'HH' || p.flag === 'LL' });
      }
    } else if (isAbnormal(it.resultFlag)) {
      hits.push({ label: it.testName, flag: it.resultFlag!, value: it.resultValue, unit: it.resultUnit, refRange: it.refRange, critical: it.resultFlag === 'HH' || it.resultFlag === 'LL' });
    }
  }
  return hits;
}

// Build the compulsory plain-language note. Adapts to the number of abnormal
// results; always addresses the patient by name; never gives medical advice.
function buildNote(items: ReportData['items'], patientName: string): { abnormal: boolean; lines: string[] } | null {
  const hits = abnormalHits(items);
  const first = patientName.split(' ')[0] || patientName;

  if (hits.length === 0) {
    return { abnormal: false, lines: [`Good news, ${first} — all tested parameters are within their normal reference ranges.`] };
  }

  const anyCritical = hits.some((h) => h.critical);
  if (hits.length === 1) {
    const h = hits[0];
    const vu = [h.value, h.unit].filter(Boolean).join(' ');
    const ref = h.refRange ? `, reference ${h.refRange}` : '';
    return {
      abnormal: true,
      lines: [`${first}, your ${h.label} is ${severityWord(h.flag)}${vu ? ` at ${vu}` : ''}${ref}. Please share this report with your physician.`],
    };
  }

  if (hits.length <= 3) {
    const parts = hits.map((h) => `${h.label} (${severityWord(h.flag)})`);
    return {
      abnormal: true,
      lines: [
        `${first}, a few results are outside the normal range: ${parts.join(', ')}.`,
        `${anyCritical ? 'Some values are in the critical range. ' : ''}Please review the highlighted values with your physician.`,
      ],
    };
  }

  // Many: keep it compact (max ~2 lines).
  return {
    abnormal: true,
    lines: [
      `${first}, ${hits.length} results are outside their normal reference ranges (highlighted above)${anyCritical ? ', including some in the critical range' : ''}.`,
      `Please review the highlighted values with your physician.`,
    ],
  };
}

function groupByCategory(items: ReportData['items']): Array<[string, ReportData['items']]> {
  const map = new Map<string, ReportData['items']>();
  for (const it of items) {
    if (!map.has(it.category)) map.set(it.category, []);
    map.get(it.category)!.push(it);
  }
  return [...map.entries()];
}
