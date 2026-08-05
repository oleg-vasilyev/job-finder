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
