export const STUDENT_ID_PATTERN = "[a-zA-Z0-9_]{4,20}";
export const STUDENT_PASSWORD_MIN = 8;
export const STUDENT_PASSWORD_MAX_BYTES = 72;

const studentId = new RegExp("^" + STUDENT_ID_PATTERN + "$");

export function studentAuthAddress(value: string) {
  const id = value.trim().toLowerCase();
  return studentId.test(id) ? id + "@students.hongik.invalid" : null;
}
