
import "../styles/LessonQuestionsPage.css";
import { useParams, useNavigate } from "react-router-dom";

function LessonQuestionsPage() {
    const { subjectName, chapterId, lessonId } = useParams();
    const navigate = useNavigate();

    return (
        <div className="lesson-questions-page">

            <button
                onClick={() =>
                    navigate(`/subject/${subjectName}/chapter/${chapterId}/lesson/${lessonId}`)
                }
            >
                الرجوع للدرس
            </button>

            <h1>أسئلة الدرس رقم {lessonId}</h1>

            <div className="lesson-questions-content">
                <h2>بنك أسئلة الدرس</h2>
                <p>مفيش أسئلة مضافة للدرس ده حاليًا.</p>
            </div>

        </div>
    );
}

export default LessonQuestionsPage;
