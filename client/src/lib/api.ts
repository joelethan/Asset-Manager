import { actingSchoolHeader } from "./acting-school";

/** Fired when the backend refuses a request because terms must be accepted (TermsGate listens). */
export const TERMS_REQUIRED_EVENT = "atom:terms-required";
/** Fired when the school is read-only because its subscription ended (SubscriptionBanner listens). */
export const SUBSCRIPTION_READ_ONLY_EVENT = "atom:subscription-read-only";
function announceBlock(res: Response) {
  if (typeof window === "undefined") return;
  res
    .clone()
    .json()
    .then((p) => {
      const reason = p?.error?.reason;
      if (reason === "TERMS_NOT_ACCEPTED") window.dispatchEvent(new Event(TERMS_REQUIRED_EVENT));
      if (reason === "SUBSCRIPTION_READ_ONLY") {
        window.dispatchEvent(new CustomEvent(SUBSCRIPTION_READ_ONLY_EVENT, { detail: p?.error?.message }));
      }
    })
    .catch(() => undefined);
}

/** Fired when the server no longer accepts the signed-in session (ProfileProvider signs out). */
export const SESSION_EXPIRED_EVENT = "atom:session-expired";
// Sign-in screens get 401 for wrong passwords; that's not an expired session.
const AUTH_FORMS = /^\/auth\/(login|logout|register|forgot-password|reset-password|resend-verification|verify-email)/;
function checkSession(endpoint: string, res: Response, sentToken: string | null) {
  if (res.status === 401 && sentToken && !AUTH_FORMS.test(endpoint) && typeof window !== "undefined") {
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
  }
}

const baseUrl = (import.meta.env.VITE_API_BASE_URL as string) || "http://localhost:3000/api";

export const apiClient = {
  async request(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<Response> {
    const url = `${baseUrl}${endpoint}`;
    const token = typeof window !== "undefined" ? localStorage.getItem("access_token") : null;
    const res = await fetch(url, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...actingSchoolHeader(),
        ...options.headers,
      },
      credentials: "include",
    });
    if (res.status === 403) announceBlock(res);
    checkSession(endpoint, res, token);
    return res;
  },

  async get(endpoint: string) {
    return this.request(endpoint, { method: "GET" });
  },

  async download(endpoint: string) {
    const url = `${baseUrl}${endpoint}`;
    const token = typeof window !== "undefined" ? localStorage.getItem("access_token") : null;
    const res = await fetch(url, {
      method: "GET",
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...actingSchoolHeader(),
      },
      credentials: "include",
    });
    checkSession(endpoint, res, token);
    return res;
  },

  async post(endpoint: string, data?: unknown) {
    return this.request(endpoint, {
      method: "POST",
      body: data ? JSON.stringify(data) : undefined,
    });
  },

  // Post a FormData payload (multipart/form-data).
  // Do NOT set Content-Type header so the browser can add boundary.
  async postForm(endpoint: string, formData: FormData) {
    const url = `${baseUrl}${endpoint}`;
    const token = typeof window !== "undefined" ? localStorage.getItem("access_token") : null;
    const res = await fetch(url, {
      method: "POST",
      body: formData,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...actingSchoolHeader(),
      },
      credentials: "include",
    });
    checkSession(endpoint, res, token);
    return res;
  },

  async patch(endpoint: string, data?: unknown) {
    return this.request(endpoint, {
      method: "PATCH",
      body: data ? JSON.stringify(data) : undefined,
    });
  },

  async put(endpoint: string, data?: unknown) {
    return this.request(endpoint, {
      method: "PUT",
      body: data ? JSON.stringify(data) : undefined,
    });
  },

  async delete(endpoint: string) {
    return this.request(endpoint, { method: "DELETE" });
  },
};

// Auth endpoints
export const authApi = {
  login: (email: string, password: string) =>
    apiClient.post("/auth/login", { email, password }),
  register: (data: unknown) => apiClient.post("/auth/register", data),
  profile: () => apiClient.get("/auth/profile"),
  logout: () => apiClient.post("/auth/logout"),
  // Request the server to resend the email verification link for the current user
  resendVerification: () => apiClient.post("/auth/resend-verification"),
  /** For people who can't sign in until they verify; same answer whether or not the account exists. */
  resendVerificationByEmail: (email: string) => apiClient.post("/auth/resend-verification/by-email", { email }),
  forgotPassword: (email: string) =>
    apiClient.post("/auth/forgot-password", { email }),
  resetPassword: (token: string, newPassword: string, legalDocumentIds?: string[]) =>
    apiClient.post("/auth/reset-password", { token, newPassword, ...(legalDocumentIds?.length ? { legalDocumentIds } : {}) }),
  changePassword: (currentPassword: string, newPassword: string) =>
    apiClient.post("/auth/change-password", { currentPassword, newPassword }),
};

// Schools endpoints
export const schoolsApi = {
  list: () => apiClient.get("/schools"),
  create: (data: unknown) => apiClient.post("/schools", data),
  get: (id: string) => apiClient.get(`/schools/${id}`),
  /** logoUrl: an image uploaded through Atom, or "" to remove it */
  update: (id: string, data: { logoUrl?: string; name?: string; motto?: string; address?: string; phone?: string; email?: string; usesStreams?: boolean; chatsEnabled?: boolean; attendanceEnabled?: boolean }) => apiClient.patch(`/schools/${id}`, data),
  /** Support (SUPER_ADMIN) only: switch a school's billing module on or off */
  setBillingEnabled: (id: string, billingEnabled: boolean) => apiClient.patch(`/schools/${id}`, { billingEnabled }),
};

