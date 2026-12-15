import { Platform } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import {
  BloodPressureRecord,
  BloodSugarRecord,
  CholesterolRecord,
  WeightRecord,
  UserProfile,
  BPStage,
  MedicationItem,
} from '../types';
import { BP_STAGES } from './healthCalculations';

export interface PdfReportParams {
  rangeLabel: string;
  userProfile: UserProfile;
  bpRecords: BloodPressureRecord[];
  bsRecords: BloodSugarRecord[];
  cholesterolRecords: CholesterolRecord[];
  weightRecords: WeightRecord[];
  medications: MedicationItem[];
}

function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildTrendSvg(records: BloodPressureRecord[]): string {
  const sorted = [...records]
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
    .slice(-30);

  if (sorted.length < 2) {
    return `<div style="padding:18px;text-align:center;color:#64748b;font-size:12px;border:1px dashed #cbd5e1;border-radius:8px;">Log at least 2 readings to render the hemodynamic trend graph.</div>`;
  }

  const W = 620;
  const H = 160;
  const padX = 36;
  const padY = 18;
  const sysVals = sorted.map((r) => r.systolic);
  const diaVals = sorted.map((r) => r.diastolic);
  const yMin = Math.min(50, ...diaVals) - 5;
  const yMax = Math.max(160, ...sysVals) + 10;

  const getY = (v: number) => H - padY - ((v - yMin) / (yMax - yMin)) * (H - 2 * padY);
  const getX = (i: number) => padX + (i / (sorted.length - 1)) * (W - 2 * padX);

  const sysPts = sorted.map((r, i) => `${getX(i).toFixed(1)},${getY(r.systolic).toFixed(1)}`).join(' ');
  const diaPts = sorted.map((r, i) => `${getX(i).toFixed(1)},${getY(r.diastolic).toFixed(1)}`).join(' ');

  const gridLines = [60, 80, 100, 120, 140, 160]
    .filter((v) => v >= yMin && v <= yMax)
    .map((v) => {
      const y = getY(v).toFixed(1);
      return `<line x1="${padX}" y1="${y}" x2="${W - padX}" y2="${y}" stroke="#e2e8f0" stroke-width="1" stroke-dasharray="3,3" />
              <text x="${padX - 6}" y="${Number(y) + 3}" text-anchor="end" font-size="9" fill="#64748b">${v}</text>`;
    })
    .join('');

  return `
    <svg width="100%" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" style="background:#f8fafc;border-radius:10px;border:1px solid #e2e8f0;">
      <rect x="${padX}" y="${getY(120).toFixed(1)}" width="${W - 2 * padX}" height="${Math.max(2, getY(90) - getY(120)).toFixed(1)}" fill="#10b981" fill-opacity="0.10" />
      <rect x="${padX}" y="${getY(80).toFixed(1)}" width="${W - 2 * padX}" height="${Math.max(2, getY(60) - getY(80)).toFixed(1)}" fill="#10b981" fill-opacity="0.10" />
      ${gridLines}
      <polyline points="${sysPts}" fill="none" stroke="#e11d48" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
      <polyline points="${diaPts}" fill="none" stroke="#0284c7" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
    <div style="display:flex;gap:18px;justify-content:center;font-size:10px;color:#475569;margin-top:6px;">
      <span><strong style="color:#e11d48;">●</strong> Systolic (mmHg)</span>
      <span><strong style="color:#0284c7;">●</strong> Diastolic (mmHg)</span>
      <span><strong style="color:#10b981;">■</strong> Target Zone (&lt;120 / &lt;80)</span>
    </div>
  `;
}

