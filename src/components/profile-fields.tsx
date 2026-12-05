import { studyYears, type ProfileUser } from "@/lib/profile";

// Sign-up profile fields, shared by email sign-up, Google's profile step and profile editing.
export function ProfileFields({ values = {} }: { values?: ProfileUser & { name?: string | null } }) {
  return (
    <>
      <label className="field">
        Full name
        <input name="name" autoComplete="name" required maxLength={120} defaultValue={values.name ?? ""} />
      </label>
      <label className="field">
        Mobile number
        <input name="phone" type="tel" autoComplete="tel" required maxLength={24} placeholder="+91 98765 43210" defaultValue={values.phone ?? ""} />
      </label>
      <label className="field">
        College or institute
        <input name="college" autoComplete="organization" required maxLength={160} defaultValue={values.college ?? ""} />
      </label>
      <label className="field">
        Department
        <input name="department" required maxLength={120} placeholder="e.g. Electronics and Communication" defaultValue={values.department ?? ""} />
      </label>
      <label className="field">
        Current year
        <select name="year" required defaultValue={values.year ?? ""}>
          <option value="" disabled>Choose…</option>
          {studyYears.map((y) => <option key={y}>{y}</option>)}
        </select>
      </label>
    </>
  );
}