// Term Templates endpoints
export const termTemplatesApi = {
  list: (schoolId: string) =>
    apiClient.get(`/schools/${schoolId}/term-templates`),
  create: (schoolId: string, data: unknown) =>
    apiClient.post(`/schools/${schoolId}/term-templates`, data),
  get: (schoolId: string, id: string) =>
    apiClient.get(`/schools/${schoolId}/term-templates/${id}`),
  update: (schoolId: string, id: string, data: unknown) =>
    apiClient.patch(`/schools/${schoolId}/term-templates/${id}`, data),
  delete: (schoolId: string, id: string) =>
    apiClient.delete(`/schools/${schoolId}/term-templates/${id}`),
};

// Academic Years endpoints
export const academicYearsApi = {
  list: (schoolId: string) =>
    apiClient.get(`/schools/${schoolId}/years`),
  create: (schoolId: string, data: unknown) =>
    apiClient.post(`/schools/${schoolId}/years`, data),
  updateStatus: (yearId: string, status: unknown) =>
    apiClient.patch(`/years/${yearId}/status`, { status }),
};

// Terms endpoints
export const termsApi = {
  list: (yearId: string) => apiClient.get(`/years/${yearId}/terms`),
  /** Sets one term's dates in a year; the year's dates follow its first and last terms. */
  update: (yearId: string, termId: string, data: { startDate: string; endDate: string }) =>
    apiClient.patch(`/years/${yearId}/terms/${termId}`, data),
};

// Classroom Definitions endpoints
export const classroomDefinitionsApi = {
  list: (schoolId: string) =>
    apiClient.get(`/schools/${schoolId}/classroom-definitions`),
  create: (schoolId: string, data: unknown) =>
    apiClient.post(`/schools/${schoolId}/classroom-definitions`, data),
  get: (schoolId: string, id: string) =>
    apiClient.get(`/classroom-definitions/${id}`),
  update: (schoolId: string, id: string, data: unknown) =>
    apiClient.patch(`/classroom-definitions/${id}`, data),
  delete: (schoolId: string, id: string) =>
    apiClient.delete(`/classroom-definitions/${id}`),
  /** Split a class into streams: S1 + "East" -> "S1 East" */
  addStream: (id: string, streamName: string) => apiClient.post(`/classroom-definitions/${id}/streams`, { streamName }),
  renameStream: (id: string, streamName: string) => apiClient.patch(`/classroom-definitions/${id}`, { streamName }),
  /** The teacher who manages the class (or stream); null clears it */
  setClassTeacher: (id: string, teacherId: string | null) => apiClient.patch(`/classroom-definitions/${id}/class-teacher`, { teacherId }),
};

// Enrollments endpoints
export const enrollmentsApi = {
  /** Everyone in one class that year (see EnrolledClass), each with their outcome */
  list: (yearId: string, schoolId: string, classroomDefinitionId: string) =>
    apiClient.get(
      `/students/enrolled/by-classroom?schoolId=${schoolId}&academicYearId=${yearId}&classroomDefinitionId=${encodeURIComponent(classroomDefinitionId)}`,
    ),
  delete: (enrollmentId: string) =>
    apiClient.delete(`/enrollments/${enrollmentId}`),
  create: (definitionId: string, schoolId: string, data: unknown) =>
    apiClient.post(`/classroom-definitions/${definitionId}/enrollments?schoolId=${schoolId}`, data),
  bulkCreate: (yearId: string, definitionId: string, schoolId: string, data: unknown) =>
    apiClient.post(`/years/${yearId}/classroom-definitions/${definitionId}/enrollments/bulk?schoolId=${schoolId}`, data),
  enrolledStudents: (schoolId: string, assessmentId: string) =>
    apiClient.get(`/schools/${schoolId}/assessments/${assessmentId}/enrolled-students`),
};

export const studentsApi = {
  list: (schoolId: string) =>
    apiClient.get(`/students/new?schoolId=${schoolId}`),
  create: (schoolId: string, data: unknown) =>
    apiClient.post(`/students?schoolId=${schoolId}`, data),
  templateDownload: () => apiClient.get(`/students/import/template`),
  importStudents: (schoolId: string, formData: FormData) =>
    // Use postForm so multipart/form-data is sent correctly
    apiClient.postForm(`/students/import/validate?schoolId=${schoolId}`, formData),
  /** Every student with where they stand now (in a class / not enrolled / completed / left) */
  directory: (schoolId: string) => apiClient.get(`/students/directory?schoolId=${schoolId}`),
  /** The student left the school; ends their class placement (history kept) */
  markAsLeft: (schoolId: string, studentId: string, data: { date: string; reason: LeaveReason; note?: string }) =>
    apiClient.post(`/students/${studentId}/leave?schoolId=${schoolId}`, data),
  /** Class moves (promote / repeat / complete), newest first, with who made them */
  placementHistory: (studentId: string) => apiClient.get(`/students/${studentId}/placement-history`),
  /** Personal and contact details; blanks clear optional fields, dateOfBirth is DD-MM-YYYY */
  update: (studentId: string, data: Record<string, string | null>) => apiClient.patch(`/students/${studentId}`, data),
  updateIdentifiers: (studentId: string, data: { studentNo?: string; regNo?: string }) =>
    apiClient.patch(`/students/${studentId}/identifiers`, data),
  /** Move to the next class in a later year (promote) or repeat the same class (retain) */
  place: (
    action: "promote" | "retain",
    schoolId: string,
    studentId: string,
    data: { fromEnrollmentId: string; toYearId: string; toDefinitionId: string; actionDate: string; narration?: string },
  ) => apiClient.post(`/students/${studentId}/${action}?schoolId=${schoolId}`, data),
  /** Finish their level from its last class (e.g. Senior 4 = end of O-Level); history kept */
  complete: (schoolId: string, studentId: string, data: { fromEnrollmentId: string; actionDate: string }) =>
    apiClient.post(`/students/${studentId}/complete?schoolId=${schoolId}`, data),
  /** avatarUrl: a photo uploaded through Atom, or "" to remove it */
  updatePhoto: (studentId: string, avatarUrl: string) => apiClient.patch(`/students/${studentId}`, { avatarUrl }),
  studentDetails: (schoolId: string, studentNoOrRegNo: string) =>
    apiClient.get(`/students/identity/${studentNoOrRegNo}?schoolId=${schoolId}`),
  addGuardian: (studentId: string, data: unknown) =>
    apiClient.post(`/guardians/${studentId}/guardians`, data),
};

