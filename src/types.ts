export interface RawJob {
  source: string;
  sourceId?: string;
  title: string;
  company: string;
  location?: string;
  url: string;
  description?: string;
  salary?: string;
  tags?: string[];
  postedAt?: string;
}
