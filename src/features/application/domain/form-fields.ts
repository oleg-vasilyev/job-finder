// One control read off an application form, and the answer drafted for it.
export interface FormField {
  label: string;
  type: string;
  required: boolean;
  options?: string[];
}

export interface FormAnswer {
  label: string;
  answer: string;
  note?: string;
}