export const subjectsApi = {
  list: (schoolId: string) =>
    apiClient.get(`/schools/${schoolId}/subjects`),
  create: (schoolId: string, data: unknown) =>
    apiClient.post(`/schools/${schoolId}/subjects`, data),
  get: (schoolId: string, id: string) =>
    apiClient.get(`/schools/${schoolId}/subjects/${id}`),
  update: (schoolId: string, id: string, data: unknown) =>
    apiClient.patch(`/schools/${schoolId}/subjects/${id}`, data),
  delete: (schoolId: string, id: string) =>
    apiClient.delete(`/schools/${schoolId}/subjects/${id}`),
  /** Papers (assessment components) of a subject */
  addPaper: (schoolId: string, subjectId: string, data: { name: string; code?: string; type: string }) =>
    apiClient.post(`/schools/${schoolId}/subjects/${subjectId}/components`, data),
  updatePaper: (schoolId: string, subjectId: string, paperId: string, data: { name?: string; code?: string; type?: string }) =>
    apiClient.patch(`/schools/${schoolId}/subjects/${subjectId}/components/${paperId}`, data),
  removePaper: (schoolId: string, subjectId: string, paperId: string) =>
    apiClient.delete(`/schools/${schoolId}/subjects/${subjectId}/components/${paperId}`),
};

export const assessmentsApi = {
  list: (schoolId: string, yearId?: string, termItemId?: string) => {
    const params = new URLSearchParams();
    if (yearId) params.append('yearId', yearId);
    if (termItemId) params.append('termItemId', termItemId);
    const queryString = params.toString();
    return apiClient.get(`/schools/${schoolId}/assessments${queryString ? '?' + queryString : ''}`);
  },
  create: (schoolId: string, data: unknown) =>
    apiClient.post(`/schools/${schoolId}/assessments`, data),
  get: (schoolId: string, id: string) =>
    apiClient.get(`/schools/${schoolId}/assessments/${id}`),
  update: (schoolId: string, id: string, data: unknown) =>
    apiClient.patch(`/schools/${schoolId}/assessments/${id}`, data),
  delete: (schoolId: string, id: string) =>
    apiClient.delete(`/schools/${schoolId}/assessments/${id}`),
  /** Every student in the assessment's class with their mark (for entering and correcting marks) */
  markSheet: (schoolId: string, id: string) =>
    apiClient.get(`/schools/${schoolId}/assessments/${id}/mark-sheet`),
  getClassroomAssessments: (schoolId: string, yearId: string, termId: string, classroomDefinitionId: string) =>
    apiClient.get(`/schools/${schoolId}/assessments?yearId=${yearId}&termItemId=${termId}&definitionId=${classroomDefinitionId}`),
};

export const gradesApi = {
  /** Create, correct or clear (score null) an assessment's marks, all or nothing */
  saveMarks: (schoolId: string, data: { assessmentId: string; marks: { studentId: string; score: number | null; remarks?: string }[] }) =>
    apiClient.post(`/schools/${schoolId}/grades/marks`, data),
  bulkCreate: (schoolId: string, data: unknown) =>
    apiClient.post(`/schools/${schoolId}/grades/bulk`, data),
  getStructure: (schoolId: string) =>
    apiClient.get(`/schools/${schoolId}/structure`),
  fetchForAssessment: (schoolId: string, assessmentId: string) =>
    apiClient.get(`/schools/${schoolId}/grades?assessmentId=${assessmentId}`),
  resultsByIdentity: (schoolId: string, yearId: string, termId: string, identity: string) =>
    apiClient.get(`/schools/${schoolId}/results/by-identity?yearId=${yearId}&termId=${termId}&identity=${identity}`),
  resultsByClassroom: (schoolId: string, yearId: string, termId: string, definitionId: string) =>
    apiClient.get(`/schools/${schoolId}/results/by-classroom?yearId=${yearId}&termId=${termId}&definitionId=${definitionId}`),
};

