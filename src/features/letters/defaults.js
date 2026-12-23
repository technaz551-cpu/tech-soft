import { composeLetterHtml, plainTemplateToHtml } from "@/features/letters/templateHtml";

export const LETTER_TYPES = [
  { value: "appointment", label: "Appointment / Offer Letter" },
  { value: "experience", label: "Experience Letter" },
  { value: "salary", label: "Salary Certificate" },
];

export const LETTER_PLACEHOLDERS = [
  { token: "{{employeeName}}", label: "Employee name" },
  { token: "{{fatherName}}", label: "Father name" },
  { token: "{{cnicNumber}}", label: "CNIC number" },
  { token: "{{subject}}", label: "Employment offer letter" },
  { token: "{{designation}}", label: "Designation" },
  { token: "{{joiningDate}}", label: "Joining date" },
  { token: "{{lastWorkingDate}}", label: "Last working date" },
  { token: "{{salary}}", label: "Monthly salary" },
  { token: "{{employmentType}}", label: "Employment type" },
  { token: "{{workLocation}}", label: "Work location" },
  { token: "{{firstName}}", label: "First name" },
  { token: "{{department}}", label: "Department" },
  { token: "{{email}}", label: "Email" },
  { token: "{{phone}}", label: "Phone" },
  { token: "{{date}}", label: "Letter date" },
  { token: "{{companyLogo}}", label: "Company logo" },
  { token: "{{companyName}}", label: "Company name" },
  { token: "{{companyAddress}}", label: "Company address" },
  { token: "{{companyPhone}}", label: "Company phone" },
  { token: "{{companyEmail}}", label: "Company email" },
  { token: "{{companyWebsite}}", label: "Company website" },
  { token: "{{employmentState}}", label: "is employed or was employed" },
  { token: "{{signature}}", label: "Signature line" },
];

const APPOINTMENT = `Date: {{date}}

To: {{employeeName}}

Subject: {{subject}}

Dear {{firstName}},

We are pleased to offer you employment as {{designation}} at {{companyName}}.

## Employee Information
- CNIC: {{cnicNumber}}
- Email: {{email}}
- Contact: {{phone}}

## Employment Details
- Designation: {{designation}}
- Department: {{department}}
- Employment Type: {{employmentType}}
- Work Location: {{workLocation}}
- Joining date: {{joiningDate}}
- Monthly salary: {{salary}}

## Key Responsibilities
- Perform assigned duties professionally and meet agreed deadlines.
- Carry out assigned work in line with department and project requirements.
- Collaborate with team members on planning, implementation, and delivery.
- Identify and resolve issues that affect the quality of the work.
- Follow company procedures and maintain appropriate work records.

## Terms & Conditions
- Perform assigned duties professionally and meet agreed deadlines.
- Performance will be reviewed periodically in accordance with company practices.
- Maintain the confidentiality of company, client, and project information during and after employment.
- Comply with company policies, procedures, and reasonable management instructions.
- Any applicable notice period and other employment conditions will be governed by mutually agreed terms and company policy.

We welcome you to this next stage of your professional journey with {{companyName}} and wish you continued success.
`;

const EXPERIENCE = `This is to certify that {{employeeName}} {{employmentState}} with {{companyName}} as {{designation}}.

Department: {{department}}
Joining date: {{joiningDate}}
Employment type: {{employmentType}}
Work location: {{workLocation}}

This letter is issued at the employee's request and may be used for official purposes.
`;

const SALARY = `This is to certify that {{employeeName}} {{employmentState}} with {{companyName}} as {{designation}}.

Monthly salary: {{salary}}
Joining date: {{joiningDate}}
Department: {{department}}
Employment type: {{employmentType}}
Work location: {{workLocation}}

This certificate is issued at the employee's request and may be used for official purposes.
`;

const LETTER_HEADER = `{{companyLogo}}

{{companyName}}`;

const LETTER_FOOTER = `{{signature}}

{{companyName}}
{{companyAddress}}
{{companyPhone}}
{{companyEmail}}
{{companyWebsite}}`;

function letterDocument(body) {
  return composeLetterHtml({
    header: plainTemplateToHtml(LETTER_HEADER),
    body: plainTemplateToHtml(body),
    footer: plainTemplateToHtml(LETTER_FOOTER),
  });
}

export const DEFAULT_LETTER_TEMPLATES = {
  appointment: letterDocument(APPOINTMENT.trim()),
  experience: letterDocument(EXPERIENCE.trim()),
  salary: letterDocument(SALARY.trim()),
};

export function defaultLetterTemplate(type) {
  return DEFAULT_LETTER_TEMPLATES[type] || DEFAULT_LETTER_TEMPLATES.appointment;
}

export function letterTypeLabel(type) {
  return LETTER_TYPES.find((item) => item.value === type)?.label || LETTER_TYPES[0].label;
}
