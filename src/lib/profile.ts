// Profile rules shared by server code and forms. No secrets or database access here.
export const studyYears = ["1st year", "2nd year", "3rd year", "4th year", "5th year", "Postgraduate", "Other"] as const;

export type ProfileUser = {
  phone?: string | null;
  college?: string | null;
  department?: string | null;
  year?: string | null;
  userCode?: string | null;
};
// A profile is complete when every sign-up field is filled and the User ID has been issued.
export function isProfileComplete(user: ProfileUser | null | undefined) {
  return !!(user?.phone && user.college && user.department && user.year && user.userCode);
}