export const guardiansApi = {
  create: (data: unknown) => apiClient.post(`/guardians`, data),
  getGuardians: (schoolId: string) => apiClient.get(`/guardians?schoolId=${schoolId}`),
  /** One page of guardians, searched/filtered/sorted on the server */
  directory: (
    schoolId: string,
    p: { page?: number; pageSize?: number; search?: string; classId?: string; studentId?: string; contact?: string; sort?: "asc" | "desc" },
  ) => {
    const q = new URLSearchParams({ schoolId });
    for (const [k, v] of Object.entries(p)) if (v !== undefined && v !== "") q.set(k, String(v));
    return apiClient.get(`/guardians/directory?${q.toString()}`);
  },
  /** Students no message can reach (no guardian, no primary, primary without email) */
  coverage: (schoolId: string, classId?: string) =>
    apiClient.get(`/guardians/coverage?schoolId=${encodeURIComponent(schoolId)}${classId ? `&classId=${encodeURIComponent(classId)}` : ""}`),
  delete: (guardianId: string) => apiClient.delete(`/guardians/${guardianId}`),
  update: (guardianId: string, data: unknown) => apiClient.patch(`/guardians/${guardianId}`, data),
  removeFromStudent: (studentId: string, guardianId: string) =>
    apiClient.delete(`/guardians/${studentId}/guardians/${guardianId}`),
  /** How a guardian is related to this student (per student) */
  updateRelation: (studentId: string, guardianId: string, relation: string) =>
    apiClient.patch(`/guardians/${studentId}/guardians/${guardianId}/relation`, { relation }),
  setPrimary: (studentId: string, guardianId: string) =>
    apiClient.patch(`/guardians/${studentId}/guardians/${guardianId}/set-primary`),
  /** Who a message to a whole class would reach */
  classMessagePreview: (schoolId: string, classId: string, mode: "primary" | "all") =>
    apiClient.get(`/schools/${schoolId}/guardians/class-messages/preview?classId=${encodeURIComponent(classId)}&mode=${mode}`),
  /** Email the guardians of every student in a class */
  sendClassMessage: (schoolId: string, body: { classId: string; mode: "primary" | "all"; subject: string; message: string; category?: string }) =>
    apiClient.post(`/schools/${schoolId}/guardians/class-messages`, body),
  /** Messages sent to one guardian, newest first (admins) */
  messages: (guardianId: string) => apiClient.get(`/guardians/${guardianId}/messages`),
  sendMessageToStudentGuardians: (studentId: string, data: unknown) =>
    apiClient.post(`/students/${studentId}/guardians/messages`, data),
};

export type DashboardScopeParams = { yearId?: string; termId?: string };
const dashboardQuery = (p: DashboardScopeParams) => {
  const q = new URLSearchParams();
  if (p.yearId) q.set("yearId", p.yearId);
  if (p.termId) q.set("termId", p.termId);
  const s = q.toString();
  return s ? `?${s}` : "";
};

export const dashboardApi = {
  summary: (schoolId: string, p: DashboardScopeParams) =>
    apiClient.get(`/dashboard/school/${schoolId}/summary${dashboardQuery(p)}`),
  finance: (schoolId: string, p: DashboardScopeParams) =>
    apiClient.get(`/dashboard/school/${schoolId}/finance${dashboardQuery(p)}`),
  students: (schoolId: string, p: DashboardScopeParams) =>
    apiClient.get(`/dashboard/school/${schoolId}/students${dashboardQuery(p)}`),
};

export const adminApi = {
  createSchoolAdmin: (data: unknown) => apiClient.post("/admins/school", data),
  listSchoolAdmins: (schoolId?: string) =>
    apiClient.get(`/admins/school${schoolId ? `?schoolId=${schoolId}` : ""}`),
  listSuperAdmins: () => apiClient.get("/admins/super"),
  triggerUserPasswordReset: (userId: string) =>
    apiClient.post(`/users/${userId}/reset-password`, {}),
};

// Users of the current school (school is taken from the logged-in user's token)
export const usersApi = {
  list: () => apiClient.get("/users"),
  create: (data: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    role: string;
    phone?: string;
  }) => apiClient.post("/users", data),
  /** Before adding someone: is the email new, an existing account to add back, or not possible here? */
  lookup: (email: string) => apiClient.get(`/users/lookup?email=${encodeURIComponent(email)}`),
  /** School admin: remove the person from the current school only (their account is kept). */
  removeFromSchool: (userId: string) => apiClient.delete(`/users/${userId}/membership`),
  /** School admin: change the person's role at the current school only. */
  changeRole: (userId: string, role: string) => apiClient.patch(`/users/${userId}/membership`, { role }),
};

// Support (SUPER_ADMIN): delete and restore users and schools (restorable for 6 months)
export const lifecycleApi = {
  deletedUsers: () => apiClient.get("/admin/deleted/users"),
  deletedSchools: () => apiClient.get("/admin/deleted/schools"),
  deleteUser: (userId: string, reason: string) =>
    apiClient.request(`/users/${userId}`, { method: "DELETE", body: JSON.stringify({ reason }) }),
  deleteSchool: (schoolId: string, reason: string) =>
    apiClient.request(`/schools/${schoolId}`, { method: "DELETE", body: JSON.stringify({ reason }) }),
  restoreUser: (userId: string, data: { reason: string; ticketNumber?: number }) =>
    apiClient.post(`/admin/users/${userId}/restore`, data),
  restoreSchool: (schoolId: string, data: { reason: string; ticketNumber?: number }) =>
    apiClient.post(`/admin/schools/${schoolId}/restore`, data),
};

