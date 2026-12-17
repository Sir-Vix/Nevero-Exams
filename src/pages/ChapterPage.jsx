import "../styles/ChapterPage.css";
import { useParams, useNavigate } from "react-router-dom";

function ChapterPage() {
    const { subjectName, chapterId } = useParams();
    const navigate = useNavigate();

    const subjects = {
        arabic: "اللغة العربية",
        english: "اللغة الانجليزية",
        history: "التاريخ الوطني",
        programming: "البرمجة",
        psychology: "علم النفس"
    };

    const lessons = [
        { id: 1, name: "الدرس الأول", description: "محتوى الدرس الأول" },
        { id: 2, name: "الدرس الثاني", description: "محتوى الدرس الثاني" },
        { id: 3, name: "الدرس الثالث", description: "محتوى الدرس الثالث" }
    ];

    return (
        <div className="chapter-page">
            <button onClick={() => navigate(`/subject/${subjectName}`)}>
                الرجوع للمادة
            </button>

            <h1>{subjects[subjectName]}</h1>
            <h2>الفصل رقم {chapterId}</h2>

            <h2>دروس الفصل</h2>

            <div className="lessons-list">
                {lessons.map((lesson) => (
                    <div
                        className="lesson-card"
                        key={lesson.id}
                        onClick={() =>
                            navigate(
                                `/subject/${subjectName}/chapter/${chapterId}/lesson/${lesson.id}`
                            )
                        }
                    >
                        <h3>{lesson.name}</h3>
                        <p>{lesson.description}</p>
                    </div>
                ))}
            </div>
        </div>
    );
}

export default ChapterPage;