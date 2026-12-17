
import "../styles/LessonPage.css";
import { useParams, useNavigate } from "react-router-dom";

function LessonPage() {
    const { subjectName, chapterId, lessonId } = useParams();
    const navigate = useNavigate();

    const subjects = {
        arabic: "اللغة العربية",
        english: "اللغة الانجليزية",
        history: "التاريخ الوطني",
        programming: "البرمجة",
        psychology: "علم النفس"
    };

    const lessonPath = `/subject/${subjectName}/chapter/${chapterId}/lesson/${lessonId}`;

    return (
        <div className="lesson-page">

            <button
                onClick={() =>
                    navigate(`/subject/${subjectName}/chapter/${chapterId}`)
                }
            >
                الرجوع للفصل
            </button>

            <div className="lesson-header">
                <h1>{subjects[subjectName]}</h1>
                <h2>الفصل رقم {chapterId}</h2>
                <h2>الدرس رقم {lessonId}</h2>
            </div>

            <div className="lesson-sections">

                <div
                    className="lesson-section"
                    onClick={() => navigate(`${lessonPath}/exams`)}
                >
                    <h3>امتحانات الدرس</h3>
                    <p>ادخل وشوف الامتحانات الخاصة بالدرس.</p>
                </div>

                <div
                    className="lesson-section"
                    onClick={() => navigate(`${lessonPath}/questions`)}
                >
                    <h3>أسئلة الدرس</h3>
                    <p>ادخل وتدرب على أسئلة الدرس.</p>
                </div>

            </div>
        </div>
    );
}

export default LessonPage;