export const reportCardsApi = {
  // Generate report cards (single, multiple, or classroom)
  generate: (schoolId: string, data: {
    academicYearId: string;
    termTemplateItemId: string;
    studentId?: string;
    studentIds?: string[];
    classroomDefinitionId?: string;
    includeRank?: boolean;
    autoPublish?: boolean;
  }) => apiClient.post(`/schools/${schoolId}/report-cards`, data),

  // Fetch list of report cards
  list: (schoolId: string) => apiClient.get(`/schools/${schoolId}/report-cards`),

  // Fetch specific report card details
  get: (schoolId: string, reportCardId: string) =>
    apiClient.get(`/schools/${schoolId}/report-cards/${reportCardId}`),

  // Publish a report card
  publish: (schoolId: string, reportCardId: string) =>
    apiClient.patch(`/schools/${schoolId}/report-cards/${reportCardId}/publish`),

  // Download PDF
  downloadPDF: (schoolId: string, reportCardId: string) =>
    apiClient.download(`/schools/${schoolId}/report-cards/${reportCardId}/pdf`),

  // Generate and download PDF in a single request
  downloadDirectly: (schoolId: string, data: {
    studentId: string;
    academicYearId: string;
    termTemplateItemId: string;
  }) => apiClient.post(`/schools/${schoolId}/report-cards/download`, data),

  /** A whole class's report cards in one PDF (all streams, or one stream) */
  downloadForClass: (schoolId: string, yearId: string, termId: string, definitionId: string, stream?: string) =>
    apiClient.download(
      `/schools/${schoolId}/report-cards/by-class/pdf?yearId=${yearId}&termId=${termId}&definitionId=${definitionId}${stream ? `&stream=${encodeURIComponent(stream)}` : ""}`,
    ),
  // Download PDF by student identity using the results endpoint
  downloadByIdentity: (
    schoolId: string,
    yearId: string,
    termId: string,
    identity: string,
  ) => apiClient.download(`/schools/${schoolId}/report-cards/by-identity/auto/pdf?yearId=${yearId}&termId=${termId}&identity=${identity}`),
};
// ) => apiClient.download(`/schools/${schoolId}/report-card-2/dummy/pdf?yearId=${yearId}&termId=${termId}&identity=${identity}`),
// ) => apiClient.download(`/schools/${schoolId}/report-cards/by-identity/auto/pdf?yearId=${yearId}&termId=${termId}&identity=${identity}`),

// Billing endpoints
export const billingApi = {
  options: (schoolId: string) => apiClient.get(`/schools/${schoolId}/billing/options`),

  listCategories: (schoolId: string) => apiClient.get(`/schools/${schoolId}/fee-categories`),
  createCategory: (schoolId: string, data: unknown) => apiClient.post(`/schools/${schoolId}/fee-categories`, data),
  updateCategory: (schoolId: string, id: string, data: unknown) =>
    apiClient.patch(`/schools/${schoolId}/fee-categories/${id}`, data),
  setCategoryActive: (schoolId: string, id: string, active: boolean) =>
    apiClient.post(`/schools/${schoolId}/fee-categories/${id}/${active ? "activate" : "deactivate"}`),
  seedDefaultCategories: (schoolId: string) => apiClient.post(`/schools/${schoolId}/fee-categories/seed-defaults`),

  listStructures: (schoolId: string, params: Record<string, string | undefined> = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => !!v) as [string, string][]).toString();
    return apiClient.get(`/schools/${schoolId}/fee-structures${qs ? `?${qs}` : ""}`);
  },
  createStructure: (schoolId: string, data: unknown) => apiClient.post(`/schools/${schoolId}/fee-structures`, data),
  updateStructure: (schoolId: string, id: string, data: unknown) =>
    apiClient.patch(`/schools/${schoolId}/fee-structures/${id}`, data),
  setStructureActive: (schoolId: string, id: string, active: boolean) =>
    apiClient.post(`/schools/${schoolId}/fee-structures/${id}/${active ? "activate" : "deactivate"}`),
  copyStructures: (schoolId: string, data: unknown) => apiClient.post(`/schools/${schoolId}/fee-structures/copy`, data),

  eligibleStudents: (schoolId: string, structureId: string) =>
    apiClient.get(`/schools/${schoolId}/fee-structures/${structureId}/eligible-students`),
  assignStudents: (schoolId: string, data: { fee_structure_id: string; student_ids: string[] }) =>
    apiClient.post(`/schools/${schoolId}/fee-assignments`, data),
  updateAssignment: (schoolId: string, id: string, data: unknown) =>
    apiClient.patch(`/schools/${schoolId}/fee-assignments/${id}`, data),
  removeAssignment: (schoolId: string, id: string) => apiClient.post(`/schools/${schoolId}/fee-assignments/${id}/remove`),

  previewInvoices: (schoolId: string, data: unknown) => apiClient.post(`/schools/${schoolId}/invoices/generate/preview`, data),
  generateInvoices: (schoolId: string, data: unknown) => apiClient.post(`/schools/${schoolId}/invoices/generate`, data),
  issueBatch: (schoolId: string, batchId: string) => apiClient.post(`/schools/${schoolId}/invoices/batches/${batchId}/issue`),
  discardBatch: (schoolId: string, batchId: string) => apiClient.delete(`/schools/${schoolId}/invoices/batches/${batchId}`),
  listInvoices: (schoolId: string, params: Record<string, string | undefined> = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => !!v) as [string, string][]).toString();
    return apiClient.get(`/schools/${schoolId}/invoices${qs ? `?${qs}` : ""}`);
  },
  getInvoice: (schoolId: string, id: string) => apiClient.get(`/schools/${schoolId}/invoices/${id}`),
  updateInvoice: (schoolId: string, id: string, data: unknown) => apiClient.patch(`/schools/${schoolId}/invoices/${id}`, data),
  issueInvoice: (schoolId: string, id: string) => apiClient.post(`/schools/${schoolId}/invoices/${id}/issue`),
  cancelInvoice: (schoolId: string, id: string, reason: string) =>
    apiClient.post(`/schools/${schoolId}/invoices/${id}/cancel`, { reason }),
  deleteInvoice: (schoolId: string, id: string) => apiClient.delete(`/schools/${schoolId}/invoices/${id}`),

  recordPayment: (schoolId: string, invoiceId: string, data: unknown, idempotencyKey: string) =>
    apiClient.request(`/schools/${schoolId}/invoices/${invoiceId}/payments`, {
      method: "POST",
      body: JSON.stringify(data),
      headers: { "Idempotency-Key": idempotencyKey },
    }),
  reversePayment: (schoolId: string, paymentId: string, reason: string) =>
    apiClient.post(`/schools/${schoolId}/payments/${paymentId}/reverse`, { reason }),
  listPayments: (schoolId: string, params: Record<string, string | undefined> = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => !!v) as [string, string][]).toString();
    return apiClient.get(`/schools/${schoolId}/payments${qs ? `?${qs}` : ""}`);
  },
  getReceipt: (schoolId: string, paymentId: string) => apiClient.get(`/schools/${schoolId}/payments/${paymentId}/receipt`),

  summary: (schoolId: string, params: Record<string, string | undefined> = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => !!v) as [string, string][]).toString();
    return apiClient.get(`/schools/${schoolId}/billing/summary${qs ? `?${qs}` : ""}`);
  },
  byClass: (schoolId: string, params: Record<string, string | undefined> = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => !!v) as [string, string][]).toString();
    return apiClient.get(`/schools/${schoolId}/billing/by-class${qs ? `?${qs}` : ""}`);
  },
  statement: (schoolId: string, studentId: string, academicYearId?: string) =>
    apiClient.get(`/schools/${schoolId}/students/${studentId}/statement${academicYearId ? `?academicYearId=${academicYearId}` : ""}`),
  exportCsv: (schoolId: string, kind: "invoices" | "payments", params: Record<string, string | undefined> = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => !!v) as [string, string][]).toString();
    return apiClient.download(`/schools/${schoolId}/billing/export/${kind}.csv${qs ? `?${qs}` : ""}`);
  },
};

