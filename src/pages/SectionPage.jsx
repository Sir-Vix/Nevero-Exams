
import "../styles/SectionPage.css";
import { useParams, useNavigate } from "react-router-dom";

function SectionPage() {
    const { subjectName, sectionId } = useParams();
    const navigate = useNavigate();

    const subjects = {
        arabic: "اللغة العربية",
        english: "اللغة الانجليزية",
        history: "التاريخ الوطني",
        programming: "البرمجة",
        psychology: "علم النفس"
    };

    const sections = {
        exams: "الامتحانات",
        questions: "بنك الأسئلة",
        mistakes: "الأخطاء والمراجعة",
        statistics: "الأداء والإحصائيات"
    };

    const sectionTitle = sections[sectionId];

    return (
        <div className="section-page">
            <button onClick={() => navigate(`/subject/${subjectName}`)}>
                الرجوع للمادة
            </button>

            <h1>{subjects[subjectName]}</h1>
            <h2>{sectionTitle || "قسم غير موجود"}</h2>

            <div className="section-content">
                {!sectionTitle ? (
                    <>
                        <h3>القسم غير موجود</h3>
                        <p>القسم اللي بتحاول تفتحه مش متاح.</p>
                    </>
                ) : sectionId === "questions" ? (
                    <>
                        <h3>بنك الأسئلة</h3>
                        <p>هنا هتقدر تستعرض وتدير أسئلة المادة.</p>

                        <button onClick={() => navigate("/create-question")}>
                            + إنشاء سؤال جديد
                        </button>
                    </>
                ) : (
                    <>
                        <h3>{sectionTitle}</h3>
                        <p>القسم قيد التجهيز.</p>
                    </>
                )}
            </div>
        </div>
    );
}

export default SectionPage;
