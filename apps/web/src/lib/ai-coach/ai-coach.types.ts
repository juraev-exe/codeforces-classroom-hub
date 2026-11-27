export type {
  AICoachProblemRecommendation,
  AICoachWeaknessAnalysis,
  AICoachMomentumMetrics,
  AICoachStudentDiagnostic,
} from '@cf-hub/types';

export interface AICoachDiagnoseOptions {
  useLLM?: boolean;
  customQuestion?: string;
}

export interface AICoachClassroomDiagnostic {
  totalStudents: number;
  activeStudents: number;
  improvingCount: number;
  decliningCount: number;
  inactiveCount: number;
  averageRating: number;
  topClassWeaknesses: Array<{
    topic: string;
    affectedStudents: number;
    avgWeaknessScore: number;
  }>;
  recommendedProblems: import('@cf-hub/types').AICoachProblemRecommendation[];
  coachingSummary: string;
  generatedAt: string;
}
