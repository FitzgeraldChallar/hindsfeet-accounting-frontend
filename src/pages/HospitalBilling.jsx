import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity, BadgeDollarSign, Building2, ClipboardList, FilePlus2,
  HeartPulse, Plus, RefreshCw, ShieldCheck, Users, Search, SlidersHorizontal,
  CheckCircle2, Clock3, AlertCircle,
} from "lucide-react";
import PageHeader from "../components/common/PageHeader";
import { useCompany } from "../context/CompanyContext";
import { hospitalBillingApi as api } from "../services/hospitalBilling";
import "./hospitalBilling/HospitalBilling.css";

const TABS = [
  ["overview", "Overview"],
  ["patients", "Patients"],
  ["insurers", "Insurers & plans"],
  ["services", "Services & tariffs"],
  ["bills", "Patient bills"],
  ["claims", "Insurance claims"],
];

const today = () => new Date().toISOString().slice(0, 10);
const errorText = (error) => error?.data?.detail || error?.message || "Unable to complete this request.";
const money = (amount, currency) => `${currency || ""} ${Number(amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function HospitalBilling() {
  const { currentCompany, workspaceCurrency } = useCompany();
  const companyId = currentCompany?.id;
  const currency = workspaceCurrency || currentCompany?.currency || "USD";
  const [tab, setTab] = useState("overview");
  const [data, setData] = useState({ patients: [], insurers: [], plans: [], services: [], tariffs: [], bills: [], claims: [] });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [patientForm, setPatientForm] = useState({ patient_number: "", name: "", email: "", phone: "", date_of_birth: "", insurance_plan: "", policy_number: "", member_number: "", policy_expiry: "" });
  const [insurerForm, setInsurerForm] = useState({ name: "", claims_email: "", claims_phone: "", contract_reference: "" });
  const [planForm, setPlanForm] = useState({ provider: "", name: "", default_coverage_percent: "80", policy_type: "", requires_preauthorization: false });
  const [serviceForm, setServiceForm] = useState({ code: "", name: "", category: "CONSULTATION", default_currency: currency, standard_price: "" });
  const [tariffForm, setTariffForm] = useState({ provider: "", plan: "", service: "", currency, negotiated_price: "", effective_from: today() });
  const [billForm, setBillForm] = useState({ bill_number: "", patient: "", insurance_plan: "", invoice_date: today(), due_date: today(), currency, notes: "" });
  const [billLine, setBillLine] = useState({ service: "", quantity: "1", unit_price: "", coverage_percent: "" });
  const [billLines, setBillLines] = useState([]);
  const [claimPayment, setClaimPayment] = useState({});
  const [claimSearch, setClaimSearch] = useState("");
  const [claimStatusFilter, setClaimStatusFilter] = useState("ALL");

  const load = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    setError("");
    try {
      const [patients, insurers, plans, services, tariffs, bills, claims] = await Promise.all([
        api.patients(companyId), api.insurers(companyId), api.plans(companyId),
        api.services(companyId), api.tariffs(companyId), api.bills(companyId, currency),
        api.claims(companyId),
      ]);
      setData({
        patients: Array.isArray(patients) ? patients : patients?.results || [],
        insurers: Array.isArray(insurers) ? insurers : insurers?.results || [],
        plans: Array.isArray(plans) ? plans : plans?.results || [],
        services: Array.isArray(services) ? services : services?.results || [],
        tariffs: Array.isArray(tariffs) ? tariffs : tariffs?.results || [],
        bills: Array.isArray(bills) ? bills : bills?.results || [],
        claims: Array.isArray(claims) ? claims : claims?.results || [],
      });
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
    }
  }, [companyId, currency]);

  useEffect(() => { load(); }, [load]);

  const runSave = async (action, success) => {
    setSaving(true); setError(""); setNotice("");
    try { await action(); setNotice(success); await load(); }
    catch (err) { setError(errorText(err)); }
    finally { setSaving(false); }
  };

  const plansForPatient = useMemo(() => data.plans.filter((plan) => plan.is_active), [data.plans]);
  const activeServices = useMemo(() => data.services.filter((service) => service.is_active), [data.services]);
  const totalOutstandingClaims = data.claims.reduce((sum, claim) => sum + Number(claim.outstanding_balance || 0), 0);
  const totalBilled = data.bills.reduce((sum, bill) => sum + Number(bill.gross_amount || 0), 0);
  const activeClaims = data.claims.filter((claim) => !["PAID", "REJECTED"].includes(claim.status)).length;
  const submittedClaims = data.claims.filter((claim) => claim.status === "SUBMITTED").length;
  const paidClaims = data.claims.filter((claim) => claim.status === "PAID").length;
  const filteredClaims = data.claims.filter((claim) => {
    const query = claimSearch.trim().toLowerCase();
    const matchesSearch = !query || [claim.claim_number, claim.patient_name, claim.provider_name, claim.invoice_number]
      .some((value) => String(value || "").toLowerCase().includes(query));
    const matchesStatus = claimStatusFilter === "ALL" || claim.status === claimStatusFilter;
    return matchesSearch && matchesStatus;
  });

  const addBillLine = () => {
    if (!billLine.service) { setError("Select a service before adding it to the bill."); return; }
    setBillLines((current) => [...current, { ...billLine }]);
    setBillLine({ service: "", quantity: "1", unit_price: "", coverage_percent: "" });
    setError("");
  };

  const submitBill = () => runSave(async () => {
    if (!billForm.patient || !billLines.length) throw new Error("Select a patient and add at least one bill item.");
    await api.createBill({
      company: companyId, ...billForm,
      insurance_plan: billForm.insurance_plan || null,
      items: billLines.map((line) => ({
        service: Number(line.service), quantity: line.quantity,
        ...(line.unit_price !== "" ? { unit_price: line.unit_price } : {}),
        ...(line.coverage_percent !== "" ? { coverage_percent: line.coverage_percent } : {}),
      })),
    });
    setBillForm({ bill_number: "", patient: "", insurance_plan: "", invoice_date: today(), due_date: today(), currency, notes: "" });
    setBillLines([]);
  }, "Hospital bill issued and posted to Accounts Receivable.");

  const submitPatient = () => runSave(async () => {
    await api.createPatient({ company: companyId, ...patientForm, insurance_plan: patientForm.insurance_plan || null, date_of_birth: patientForm.date_of_birth || null, policy_expiry: patientForm.policy_expiry || null });
    setPatientForm({ patient_number: "", name: "", email: "", phone: "", date_of_birth: "", insurance_plan: "", policy_number: "", member_number: "", policy_expiry: "" });
  }, "Patient registered.");

  const submitInsurer = () => runSave(async () => {
    await api.createInsurer({ company: companyId, ...insurerForm });
    setInsurerForm({ name: "", claims_email: "", claims_phone: "", contract_reference: "" });
  }, "Insurance provider registered.");

  const submitPlan = () => runSave(async () => {
    await api.createPlan({ company: companyId, ...planForm, provider: Number(planForm.provider) });
    setPlanForm({ provider: "", name: "", default_coverage_percent: "80", policy_type: "", requires_preauthorization: false });
  }, "Insurance plan created.");

  const submitService = () => runSave(async () => {
    await api.createService({ company: companyId, ...serviceForm, standard_price: serviceForm.standard_price || "0", default_currency: currency });
    setServiceForm({ code: "", name: "", category: "CONSULTATION", default_currency: currency, standard_price: "" });
  }, "Hospital service added.");

  const submitTariff = () => runSave(async () => {
    await api.createTariff({ company: companyId, ...tariffForm, provider: Number(tariffForm.provider), plan: tariffForm.plan ? Number(tariffForm.plan) : null, service: Number(tariffForm.service), currency });
    setTariffForm({ provider: "", plan: "", service: "", currency, negotiated_price: "", effective_from: today() });
  }, "Negotiated insurance tariff saved.");

  const updateClaim = (claim, status) => runSave(
    () => api.updateClaim(claim.id, { status }),
    `Claim ${claim.claim_number} updated.`
  );

  const payClaim = (claim) => runSave(async () => {
    const form = claimPayment[claim.id] || {};
    if (!form.amount || !form.payment_date) throw new Error("Enter the payment amount and date.");
    await api.recordClaimPayment(claim.id, {
      amount: form.amount, payment_date: form.payment_date,
      payment_method: form.payment_method || "BANK",
      currency: claim.currency || currency,
      reference: form.reference || "",
    });
    setClaimPayment((current) => ({ ...current, [claim.id]: { amount: "", payment_date: today(), payment_method: "BANK", reference: "" } }));
  }, "Insurance payment recorded through the existing invoicing and accounting engine.");

  if (!companyId) return <div className="hb-empty">Select a hospital organization to continue.</div>;

  return (
    <div className="page-stack hospital-billing-page">
      <PageHeader
        title="Hospital Billing & Insurance"
        description="Manage patients, negotiated insurance tariffs, hospital bills and insurer claims."
        action={<button className="secondary-action-link" onClick={load} disabled={loading}><RefreshCw size={15} /> Refresh</button>}
      />
      <div className="hb-context"><HeartPulse size={17} /><span>{currentCompany?.name}</span><span className="hb-context-divider" />Active billing currency: <strong>{currency}</strong></div>
      {error && <div className="hb-alert hb-alert-error" role="alert">{error}</div>}
      {notice && <div className="hb-alert hb-alert-success" role="status">{notice}</div>}
      <div className="hb-tabs" role="tablist">
        {TABS.map(([key, label]) => <button key={key} className={tab === key ? "active" : ""} onClick={() => setTab(key)} role="tab" aria-selected={tab === key}>{label}</button>)}
      </div>
      {loading ? <div className="hb-loading">Loading hospital billing workspace…</div> : (
        <>
          {tab === "overview" && (
            <>
              <div className="hb-stat-grid">
                <Stat icon={<Users />} label="Registered patients" value={data.patients.length} />
                <Stat icon={<Building2 />} label="Insurance providers" value={data.insurers.length} />
                <Stat icon={<FilePlus2 />} label={`Bills (${currency})`} value={data.bills.length} detail={money(totalBilled, currency)} />
                <Stat icon={<BadgeDollarSign />} label="Open insurance claims" value={activeClaims} detail={`Outstanding ${money(totalOutstandingClaims, currency)}`} />
              </div>
              <Panel title="Recent hospital bills" subtitle={`Issued bills in the ${currency} workspace`}>
                <div className="hb-table-wrap"><table className="hb-table"><thead><tr><th>Bill</th><th>Patient</th><th>Insurer</th><th>Total</th><th>Patient share</th><th>Insurer share</th><th>Status</th></tr></thead><tbody>
                  {data.bills.slice(0, 8).map((bill) => <tr key={bill.id}><td>{bill.bill_number}</td><td>{bill.patient_name}</td><td>{bill.insurer_name || "Self-pay"}</td><td>{money(bill.gross_amount, bill.currency)}</td><td>{money(bill.patient_amount, bill.currency)}</td><td>{money(bill.insurer_amount, bill.currency)}</td><td><Status value={bill.status} /></td></tr>)}
                  {!data.bills.length && <EmptyRow columns={7} text="No hospital bills have been issued in this currency workspace." />}
                </tbody></table></div>
              </Panel>
            </>
          )}

          {tab === "patients" && (
            <div className="hb-two-column">
              <Panel title="Register patient" subtitle="Patient details are also created as a customer for existing Accounts Receivable.">
                <form className="hb-form" onSubmit={(e) => { e.preventDefault(); submitPatient(); }}>
                  <Field label="Patient number"><input required value={patientForm.patient_number} onChange={(e) => setPatientForm({ ...patientForm, patient_number: e.target.value })} /></Field>
                  <Field label="Full name"><input required value={patientForm.name} onChange={(e) => setPatientForm({ ...patientForm, name: e.target.value })} /></Field>
                  <Field label="Phone"><input value={patientForm.phone} onChange={(e) => setPatientForm({ ...patientForm, phone: e.target.value })} /></Field>
                  <Field label="Email"><input type="email" value={patientForm.email} onChange={(e) => setPatientForm({ ...patientForm, email: e.target.value })} /></Field>
                  <Field label="Date of birth"><input type="date" value={patientForm.date_of_birth} onChange={(e) => setPatientForm({ ...patientForm, date_of_birth: e.target.value })} /></Field>
                  <Field label="Insurance plan"><select value={patientForm.insurance_plan} onChange={(e) => setPatientForm({ ...patientForm, insurance_plan: e.target.value })}><option value="">Self-paying / no plan</option>{plansForPatient.map((p) => <option key={p.id} value={p.id}>{p.provider_name} — {p.name}</option>)}</select></Field>
                  <Field label="Policy number"><input value={patientForm.policy_number} onChange={(e) => setPatientForm({ ...patientForm, policy_number: e.target.value })} /></Field>
                  <Field label="Member number"><input value={patientForm.member_number} onChange={(e) => setPatientForm({ ...patientForm, member_number: e.target.value })} /></Field>
                  <Field label="Policy expiry"><input type="date" value={patientForm.policy_expiry} onChange={(e) => setPatientForm({ ...patientForm, policy_expiry: e.target.value })} /></Field>
                  <button className="hb-primary" disabled={saving}><Plus size={16} /> Register patient</button>
                </form>
              </Panel>
              <Panel title={`Patients (${data.patients.length})`} subtitle="Registered patients in this hospital">
                <div className="hb-record-list">{data.patients.map((p) => <div className="hb-record" key={p.id}><div><strong>{p.name}</strong><small>{p.patient_number} · {p.phone || "No phone"}</small></div><span>{p.insurance_plan ? "Insured" : "Self-pay"}</span></div>)}{!data.patients.length && <Empty text="No patients registered yet." />}</div>
              </Panel>
            </div>
          )}

          {tab === "insurers" && (
            <div className="hb-two-column">
              <div className="hb-stack">
                <Panel title="Add insurance provider"><form className="hb-form" onSubmit={(e) => { e.preventDefault(); submitInsurer(); }}>
                  <Field label="Insurance company name"><input required value={insurerForm.name} onChange={(e) => setInsurerForm({ ...insurerForm, name: e.target.value })} /></Field>
                  <Field label="Claims email"><input type="email" value={insurerForm.claims_email} onChange={(e) => setInsurerForm({ ...insurerForm, claims_email: e.target.value })} /></Field>
                  <Field label="Claims phone"><input value={insurerForm.claims_phone} onChange={(e) => setInsurerForm({ ...insurerForm, claims_phone: e.target.value })} /></Field>
                  <Field label="Contract reference"><input value={insurerForm.contract_reference} onChange={(e) => setInsurerForm({ ...insurerForm, contract_reference: e.target.value })} /></Field>
                  <button className="hb-primary" disabled={saving}><Plus size={16} /> Add provider</button>
                </form></Panel>
                <Panel title="Create insurance plan"><form className="hb-form" onSubmit={(e) => { e.preventDefault(); submitPlan(); }}>
                  <Field label="Provider"><select required value={planForm.provider} onChange={(e) => setPlanForm({ ...planForm, provider: e.target.value })}><option value="">Select provider</option>{data.insurers.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></Field>
                  <Field label="Plan name"><input required value={planForm.name} onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })} /></Field>
                  <Field label="Default coverage (%)"><input type="number" min="0" max="100" step="0.01" value={planForm.default_coverage_percent} onChange={(e) => setPlanForm({ ...planForm, default_coverage_percent: e.target.value })} /></Field>
                  <Field label="Plan type"><input value={planForm.policy_type} onChange={(e) => setPlanForm({ ...planForm, policy_type: e.target.value })} /></Field>
                  <label className="hb-check"><input type="checkbox" checked={planForm.requires_preauthorization} onChange={(e) => setPlanForm({ ...planForm, requires_preauthorization: e.target.checked })} /> Requires preauthorization</label>
                  <button className="hb-primary" disabled={saving || !data.insurers.length}><Plus size={16} /> Create plan</button>
                </form></Panel>
              </div>
              <Panel title="Registered providers and plans">
                <div className="hb-record-list">{data.insurers.map((i) => <div className="hb-record hb-record-block" key={i.id}><div><strong>{i.name}</strong><small>{i.contract_reference || "No contract reference"} · {i.claims_email || "No claims email"}</small><div className="hb-chip-row">{data.plans.filter((p) => p.provider === i.id).map((p) => <span className="hb-chip" key={p.id}>{p.name} · {p.default_coverage_percent}%</span>)}</div></div></div>)}{!data.insurers.length && <Empty text="No insurance providers registered." />}</div>
              </Panel>
            </div>
          )}

          {tab === "services" && (
            <div className="hb-two-column">
              <div className="hb-stack">
                <Panel title="Add hospital service"><form className="hb-form" onSubmit={(e) => { e.preventDefault(); submitService(); }}>
                  <Field label="Service code"><input required value={serviceForm.code} onChange={(e) => setServiceForm({ ...serviceForm, code: e.target.value })} /></Field>
                  <Field label="Service name"><input required value={serviceForm.name} onChange={(e) => setServiceForm({ ...serviceForm, name: e.target.value })} /></Field>
                  <Field label="Category"><select value={serviceForm.category} onChange={(e) => setServiceForm({ ...serviceForm, category: e.target.value })}>{["CONSULTATION","LABORATORY","IMAGING","PROCEDURE","MEDICATION","OTHER"].map((v) => <option key={v} value={v}>{v.replaceAll("_"," ")}</option>)}</select></Field>
                  <Field label={`Standard price (${currency})`}><input type="number" min="0" step="0.01" value={serviceForm.standard_price} onChange={(e) => setServiceForm({ ...serviceForm, standard_price: e.target.value })} /></Field>
                  <button className="hb-primary" disabled={saving}><Plus size={16} /> Add service</button>
                </form></Panel>
                <Panel title="Set insurer-specific tariff"><form className="hb-form" onSubmit={(e) => { e.preventDefault(); submitTariff(); }}>
                  <Field label="Insurance provider"><select required value={tariffForm.provider} onChange={(e) => setTariffForm({ ...tariffForm, provider: e.target.value, plan: "" })}><option value="">Select provider</option>{data.insurers.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></Field>
                  <Field label="Insurance plan (optional)"><select value={tariffForm.plan} onChange={(e) => setTariffForm({ ...tariffForm, plan: e.target.value })}><option value="">All plans for provider</option>{data.plans.filter((p) => String(p.provider) === String(tariffForm.provider)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
                  <Field label="Service"><select required value={tariffForm.service} onChange={(e) => setTariffForm({ ...tariffForm, service: e.target.value })}><option value="">Select service</option>{activeServices.map((s) => <option key={s.id} value={s.id}>{s.code} — {s.name}</option>)}</select></Field>
                  <Field label={`Negotiated price (${currency})`}><input required type="number" min="0" step="0.01" value={tariffForm.negotiated_price} onChange={(e) => setTariffForm({ ...tariffForm, negotiated_price: e.target.value })} /></Field>
                  <Field label="Effective from"><input required type="date" value={tariffForm.effective_from} onChange={(e) => setTariffForm({ ...tariffForm, effective_from: e.target.value })} /></Field>
                  <button className="hb-primary" disabled={saving || !data.insurers.length || !activeServices.length}><Plus size={16} /> Save tariff</button>
                </form></Panel>
              </div>
              <Panel title="Service catalogue and tariffs">
                <div className="hb-record-list">{data.services.map((s) => <div className="hb-record hb-record-block" key={s.id}><div><strong>{s.name}</strong><small>{s.code} · {s.category.replaceAll("_"," ")} · Standard {money(s.standard_price, s.default_currency)}</small>{data.tariffs.filter((t) => t.service === s.id).map((t) => <div className="hb-tariff" key={t.id}>{t.provider_name}{t.plan_name ? ` / ${t.plan_name}` : ""}: <strong>{money(t.negotiated_price, t.currency)}</strong></div>)}</div></div>)}{!data.services.length && <Empty text="No services in the catalogue." />}</div>
              </Panel>
            </div>
          )}

          {tab === "bills" && (
            <div className="hb-two-column">
              <Panel title="Create patient bill" subtitle="The patient and insurer portions become separate existing customer invoices and AR balances.">
                <form className="hb-form" onSubmit={(e) => { e.preventDefault(); submitBill(); }}>
                  <Field label="Bill number"><input required value={billForm.bill_number} onChange={(e) => setBillForm({ ...billForm, bill_number: e.target.value })} /></Field>
                  <Field label="Patient"><select required value={billForm.patient} onChange={(e) => { const p = data.patients.find((x) => String(x.id) === e.target.value); setBillForm({ ...billForm, patient: e.target.value, insurance_plan: p?.insurance_plan ? String(p.insurance_plan) : "" }); }}><option value="">Select patient</option>{data.patients.map((p) => <option key={p.id} value={p.id}>{p.patient_number} — {p.name}</option>)}</select></Field>
                  <Field label="Insurance plan"><select value={billForm.insurance_plan} onChange={(e) => setBillForm({ ...billForm, insurance_plan: e.target.value })}><option value="">Self-pay / no insurance</option>{plansForPatient.map((p) => <option key={p.id} value={p.id}>{p.provider_name} — {p.name}</option>)}</select></Field>
                  <div className="hb-form-row"><Field label="Invoice date"><input type="date" required value={billForm.invoice_date} onChange={(e) => setBillForm({ ...billForm, invoice_date: e.target.value })} /></Field><Field label="Due date"><input type="date" required value={billForm.due_date} onChange={(e) => setBillForm({ ...billForm, due_date: e.target.value })} /></Field></div>
                  <div className="hb-inline-line">
                    <Field label="Service"><select value={billLine.service} onChange={(e) => setBillLine({ ...billLine, service: e.target.value })}><option value="">Select service</option>{activeServices.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
                    <Field label="Qty"><input type="number" min="0.01" step="0.01" value={billLine.quantity} onChange={(e) => setBillLine({ ...billLine, quantity: e.target.value })} /></Field>
                    <Field label={`Unit price (${currency}, optional)`}><input type="number" min="0" step="0.01" value={billLine.unit_price} onChange={(e) => setBillLine({ ...billLine, unit_price: e.target.value })} /></Field>
                    <button type="button" className="hb-add-line" onClick={addBillLine}><Plus size={16} /> Add</button>
                  </div>
                  <div className="hb-bill-lines">{billLines.map((line, index) => { const service = data.services.find((s) => String(s.id) === String(line.service)); return <div key={`${line.service}-${index}`}><span>{service?.name || "Service"} × {line.quantity}</span><button type="button" onClick={() => setBillLines((current) => current.filter((_, i) => i !== index))}>Remove</button></div>; })}{!billLines.length && <small>Add one or more services to the bill.</small>}</div>
                  <Field label="Notes"><textarea rows="2" value={billForm.notes} onChange={(e) => setBillForm({ ...billForm, notes: e.target.value })} /></Field>
                  <button className="hb-primary" disabled={saving || !billLines.length}><FilePlus2 size={16} /> Issue bill & post invoices</button>
                </form>
              </Panel>
              <Panel title={`Hospital bills — ${currency}`}>
                <div className="hb-record-list">{data.bills.map((b) => <div className="hb-record hb-record-block" key={b.id}><div><strong>{b.bill_number} · {b.patient_name}</strong><small>{b.insurer_name || "Self-pay"} · {b.invoice_date}</small><div className="hb-amount-row"><span>Total <b>{money(b.gross_amount, b.currency)}</b></span><span>Patient <b>{money(b.patient_amount, b.currency)}</b></span><span>Insurer <b>{money(b.insurer_amount, b.currency)}</b></span></div><small>Patient invoice: {b.patient_invoice_number || "—"} · Insurer invoice: {b.insurer_invoice_number || "—"}</small></div><Status value={b.status} /></div>)}{!data.bills.length && <Empty text={`No bills issued in ${currency}.`} />}</div>
              </Panel>
            </div>
          )}

          {tab === "claims" && (
            <div className="hb-claims-workspace">
              <div className="hb-claims-intro">
                <div>
                  <span className="hb-eyebrow">RECEIVABLES MANAGEMENT</span>
                  <h2>Insurance claims</h2>
                  <p>Track claims sent to insurers, record payments and monitor the amount still owed to your hospital.</p>
                </div>
                <div className="hb-claims-total"><span>Total outstanding</span><strong>{money(totalOutstandingClaims, currency)}</strong><small>Across {data.claims.length} claims</small></div>
              </div>

              <div className="hb-claim-summary">
                <div className="hb-claim-summary-card"><span className="hb-summary-icon hb-summary-blue"><ClipboardList size={18} /></span><div><small>All claims</small><strong>{data.claims.length}</strong></div></div>
                <div className="hb-claim-summary-card"><span className="hb-summary-icon hb-summary-amber"><Clock3 size={18} /></span><div><small>Submitted</small><strong>{submittedClaims}</strong></div></div>
                <div className="hb-claim-summary-card"><span className="hb-summary-icon hb-summary-green"><CheckCircle2 size={18} /></span><div><small>Paid</small><strong>{paidClaims}</strong></div></div>
                <div className="hb-claim-summary-card"><span className="hb-summary-icon hb-summary-red"><AlertCircle size={18} /></span><div><small>Awaiting payment</small><strong>{activeClaims}</strong></div></div>
              </div>

              <section className="hb-panel hb-claims-panel">
                <header className="hb-claims-panel-header">
                  <div><h2>Claim register</h2><p>Claim receivables are linked to the insurer's customer invoice in Accounts Receivable.</p></div>
                  <span className="hb-register-count">{filteredClaims.length} {filteredClaims.length === 1 ? "claim" : "claims"}</span>
                </header>
                <div className="hb-claim-toolbar">
                  <label className="hb-claim-search"><Search size={16} /><input value={claimSearch} onChange={(e) => setClaimSearch(e.target.value)} placeholder="Search claim, patient or insurer" /></label>
                  <label className="hb-claim-filter"><SlidersHorizontal size={15} /><select value={claimStatusFilter} onChange={(e) => setClaimStatusFilter(e.target.value)}><option value="ALL">All statuses</option><option value="DRAFT">Draft</option><option value="SUBMITTED">Submitted</option><option value="APPROVED">Approved</option><option value="PAID">Paid</option><option value="REJECTED">Rejected</option></select></label>
                </div>
                <div className="hb-claims-list">{filteredClaims.map((claim) => {
                  const payment = claimPayment[claim.id] || { amount: "", payment_date: today(), payment_method: "BANK", reference: "" };
                  return <article className="hb-claim-card" key={claim.id}>
                    <div className="hb-claim-topline">
                      <div className="hb-claim-identity"><span className="hb-claim-file-icon"><ShieldCheck size={18} /></span><div><strong>{claim.claim_number}</strong><small>{claim.patient_name} <span>·</span> {claim.provider_name}</small></div></div>
                      <Status value={claim.status} />
                    </div>
                    <div className="hb-claim-reference">Insurance invoice <strong>{claim.invoice_number || "—"}</strong></div>
                    <div className="hb-claim-financials">
                      <div><span>Claimed amount</span><strong>{money(claim.claimed_amount, claim.currency || currency)}</strong></div>
                      <div><span>Outstanding balance</span><strong className={Number(claim.outstanding_balance) > 0 ? "hb-outstanding-value" : "hb-settled-value"}>{money(claim.outstanding_balance, claim.currency || currency)}</strong></div>
                    </div>
                    <div className="hb-claim-actions">
                      <button type="button" className="hb-action-submit" onClick={() => updateClaim(claim, "SUBMITTED")} disabled={saving || claim.status !== "DRAFT"}>Mark submitted</button>
                      <button type="button" className="hb-action-approve" onClick={() => updateClaim(claim, "APPROVED")} disabled={saving || ["PAID","REJECTED"].includes(claim.status)}>Approve</button>
                      <button type="button" className="hb-action-reject" onClick={() => updateClaim(claim, "REJECTED")} disabled={saving || ["PAID","REJECTED"].includes(claim.status)}>Reject</button>
                    </div>
                    {Number(claim.outstanding_balance) > 0 && claim.status !== "REJECTED" && <div className="hb-payment-section">
                      <div className="hb-payment-heading"><div><strong>Record insurer payment</strong><small>Enter the amount received from {claim.provider_name}.</small></div></div>
                      <div className="hb-payment-form">
                        <label><span>Amount received</span><input aria-label="Payment amount" type="number" min="0.01" step="0.01" placeholder="0.00" value={payment.amount} onChange={(e) => setClaimPayment((current) => ({ ...current, [claim.id]: { ...payment, amount: e.target.value } }))} /></label>
                        <label><span>Payment date</span><input aria-label="Payment date" type="date" value={payment.payment_date} onChange={(e) => setClaimPayment((current) => ({ ...current, [claim.id]: { ...payment, payment_date: e.target.value } }))} /></label>
                        <label><span>Payment method</span><select aria-label="Payment method" value={payment.payment_method} onChange={(e) => setClaimPayment((current) => ({ ...current, [claim.id]: { ...payment, payment_method: e.target.value } }))}><option value="BANK">Bank</option><option value="CASH">Cash</option><option value="MOBILE_MONEY">Mobile money</option><option value="CARD">Card</option></select></label>
                        <button type="button" className="hb-primary" onClick={() => payClaim(claim)} disabled={saving}><BadgeDollarSign size={16} /> Record payment</button>
                      </div>
                    </div>}
                  </article>;
                })}{!filteredClaims.length && <Empty text={data.claims.length ? "No claims match your search or selected status." : "No insurance claims have been generated yet. Create a patient bill with insurance coverage to generate a claim."} />}</div>
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Stat({ icon, label, value, detail }) { return <div className="hb-stat"><span className="hb-stat-icon">{icon}</span><small>{label}</small><strong>{value}</strong>{detail && <span>{detail}</span>}</div>; }
function Panel({ title, subtitle, children }) { return <section className="hb-panel"><header><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div></header>{children}</section>; }
function Field({ label, children }) { return <label className="hb-field"><span>{label}</span>{children}</label>; }
function Empty({ text }) { return <div className="hb-empty">{text}</div>; }
function EmptyRow({ columns, text }) { return <tr><td colSpan={columns}><Empty text={text} /></td></tr>; }
function Status({ value }) { return <span className={`hb-status hb-status-${String(value || "").toLowerCase()}`}>{String(value || "").replaceAll("_", " ")}</span>; }