/** "Ask Atom" chat (staff only). Answers stream as Server-Sent Events; see lib/chat-stream.ts. */
export const assistantApi = {
  startConversation: () => apiClient.post("/assistant/conversations"),
  conversations: () => apiClient.get("/assistant/conversations"),
  messages: (conversationId: string) => apiClient.get(`/assistant/conversations/${conversationId}/messages`),
  ask: (conversationId: string, question: string, page: string, signal?: AbortSignal) =>
    apiClient.request(`/assistant/conversations/${conversationId}/messages`, {
      method: "POST",
      body: JSON.stringify({ question, page }),
      headers: { Accept: "text/event-stream" },
      signal,
    }),
  feedback: (messageId: string, helpful: boolean) =>
    apiClient.post(`/assistant/messages/${messageId}/feedback`, { helpful }),
};

/** Support tickets: staff see their own (school admins: the school's); support sees all. */
export const supportApi = {
  list: (status?: string) => apiClient.get(`/support/tickets${status ? `?status=${status}` : ""}`),
  get: (id: string) => apiClient.get(`/support/tickets/${id}`),
  create: (data: { subject: string; description: string; category?: string }) => apiClient.post("/support/tickets", data),
  update: (id: string, data: { status?: string; reply?: string; internal?: boolean }) =>
    apiClient.patch(`/support/tickets/${id}`, data),
};

/** Atom's terms (Terms of Service, DPA, Privacy Policy, Acceptable Use Policy). */
export const legalApi = {
  current: () => apiClient.get("/legal/documents/current"),
  status: () => apiClient.get("/legal/status"),
  acceptForSchool: (data: { documentIds: string[]; signatoryName: string; signatoryTitle: string; confirmedAuthority: boolean }) =>
    apiClient.post("/legal/school-acceptance", data),
  acceptForUser: (documentIds: string[]) => apiClient.post("/legal/user-acceptance", { documentIds }),
};

/** Platform subscription (school -> Atom). Not school fees. */
export const subscriptionApi = {
  forSchool: (schoolId: string) => apiClient.get(`/schools/${schoolId}/subscription`),
  usage: (schoolId: string) => apiClient.get(`/schools/${schoolId}/usage`),
  credits: (schoolId: string) => apiClient.get(`/schools/${schoolId}/credits`),
  list: (params: { status?: string; search?: string; page?: number; pageSize?: number } = {}) => {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => v !== undefined && v !== "" && q.set(k, String(v)));
    return apiClient.get(`/platform/subscriptions${q.toString() ? `?${q}` : ""}`);
  },
  plans: () => apiClient.get("/platform/subscription-plans"),
  recordManualPayment: (
    schoolId: string,
    data: { planId: string; periods?: number; method: string; reference: string; amount?: string; note: string },
  ) => apiClient.post(`/platform/subscriptions/${schoolId}/manual-payment`, data),
  quotePlanChange: (schoolId: string, planId: string) =>
    apiClient.get(`/platform/subscriptions/${schoolId}/plan-change-quote?planId=${encodeURIComponent(planId)}`),
  changePlan: (schoolId: string, data: { planId: string; method?: string; reference?: string; amount?: string; note: string }) =>
    apiClient.post(`/platform/subscriptions/${schoolId}/change-plan`, data),
};