export function buildClinicalReportHtml(params: PdfReportParams): string {
  const { rangeLabel, userProfile, bpRecords, bsRecords, cholesterolRecords, weightRecords, medications } = params;
  const count = bpRecords.length;

  const avgSys = count ? Math.round(bpRecords.reduce((s, r) => s + r.systolic, 0) / count) : 0;
  const avgDia = count ? Math.round(bpRecords.reduce((s, r) => s + r.diastolic, 0) / count) : 0;
  const avgPulse = count ? Math.round(bpRecords.reduce((s, r) => s + r.pulse, 0) / count) : 0;
  const minSys = count ? Math.min(...bpRecords.map((r) => r.systolic)) : 0;
  const maxSys = count ? Math.max(...bpRecords.map((r) => r.systolic)) : 0;
  const minDia = count ? Math.min(...bpRecords.map((r) => r.diastolic)) : 0;
  const maxDia = count ? Math.max(...bpRecords.map((r) => r.diastolic)) : 0;
  const mapVal = count ? avgDia + Math.round((avgSys - avgDia) / 3) : 0;
  const ppVal = count ? avgSys - avgDia : 0;

  const stageCounts: Record<BPStage, number> = {
    hypotension: 0,
    normal: 0,
    elevated: 0,
    stage1: 0,
    stage2: 0,
    crisis: 0,
  };
  bpRecords.forEach((r) => {
    if (stageCounts[r.stage] !== undefined) stageCounts[r.stage]++;
  });

  const stageRows = (Object.keys(BP_STAGES) as BPStage[])
    .map((key) => {
      const info = BP_STAGES[key];
      const c = stageCounts[key];
      const pct = count ? Math.round((c / count) * 100) : 0;
      return `
        <tr>
          <td style="padding:6px 8px;border-bottom:1px solid #f1f5f9;">
            <span style="display:inline-block;width:9px;height:9px;border-radius:5px;background:${info.color};margin-right:6px;"></span>
            ${escapeHtml(info.label)}
          </td>
          <td style="padding:6px 8px;border-bottom:1px solid #f1f5f9;color:#64748b;">${escapeHtml(info.rangeText)}</td>
          <td style="padding:6px 8px;border-bottom:1px solid #f1f5f9;text-align:right;font-weight:700;">${c} (${pct}%)</td>
        </tr>
      `;
    })
    .join('');

  const recentRows = bpRecords
    .slice(0, 15)
    .map((r) => {
      const d = new Date(r.timestamp);
      const st = BP_STAGES[r.stage];
      return `
        <tr>
          <td style="padding:6px 8px;border-bottom:1px solid #f1f5f9;">${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td>
          <td style="padding:6px 8px;border-bottom:1px solid #f1f5f9;font-weight:800;">${r.systolic}/${r.diastolic} mmHg</td>
          <td style="padding:6px 8px;border-bottom:1px solid #f1f5f9;">${r.pulse} BPM</td>
          <td style="padding:6px 8px;border-bottom:1px solid #f1f5f9;color:${st.textColor};font-weight:700;">${escapeHtml(st.label)}</td>
          <td style="padding:6px 8px;border-bottom:1px solid #f1f5f9;color:#64748b;text-transform:capitalize;">${escapeHtml(r.arm)} · ${escapeHtml(r.position)}</td>
        </tr>
      `;
    })
    .join('');

  const activeMeds = medications.filter((m) => m.active);
  const medSection =
    activeMeds.length > 0
      ? `
        <div class="section">
          <h2>Active Antihypertensive & Cardiac Medications</h2>
          <table class="table">
            <thead><tr><th>Medication</th><th>Dosage</th><th>Schedule</th><th>Days Logged</th></tr></thead>
            <tbody>
              ${activeMeds
                .map(
                  (m) => `
                <tr>
                  <td style="padding:6px 8px;border-bottom:1px solid #f1f5f9;font-weight:700;">${escapeHtml(m.name)}</td>
                  <td style="padding:6px 8px;border-bottom:1px solid #f1f5f9;">${escapeHtml(m.dosage)}</td>
                  <td style="padding:6px 8px;border-bottom:1px solid #f1f5f9;">${escapeHtml(m.scheduleTime)} (${escapeHtml(m.frequency.replace('_', ' '))})</td>
                  <td style="padding:6px 8px;border-bottom:1px solid #f1f5f9;">${m.takenDates.length} day(s)</td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
      `
      : '';

  const latestWeight = weightRecords[0];
  const generatedAt = new Date().toLocaleString();

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; margin: 0; padding: 28px; font-size: 12px; }
    .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #e11d48; padding-bottom: 14px; margin-bottom: 18px; }
    .brand { font-size: 20px; font-weight: 900; color: #0f172a; }
    .brand span { background: #ffe4e6; color: #e11d48; font-size: 10px; padding: 2px 6px; border-radius: 4px; vertical-align: middle; margin-left: 6px; }
    .subtitle { font-size: 11px; color: #64748b; margin-top: 3px; }
    .meta-right { text-align: right; font-size: 11px; color: #475569; }
    .patient-box { background: #f0f9ff; border: 1px solid #bae6fd; border-radius: 10px; padding: 12px 16px; display: flex; justify-content: space-between; margin-bottom: 16px; }
    .kpi-grid { display: flex; gap: 10px; margin-bottom: 18px; }
    .kpi { flex: 1; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 12px; }
    .kpi-label { font-size: 9px; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: 0.4px; }
    .kpi-val { font-size: 18px; font-weight: 900; color: #0f172a; margin-top: 4px; }
    .kpi-sub { font-size: 10px; color: #64748b; margin-top: 2px; }
    .section { margin-bottom: 18px; }
    h2 { font-size: 13px; font-weight: 800; color: #0f172a; border-left: 3px solid #e11d48; padding-left: 8px; margin: 0 0 10px 0; }
    .table { width: 100%; border-collapse: collapse; font-size: 11px; }
    .table th { text-align: left; padding: 7px 8px; background: #f1f5f9; color: #475569; font-size: 10px; text-transform: uppercase; }
    .signature-box { border: 1px solid #cbd5e1; border-radius: 10px; padding: 14px; background: #fafafa; margin-top: 16px; }
    .footer { margin-top: 18px; font-size: 9.5px; color: #94a3b8; text-align: center; border-top: 1px solid #e2e8f0; padding-top: 10px; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">CardioVitals<span>PRO</span></div>
      <div class="subtitle">Cardiometabolic &amp; Hemodynamic Clinical Report</div>
    </div>
    <div class="meta-right">
      <div><strong>Period:</strong> ${escapeHtml(rangeLabel)}</div>
      <div><strong>Generated:</strong> ${escapeHtml(generatedAt)}</div>
    </div>
  </div>

  <div class="patient-box">
    <div>
      <div style="font-size:15px;font-weight:800;color:#0369a1;">${escapeHtml(userProfile.name)}</div>
      <div style="font-size:11px;color:#0284c7;margin-top:2px;">
        Age: ${userProfile.age} yrs · Sex: ${escapeHtml(userProfile.gender.toUpperCase())} · Height: ${userProfile.heightCm} cm · Weight: ${latestWeight ? `${latestWeight.weightKg} kg (BMI ${latestWeight.bmi})` : 'N/A'}
      </div>
    </div>
    <div style="text-align:right;">
      <div style="background:#0284c7;color:#fff;font-weight:800;font-size:11px;padding:4px 10px;border-radius:6px;">${count} READINGS</div>
    </div>
  </div>

  <div class="kpi-grid">
    <div class="kpi">
      <div class="kpi-label">Avg Blood Pressure</div>
      <div class="kpi-val">${count ? `${avgSys}/${avgDia}` : '--/--'} <span style="font-size:11px;color:#64748b;">mmHg</span></div>
      <div class="kpi-sub">Range: ${minSys}/${minDia} – ${maxSys}/${maxDia}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Avg Pulse</div>
      <div class="kpi-val" style="color:#e11d48;">${count ? avgPulse : '--'} <span style="font-size:11px;color:#64748b;">BPM</span></div>
      <div class="kpi-sub">Norm: 60–100 BPM</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Mean Arterial (MAP)</div>
      <div class="kpi-val">${count ? mapVal : '--'} <span style="font-size:11px;color:#64748b;">mmHg</span></div>
      <div class="kpi-sub">Norm: 70–105 mmHg</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Pulse Pressure (PP)</div>
      <div class="kpi-val">${count ? ppVal : '--'} <span style="font-size:11px;color:#64748b;">mmHg</span></div>
      <div class="kpi-sub">Norm: 30–50 mmHg</div>
    </div>
  </div>

  <div class="section">
    <h2>Blood Pressure Trend Graph</h2>
    ${buildTrendSvg(bpRecords)}
  </div>

  <div class="section">
    <h2>AHA / ACC 2017 Stage Distribution</h2>
    <table class="table">
      <thead><tr><th>Clinical Stage</th><th>Threshold</th><th style="text-align:right;">Count (%)</th></tr></thead>
      <tbody>${stageRows}</tbody>
    </table>
  </div>

  ${medSection}

  <div class="section">
    <h2>Associated Cardiometabolic Panels</h2>
    <table class="table">
      <tbody>
        <tr>
          <td style="padding:6px 8px;border-bottom:1px solid #f1f5f9;font-weight:700;">Latest Blood Glucose</td>
          <td style="padding:6px 8px;border-bottom:1px solid #f1f5f9;">${bsRecords[0] ? `${bsRecords[0].value} ${bsRecords[0].unit} (${bsRecords[0].timing.replace(/_/g, ' ')})` : 'No readings logged'}</td>
        </tr>
        <tr>
          <td style="padding:6px 8px;border-bottom:1px solid #f1f5f9;font-weight:700;">Latest Lipid Panel</td>
          <td style="padding:6px 8px;border-bottom:1px solid #f1f5f9;">${cholesterolRecords[0] ? `TC ${cholesterolRecords[0].tc} · LDL ${cholesterolRecords[0].ldl} · HDL ${cholesterolRecords[0].hdl} · TG ${cholesterolRecords[0].tg} mg/dL` : 'No readings logged'}</td>
        </tr>
      </tbody>
    </table>
  </div>

  <div class="section">
    <h2>Recent Blood Pressure Measurements</h2>
    <table class="table">
      <thead><tr><th>Date &amp; Time</th><th>Reading</th><th>Pulse</th><th>Stage</th><th>Position</th></tr></thead>
      <tbody>
        ${recentRows || '<tr><td colspan="5" style="padding:12px;text-align:center;color:#94a3b8;">No measurements recorded for this period.</td></tr>'}
      </tbody>
    </table>
  </div>

  <div class="signature-box">
    <div style="font-weight:800;margin-bottom:8px;">Physician Review &amp; Clinical Impression</div>
    <div style="color:#475569;margin-bottom:10px;">Clinical Status: &nbsp; [ &nbsp; ] Controlled &nbsp;&nbsp; [ &nbsp; ] Elevated &nbsp;&nbsp; [ &nbsp; ] Medication Titration Needed</div>
    <div style="color:#475569;">Physician Signature: _____________________________________ &nbsp;&nbsp; Date: _______________</div>
  </div>

  <div class="footer">
    Generated by CardioVitals Pro (com.fajostech.cardiovitals). For personal tracking and physician review only — not a substitute for professional medical diagnosis.
  </div>
</body>
</html>`;
}

export async function generateAndSharePdfReport(params: PdfReportParams): Promise<void> {
  const html = buildClinicalReportHtml(params);

  if (Platform.OS === 'web') {
    await Print.printAsync({ html });
    return;
  }

  const { uri } = await Print.printToFileAsync({ html, base64: false });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: 'Share CardioVitals Clinical PDF Report',
      UTI: 'com.adobe.pdf',
    });
  } else {
    await Print.printAsync({ uri });
  }
}
