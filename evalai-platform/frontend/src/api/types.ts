export type Role = 'student' | 'faculty' | 'head';

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
  title: string | null;
  domain: string | null;
  batch: string | null;
}

export interface Criterion {
  id: number;
  name: string;
  description: string;
  max_marks: number;
  position: number;
}

export type Status = 'submitted' | 'evaluating' | 'ai_draft_ready' | 'under_review' | 'released' | 'failed';

export interface SubmissionEvent {
  status: Status;
  note: string | null;
  at: string;
}

export interface MySubmission {
  id: number;
  status: Status;
  submitted_at: string;
  is_late: boolean;
  final_total?: number | null;
  kind?: string;
  filename?: string | null;
  github_url?: string | null;
  events?: SubmissionEvent[];
}

export interface AssignmentStats {
  students: number;
  submitted: number;
  late: number;
  pending_review: number;
  released: number;
}

export interface Assignment {
  id: number;
  title: string;
  domain: string;
  domain_name: string;
  batch: string;
  deadline: string;
  created_at: string;
  created_by: string | null;
  max_total: number;
  criteria: Criterion[];
  problem_statement?: string;
  my_submission?: MySubmission | null;
  stats?: AssignmentStats;
}

export interface SubmissionSummary {
  id: number;
  assignment_id: number;
  assignment_title: string;
  domain: string;
  batch: string;
  student: { id: number; name: string; batch: string | null };
  kind: 'file' | 'paste' | 'github';
  filename: string | null;
  github_url: string | null;
  language: string | null;
  submitted_at: string;
  deadline: string;
  is_late: boolean;
  status: Status;
  ai_total: number | null;
  final_total: number | null;
  max_total: number;
  engine: string | null;
}

export interface ScoreRow {
  criterion_id: number;
  name: string;
  description: string;
  max_marks: number;
  ai_marks?: number;
  final_marks: number;
  justification: string;
  faculty_note: string | null;
}

export interface Evaluation {
  id: number;
  engine: 'gemini' | 'heuristic';
  model: string | null;
  engine_note: string | null;
  summary: string;
  strengths: string[];
  improvements: string[];
  ai_total?: number;
  final_total: number;
  max_total: number;
  faculty_remarks: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  released_at: string | null;
  created_at: string;
  scores: ScoreRow[];
}

export interface FilePreview {
  path: string;
  language: string;
  content: string;
}

export interface ParseSummary {
  languages: string[];
  file_count: number;
  total_lines: number;
  comment_ratio: number;
  imports: string[];
  functions: string[];
  classes: string[];
  docstrings: number;
  error_handling: number;
  raises: number;
  routes: string[];
  syntax_errors: string[];
  has_readme: boolean;
  notebook: {
    code_cells: number;
    markdown_cells: number;
    cells_with_output: number;
    headings: string[];
    markdown_words: number;
  } | null;
  sql: {
    queries: number;
    ctes: number;
    window_functions: number;
    partition_by: number;
    joins: number;
    indexes: number;
    group_by: number;
    subqueries: number;
  };
}

export interface SubmissionDetail extends SubmissionSummary {
  assignment: Assignment;
  files: FilePreview[];
  parse_summary: ParseSummary | null;
  error: string | null;
  events: SubmissionEvent[];
  evaluation: Evaluation | null;
}

export interface Meta {
  domains: { code: string; name: string }[];
  batches: Record<string, string[]>;
}

export interface BriefSubmission {
  id: number;
  student: string;
  batch: string;
  assignment: string;
  domain: string;
  status: Status;
  is_late: boolean;
  submitted_at: string;
  score_pct: number | null;
}

export interface Overview {
  scope: 'organization' | 'my_assignments';
  kpis: {
    students: number;
    assignments: number;
    open_assignments: number;
    submissions: number;
    pending_review: number;
    in_progress: number;
    released: number;
    late: number;
    late_rate: number;
    missing: number;
    missing_rate: number;
    avg_score: number | null;
  };
  domains: {
    domain: string;
    name: string;
    submissions: number;
    avg_score: number | null;
    late_rate: number;
    pending_review: number;
  }[];
  distribution: { range: string; count: number }[];
  trend: { assignment: string; domain: string; deadline: string; avg_score: number; submissions: number }[];
  heatmap: Record<string, { batches: string[]; rows: { criterion: string; cells: (number | null)[]; avg: number | null }[] }>;
  weakest_criteria: { domain: string; criterion: string; avg: number }[];
  at_risk: {
    batch: string;
    domain: string;
    students: number;
    submissions: number;
    avg_score: number | null;
    late_rate: number;
    missing_rate: number;
    weakest: { criterion: string; avg: number } | null;
    risk: 'high' | 'medium' | 'low';
    reasons: string[];
  }[];
  pending: BriefSubmission[];
  late: BriefSubmission[];
}

export interface AiStatus {
  server_key_configured: boolean;
  default_model: string;
}
