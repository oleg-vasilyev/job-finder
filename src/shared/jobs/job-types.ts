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

// A job just published to the Trello board — what the run digest reports on.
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