// Year-end class promotion (School Admins)
export interface PromotionDecision {
  studentId: string;
  action: "PROMOTE" | "RETAIN" | "COMPLETE";
  /** Promote only: which stream of the next class (when it has streams) */
  toDefinitionId?: string;
}
export interface PromotionPreview {
  fromYear: { id: string; name: string; start_date: string; end_date: string };
  fromClass: { id: string; name: string; level: string | null };
  /** PROMOTE: moves to nextClass. COMPLETE: last class of its level (e.g. Senior 4, Senior 6). */
  outcome: "PROMOTE" | "COMPLETE";
  nextClass: { id: string; name: string } | null;
  /** Where promoted students can go: the next class's streams, or the class itself when it has none */
  targets: { id: string; name: string; streamName: string | null }[];
  /** Pre-chosen for everyone (same-named stream, or the class without streams); null = choose per student */
  defaultTargetId: string | null;
  targetYears: { id: string; name: string; start_date: string; end_date: string }[];
  students: {
    studentId: string;
    enrollmentId: string;
    studentNo: string;
    regNo: string | null;
    firstName: string;
    lastName: string;
    avatarUrl: string | null;
    /** Average mark (%) for the year across all assessments; null when no marks yet */
    average: number | null;
    marksCount: number;
    /** Already placed in a later year (e.g. promoted individually) */
    placedIn: { yearId: string; className: string }[];
  }[];
}
export interface PromotionResult {
  studentId: string;
  name: string;
  action: PromotionDecision["action"];
  ok: boolean;
  message: string;
  /** For undo */
  fromEnrollmentId?: string;
  toEnrollmentId?: string;
}
export const promotionsApi = {
  /** Year-end progress for every class */
  overview: (fromYearId: string) => apiClient.get(`/promotions/overview?fromYearId=${fromYearId}`),
  preview: (fromYearId: string, fromDefinitionId: string) =>
    apiClient.get(`/promotions/preview?fromYearId=${fromYearId}&fromDefinitionId=${fromDefinitionId}`),
  apply: (data: { fromYearId: string; fromDefinitionId: string; toYearId?: string; actionDate: string; decisions: PromotionDecision[] }) =>
    apiClient.post(`/promotions/apply`, data),
  /** Reverse moves from an apply (within 24 hours, if nothing changed since) */
  undo: (moves: { fromEnrollmentId: string; toEnrollmentId?: string }[]) => apiClient.post(`/promotions/undo`, { moves }),
};

export interface PromotionOverview {
  year: { id: string; name: string };
  classes: {
    id: string;
    name: string;
    level: string | null;
    outcome: "PROMOTE" | "COMPLETE";
    nextClass: string | null;
    remaining: number;
    promoted: number;
    retained: number;
    completed: number;
  }[];
}
export interface PlacementHistoryEntry {
  id: string;
  action: "PROMOTE" | "RETAIN" | "COMPLETE" | "LEAVE";
  fromClass: string;
  fromYear: string;
  toClass: string | null;
  toYear: string | null;
  effectiveDate: string;
  note: string | null;
  by: string | null;
  at: string;
  undoneAt: string | null;
  undoneBy: string | null;
}

/** One class for one year, from enrollmentsApi.list */
export interface EnrolledClass {
  academicYear: { id: string; name: string; startDate: string; endDate: string };
  classroomDefinition: { id: string; name: string; level: string | null; isArchived: boolean };
  studentCount: number;
  students: {
    enrollmentId: string;
    startDate: string;
    /** active = in the class; promoted / retained / completed = left at the end of the year */
    outcome: { status: string; endDate: string | null; toClass: string | null; toYear: string | null };
    student: {
      id: string;
      studentNo: string | null;
      regNo: string | null;
      firstName: string;
      lastName: string;
      email: string | null;
      phone: string | null;
      gender: string | null;
      dateOfBirth: string | null;
      status: string | null;
      avatarUrl: string | null;
    };
  }[];
}

export type Standing = "IN_CLASS" | "NOT_ENROLLED" | "COMPLETED" | "LEFT";
export interface StudentPlacement {
  standing: Standing;
  className: string | null;
  yearName: string | null;
  /** When they left or completed */
  since: string | null;
}
export type LeaveReason = "TRANSFERRED" | "DROPPED_OUT" | "EXPELLED" | "OTHER";
export const LEAVE_REASON_LABELS: Record<LeaveReason, string> = {
  TRANSFERRED: "Transferred to another school",
  DROPPED_OUT: "Dropped out",
  EXPELLED: "Expelled",
  OTHER: "Other",
};

