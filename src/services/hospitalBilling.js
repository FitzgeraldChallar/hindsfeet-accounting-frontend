import { api } from "./api";

const base = "/api/hospital-billing";

function companyQuery(companyId, currency) {
  const params = new URLSearchParams({ company: String(companyId) });
  if (currency) params.set("currency", currency);
  return `?${params.toString()}`;
}

export const hospitalBillingApi = {
  patients: (companyId) => api.get(`${base}/patients/${companyQuery(companyId)}`),
  createPatient: (data) => api.post(`${base}/patients/`, data),
  insurers: (companyId) => api.get(`${base}/insurers/${companyQuery(companyId)}`),
  createInsurer: (data) => api.post(`${base}/insurers/`, data),
  plans: (companyId) => api.get(`${base}/plans/${companyQuery(companyId)}`),
  createPlan: (data) => api.post(`${base}/plans/`, data),
  services: (companyId) => api.get(`${base}/services/${companyQuery(companyId)}`),
  createService: (data) => api.post(`${base}/services/`, data),
  tariffs: (companyId, currency) => api.get(`${base}/tariffs/${companyQuery(companyId, currency)}`),
  createTariff: (data) => api.post(`${base}/tariffs/`, data),
  bills: (companyId, currency) => api.get(`${base}/bills/${companyQuery(companyId, currency)}`),
  createBill: (data) => api.post(`${base}/bills/`, data),
  claims: (companyId, currency) => api.get(`${base}/claims/${companyQuery(companyId, currency)}`),
  updateClaim: (id, data) => api.patch(`${base}/claims/${id}/`, data),
  recordClaimPayment: (id, data) => api.post(`${base}/claims/${id}/payments/`, data),
};
