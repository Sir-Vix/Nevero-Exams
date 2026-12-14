
import "../styles/LessonExamsPage.css";
import { useParams, useNavigate } from "react-router-dom";

function LessonExamsPage() {
    const { subjectName, chapterId, lessonId } = useParams();
    const navigate = useNavigate();

    const exams = [];

    return (
        <div className="lesson-exams-page">

            <button
                onClick={() =>
                    navigate(`/subject/${subjectName}/chapter/${chapterId}/lesson/${lessonId}`)
                }
            >
                الرجوع للدرس
            </button>


            <button
                onClick={() =>
                    navigate(`/subject/${subjectName}/chapter/${chapterId}/lesson/${lessonId}/exams/create`)
                }
            >
                + إنشاء امتحان جديد
            </button>


            <div className="exams-header">
                <h1>امتحانات الدرس</h1>
                <p>الامتحانات المتاحة للدرس رقم {lessonId}</p>
            </div>

            <div className="exams-list">

                {exams.length === 0 ? (
                    <div className="empty-exams">
                        <h2>مفيش امتحانات لسه</h2>
                        <p>لما يتم إضافة امتحانات للدرس هتظهر هنا.</p>
                    </div>
                ) : (
                    exams.map((exam) => (
                        <div className="exam-card" key={exam.id}>
                            <h3>{exam.title}</h3>
                            <p>عدد الأسئلة: {exam.questionsCount}</p>
                            <p>الدرجة الكلية: {exam.totalMarks}</p>
                            <p>المدة: {exam.duration} دقيقة</p>
                        </div>
                    ))
                )}

            </div>

        </div>
    );
}

export default LessonExamsPage;
