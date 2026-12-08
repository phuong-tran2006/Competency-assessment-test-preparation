import { useSearchParams } from 'react-router-dom';
import { ManagementLayout } from '../management/shared';
import { QuestionBank } from '../management/QuestionBank';
import { InstructorCourses, InstructorStudents } from '../management/InstructorPanels';
import { TopicGraphPanel } from '../management/TopicGraphPanel';
const tabs = [{ id: 'courses', label: 'Khóa học' }, { id: 'questions', label: 'Ngân hàng câu hỏi' }, { id: 'topics', label: 'Đồ thị chủ đề' }, { id: 'students', label: 'Học viên và kết quả' }];
export function InstructorDashboard() {
  const [params, setParams] = useSearchParams();
  const requested = params.get('tab');
  const active = requested === 'results' ? 'students' : tabs.some((tab) => tab.id === requested) ? requested! : 'courses';
  return <ManagementLayout title="Bảng điều khiển giảng viên" tabs={tabs} active={active} onTab={(tab) => setParams({ tab })}>
    {active === 'courses' && <InstructorCourses />}
    {active === 'questions' && <QuestionBank />}
    {active === 'topics' && <TopicGraphPanel />}
    {active === 'students' && <InstructorStudents />}
  </ManagementLayout>;
}
