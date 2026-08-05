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

export interface BoardedJob {
  id: number;
  title: string;
  company: string;
  location: string;
  url: string;
  score: number;
  summary: string;
  list: string;
}
