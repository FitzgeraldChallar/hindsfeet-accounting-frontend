import { Link, Navigate } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Headset,
  LockKeyhole,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useCompany } from "../../context/CompanyContext";

const FEATURE_LABELS = {
  core_accounting: "Core Accounting",
  sales_invoicing: "Sales and Invoicing",
  purchases_expenses: "Purchases and Expenses",
  banking: "Banking",
  standard_reports: "Standard Reports",
  accounts_receivable: "Accounts Receivable",
  accounts_payable: "Accounts Payable",
  inventory: "Inventory Management",
  payroll: "Payroll",
  expanded_reports: "Expanded Reports",
  gas_operations: "Gas Operations",
  lra_tax_automation: "LRA Tax Automation",
  hospital_billing: "Hospital Billing & Insurance Management",
};

export default function FeatureRoute({ feature, children, hospitalOnly = false }) {
  const {
    loading,
    currentCompany,
    subscription,
    subscriptionFeatures,
    workspaceLoading,
  } = useCompany();

  if (loading || workspaceLoading) {
    return <div className="page-loading">Checking your subscription access...</div>;
  }

  if (!currentCompany) {
    return <Navigate to="/companies" replace />;
  }

  const active = Boolean(subscription?.is_currently_active);
  const isHospital = String(currentCompany?.business_type || "").toUpperCase() === "HOSPITAL";
  const isCustomPlan = String(subscription?.plan_code || "").toUpperCase() === "CUSTOM";
  const hospitalEligible = !hospitalOnly || (isHospital && isCustomPlan);
  const allowed = active && Boolean(subscriptionFeatures?.[feature]) && hospitalEligible;

  if (allowed) return children;

  const featureName = FEATURE_LABELS[feature] || "This feature";
  const status = String(subscription?.status || "PENDING").toUpperCase();
  const planName = subscription?.plan_name || "No active plan";
  const isPending = status === "PENDING";
  const hasPlan = Boolean(subscription?.plan_name);

  const title = isPending
    ? "Your subscription is awaiting activation"
    : hasPlan
      ? `${featureName} isn't included in your plan`
      : "A subscription is required to access this module";

  const description = isPending
    ? `Your organization is currently assigned to the ${planName} plan. Hindsfeet will activate your subscription once the payment and account details have been verified.`
    : hasPlan
      ? `Your organization is currently on the ${planName} plan. Contact Hindsfeet to discuss an upgrade and get access to ${featureName}.`
      : `Your organization doesn't currently have an active subscription. Contact Hindsfeet to review the available plans and activate access.`;

  return (
    <section className="feature-access-page" aria-labelledby="feature-access-title">
      <div className="feature-access-orb feature-access-orb-one" aria-hidden="true" />
      <div className="feature-access-orb feature-access-orb-two" aria-hidden="true" />

      <div className="feature-access-card">
        <div className="feature-access-main">
          <div className="feature-access-icon-wrap">
            <div className="feature-access-icon">
              <LockKeyhole size={27} strokeWidth={1.8} />
            </div>
            <span className="feature-access-icon-sparkle"><Sparkles size={15} /></span>
          </div>

          <div className="feature-access-eyebrow">
            <span className="feature-access-eyebrow-line" />
            SUBSCRIPTION &amp; PLAN ACCESS
          </div>

          <h1 id="feature-access-title">{title}</h1>
          <p className="feature-access-description">{description}</p>

          <div className="feature-access-feature-tag">
            <LockKeyhole size={14} />
            <span>{featureName}</span>
            <span className="feature-access-tag-divider" />
            <span>{isPending ? "Awaiting activation" : "Restricted by plan"}</span>
          </div>

          <div className="feature-access-actions">
            <Link to="/subscription" className="feature-access-primary">
              View subscription
              <ArrowRight size={17} />
            </Link>
            <Link to="/support" className="feature-access-secondary">
              <Headset size={17} />
              Contact support
              <ArrowUpRight size={14} />
            </Link>
          </div>
        </div>

        <aside className="feature-access-aside">
          <div className="feature-access-aside-top">
            <div className="feature-access-aside-icon"><ShieldCheck size={20} /></div>
            <span>YOUR WORKSPACE</span>
          </div>

          <div className="feature-access-plan-label">CURRENT SUBSCRIPTION</div>
          <div className="feature-access-plan-name">{planName}</div>
          <div className={`feature-access-status ${isPending ? "is-pending" : active ? "is-active" : "is-inactive"}`}>
            <span className="feature-access-status-dot" />
            {isPending ? "Pending activation" : active ? "Active subscription" : "Inactive subscription"}
          </div>

          <div className="feature-access-aside-divider" />

          <div className="feature-access-assurance">
            <BadgeCheck size={17} />
            <p>Your company data remains secure and unchanged. Access can be enabled without recreating your workspace.</p>
          </div>
          <div className="feature-access-company">{currentCompany?.name || "Your organization"}</div>
        </aside>
      </div>

      <p className="feature-access-footnote">
        Need help choosing a plan? The Hindsfeet team can help you find the right access for your organization.
      </p>
    </section>
  );
}