// Support view: sign-ins and time on Atom (super admins)
export interface ActivityUser {
  id: string;
  name: string;
  email: string;
  accountRole: string;
  isActive: boolean;
  schools: { id: string; name: string; role: string }[];
  lastSeen: string | null;
  onNow: boolean;
  sessions30d: number;
  activeSeconds30d: number;
  failedSignIns30d: number;
  /** Unusual signs: many failed sign-ins in a day, or a sign-in from a new country */
  flags: ({ kind: "FAILED_SIGN_INS"; count: number } | { kind: "NEW_COUNTRY"; country: string })[];
}
export type FailedReason = "BAD_PASSWORD" | "UNKNOWN_EMAIL" | "INACTIVE";
export type RegistrationFailureReason = "REGISTER_EMAIL_TAKEN" | "REGISTER_INVALID" | "REGISTER_ERROR";
export interface FailedRegistration {
  at: string;
  email: string;
  reason: RegistrationFailureReason;
  device: string;
  location: string | null;
  ipAddress: string | null;
}
export interface FailedSignIn {
  at: string;
  email?: string;
  userId?: string | null;
  reason: FailedReason;
  device: string;
  location: string | null;
  ipAddress: string | null;
  /** 10+ failures from this IP in a day */
  busyIp?: boolean;
}
export type SessionStatus = "ON_NOW" | "IDLE" | "SIGNED_OUT" | "PASSWORD_CHANGED" | "REVOKED" | "ENDED" | "TIMED_OUT";
export interface ActivitySessions {
  user: { id: string; name: string; email: string };
  failures: FailedSignIn[];
  sessions: {
    /** First sign-in from this country for this person */
    newCountry: boolean;
    id: string;
    signedInAt: string;
    lastActiveAt: string | null;
    activeSeconds: number;
    device: string;
    location: string | null;
    ipAddress: string | null;
    school: string | null;
    status: SessionStatus;
    endedAt: string | null;
  }[];
}
export const activityApi = {
  users: () => apiClient.get("/platform/activity/users"),
  sessions: (userId: string) => apiClient.get(`/platform/activity/users/${userId}/sessions`),
  failures: () => apiClient.get("/platform/activity/failures"),
  failedRegistrations: () => apiClient.get("/platform/activity/failed-registrations"),
  /** Sign one session out (it stops working at once) */
  revoke: (sessionId: string) => apiClient.post(`/platform/activity/sessions/${sessionId}/revoke`),
  /** Sign a person out everywhere */
  revokeAll: (userId: string) => apiClient.post(`/platform/activity/users/${userId}/revoke-all`),
};

// Sign-up approval (support only): self-registered accounts can't create a school until approved
export type ApprovalStatus = "PENDING" | "APPROVED" | "REJECTED";
export interface Signup {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  phone: string | null;
  email_verified: boolean;
  created_at: string;
  approval_status: ApprovalStatus;
  approval_decided_at: string | null;
  approval_decided_by: string | null;
  approval_reason: string | null;
}
export const signupsApi = {
  list: (status: ApprovalStatus) => apiClient.get(`/support/signups?status=${status}`),
  decide: (id: string, decision: "APPROVE" | "REJECT", reason?: string) =>
    apiClient.patch(`/support/signups/${id}`, { decision, ...(reason ? { reason } : {}) }),
};

// Audit trail
export type AuditScope = "mine" | "school" | "all";
export type AuditAction = "CREATE" | "UPDATE" | "DELETE" | "VIEW" | "EXPORT" | "ACTION";
export interface AuditChange {
  model: string;
  id: string | null;
  op: "CREATE" | "UPDATE" | "DELETE";
  label: string | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  count?: number;
}
export interface AuditEntry {
  id: string;
  at: string;
  action: AuditAction;
  description: string;
  entityType: string | null;
  entityId: string | null;
  school: string | null;
  schoolId: string | null;
  actorRole: string | null;
  changes: AuditChange[] | null;
  actorId: string | null;
  /** "Atom support" for support staff, when the viewer is a school */
  actorName: string;
  isSupport: boolean;
  /** Only shown to Atom support */
  ipAddress: string | null;
}
export interface AuditFilters {
  scope: AuditScope;
  schoolId?: string;
  actorId?: string;
  action?: AuditAction;
  from?: string;
  to?: string;
  q?: string;
  cursor?: string;
}
export const auditApi = {
  list: (f: AuditFilters) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(f)) if (v) q.set(k, String(v));
    return apiClient.get(`/audit?${q}`);
  },
  people: (scope: AuditScope, schoolId?: string) =>
    apiClient.get(`/audit/people?scope=${scope}${schoolId ? `&schoolId=${encodeURIComponent(schoolId)}` : ""}`),
};

export type AttendanceStatus = "PRESENT" | "ABSENT" | "LATE" | "EXCUSED";

const attendanceQuery = (p: Record<string, string | undefined>) => {
  const q = new URLSearchParams(Object.entries(p).filter(([, v]) => v) as [string, string][]).toString();
  return q ? `?${q}` : "";
};

/** Daily class registers (any teacher or admin of the school) */
export const attendanceApi = {
  register: (schoolId: string, classId: string, date: string) =>
    apiClient.get(`/schools/${schoolId}/attendance/register${attendanceQuery({ classId, date })}`),
  saveRegister: (
    schoolId: string,
    body: { classId: string; date: string; version?: string | null; records: { studentId: string; status: AttendanceStatus; note?: string | null }[] },
  ) => apiClient.put(`/schools/${schoolId}/attendance/register`, body),
  summary: (schoolId: string, p: { yearId: string; classId: string; termId?: string }) =>
    apiClient.get(`/schools/${schoolId}/attendance/summary${attendanceQuery(p)}`),
  student: (schoolId: string, studentId: string, p: { yearId: string; termId?: string }) =>
    apiClient.get(`/schools/${schoolId}/attendance/students/${studentId}${attendanceQuery(p)}`),
  overview: (schoolId: string, date?: string) =>
    apiClient.get(`/schools/${schoolId}/attendance/overview${attendanceQuery({ date })}`),
};
