/**
 * The directory's pencil button opens a student on the Student Details tab with the edit form
 * already open. It leaves the student number here; Student Details opens the form once that
 * student has loaded, then clears it.
 */
let pendingEditFor: string | null = null;

export const requestStudentEdit = (studentNo: string) => {
  pendingEditFor = studentNo;
};

/** True (once) when the loaded student is the one the pencil was clicked for. */
export const takeStudentEditRequest = (studentNo: string | undefined) => {
  if (!studentNo || pendingEditFor !== studentNo) return false;
  pendingEditFor = null;
  return true;
};
