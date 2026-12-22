export type FileKind = 'pdf' | 'docx' | 'excel' | 'image' | 'text';

export type DocumentCategory =
  | 'Lesson Plan'
  | 'HOD Report'
  | 'Question Paper'
  | 'Worksheet'
  | 'Academic Report'
  | 'School Circular'
  | 'Meeting Minutes'
  | 'Snapshot Report'
  | 'Other';

export type ReviewStatus =
  | 'Pending'
  | 'In Review'
  | 'Approved'
  | 'Revision Required';

export type ReportLanguage = 'en' | 'hi' | 'both';

export type IssueSeverity = 'critical' | 'major' | 'minor' | 'suggestion';

export type IssueType =
  | 'objective_error'
  | 'subjective_recommendation'
  | 'missing_information';

export type IssueHighlightGroup = 'critical' | 'grammar' | 'formatting' | 'content';

export type CorrectionStatus = 'pending' | 'accepted' | 'rejected' | 'resolved';

export type ReviewParameterId =
  | 'grammar'
  | 'spelling'
  | 'punctuation'
  | 'sentence_structure'
  | 'professional_tone'
  | 'clarity'
  | 'content_completeness'
  | 'formatting_consistency'
  | 'font_consistency'
  | 'heading_hierarchy'
  | 'page_layout'
  | 'margins_alignment'
  | 'header_footer'
  | 'colour_theme'
  | 'page_numbering'
  | 'academic_structure'
  | 'learning_objectives'
  | 'teaching_methodology'
  | 'classroom_activities'
  | 'assessment_strategy'
  | 'expected_outcomes'
  | 'homework_followup'
  | 'template_compliance';

export interface ReviewParameterConfig {
  id: ReviewParameterId;
  label: string;
  labelHi: string;
  group: 'Language' | 'Formatting & Layout' | 'Academic Quality' | 'Compliance';
  enabled: boolean;
  weight: number; // 0 to 20
  requiresVisual: boolean;
}

export interface CustomRule {
  id: string;
  title: string;
  description: string;
  severity: IssueSeverity;
  enabled: boolean;
}

export interface ReviewProfile {
  id: string;
  name: string;
  description: string;
  targetCategory: DocumentCategory;
  preferredLanguage: ReportLanguage;
  expectedFormatting: string;
  mandatorySections: string[];
  parameters: ReviewParameterConfig[];
  customRules: CustomRule[];
  isDefault?: boolean;
}

export interface DocumentMetadata {
  documentTitle: string;
  category: DocumentCategory;
  subject: string;
  classLevel: string;
  teacherName: string;
  department: string;
  academicSession: string;
  reviewerName: string;
  templateRef?: string;
}

export interface SheetData {
  name: string;
  rows: string[][];
}

export interface PageTextData {
  pageNumber: number;
  text: string;
  hasLowText?: boolean;
}

export interface ReviewIssue {
  id: string;
  category: string;
  parameterId?: string;
  highlightGroup: IssueHighlightGroup;
  issueType: IssueType;
  severity: IssueSeverity;
  pageNumber: number;
  sheetName?: string;
  cellRef?: string; // e.g., "C4" for Excel
  rowIndex?: number;
  colIndex?: number;
  originalText: string;
  suggestedCorrection: string;
  explanation: string;
  explanationHi?: string;
  locationNote: string;
  verificationStatus: 'verified_text' | 'verified_visual' | 'missing_section' | 'unmapped';
  confidence: 'high' | 'medium' | 'low';
  status: CorrectionStatus;
  editedCorrection?: string;
}

export interface CategoryScore {
  category: string;
  categoryHi?: string;
  score: number | null; // null if not evaluated
  maxScore: number;
  evaluated: boolean;
  status: 'evaluated' | 'not_evaluated';
  issueCount: number;
  note?: string;
}

export interface ReviewCoverageItem {
  area: string;
  status: 'evaluated' | 'partial' | 'not_evaluated';
  method: string;
  note: string;
}

export interface ReviewReportData {
  reportId: string;
  documentTitle: string;
  documentType: string;
  reviewDate: string;
  reportLanguage: ReportLanguage;
  executiveSummary: string;
  executiveSummaryHi?: string;
  reviewStatus: ReviewStatus;
  overallScore: number;
  categoryScores: CategoryScore[];
  reviewCoverage: ReviewCoverageItem[];
  issues: ReviewIssue[];
  recommendations: string[];
  recommendationsHi?: string[];
  missingSections: string[];
  limitations: string[];
  reviewerComments: string;
  visualAnalysisUsed: boolean;
  modelUsed: string;
  isDemoData?: boolean;
}

export interface ActiveDocument {
  id: string;
  fileName: string;
  fileKind: FileKind;
  mimeType: string;
  fileSize: number;
  uploadedAt: string;
  pageCount: number;
  metadata: DocumentMetadata;
  // Ephemeral session content (never persisted permanently to localStorage by default)
  fileArrayBufferBase64?: string;
  fileUrl?: string; // e.g., public sample PDF path
  docxHtml?: string;
  sheets?: SheetData[];
  pagesText: PageTextData[];
  pageImagesBase64?: { pageNumber: number; mimeType: string; data: string }[];
  isScannedPdf?: boolean;
  isSample?: boolean;
  report?: ReviewReportData;
}

export interface ReviewHistoryEntry {
  id: string;
  documentName: string;
  fileKind: FileKind;
  reviewDate: string;
  category: DocumentCategory;
  score: number;
  issueCount: number;
  criticalCount: number;
  status: ReviewStatus;
  reviewerComments: string;
  version: string;
  department?: string;
  teacherName?: string;
  reportId: string;
  isDemoData?: boolean;
}

export interface BrandingConfig {
  schoolName: string;
  campusName: string;
  motto: string;
  headerTitle: string;
  headerSubtitle: string;
  footerText: string;
  logoUrl: string;
  secondaryLogoUrl: string;
  customHeaderImage?: string;
  customFooterImage?: string;
  letterheadDocRef: string;
  revNoDate: string;
  signatories: string[];
  primaryColor: string;
  accentColor: string;
}

export interface AppSettings {
  theme: 'light' | 'dark';
  reportLanguage: ReportLanguage;
  defaultProfileId: string;
  defaultCategory: DocumentCategory;
  maxFileSizeMB: number;
  retainRecentMetadata: boolean;
  branding: BrandingConfig;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  references?: string[];
  error?: boolean;
}

export interface ComparisonChange {
  id: string;
  changeType: 'added' | 'deleted' | 'modified';
  section: string;
  originalText: string;
  revisedText: string;
  note: string;
}

export interface ComparisonResult {
  summary: string;
  complianceScore: number;
  correctedErrors: string[];
  unresolvedIssues: string[];
  changes: ComparisonChange[];
  overallAssessment: string;
}

export interface BatchItem {
  id: string;
  file: File;
  fileName: string;
  fileKind: FileKind;
  fileSize: number;
  category: DocumentCategory;
  status: 'queued' | 'extracting' | 'analyzing' | 'completed' | 'failed';
  progress: number;
  score?: number;
  issueCount?: number;
  criticalCount?: number;
  error?: string;
  document?: ActiveDocument;
}

export type NavSection =
  | 'dashboard'
  | 'upload'
  | 'workspace'
  | 'recent'
  | 'history'
  | 'report'
  | 'comparison'
  | 'batch'
  | 'parameters'
  | 'templates'
  | 'settings';
