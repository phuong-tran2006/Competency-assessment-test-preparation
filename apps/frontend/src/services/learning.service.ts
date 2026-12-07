import api from './api';

export interface MasteryItem {
  topicId: string;
  topicName: string;
  masteryScore: number;
  level: string;
  attempts: number;
  hasHistory: boolean;
  updatedAt: string | null;
}

export interface PrerequisiteInfo {
  topicId: string;
  topicName: string;
  masteryScore: number;
  requiredRating: number;
  met?: boolean;
}

export interface RelatedCourseInfo {
  courseId: string;
  title: string;
}

export interface RecommendationItem extends MasteryItem {
  eligible: boolean;
  reason: string;
  questionCount: number;
  recommendedQuestionCount: number;
  recommendedDifficulty?: { difficultyMin: number; difficultyMax: number } | null;
  minutes: number;
  prerequisites: PrerequisiteInfo[];
  allPrerequisites?: PrerequisiteInfo[];
  relatedCourses?: RelatedCourseInfo[];
  practice: {
    method: string;
    endpoint: string;
    body: {
      topicIds: string[];
      questionCount: number;
      durationMin: number;
      difficultyMin?: number;
      difficultyMax?: number;
    };
  } | null;
}

export interface RecommendationResponse {
  items: RecommendationItem[];
  blocked: RecommendationItem[];
  prerequisiteThreshold: number;
  minutes: number;
}

export interface Enrollment {
  id: string;
  courseId: string;
  enrolledAt: string;
  course?: { id: string; title: string; status: string };
}

export interface ResumeInfo {
  courseId: string;
  totalLessons: number;
  completedLessons: number;
  nextLesson: { id: string; title: string } | null;
  isCompleted: boolean;
}

async function requestList(path: string) {
  const { data } = await api.get(path);
  return Array.isArray(data) ? data : [];
}

export const learningService = {
  getMastery: (): Promise<MasteryItem[]> => requestList('/users/me/mastery'),
  getMasteryDetail: async (topicId: string): Promise<MasteryItem> => {
    const { data } = await api.get(`/users/me/mastery/${topicId}`);
    return data;
  },
  getRecommendations: async (minutes = 30): Promise<RecommendationResponse> => {
    const { data } = await api.get('/users/me/recommendations', {
      params: { minutes },
    });
    return data;
  },
  getRecommendationDetail: async (
    topicId: string,
    minutes = 30,
  ): Promise<RecommendationItem> => {
    const { data } = await api.get(`/users/me/recommendations/${topicId}`, {
      params: { minutes },
    });
    return data;
  },
  startTopicPractice: async (item: RecommendationItem) => {
    if (!item.practice) throw new Error('Chủ đề chưa đủ điều kiện luyện tập');
    // Axios already has /api in baseURL; never execute a URL from the response.
    const { data } = await api.post('/attempts', item.practice.body);
    return data;
  },
  getEnrollments: (): Promise<Enrollment[]> =>
    requestList('/users/me/enrollments'),
  enroll: async (courseId: string) => {
    const { data } = await api.post(`/courses/${courseId}/enroll`);
    return data;
  },
  resume: async (courseId: string): Promise<ResumeInfo> => {
    const { data } = await api.get(`/courses/${courseId}/resume`);
    return data;
  },
  completeLesson: async (lessonId: string) => {
    const { data } = await api.post(`/lessons/${lessonId}/complete`);
    return data;
  },
};
